import { Hono } from 'hono';
import { LIMITS } from '../../shared/schema';
import type { App } from '../env';
import { requireActive } from '../lib/auth';
import { notFound } from '../lib/http';
import { CARD_COLS } from '../lib/profile';
import { peopleWhere, SORTS, type PeopleFilter } from '../lib/search';
import { world } from '../lib/world';

export const people = new Hono<App>();

people.get('/', async (c) => {
  const u = requireActive(c);
  const f = c.req.query() as PeopleFilter & { sort?: string; page?: string };
  if (f.role === 'student' && u.role === 'student') f.role = 'alumnus';
  const { sql, args } = peopleWhere(f, u);
  const page = Math.max(1, Math.min(200, Number(f.page) || 1));
  const [rows, total] = await Promise.all([
    c.env.DB.prepare(`SELECT ${CARD_COLS} FROM users u JOIN profiles p ON p.user_id = u.id WHERE ${sql} ORDER BY ${SORTS[f.sort ?? ''] ?? SORTS.name} LIMIT ? OFFSET ?`)
      .bind(...args, LIMITS.pageSize, (page - 1) * LIMITS.pageSize).all(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users u JOIN profiles p ON p.user_id = u.id WHERE ${sql}`).bind(...args).first<{ n: number }>(),
  ]);
  return c.json({ items: rows.results, total: total?.n ?? 0, page, pages: Math.max(1, Math.ceil((total?.n ?? 0) / LIMITS.pageSize)) });
});

// Choices for the filter panel, drawn from the people the viewer can see.
people.get('/facets', async (c) => {
  const u = requireActive(c);
  const { results } = await c.env.DB.prepare(`SELECT p.grad_year, p.degree, p.major, p.city, p.company, p.skills FROM users u JOIN profiles p ON p.user_id = u.id
    WHERE u.role = 'alumnus' AND u.status = 'active' AND ${world(u)} LIMIT 5000`).all<{ grad_year: number; degree: string; major: string; city: string | null; company: string | null; skills: string }>();
  const top = (vals: (string | null)[], n: number) => {
    const m = new Map<string, number>();
    for (const v of vals) if (v) m.set(v, (m.get(v) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([value, count]) => ({ value, count }));
  };
  const years = results.map((r) => r.grad_year);
  return c.json({
    years: years.length ? { min: Math.min(...years), max: Math.max(...years) } : null,
    degrees: top(results.map((r) => r.degree), 20),
    majors: top(results.map((r) => r.major), 30),
    cities: top(results.map((r) => r.city), 12),
    companies: top(results.map((r) => r.company), 12),
    skills: top(results.flatMap((r) => r.skills.split(',').map((s) => s.trim())), 16),
  });
});

people.get('/:id', async (c) => {
  const u = requireActive(c);
  const id = c.req.param('id');
  const person = await c.env.DB.prepare(`SELECT ${CARD_COLS}, p.bio, p.linkedin, u.created_at FROM users u JOIN profiles p ON p.user_id = u.id
    WHERE u.id = ? AND u.status = 'active' AND u.role != 'admin' AND ${world(u)}`).bind(id).first<{ role: string }>();
  // Students are only visible to alumni, admins and themselves.
  if (!person || (person.role === 'student' && u.role === 'student' && id !== u.id)) throw notFound('That profile');
  const [careers, mentorship] = await Promise.all([
    c.env.DB.prepare('SELECT id, company, title, city, start_year, end_year, summary FROM careers WHERE user_id = ? ORDER BY (end_year IS NULL) DESC, COALESCE(end_year, 9999) DESC, start_year DESC').bind(id).all(),
    c.env.DB.prepare(`SELECT id, status FROM mentorships WHERE ((student_id = ?1 AND mentor_id = ?2) OR (student_id = ?2 AND mentor_id = ?1)) AND status IN ('pending', 'accepted') LIMIT 1`).bind(u.id, id).first(),
  ]);
  return c.json({ ...person, careers: careers.results, mentorship: mentorship ?? null });
});
