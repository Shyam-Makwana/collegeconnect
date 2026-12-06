import { Hono } from 'hono';
import { LIMITS, mentorReplySchema, mentorRequestSchema } from '../../shared/schema';
import type { App, Ctx } from '../env';
import { audit, rateLimit, requireActive } from '../lib/auth';
import { newId } from '../lib/crypto';
import { ApiError, body, conflict, notFound, now } from '../lib/http';
import { notify } from '../lib/notify';
import { findPerson } from '../lib/world';

export const mentorship = new Hono<App>();

mentorship.get('/', async (c) => {
  const u = requireActive(c, ['student', 'alumnus']);
  const side = u.role === 'student' ? { me: 'student_id', other: 'mentor_id' } : { me: 'mentor_id', other: 'student_id' };
  const { results } = await c.env.DB.prepare(`SELECT m.id, m.topic, m.message, m.status, m.reply, m.created_at, m.updated_at,
      u.id AS other_id, u.first_name, u.last_name, u.role AS other_role, p.grad_year, p.major, p.company, p.job_title
    FROM mentorships m JOIN users u ON u.id = m.${side.other} LEFT JOIN profiles p ON p.user_id = u.id
    WHERE m.${side.me} = ? ORDER BY CASE m.status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, m.updated_at DESC LIMIT 100`).bind(u.id).all();
  return c.json(results);
});

mentorship.post('/', async (c) => {
  const u = requireActive(c, ['student']);
  await rateLimit(c, 'mentor', 10, 86400_000, u.id);
  const d = await body(c, mentorRequestSchema);
  const mentor = await findPerson(c.env.DB, u, d.mentor_id, 'That mentor');
  const open = await c.env.DB.prepare('SELECT open_to_mentor FROM profiles WHERE user_id = ?').bind(mentor.id).first<{ open_to_mentor: number }>();
  if (mentor.role !== 'alumnus' || !open?.open_to_mentor) throw new ApiError(409, 'NOT_MENTORING', `${mentor.first_name} is not taking mentoring requests right now.`);
  const [dupe, pending] = await Promise.all([
    c.env.DB.prepare("SELECT status FROM mentorships WHERE student_id = ? AND mentor_id = ? AND status IN ('pending', 'accepted')").bind(u.id, mentor.id).first<{ status: string }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM mentorships WHERE student_id = ? AND status = 'pending'").bind(u.id).first<{ n: number }>(),
  ]);
  if (dupe) throw conflict(dupe.status === 'pending' ? `You already asked ${mentor.first_name}. Wait for a reply.` : `${mentor.first_name} is already your mentor.`);
  if ((pending?.n ?? 0) >= LIMITS.maxPendingMentorRequests) throw conflict(`You can have ${LIMITS.maxPendingMentorRequests} requests waiting at a time. Cancel one or wait for replies.`);
  const id = newId(), t = now();
  await c.env.DB.prepare("INSERT INTO mentorships (id, student_id, mentor_id, topic, message, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)")
    .bind(id, u.id, mentor.id, d.topic, d.message, t, t).run();
  c.executionCtx.waitUntil(notify(c.env, mentor.id, { type: 'mentor', title: `${u.first_name} ${u.last_name} asked you for mentoring`, body: d.topic, link: '/mentorship', email: true }));
  await audit(c, u.id, 'mentor_requested', id, { mentor: mentor.id });
  return c.json({ id }, 201);
});

async function load(c: Ctx) {
  const m = await c.env.DB.prepare('SELECT * FROM mentorships WHERE id = ?').bind(c.req.param('id')).first<{ id: string; student_id: string; mentor_id: string; status: string; topic: string }>();
  if (!m) throw notFound('That request');
  return m;
}

mentorship.post('/:id/reply', async (c) => {
  const u = requireActive(c, ['alumnus']);
  const m = await load(c);
  if (m.mentor_id !== u.id) throw notFound('That request');
  if (m.status !== 'pending') throw conflict('You already answered this request.');
  const d = await body(c, mentorReplySchema);
  await c.env.DB.prepare('UPDATE mentorships SET status = ?, reply = ?, updated_at = ? WHERE id = ? AND status = ?').bind(d.decision, d.reply, now(), m.id, 'pending').run();
  const ok = d.decision === 'accepted';
  c.executionCtx.waitUntil(notify(c.env, m.student_id, {
    type: 'mentor', title: ok ? `${u.first_name} ${u.last_name} accepted your request` : `${u.first_name} ${u.last_name} could not take your request`,
    body: d.reply ?? (ok ? 'Send a message to set up your first chat.' : 'Try another alumnus who is open to mentoring.'), link: ok ? `/messages/${u.id}` : '/mentorship', email: true,
  }));
  await audit(c, u.id, `mentor_${d.decision}`, m.id);
  return c.body(null, 204);
});

// The student can take back a pending request; either side can end an accepted one.
mentorship.post('/:id/close', async (c) => {
  const u = requireActive(c, ['student', 'alumnus']);
  const m = await load(c);
  if (m.student_id !== u.id && m.mentor_id !== u.id) throw notFound('That request');
  let next: string;
  if (m.status === 'pending' && m.student_id === u.id) next = 'cancelled';
  else if (m.status === 'accepted') next = 'ended';
  else throw conflict('This request is already closed.');
  await c.env.DB.prepare('UPDATE mentorships SET status = ?, updated_at = ? WHERE id = ?').bind(next, now(), m.id).run();
  if (next === 'ended') {
    const other = m.student_id === u.id ? m.mentor_id : m.student_id;
    c.executionCtx.waitUntil(notify(c.env, other, { type: 'mentor', title: `${u.first_name} ended your mentorship`, body: `Topic: ${m.topic}. Thanks for the time you spent together.`, link: '/mentorship' }));
  }
  await audit(c, u.id, `mentor_${next}`, m.id);
  return c.body(null, 204);
});
