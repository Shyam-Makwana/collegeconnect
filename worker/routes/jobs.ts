import { Hono } from 'hono';
import { jobSchema } from '../../shared/schema';
import type { App, SessionUser } from '../env';
import { audit, rateLimit, requireActive } from '../lib/auth';
import { newId } from '../lib/crypto';
import { ApiError, body, forbidden, notFound, now } from '../lib/http';
import { notify } from '../lib/notify';
import { world } from '../lib/world';

export const jobs = new Hono<App>();

const COLS = 'j.id, j.title, j.company, j.city, j.remote, j.kind, j.status, j.created_at, j.poster_id, u.first_name AS poster_first, u.last_name AS poster_last, p.grad_year AS poster_year';
const FROM = 'jobs j JOIN users u ON u.id = j.poster_id LEFT JOIN profiles p ON p.user_id = u.id';

async function loadJob(db: D1Database, viewer: SessionUser, id: string) {
  const j = await db.prepare(`SELECT ${COLS}, j.description, j.apply_url, p.job_title AS poster_title, p.company AS poster_company FROM ${FROM} WHERE j.id = ? AND ${world(viewer)}`)
    .bind(id).first<{ id: string; title: string; status: string; poster_id: string }>();
  const own = j?.poster_id === viewer.id;
  if (!j || j.status === 'removed' && viewer.role !== 'admin' && !own) throw notFound('That job');
  if (j.status === 'closed' && !own && viewer.role !== 'admin') return { ...j, can_edit: false };
  return { ...j, can_edit: own };
}

jobs.get('/', async (c) => {
  const u = requireActive(c);
  const f = c.req.query();
  const where = [world(u)];
  const args: unknown[] = [];
  if (f.mine === '1') { where.push("j.poster_id = ? AND j.status != 'removed'"); args.push(u.id); }
  else where.push("j.status = 'open'");
  if (f.kind) { where.push('j.kind = ?'); args.push(f.kind); }
  if (f.remote === '1') where.push('j.remote = 1');
  if (f.q?.trim()) {
    const l = `%${f.q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`;
    where.push("(j.title LIKE ? ESCAPE '\\' OR j.company LIKE ? ESCAPE '\\' OR j.city LIKE ? ESCAPE '\\' OR j.description LIKE ? ESCAPE '\\')");
    args.push(l, l, l, l);
  }
  const { results } = await c.env.DB.prepare(`SELECT ${COLS} FROM ${FROM} WHERE ${where.join(' AND ')} ORDER BY j.created_at DESC LIMIT 100`).bind(...args).all();
  return c.json(results);
});

jobs.get('/:id', async (c) => {
  const u = requireActive(c);
  return c.json(await loadJob(c.env.DB, u, c.req.param('id')));
});

jobs.post('/', async (c) => {
  const u = requireActive(c, ['alumnus', 'admin']);
  await rateLimit(c, 'job', 10, 86400_000, u.id);
  const d = await body(c, jobSchema);
  const id = newId(), t = now();
  await c.env.DB.prepare('INSERT INTO jobs (id, poster_id, title, company, city, remote, kind, description, apply_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, u.id, d.title, d.company, d.city, d.remote ? 1 : 0, d.kind, d.description, d.apply_url, t, t).run();
  await audit(c, u.id, 'job_posted', id, { title: d.title });
  return c.json({ id }, 201);
});

jobs.put('/:id', async (c) => {
  const u = requireActive(c, ['alumnus', 'admin']);
  const j = await loadJob(c.env.DB, u, c.req.param('id'));
  if (j.poster_id !== u.id) throw forbidden();
  if (j.status === 'removed') throw new ApiError(409, 'REMOVED', 'An admin removed this posting, so it cannot be changed.');
  const d = await body(c, jobSchema);
  await c.env.DB.prepare('UPDATE jobs SET title = ?, company = ?, city = ?, remote = ?, kind = ?, description = ?, apply_url = ?, updated_at = ? WHERE id = ?')
    .bind(d.title, d.company, d.city, d.remote ? 1 : 0, d.kind, d.description, d.apply_url, now(), j.id).run();
  await audit(c, u.id, 'job_updated', j.id);
  return c.body(null, 204);
});

jobs.post('/:id/status', async (c) => {
  const u = requireActive(c, ['alumnus', 'admin']);
  const j = await loadJob(c.env.DB, u, c.req.param('id'));
  const { status } = await c.req.json<{ status?: string }>().catch(() => ({ status: undefined }));
  const own = j.poster_id === u.id;
  if (status === 'removed') {
    if (u.role !== 'admin') throw forbidden();
  } else if (status === 'open' || status === 'closed') {
    if (!own && !(u.role === 'admin' && status === 'closed')) throw forbidden();
    if (j.status === 'removed') throw new ApiError(409, 'REMOVED', 'An admin removed this posting.');
  } else throw new ApiError(422, 'VALIDATION', 'Pick open, closed or removed.');
  await c.env.DB.prepare('UPDATE jobs SET status = ?, updated_at = ? WHERE id = ?').bind(status, now(), j.id).run();
  if (status === 'removed' && !own) {
    c.executionCtx.waitUntil(notify(c.env, j.poster_id, { type: 'job', title: `Your posting was removed: ${j.title}`, body: 'An admin removed this job from the board. Reply to the alumni office if you think this was a mistake.', link: `/jobs/${j.id}`, email: true }));
  }
  await audit(c, u.id, `job_${status}`, j.id);
  return c.body(null, 204);
});
