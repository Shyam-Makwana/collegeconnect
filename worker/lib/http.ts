import type { Context } from 'hono';
import type { ZodType } from 'zod';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

export const notFound = (what = 'That') => new ApiError(404, 'NOT_FOUND', `${what} was not found.`);
export const forbidden = () => new ApiError(403, 'FORBIDDEN', 'You cannot change this.');
export const conflict = (msg: string) => new ApiError(409, 'CONFLICT', msg);

export async function body<T>(c: Context, schema: ZodType<T>): Promise<T> {
  const raw = await c.req.json().catch(() => ({}));
  const r = schema.safeParse(raw);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[i.path.join('.') || '_'] ??= i.message;
  throw new ApiError(422, 'VALIDATION', 'Please check the highlighted fields.', fields);
}

export const now = () => Date.now();
