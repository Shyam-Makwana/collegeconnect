import type { Env } from '../env';
import { newId } from './crypto';
import { esc, layout, sendMail } from './mail';

type Note = { type: string; title: string; body: string; link?: string; email?: boolean };

export async function notify(env: Env, userId: string, n: Note) {
  const user = await env.DB.prepare('SELECT email, is_demo FROM users WHERE id = ?').bind(userId).first<{ email: string; is_demo: number }>();
  if (!user) return;
  const id = newId();
  const sendEmail = n.email && env.BREVO_API_KEY && !user.is_demo;
  // Save the in-app note first so it shows even while the email is sending.
  await env.DB.prepare('INSERT INTO notifications (id, user_id, type, title, body, link, email_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, userId, n.type, n.title, n.body, n.link ?? null, n.email ? (sendEmail ? 'pending' : 'skipped') : 'none', Date.now()).run();
  if (!sendEmail) return;
  const html = layout(n.title, `<p>${esc(n.body)}</p>`, n.link ? { label: 'Open CollegeConnect', url: env.APP_URL + n.link } : undefined);
  const ok = await sendMail(env, { to: user.email, subject: n.title, html }).catch(() => false);
  await env.DB.prepare('UPDATE notifications SET email_status = ? WHERE id = ?').bind(ok ? 'sent' : 'failed', id).run();
}
