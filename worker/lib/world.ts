import type { SessionUser } from '../env';
import { notFound } from './http';

// Demo visitors only ever see the demo world. Real members see everyone.
export const world = (u: Pick<SessionUser, 'is_demo'>, alias = 'u') => (u.is_demo ? `${alias}.is_demo = 1` : '1 = 1');

export type Person = { id: string; first_name: string; last_name: string; role: string; status: string; is_demo: number };

// Another active member the viewer is allowed to see.
export async function findPerson(db: D1Database, viewer: SessionUser, id: string, what = 'That person') {
  const p = await db.prepare(`SELECT u.id, u.first_name, u.last_name, u.role, u.status, u.is_demo FROM users u WHERE u.id = ? AND u.status = 'active' AND ${world(viewer)}`)
    .bind(id).first<Person>();
  if (!p) throw notFound(what);
  return p;
}
