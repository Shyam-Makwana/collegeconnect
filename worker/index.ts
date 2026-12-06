import { Hono } from 'hono';
import type { App, Env } from './env';
import { loadUser } from './lib/auth';
import { ApiError } from './lib/http';
import { auth } from './routes/auth';
import { me } from './routes/me';
import { people } from './routes/people';
import { events } from './routes/events';
import { jobs } from './routes/jobs';
import { mentorship } from './routes/mentorship';
import { messages } from './routes/messages';
import { admin } from './routes/admin';
import { pub } from './routes/public';
import { runCron, tick } from './cron';

const app = new Hono<App>().basePath('/api');

app.use('*', async (c, next) => {
  // Writes must come from our own pages via fetch.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    if (c.req.header('x-requested-with') !== 'fetch' || (origin && origin !== new URL(c.req.url).origin)) {
      return c.json({ error: { code: 'FORBIDDEN', message: 'Request blocked.' } }, 403);
    }
  }
  c.set('user', await loadUser(c));
  await next();
  if (!c.res.headers.has('cache-control')) c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.executionCtx.waitUntil(tick(c.env).catch((e) => console.error('tick', e)));
});

app.route('/auth', auth);
app.route('/me', me);
app.route('/people', people);
app.route('/events', events);
app.route('/jobs', jobs);
app.route('/mentorship', mentorship);
app.route('/messages', messages);
app.route('/admin', admin);
app.route('/', pub);

app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404));
app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message, fields: err.fields } }, err.status as 400);
  console.error(err);
  return c.json({ error: { code: 'SERVER', message: 'Something went wrong on our side. Please try again.' } }, 500);
});

export default {
  fetch: app.fetch,
  scheduled: (event: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(runCron(env, event.scheduledTime)),
} satisfies ExportedHandler<Env>;
