import type { Env } from './env';
import { ensureDemo, seedDemo } from './seed';

const H = 3600_000;
const today = () => new Date().toISOString().slice(0, 10);

export async function runCron(env: Env, at: number) {
  await maintain(env, new Date(at).getUTCHours() === 10);
}

// The account has no free cron slot, so live API traffic runs this at most every 30 minutes, and the demo reset once a day after 10:00 UTC.
export async function tick(env: Env) {
  const t = Date.now();
  const claim = await env.DB.prepare("INSERT INTO meta (key, value) VALUES ('tick', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1 WHERE CAST(meta.value AS INTEGER) < ?2")
    .bind(String(t), t - H / 2).run();
  if (!claim.meta.changes) return;
  const reset = new Date(t).getUTCHours() >= 10
    && (await env.DB.prepare("INSERT INTO meta (key, value) VALUES ('reset', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1 WHERE meta.value < ?1").bind(today()).run()).meta.changes > 0;
  await maintain(env, reset);
}

async function maintain(env: Env, reset: boolean) {
  if (reset) await seedDemo(env);
  const t = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM codes WHERE expires_at < ?').bind(t - H),
    env.DB.prepare('DELETE FROM password_resets WHERE expires_at < ?').bind(t - H),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ? OR ended_at < ?').bind(t - 7 * 24 * H, t - 7 * 24 * H),
    env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(t - 24 * H),
  ]);
  await ensureDemo(env);
}
