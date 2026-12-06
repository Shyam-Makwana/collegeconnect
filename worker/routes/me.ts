import { Hono } from 'hono';
import { careerSchema, passwordChangeSchema, profileSchema } from '../../shared/schema';
import type { App } from '../env';
import { audit, getMe, rateLimit, requireUser } from '../lib/auth';
import { hashPassword, newId, verifyPassword } from '../lib/crypto';
import { ApiError, body, notFound, now } from '../lib/http';
import { CARD_COLS, syncCurrentRole } from '../lib/profile';
import { world } from '../lib/world';

export const me = new Hono<App>();

me.get('/profile', async (c) => {
  const u = requireUser(c);
  const [profile, careers] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM profiles WHERE user_id = ?').bind(u.id).first(),
    c.env.DB.prepare('SELECT * FROM careers WHERE user_id = ? ORDER BY (end_year IS NULL) DESC, COALESCE(end_year, 9999) DESC, start_year DESC').bind(u.id).all(),
  ]);
  return c.json({ profile, careers: careers.results });
});

me.put('/profile', async (c) => {
  const u = requireUser(c);
  const d = await body(c, profileSchema);
  const y = new Date().getUTCFullYear();
  if (u.role === 'alumnus' && d.grad_year > y) throw new ApiError(422, 'VALIDATION', 'Please check the highlighted fields.', { grad_year: 'Alumni have already graduated. Pick this year or earlier.' });
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET first_name = ?, last_name = ?, updated_at = ? WHERE id = ?').bind(d.first_name, d.last_name, t, u.id),
    c.env.DB.prepare(`INSERT INTO profiles (user_id, grad_year, degree, major, headline, bio, city, skills, linkedin, open_to_mentor, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET grad_year = excluded.grad_year, degree = excluded.degree, major = excluded.major, headline = excluded.headline, bio = excluded.bio,
        city = excluded.city, skills = excluded.skills, linkedin = excluded.linkedin, open_to_mentor = excluded.open_to_mentor, updated_at = excluded.updated_at`)
      .bind(u.id, d.grad_year, d.degree, d.major, d.headline, d.bio, d.city, d.skills, d.linkedin, u.role === 'alumnus' && d.open_to_mentor ? 1 : 0, t),
  ]);
  await audit(c, u.id, 'profile_updated', u.id);
  return c.json(await getMe(c.env.DB, u.id));
});

me.post('/careers', async (c) => {
  const u = requireUser(c);
  const d = await body(c, careerSchema);
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM careers WHERE user_id = ?').bind(u.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= 20) throw new ApiError(409, 'LIMIT', 'You can keep up to 20 roles in your history.');
  const id = newId();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO careers (id, user_id, company, title, city, start_year, end_year, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, u.id, d.company, d.title, d.city, d.start_year, d.end_year, d.summary, now()),
    syncCurrentRole(c.env.DB, u.id),
  ]);
  return c.json({ id }, 201);
});

me.put('/careers/:id', async (c) => {
  const u = requireUser(c);
  const d = await body(c, careerSchema);
  const r = await c.env.DB.prepare('UPDATE careers SET company = ?, title = ?, city = ?, start_year = ?, end_year = ?, summary = ? WHERE id = ? AND user_id = ?')
    .bind(d.company, d.title, d.city, d.start_year, d.end_year, d.summary, c.req.param('id'), u.id).run();
  if (!r.meta.changes) throw notFound('That role');
  await syncCurrentRole(c.env.DB, u.id).run();
  return c.body(null, 204);
});

me.delete('/careers/:id', async (c) => {
  const u = requireUser(c);
  const r = await c.env.DB.prepare('DELETE FROM careers WHERE id = ? AND user_id = ?').bind(c.req.param('id'), u.id).run();
  if (!r.meta.changes) throw notFound('That role');
  await syncCurrentRole(c.env.DB, u.id).run();
  return c.body(null, 204);
});

// Rejected alumni can fix their details and ask again.
me.post('/review-again', async (c) => {
  const u = requireUser(c, ['alumnus']);
  if (u.status !== 'rejected') throw new ApiError(409, 'CONFLICT', 'Your sign up is not waiting on you.');
  await c.env.DB.prepare("UPDATE users SET status = 'pending', review_note = NULL, updated_at = ? WHERE id = ?").bind(now(), u.id).run();
  await audit(c, u.id, 'review_requested', u.id);
  return c.json(await getMe(c.env.DB, u.id));
});

// Everything the signed in home page needs, shaped by role.
me.get('/home', async (c) => {
  const u = requireUser(c);
  const db = c.env.DB;
  const t = now();
  const w = world(u);
  if (u.status !== 'active') return c.json({ pending: true });
  const [events, jobs, unread] = await Promise.all([
    db.prepare(`SELECT e.id, e.title, e.kind, e.starts_at, e.location, r.status AS my_status FROM rsvps r JOIN events e ON e.id = r.event_id
      WHERE r.user_id = ? AND e.status = 'live' AND e.ends_at > ? ORDER BY e.starts_at LIMIT 4`).bind(u.id, t).all(),
    db.prepare(`SELECT j.id, j.title, j.company, j.city, j.kind, j.remote, j.created_at FROM jobs j JOIN users u ON u.id = j.poster_id
      WHERE j.status = 'open' AND ${w} ORDER BY j.created_at DESC LIMIT 4`).all(),
    db.prepare('SELECT COUNT(*) AS n FROM messages WHERE to_id = ? AND read_at IS NULL').bind(u.id).first<{ n: number }>(),
  ]);
  const base = { events: events.results, jobs: jobs.results, unread_messages: unread?.n ?? 0 };
  if (u.role === 'student') {
    const [mine, suggested] = await Promise.all([
      db.prepare(`SELECT m.id, m.status, m.topic, u.id AS other_id, u.first_name, u.last_name, p.company, p.job_title FROM mentorships m JOIN users u ON u.id = m.mentor_id LEFT JOIN profiles p ON p.user_id = u.id
        WHERE m.student_id = ? AND m.status IN ('pending', 'accepted') ORDER BY m.updated_at DESC`).bind(u.id).all(),
      db.prepare(`SELECT ${CARD_COLS} FROM users u JOIN profiles p ON p.user_id = u.id, profiles me WHERE me.user_id = ? AND u.role = 'alumnus' AND u.status = 'active' AND p.open_to_mentor = 1 AND ${w}
        AND u.id NOT IN (SELECT mentor_id FROM mentorships WHERE student_id = ? AND status IN ('pending', 'accepted'))
        ORDER BY (p.major = me.major) DESC, p.grad_year DESC LIMIT 4`).bind(u.id, u.id).all(),
    ]);
    return c.json({ ...base, mentors: mine.results, suggested: suggested.results });
  }
  if (u.role === 'alumnus') {
    const [requests, mine, classmates] = await Promise.all([
      db.prepare(`SELECT m.id, m.topic, m.created_at, u.id AS other_id, u.first_name, u.last_name, p.grad_year, p.major FROM mentorships m JOIN users u ON u.id = m.student_id LEFT JOIN profiles p ON p.user_id = u.id
        WHERE m.mentor_id = ? AND m.status = 'pending' ORDER BY m.created_at`).bind(u.id).all(),
      db.prepare("SELECT id, title, company, status, created_at FROM jobs WHERE poster_id = ? AND status != 'removed' ORDER BY created_at DESC LIMIT 4").bind(u.id).all(),
      db.prepare(`SELECT ${CARD_COLS} FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'alumnus' AND u.status = 'active' AND p.grad_year BETWEEN ? AND ? AND u.id != ? AND ${w}
        ORDER BY ABS(p.grad_year - ?), u.last_name LIMIT 6`).bind((u.grad_year ?? 0) - 2, (u.grad_year ?? 0) + 2, u.id, u.grad_year ?? 0).all(),
    ]);
    return c.json({ ...base, requests: requests.results, my_jobs: mine.results, classmates: classmates.results });
  }
  return c.json(base);
});

me.post('/password', async (c) => {
  const u = requireUser(c);
  await rateLimit(c, 'password', 5, 3600_000, u.id);
  if (u.is_demo) throw new ApiError(403, 'DEMO', 'Demo accounts cannot change the password. Make your own account to try this.');
  const d = await body(c, passwordChangeSchema);
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(u.id).first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(d.current, row.password_hash))) throw new ApiError(422, 'VALIDATION', 'Your current password is not right.', { current: 'This is not your current password' });
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(await hashPassword(d.next), now(), u.id),
    c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND id != ? AND ended_at IS NULL').bind(now(), u.id, u.session_id),
  ]);
  await audit(c, u.id, 'password_changed', u.id);
  return c.body(null, 204);
});

me.get('/notifications', async (c) => {
  const u = requireUser(c);
  const { results } = await c.env.DB.prepare('SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60').bind(u.id).all();
  return c.json(results);
});
me.get('/counts', async (c) => {
  const u = requireUser(c);
  const [n, m] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL').bind(u.id).first<{ n: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE to_id = ? AND read_at IS NULL').bind(u.id).first<{ n: number }>(),
  ]);
  return c.json({ notifications: n?.n ?? 0, messages: m?.n ?? 0 });
});
me.post('/notifications/read', async (c) => {
  const u = requireUser(c);
  const { id } = await c.req.json<{ id?: string }>().catch(() => ({ id: undefined }));
  if (id) await c.env.DB.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?').bind(now(), id, u.id).run();
  else await c.env.DB.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(now(), u.id).run();
  return c.body(null, 204);
});
