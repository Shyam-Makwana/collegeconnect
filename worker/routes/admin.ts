import { Hono } from 'hono';
import { z } from 'zod';
import { adminRecordSchema, LIMITS } from '../../shared/schema';
import type { App, Ctx } from '../env';
import { audit, requireActive } from '../lib/auth';
import { hashPassword, newId, randomToken } from '../lib/crypto';
import { ApiError, body, conflict, notFound, now } from '../lib/http';
import { notify } from '../lib/notify';
import { syncCurrentRole } from '../lib/profile';
import { peopleWhere, SORTS, type PeopleFilter } from '../lib/search';
import { world } from '../lib/world';

export const admin = new Hono<App>();
admin.use('*', async (c, next) => { requireActive(c, ['admin']); await next(); });

const ADMIN_COLS = 'u.id, u.email, u.role, u.first_name, u.last_name, u.status, u.review_note, u.email_verified, u.created_at, p.grad_year, p.degree, p.major, p.company, p.job_title, p.city, p.skills';
const FROM = 'users u LEFT JOIN profiles p ON p.user_id = u.id';

admin.get('/overview', async (c) => {
  const u = c.get('user')!;
  const w = world(u), ew = u.is_demo ? 'is_demo = 1' : '1 = 1';
  const t = now();
  const since = new Date(); since.setUTCDate(1); since.setUTCHours(0, 0, 0, 0); since.setUTCMonth(since.getUTCMonth() - 11);
  const db = c.env.DB;
  const [counts, events, jobs, mentors, months, majors] = await Promise.all([
    db.prepare(`SELECT COUNT(CASE WHEN u.role = 'alumnus' AND u.status = 'active' THEN 1 END) AS alumni, COUNT(CASE WHEN u.role = 'student' AND u.status = 'active' THEN 1 END) AS students,
      COUNT(CASE WHEN u.status = 'pending' THEN 1 END) AS pending, COUNT(CASE WHEN u.status = 'suspended' THEN 1 END) AS suspended FROM users u WHERE ${w}`).first(),
    db.prepare(`SELECT COUNT(*) AS n FROM events WHERE status = 'live' AND starts_at > ? AND ${ew}`).bind(t).first<{ n: number }>(),
    db.prepare(`SELECT COUNT(*) AS n FROM jobs j JOIN users u ON u.id = j.poster_id WHERE j.status = 'open' AND ${w}`).first<{ n: number }>(),
    db.prepare(`SELECT COUNT(*) AS n FROM mentorships m JOIN users u ON u.id = m.student_id WHERE m.status = 'accepted' AND ${w}`).first<{ n: number }>(),
    db.prepare(`SELECT strftime('%Y-%m', u.created_at / 1000, 'unixepoch') AS month, COUNT(*) AS n FROM users u WHERE u.role != 'admin' AND u.created_at >= ? AND ${w} GROUP BY 1`).bind(since.getTime()).all<{ month: string; n: number }>(),
    db.prepare(`SELECT p.major AS label, COUNT(*) AS n FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'alumnus' AND u.status = 'active' AND ${w} GROUP BY 1 ORDER BY 2 DESC LIMIT 6`).all(),
  ]);
  const series = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(since); d.setUTCMonth(since.getUTCMonth() + i);
    const key = d.toISOString().slice(0, 7);
    return { month: key, n: months.results.find((m) => m.month === key)?.n ?? 0 };
  });
  return c.json({ ...counts, events: events?.n ?? 0, jobs: jobs?.n ?? 0, mentorships: mentors?.n ?? 0, signups: series, majors: majors.results });
});

admin.get('/review', async (c) => {
  const u = c.get('user')!;
  const status = c.req.query('status') === 'rejected' ? 'rejected' : 'pending';
  const { results } = await c.env.DB.prepare(`SELECT ${ADMIN_COLS} FROM ${FROM} WHERE u.role = 'alumnus' AND u.status = ? AND ${world(u)} ORDER BY u.created_at`).bind(status).all<{ id: string }>();
  const ids = results.map((r) => r.id);
  const careers = ids.length ? (await c.env.DB.prepare(`SELECT user_id, company, title, start_year, end_year FROM careers WHERE user_id IN (${ids.map(() => '?').join(',')}) ORDER BY start_year DESC`).bind(...ids).all<{ user_id: string }>()).results : [];
  // A classmate match helps the reviewer: same year and major already approved.
  const out = await Promise.all(results.map(async (r) => {
    const x = r as unknown as { id: string; grad_year: number; major: string };
    const match = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'alumnus' AND u.status = 'active' AND p.grad_year = ? AND p.major = ? AND ${world(u)}`)
      .bind(x.grad_year, x.major).first<{ n: number }>();
    return { ...r, careers: careers.filter((k) => k.user_id === r.id), classmates: match?.n ?? 0 };
  }));
  return c.json(out);
});

admin.post('/review/:id', async (c) => {
  const u = c.get('user')!;
  const d = await body(c, z.object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(500).optional() })
    .refine((x) => x.decision === 'approve' || (x.note && x.note.length >= 5), { path: ['note'], message: 'Tell them why, so they can fix it' }));
  const target = await c.env.DB.prepare(`SELECT u.id, u.first_name, u.status FROM users u WHERE u.id = ? AND u.role = 'alumnus' AND ${world(u)}`).bind(c.req.param('id')).first<{ id: string; first_name: string; status: string }>();
  if (!target) throw notFound('That sign up');
  if (target.status !== 'pending') throw conflict('This sign up was already reviewed.');
  const ok = d.decision === 'approve';
  await c.env.DB.prepare("UPDATE users SET status = ?, review_note = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(ok ? 'active' : 'rejected', ok ? null : d.note, now(), target.id).run();
  c.executionCtx.waitUntil(notify(c.env, target.id, ok
    ? { type: 'review', title: 'You are in. Welcome to the network', body: 'An admin confirmed you as an Alder Bay graduate. Your profile is now in the directory.', link: '/home', email: true }
    : { type: 'review', title: 'We could not confirm your sign up yet', body: d.note!, link: '/profile', email: true }));
  await audit(c, u.id, ok ? 'alumnus_approved' : 'alumnus_rejected', target.id, ok ? undefined : { note: d.note });
  return c.body(null, 204);
});

admin.get('/people', async (c) => {
  const u = c.get('user')!;
  const f = c.req.query() as PeopleFilter & { sort?: string; page?: string };
  const { sql, args } = peopleWhere(f, u, { anyStatus: true });
  const page = Math.max(1, Number(f.page) || 1);
  const [rows, total] = await Promise.all([
    c.env.DB.prepare(`SELECT ${ADMIN_COLS} FROM ${FROM} WHERE ${sql} ORDER BY ${SORTS[f.sort ?? ''] ?? SORTS.recent} LIMIT ? OFFSET ?`).bind(...args, LIMITS.pageSize, (page - 1) * LIMITS.pageSize).all(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM ${FROM} WHERE ${sql}`).bind(...args).first<{ n: number }>(),
  ]);
  return c.json({ items: rows.results, total: total?.n ?? 0, page, pages: Math.max(1, Math.ceil((total?.n ?? 0) / LIMITS.pageSize)) });
});

const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  // Stops spreadsheet apps from running a cell as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

admin.get('/export.csv', async (c) => {
  const u = c.get('user')!;
  const f = c.req.query() as PeopleFilter & { sort?: string };
  const { sql, args } = peopleWhere(f, u, { anyStatus: true });
  const { results } = await c.env.DB.prepare(`SELECT u.first_name, u.last_name, u.email, u.role, u.status, p.grad_year, p.degree, p.major, p.company, p.job_title, p.city, p.skills, p.open_to_mentor, u.created_at
    FROM ${FROM} WHERE ${sql} ORDER BY ${SORTS[f.sort ?? ''] ?? SORTS.name} LIMIT 10000`).bind(...args).all<Record<string, unknown>>();
  const head = ['First name', 'Last name', 'Email', 'Role', 'Status', 'Class of', 'Degree', 'Major', 'Company', 'Title', 'City', 'Skills', 'Open to mentoring', 'Joined'];
  const lines = [head.join(','), ...results.map((r) => [r.first_name, r.last_name, r.email, r.role, r.status, r.grad_year, r.degree, r.major, r.company, r.job_title, r.city, r.skills,
    r.open_to_mentor ? 'yes' : 'no', new Date(r.created_at as number).toISOString().slice(0, 10)].map(csvCell).join(','))];
  await audit(c, u.id, 'export_csv', null, { rows: results.length });
  return new Response('﻿' + lines.join('\r\n') + '\r\n', {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="alder-bay-alumni-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' },
  });
});

async function loadRecord(c: Ctx) {
  const u = c.get('user')!;
  const r = await c.env.DB.prepare(`SELECT ${ADMIN_COLS}, p.headline, p.bio, p.open_to_mentor, u.is_demo FROM ${FROM} WHERE u.id = ? AND ${world(u)}`).bind(c.req.param('id')).first<{ id: string; role: string; email: string; first_name: string; last_name: string }>();
  if (!r) throw notFound('That person');
  return r;
}

admin.get('/people/:id', async (c) => {
  const r = await loadRecord(c);
  const [careers, stats] = await Promise.all([
    c.env.DB.prepare('SELECT id, company, title, city, start_year, end_year FROM careers WHERE user_id = ? ORDER BY (end_year IS NULL) DESC, start_year DESC').bind(r.id).all(),
    c.env.DB.prepare(`SELECT (SELECT COUNT(*) FROM jobs WHERE poster_id = ?1) AS jobs, (SELECT COUNT(*) FROM rsvps WHERE user_id = ?1) AS rsvps,
      (SELECT COUNT(*) FROM mentorships WHERE student_id = ?1 OR mentor_id = ?1) AS mentorships, (SELECT MAX(last_seen_at) FROM sessions WHERE user_id = ?1) AS last_seen`).bind(r.id).first(),
  ]);
  return c.json({ ...r, careers: careers.results, stats });
});

// The original CollegeConnect feature: an admin adds an alumni record by hand.
admin.post('/people', async (c) => {
  const u = c.get('user')!;
  const d = await body(c, adminRecordSchema);
  if (d.grad_year > new Date().getUTCFullYear()) throw new ApiError(422, 'VALIDATION', 'Please check the highlighted fields.', { grad_year: 'Alumni have already graduated. Pick this year or earlier.' });
  if (await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(d.email).first()) throw new ApiError(409, 'EMAIL_TAKEN', 'Someone already uses this email.', { email: 'Someone already uses this email' });
  const id = newId(), t = now();
  const s = [
    c.env.DB.prepare("INSERT INTO users (id, email, password_hash, role, first_name, last_name, status, email_verified, is_demo, created_at, updated_at) VALUES (?, ?, ?, 'alumnus', ?, ?, 'active', 0, ?, ?, ?)")
      .bind(id, d.email, await hashPassword(randomToken()), d.first_name, d.last_name, u.is_demo, t, t),
    c.env.DB.prepare('INSERT INTO profiles (user_id, grad_year, degree, major, city, skills, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, d.grad_year, d.degree, d.major, d.city, d.skills, t),
  ];
  if (d.company && d.job_title) {
    s.push(c.env.DB.prepare('INSERT INTO careers (id, user_id, company, title, city, start_year, end_year, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)').bind(newId(), id, d.company, d.job_title, d.city, d.grad_year, t));
    s.push(syncCurrentRole(c.env.DB, id));
  }
  await c.env.DB.batch(s);
  await audit(c, u.id, 'record_added', id, { name: `${d.first_name} ${d.last_name}` });
  return c.json({ id }, 201);
});

admin.put('/people/:id', async (c) => {
  const u = c.get('user')!;
  const r = await loadRecord(c);
  if (r.role === 'admin') throw new ApiError(403, 'FORBIDDEN', 'Admin accounts are changed from their own profile.');
  const d = await body(c, adminRecordSchema.omit({ company: true, job_title: true }));
  if (d.email !== r.email && await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(d.email).first()) throw new ApiError(409, 'EMAIL_TAKEN', 'Someone already uses this email.', { email: 'Someone already uses this email' });
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET first_name = ?, last_name = ?, email = ?, email_verified = CASE WHEN email = ? THEN email_verified ELSE 0 END, updated_at = ? WHERE id = ?')
      .bind(d.first_name, d.last_name, d.email, d.email, t, r.id),
    c.env.DB.prepare(`INSERT INTO profiles (user_id, grad_year, degree, major, city, skills, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET grad_year = excluded.grad_year, degree = excluded.degree, major = excluded.major, city = excluded.city, skills = excluded.skills, updated_at = excluded.updated_at`)
      .bind(r.id, d.grad_year, d.degree, d.major, d.city, d.skills, t),
  ]);
  await audit(c, u.id, 'record_updated', r.id);
  return c.body(null, 204);
});

admin.post('/people/:id/status', async (c) => {
  const u = c.get('user')!;
  const r = await loadRecord(c) as { id: string; role: string; status?: string };
  if (r.role === 'admin') throw new ApiError(403, 'FORBIDDEN', 'You cannot suspend an admin.');
  const { status } = await body(c, z.object({ status: z.enum(['active', 'suspended']) }));
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').bind(status, t, r.id),
    ...(status === 'suspended' ? [c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL').bind(t, r.id)] : []),
  ]);
  await audit(c, u.id, status === 'suspended' ? 'user_suspended' : 'user_reactivated', r.id);
  return c.body(null, 204);
});

admin.delete('/people/:id', async (c) => {
  const u = c.get('user')!;
  const r = await loadRecord(c);
  if (r.role === 'admin') throw new ApiError(403, 'FORBIDDEN', 'You cannot delete an admin.');
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(r.id).run();
  await audit(c, u.id, 'record_deleted', r.id, { name: `${r.first_name} ${r.last_name}`, email: r.email });
  return c.body(null, 204);
});

admin.get('/audit', async (c) => {
  const u = c.get('user')!;
  const { results } = await c.env.DB.prepare(`SELECT a.id, a.action, a.target, a.detail, a.created_at, u.first_name, u.last_name, u.role FROM audit a LEFT JOIN users u ON u.id = a.actor_id
    WHERE ${u.is_demo ? 'u.is_demo = 1' : '1 = 1'} AND a.action NOT IN ('login', 'logout') ORDER BY a.created_at DESC LIMIT 150`).all();
  return c.json(results);
});
