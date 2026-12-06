import { Hono } from 'hono';
import type { App } from '../env';

export const pub = new Hono<App>();

// The class wall on the home page: active alumni per graduation year, plus a few upcoming events.
pub.get('/stats', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const w = u && !u.is_demo ? '1 = 1' : 'u.is_demo = 1';
  const [years, totals, events] = await Promise.all([
    db.prepare(`SELECT p.grad_year AS year, COUNT(*) AS n FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'alumnus' AND u.status = 'active' AND ${w} GROUP BY 1 ORDER BY 1`).all<{ year: number; n: number }>(),
    db.prepare(`SELECT COUNT(CASE WHEN u.role = 'alumnus' THEN 1 END) AS alumni, COUNT(DISTINCT CASE WHEN u.role = 'alumnus' THEN p.company END) AS companies,
      COUNT(DISTINCT CASE WHEN u.role = 'alumnus' THEN p.city END) AS cities, COUNT(CASE WHEN p.open_to_mentor = 1 THEN 1 END) AS mentors
      FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.status = 'active' AND ${w}`).first(),
    db.prepare(`SELECT id, title, kind, starts_at, location FROM events WHERE status = 'live' AND starts_at > ? AND ${w.replace('u.', '')} ORDER BY starts_at LIMIT 3`).bind(Date.now()).all(),
  ]);
  c.header('Cache-Control', 'private, max-age=60');
  return c.json({ years: years.results, totals, events: events.results });
});
