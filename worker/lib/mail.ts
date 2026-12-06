import type { Env } from '../env';

export type Mail = { to: string; subject: string; html: string };

// Reserved test domains never receive mail, and bounces hurt sender reputation.
const UNDELIVERABLE = /@(example\.(com|org|net)|[^@]+\.(test|demo|invalid))$/i;

export async function sendMail(env: Env, m: Mail) {
  if (!env.BREVO_API_KEY || UNDELIVERABLE.test(m.to)) return false;
  const [, name, address] = env.MAIL_FROM.match(/^(.*?)\s*<(.+)>$/) ?? [, 'CollegeConnect', env.MAIL_FROM];
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name, email: address }, replyTo: { email: env.MAIL_REPLY_TO }, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html }),
  });
  return res.ok;
}

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function layout(title: string, body: string, cta?: { label: string; url: string }) {
  return `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;color:#161B2E">
<p style="font-weight:700;color:#8C1C2C;margin:0 0 16px">CollegeConnect</p>
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
<div style="font-size:15px;line-height:1.6">${body}</div>
${cta ? `<p style="margin:24px 0"><a href="${cta.url}" style="background:#8C1C2C;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p>` : ''}
<p style="font-size:12px;color:#5A6178;margin-top:32px">CollegeConnect is a demo alumni network for Alder Bay College, a college that does not exist.</p></div>`;
}

export const codeMail = (code: string, why: string) =>
  layout('Your CollegeConnect code', `<p>Use this code to ${esc(why)}:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It works for 10 minutes. If you did not ask for it, you can ignore this email.</p>`);
