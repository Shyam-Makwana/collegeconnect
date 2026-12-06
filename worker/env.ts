import type { Context } from 'hono';
import type { Me } from '../shared/schema';

export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL: string;
  MAIL_FROM: string;
  MAIL_REPLY_TO: string;
  BREVO_API_KEY?: string;
  DEV_SHOW_CODES?: string;
};

export type SessionUser = Me & { session_id: string };
export type App = { Bindings: Env; Variables: { user: SessionUser | null } };
export type Ctx = Context<App>;
