import { Hono } from 'hono';
import { z } from 'zod';
import { codeSchema, forgotSchema, LIMITS, loginSchema, resetSchema, signupSchema } from '../../shared/schema';
import type { App, Ctx } from '../env';
import { audit, checkCode, endSession, getMe, issueCode, rateLimit, requireUser, startSession } from '../lib/auth';
import { hashPassword, newId, randomToken, sha256, verifyPassword } from '../lib/crypto';
import { ApiError, body, now } from '../lib/http';
import { esc, layout, sendMail } from '../lib/mail';
import { notify } from '../lib/notify';
import { syncCurrentRole } from '../lib/profile';
import { DEMO_EMAILS, seedDemo } from '../seed';

export const auth = new Hono<App>();
const DUMMY = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const BAD_LOGIN = 'That email and password do not match.';
const SUSPENDED = 'This account is suspended. Write to hello@shyammakwana.com for help.';

auth.get('/me', (c) => c.json(c.get('user')));

auth.post('/signup', async (c) => {
  await rateLimit(c, 'signup', 5, 3600_000);
  const d = await body(c, signupSchema);
  if (d.email.endsWith('@collegeconnect.test')) throw new ApiError(422, 'VALIDATION', 'Please check the highlighted fields.', { email: 'This address is kept for the demo. Use your own email.' });
  if (await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(d.email).first()) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', { email: 'This email already has an account. Try signing in.' });
  }
  const id = newId(), t = now();
  // Students join right away. Alumni wait for an admin to check them against the class records.
  const status = d.role === 'alumnus' ? 'pending' : 'active';
  const s = [
    c.env.DB.prepare('INSERT INTO users (id, email, password_hash, role, first_name, last_name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, d.email, await hashPassword(d.password), d.role, d.first_name, d.last_name, status, t, t),
    c.env.DB.prepare('INSERT INTO profiles (user_id, grad_year, degree, major, updated_at) VALUES (?, ?, ?, ?, ?)').bind(id, d.grad_year, d.degree, d.major, t),
  ];
  if (d.role === 'alumnus' && d.company && d.job_title) {
    s.push(c.env.DB.prepare('INSERT INTO careers (id, user_id, company, title, start_year, end_year, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)').bind(newId(), id, d.company, d.job_title, d.grad_year, t));
    s.push(syncCurrentRole(c.env.DB, id));
  }
  await c.env.DB.batch(s);
  await audit(c, id, 'signup', id, { role: d.role });
  return c.json(await issueCode(c, { id, email: d.email, is_demo: 0 }), 201);
});

auth.post('/verify', async (c) => {
  await rateLimit(c, 'verify', 30, 15 * 60_000);
  const d = await body(c, codeSchema);
  const userId = await checkCode(c, d.challenge, d.code);
  const u = await c.env.DB.prepare('SELECT status, role, first_name, last_name, email_verified FROM users WHERE id = ?').bind(userId)
    .first<{ status: string; role: string; first_name: string; last_name: string; email_verified: number }>();
  if (!u || u.status === 'suspended') throw new ApiError(403, 'SUSPENDED', SUSPENDED);
  if (!u.email_verified) {
    await c.env.DB.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').bind(userId).run();
    if (u.role === 'alumnus') {
      const { results: admins } = await c.env.DB.prepare("SELECT id FROM users WHERE role = 'admin' AND is_demo = 0 AND status = 'active'").all<{ id: string }>();
      c.executionCtx.waitUntil(Promise.all(admins.map((a) => notify(c.env, a.id, { type: 'review', title: `${u.first_name} ${u.last_name} asked to join`, body: 'A new alumni sign up is waiting for review.', link: '/admin/review', email: true }))));
    }
    c.executionCtx.waitUntil(notify(c.env, userId, {
      type: 'welcome', title: `Welcome to CollegeConnect, ${u.first_name}`, email: true,
      body: u.role === 'alumnus' ? 'Thanks for joining. An admin checks new alumni against the class records, usually within a day. Fill in your career history while you wait.' : 'Your account is ready. Find alumni in your field, join events and ask for mentoring.',
      link: '/profile',
    }));
  }
  await startSession(c, userId);
  await audit(c, userId, 'login', userId, { via: 'code' });
  return c.json(await getMe(c.env.DB, userId));
});

auth.post('/resend', async (c) => {
  const { challenge } = await body(c, z.object({ challenge: z.string().min(10) }));
  const row = await c.env.DB.prepare('SELECT c.user_id, u.email, u.is_demo FROM codes c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.created_at > ?')
    .bind(challenge, now() - 30 * 60_000).first<{ user_id: string; email: string; is_demo: number }>();
  if (!row) throw new ApiError(410, 'CODE_EXPIRED', 'Please start again.');
  return c.json(await issueCode(c, { id: row.user_id, email: row.email, is_demo: row.is_demo }));
});

auth.post('/login', async (c) => {
  await rateLimit(c, 'login', 20, 15 * 60_000);
  const d = await body(c, loginSchema);
  const u = await c.env.DB.prepare('SELECT id, email, password_hash, failed_logins, locked_until, status, email_verified, is_demo FROM users WHERE email = ?').bind(d.email)
    .first<{ id: string; email: string; password_hash: string; failed_logins: number; locked_until: number | null; status: string; email_verified: number; is_demo: number }>();
  if (u?.locked_until && u.locked_until > now()) {
    const mins = Math.ceil((u.locked_until - now()) / 60_000);
    throw new ApiError(423, 'LOCKED', `Too many wrong passwords. Try again in ${mins} ${mins === 1 ? 'minute' : 'minutes'}, or reset your password.`);
  }
  const ok = await verifyPassword(d.password, u?.password_hash ?? DUMMY);
  if (!u || !ok) {
    if (u) await failedLogin(c, u);
    throw new ApiError(401, 'BAD_LOGIN', BAD_LOGIN, { password: BAD_LOGIN });
  }
  if (u.status === 'suspended') throw new ApiError(403, 'SUSPENDED', SUSPENDED);
  await c.env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').bind(u.id).run();
  if (!u.email_verified && !u.is_demo) return c.json({ verify: await issueCode(c, u) });
  await startSession(c, u.id);
  await audit(c, u.id, 'login', u.id, { via: 'password' });
  return c.json(await getMe(c.env.DB, u.id));
});

async function failedLogin(c: Ctx, u: { id: string; failed_logins: number }) {
  const n = u.failed_logins + 1;
  const lock = n >= LIMITS.maxFailedLogins;
  await c.env.DB.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').bind(lock ? 0 : n, lock ? now() + LIMITS.lockMs : null, u.id).run();
  await audit(c, u.id, lock ? 'login_locked' : 'login_failed', u.id);
  if (lock) c.executionCtx.waitUntil(notify(c.env, u.id, { type: 'security', title: 'We paused sign in to your account', body: 'Someone typed the wrong password 5 times. Sign in is paused for 15 minutes. If this was not you, reset your password.', email: true }));
}

auth.post('/demo', async (c) => {
  await rateLimit(c, 'demo', 60, 3600_000);
  const { role } = await body(c, z.object({ role: z.enum(['student', 'alumnus', 'admin']) }));
  const find = () => c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(DEMO_EMAILS[role]).first<{ id: string }>();
  let row = await find();
  if (!row) { await seedDemo(c.env); row = await find(); }
  if (!row) throw new ApiError(503, 'UNAVAILABLE', 'The demo is being reset. Please try again in a minute.');
  await endSession(c);
  await startSession(c, row.id);
  await audit(c, row.id, 'login', row.id, { demo: true });
  return c.json(await getMe(c.env.DB, row.id));
});

auth.post('/logout', async (c) => {
  const u = c.get('user');
  await endSession(c);
  if (u) await audit(c, u.id, 'logout', u.id);
  return c.body(null, 204);
});

auth.post('/logout-all', async (c) => {
  const u = requireUser(c);
  await c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL').bind(now(), u.id).run();
  await endSession(c);
  return c.body(null, 204);
});

auth.post('/forgot', async (c) => {
  await rateLimit(c, 'forgot', 5, 3600_000);
  const d = await body(c, forgotSchema);
  const u = await c.env.DB.prepare('SELECT id, is_demo FROM users WHERE email = ?').bind(d.email).first<{ id: string; is_demo: number }>();
  if (u && !u.is_demo) {
    const token = randomToken();
    await c.env.DB.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), u.id, now() + 3600_000).run();
    const url = `${c.env.APP_URL}/reset/${token}`;
    c.executionCtx.waitUntil(sendMail(c.env, { to: d.email, subject: 'Reset your CollegeConnect password', html: layout('Reset your password', `<p>Use the button below to choose a new password. The link works for 1 hour.</p><p style="font-size:13px;color:#5A6178">${esc(url)}</p>`, { label: 'Choose a new password', url }) }));
    await audit(c, u.id, 'password_reset_requested', u.id);
  }
  return c.body(null, 204);
});

auth.post('/reset', async (c) => {
  await rateLimit(c, 'reset', 10, 3600_000);
  const d = await body(c, resetSchema);
  const h = await sha256(d.token);
  const r = await c.env.DB.prepare('SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?').bind(h, now()).first<{ user_id: string }>();
  if (!r) throw new ApiError(410, 'EXPIRED', 'This reset link has expired. Ask for a new one.');
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ?').bind(t, h),
    c.env.DB.prepare('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL, email_verified = 1, updated_at = ? WHERE id = ?').bind(await hashPassword(d.password), t, r.user_id),
    c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL').bind(t, r.user_id),
  ]);
  await audit(c, r.user_id, 'password_reset', r.user_id);
  c.executionCtx.waitUntil(notify(c.env, r.user_id, { type: 'security', title: 'Your password was changed', body: 'Your CollegeConnect password was just reset and every device was signed out. If this was not you, write to us right away.', email: true }));
  return c.body(null, 204);
});
