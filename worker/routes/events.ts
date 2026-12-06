import { Hono } from 'hono';
import { eventSchema } from '../../shared/schema';
import type { App, Env, SessionUser } from '../env';
import { audit, requireActive } from '../lib/auth';
import { newId } from '../lib/crypto';
import { ApiError, body, notFound, now } from '../lib/http';
import { notify } from '../lib/notify';

export const events = new Hono<App>();

const ew = (u: SessionUser) => (u.is_demo ? 'e.is_demo = 1' : '1 = 1');
const COLS = `e.id, e.title, e.kind, e.description, e.starts_at, e.ends_at, e.location, e.capacity, e.status,
  (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.status = 'going') AS going,
  (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.status = 'waitlist') AS waiting`;

async function loadEvent(db: D1Database, u: SessionUser, id: string) {
  const e = await db.prepare(`SELECT ${COLS}, (SELECT status FROM rsvps r WHERE r.event_id = e.id AND r.user_id = ?) AS my_status FROM events e WHERE e.id = ? AND ${ew(u)}`)
    .bind(u.id, id).first<{ id: string; title: string; status: string; starts_at: number; ends_at: number; capacity: number; going: number; my_status: string | null }>();
  if (!e) throw notFound('That event');
  return e;
}

// Moves people off the waitlist, oldest first, while there is room.
async function promote(env: Env, eventId: string) {
  for (let i = 0; i < 50; i++) {
    const row = await env.DB.prepare(`UPDATE rsvps SET status = 'going' WHERE event_id = ?1 AND user_id = (
        SELECT r.user_id FROM rsvps r WHERE r.event_id = ?1 AND r.status = 'waitlist' ORDER BY r.created_at LIMIT 1)
      AND (SELECT COUNT(*) FROM rsvps WHERE event_id = ?1 AND status = 'going') < (SELECT capacity FROM events WHERE id = ?1)
      RETURNING user_id`).bind(eventId).first<{ user_id: string }>();
    if (!row) return;
    const e = await env.DB.prepare('SELECT title FROM events WHERE id = ?').bind(eventId).first<{ title: string }>();
    await notify(env, row.user_id, { type: 'event', title: `A spot opened up: ${e?.title}`, body: 'You were on the waitlist and you are now going. If you cannot make it, let others have the spot.', link: `/events/${eventId}`, email: true });
  }
}

events.get('/', async (c) => {
  const u = requireActive(c);
  const when = c.req.query('when') ?? 'upcoming';
  const kind = c.req.query('kind');
  const t = now();
  const where = [ew(u)];
  const args: unknown[] = [u.id];
  if (when === 'past') { where.push('e.ends_at <= ?'); args.push(t); }
  else if (when === 'mine') { where.push("e.id IN (SELECT event_id FROM rsvps WHERE user_id = ?) AND e.ends_at > ? AND e.status = 'live'"); args.push(u.id, t); }
  else { where.push('e.ends_at > ?'); args.push(t); }
  if (kind) { where.push('e.kind = ?'); args.push(kind); }
  const { results } = await c.env.DB.prepare(`SELECT ${COLS}, (SELECT status FROM rsvps r WHERE r.event_id = e.id AND r.user_id = ?) AS my_status FROM events e
    WHERE ${where.join(' AND ')} ORDER BY e.starts_at ${when === 'past' ? 'DESC' : 'ASC'} LIMIT 60`).bind(...args).all();
  return c.json(results);
});

events.get('/:id', async (c) => {
  const u = requireActive(c);
  const e = await loadEvent(c.env.DB, u, c.req.param('id'));
  const { results: people } = await c.env.DB.prepare(`SELECT u.id, u.first_name, u.last_name, u.role, p.grad_year FROM rsvps r JOIN users u ON u.id = r.user_id LEFT JOIN profiles p ON p.user_id = u.id
    WHERE r.event_id = ? AND r.status = 'going' AND u.status = 'active' ORDER BY r.created_at LIMIT 40`).bind(e.id).all();
  return c.json({ ...e, attendees: people });
});

events.post('/:id/rsvp', async (c) => {
  const u = requireActive(c);
  const e = await loadEvent(c.env.DB, u, c.req.param('id'));
  if (e.status !== 'live') throw new ApiError(409, 'CANCELLED', 'This event was cancelled.');
  if (e.ends_at <= now()) throw new ApiError(409, 'PAST', 'This event is over.');
  if (e.my_status) return c.json({ status: e.my_status });
  // One statement, so two people cannot take the last seat at once.
  const row = await c.env.DB.prepare(`INSERT INTO rsvps (event_id, user_id, status, created_at)
    SELECT ?1, ?2, CASE WHEN (SELECT COUNT(*) FROM rsvps WHERE event_id = ?1 AND status = 'going') < (SELECT capacity FROM events WHERE id = ?1) THEN 'going' ELSE 'waitlist' END, ?3 WHERE 1
    ON CONFLICT DO NOTHING RETURNING status`).bind(e.id, u.id, now()).first<{ status: string }>();
  await audit(c, u.id, 'rsvp', e.id, { status: row?.status });
  return c.json({ status: row?.status ?? 'going' }, 201);
});

events.delete('/:id/rsvp', async (c) => {
  const u = requireActive(c);
  const e = await loadEvent(c.env.DB, u, c.req.param('id'));
  const r = await c.env.DB.prepare('DELETE FROM rsvps WHERE event_id = ? AND user_id = ? RETURNING status').bind(e.id, u.id).first<{ status: string }>();
  if (r?.status === 'going' && e.status === 'live') c.executionCtx.waitUntil(promote(c.env, e.id));
  await audit(c, u.id, 'rsvp_cancelled', e.id);
  return c.body(null, 204);
});

events.post('/', async (c) => {
  const u = requireActive(c, ['admin']);
  const d = await body(c, eventSchema);
  if (d.starts_at < now()) throw new ApiError(422, 'VALIDATION', 'Please check the highlighted fields.', { starts_at: 'Pick a time in the future' });
  const id = newId(), t = now();
  await c.env.DB.prepare('INSERT INTO events (id, title, kind, description, starts_at, ends_at, location, capacity, is_demo, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, d.title, d.kind, d.description, d.starts_at, d.ends_at, d.location, d.capacity, u.is_demo, u.id, t, t).run();
  await audit(c, u.id, 'event_created', id, { title: d.title });
  return c.json({ id }, 201);
});

events.put('/:id', async (c) => {
  const u = requireActive(c, ['admin']);
  const e = await loadEvent(c.env.DB, u, c.req.param('id'));
  const d = await body(c, eventSchema);
  if (e.status !== 'live') throw new ApiError(409, 'CANCELLED', 'Cancelled events cannot be changed.');
  await c.env.DB.prepare('UPDATE events SET title = ?, kind = ?, description = ?, starts_at = ?, ends_at = ?, location = ?, capacity = ?, updated_at = ? WHERE id = ?')
    .bind(d.title, d.kind, d.description, d.starts_at, d.ends_at, d.location, d.capacity, now(), e.id).run();
  if (d.capacity > e.capacity) c.executionCtx.waitUntil(promote(c.env, e.id));
  if (d.starts_at !== e.starts_at) {
    const { results } = await c.env.DB.prepare('SELECT user_id FROM rsvps WHERE event_id = ?').bind(e.id).all<{ user_id: string }>();
    c.executionCtx.waitUntil(Promise.all(results.map((r) => notify(c.env, r.user_id, { type: 'event', title: `New time for ${d.title}`, body: 'The event moved. Check the new date and time.', link: `/events/${e.id}`, email: true }))));
  }
  await audit(c, u.id, 'event_updated', e.id);
  return c.body(null, 204);
});

events.post('/:id/cancel', async (c) => {
  const u = requireActive(c, ['admin']);
  const e = await loadEvent(c.env.DB, u, c.req.param('id'));
  if (e.status !== 'live') throw new ApiError(409, 'CANCELLED', 'This event is already cancelled.');
  await c.env.DB.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now(), e.id).run();
  const { results } = await c.env.DB.prepare('SELECT user_id FROM rsvps WHERE event_id = ?').bind(e.id).all<{ user_id: string }>();
  c.executionCtx.waitUntil(Promise.all(results.map((r) => notify(c.env, r.user_id, { type: 'event', title: `Cancelled: ${e.title}`, body: 'Sorry, this event will not happen. Keep an eye on the events page for the next one.', link: `/events/${e.id}`, email: true }))));
  await audit(c, u.id, 'event_cancelled', e.id);
  return c.body(null, 204);
});
