import { Hono } from 'hono';
import { messageSchema } from '../../shared/schema';
import type { App } from '../env';
import { rateLimit, requireActive } from '../lib/auth';
import { newId } from '../lib/crypto';
import { ApiError, body, now } from '../lib/http';
import { notify } from '../lib/notify';
import { findPerson, world } from '../lib/world';

export const messages = new Hono<App>();

messages.get('/', async (c) => {
  const u = requireActive(c);
  const { results } = await c.env.DB.prepare(`WITH mine AS (
      SELECT CASE WHEN from_id = ?1 THEN to_id ELSE from_id END AS partner, body, from_id, to_id, read_at, created_at FROM messages WHERE from_id = ?1 OR to_id = ?1),
    last AS (SELECT partner, MAX(created_at) AS last_at, SUM(CASE WHEN to_id = ?1 AND read_at IS NULL THEN 1 ELSE 0 END) AS unread FROM mine GROUP BY partner)
    SELECT l.partner AS id, l.last_at, l.unread, u.first_name, u.last_name, u.role, p.grad_year,
      (SELECT body FROM mine m WHERE m.partner = l.partner ORDER BY created_at DESC LIMIT 1) AS last_body,
      (SELECT from_id FROM mine m WHERE m.partner = l.partner ORDER BY created_at DESC LIMIT 1) = ?1 AS last_mine
    FROM last l JOIN users u ON u.id = l.partner LEFT JOIN profiles p ON p.user_id = u.id
    WHERE ${world(u)} ORDER BY l.last_at DESC LIMIT 100`).bind(u.id).all();
  return c.json(results);
});

messages.get('/:id', async (c) => {
  const u = requireActive(c);
  const other = await findPerson(c.env.DB, u, c.req.param('id'));
  const [thread, profile] = await Promise.all([
    c.env.DB.prepare(`SELECT id, from_id, body, read_at, created_at FROM (SELECT * FROM messages WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1) ORDER BY created_at DESC LIMIT 200) ORDER BY created_at`)
      .bind(u.id, other.id).all(),
    c.env.DB.prepare('SELECT grad_year, company, job_title FROM profiles WHERE user_id = ?').bind(other.id).first(),
  ]);
  await c.env.DB.prepare('UPDATE messages SET read_at = ? WHERE from_id = ? AND to_id = ? AND read_at IS NULL').bind(now(), other.id, u.id).run();
  return c.json({ person: { ...other, ...profile }, messages: thread.results });
});

messages.post('/:id', async (c) => {
  const u = requireActive(c);
  await rateLimit(c, 'message', 60, 3600_000, u.id);
  const other = await findPerson(c.env.DB, u, c.req.param('id'));
  if (other.id === u.id) throw new ApiError(422, 'VALIDATION', 'You cannot message yourself.');
  if (u.role === 'student' && other.role === 'student') throw new ApiError(403, 'FORBIDDEN', 'Students can message alumni and the alumni office.');
  const d = await body(c, messageSchema);
  const t = now(), id = newId();
  const waiting = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE from_id = ? AND to_id = ? AND read_at IS NULL').bind(u.id, other.id).first<{ n: number }>();
  await c.env.DB.prepare('INSERT INTO messages (id, from_id, to_id, body, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, u.id, other.id, d.body, t).run();
  // One note per unread run, so a long chat does not flood the inbox.
  if (!waiting?.n) c.executionCtx.waitUntil(notify(c.env, other.id, { type: 'message', title: `New message from ${u.first_name} ${u.last_name}`, body: d.body.slice(0, 140), link: `/messages/${u.id}`, email: true }));
  return c.json({ id, from_id: u.id, body: d.body, read_at: null, created_at: t }, 201);
});
