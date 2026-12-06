import { getCookie, setCookie } from 'hono/cookie';
import { LIMITS, type Role } from '../../shared/schema';
import type { Ctx, SessionUser } from '../env';
import { newId, randomToken, sha256 } from './crypto';
import { ApiError, now } from './http';
import { codeMail, sendMail } from './mail';

export const USER_COLS = 'u.id, u.email, u.role, u.first_name, u.last_name, u.status, u.review_note, u.email_verified, u.is_demo, p.grad_year';
export const USER_FROM = 'users u LEFT JOIN profiles p ON p.user_id = u.id';
const SESSION = 'cc_session';
const cookieOpts = { httpOnly: true, secure: true, sameSite: 'Lax', path: '/' } as const;

export const getMe = (db: D1Database, id: string) => db.prepare(`SELECT ${USER_COLS} FROM ${USER_FROM} WHERE u.id = ?`).bind(id).first();

export async function loadUser(c: Ctx): Promise<SessionUser | null> {
  const token = getCookie(c, SESSION);
  if (!token) return null;
  const id = await sha256(token);
  const row = await c.env.DB.prepare(
    `SELECT ${USER_COLS}, s.id AS session_id, s.last_seen_at, s.expires_at, s.ended_at FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN profiles p ON p.user_id = u.id WHERE s.id = ?`,
  ).bind(id).first<SessionUser & { last_seen_at: number; expires_at: number; ended_at: number | null }>();
  const t = now();
  if (!row || row.ended_at || row.expires_at < t || row.status === 'suspended') return null;
  if (t - row.last_seen_at > 5 * 60_000) c.executionCtx.waitUntil(c.env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').bind(t, id).run());
  const { last_seen_at: _a, expires_at: _b, ended_at: _c, ...user } = row;
  return user;
}

// Signed in, any status. Pending alumni can still see and edit their own profile.
export function requireUser(c: Ctx, roles?: Role[]): SessionUser {
  const u = c.get('user');
  if (!u) throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');
  if (roles && !roles.includes(u.role)) throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this.');
  return u;
}

// Signed in and approved. Needed for the network: directory, events, jobs, mentoring and messages.
export function requireActive(c: Ctx, roles?: Role[]): SessionUser {
  const u = requireUser(c, roles);
  if (u.status !== 'active') throw new ApiError(403, 'NOT_APPROVED', u.status === 'rejected' ? 'Your sign up was not approved. Update your profile and ask for another review.' : 'An admin is still reviewing your sign up. You can edit your profile while you wait.');
  return u;
}

export async function startSession(c: Ctx, userId: string) {
  const token = randomToken();
  const t = now();
  await c.env.DB.prepare('INSERT INTO sessions (id, user_id, user_agent, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(await sha256(token), userId, (c.req.header('user-agent') ?? '').slice(0, 200), t, t, t + LIMITS.sessionMs).run();
  setCookie(c, SESSION, token, { ...cookieOpts, maxAge: LIMITS.sessionMs / 1000 });
}

export async function endSession(c: Ctx) {
  const token = getCookie(c, SESSION);
  if (token) await c.env.DB.prepare('UPDATE sessions SET ended_at = ? WHERE id = ?').bind(now(), await sha256(token)).run();
  setCookie(c, SESSION, '', { ...cookieOpts, maxAge: 0 });
}

export async function rateLimit(c: Ctx, name: string, max: number, windowMs: number, who?: string) {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const key = `${name}:${who ?? ip}`;
  const t = now();
  const row = await c.env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start < ?2 - ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start < ?2 - ?3 THEN ?2 ELSE window_start END
     RETURNING count`,
  ).bind(key, t, windowMs).first<{ count: number }>();
  if ((row?.count ?? 0) > max) throw new ApiError(429, 'RATE_LIMITED', 'Too many tries. Please wait a few minutes and try again.');
}

export async function audit(c: Ctx, actorId: string | null, action: string, target?: string | null, detail?: unknown) {
  await c.env.DB.prepare('INSERT INTO audit (id, actor_id, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(newId(), actorId, action, target ?? null, detail === undefined ? null : JSON.stringify(detail), now()).run();
}

// Codes are 6 digits, stored hashed, valid 10 minutes, 5 tries. Local dev can show them on screen.
export async function issueCode(c: Ctx, user: { id: string; email: string; is_demo: number }) {
  await rateLimit(c, 'code', 8, 15 * 60_000, user.id);
  const id = newId();
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE codes SET used_at = ? WHERE user_id = ? AND purpose = 'verify' AND used_at IS NULL").bind(t, user.id),
    c.env.DB.prepare("INSERT INTO codes (id, user_id, purpose, code_hash, expires_at, created_at) VALUES (?, ?, 'verify', ?, ?, ?)")
      .bind(id, user.id, await sha256(`${id}:${code}`), t + LIMITS.codeMs, t),
  ]);
  const show = user.is_demo === 1 || c.env.DEV_SHOW_CODES === '1';
  if (!show) c.executionCtx.waitUntil(sendMail(c.env, { to: user.email, subject: `Your CollegeConnect code is ${code}`, html: codeMail(code, 'confirm your email') }));
  return { challenge: id, sent_to: maskEmail(user.email), ...(show ? { demo_code: code } : {}) };
}

export async function checkCode(c: Ctx, challenge: string, code: string) {
  const row = await c.env.DB.prepare("SELECT * FROM codes WHERE id = ? AND purpose = 'verify'").bind(challenge)
    .first<{ user_id: string; code_hash: string; attempts: number; expires_at: number; used_at: number | null }>();
  if (!row || row.used_at || row.expires_at < now() || row.attempts >= 5) throw new ApiError(410, 'CODE_EXPIRED', 'This code has expired. Ask for a new one.', { code: 'This code has expired. Ask for a new one.' });
  if (row.code_hash !== await sha256(`${challenge}:${code}`)) {
    await c.env.DB.prepare('UPDATE codes SET attempts = attempts + 1 WHERE id = ?').bind(challenge).run();
    const left = 4 - row.attempts;
    throw new ApiError(422, 'CODE_WRONG', 'That code is not right.', { code: left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.' });
  }
  const used = await c.env.DB.prepare('UPDATE codes SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now(), challenge).run();
  if (!used.meta.changes) throw new ApiError(410, 'CODE_EXPIRED', 'This code was already used.');
  return row.user_id;
}

export const maskEmail = (e: string) => e.replace(/^(.)(.*)(.@.*)$/, (_, a, b, z) => a + '*'.repeat(Math.min(b.length, 6)) + z);
