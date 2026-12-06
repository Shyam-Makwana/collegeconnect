import type { SessionUser } from '../env';
import { world } from './world';

export type PeopleFilter = { q?: string; role?: string; year_from?: string; year_to?: string; degree?: string; major?: string; company?: string; city?: string; skill?: string; mentor?: string; status?: string };

const like = (s: string) => `%${s.replace(/[%_\\]/g, (m) => '\\' + m)}%`;

// Builds the WHERE clause shared by the directory, the admin list and the CSV export.
export function peopleWhere(f: PeopleFilter, viewer: SessionUser, opts: { anyStatus?: boolean } = {}) {
  const where: string[] = [world(viewer)];
  const args: unknown[] = [];
  const add = (sql: string, ...a: unknown[]) => { where.push(sql); args.push(...a); };
  const role = ['alumnus', 'student', 'admin'].includes(f.role ?? '') ? f.role! : opts.anyStatus ? '' : 'alumnus';
  if (role) add('u.role = ?', role);
  if (opts.anyStatus) { if (['pending', 'active', 'rejected', 'suspended'].includes(f.status ?? '')) add('u.status = ?', f.status); }
  else add("u.status = 'active'");
  const q = f.q?.trim().slice(0, 80);
  if (q) {
    for (const word of q.split(/\s+/).slice(0, 4)) {
      add(`(u.first_name LIKE ?1 ESCAPE '\\' OR u.last_name LIKE ?1 ESCAPE '\\' OR p.company LIKE ?1 ESCAPE '\\' OR p.job_title LIKE ?1 ESCAPE '\\' OR p.skills LIKE ?1 ESCAPE '\\' OR p.major LIKE ?1 ESCAPE '\\' OR p.headline LIKE ?1 ESCAPE '\\' ${opts.anyStatus ? "OR u.email LIKE ?1 ESCAPE '\\'" : ''})`.replace(/\?1/g, '?'),
        ...Array(opts.anyStatus ? 8 : 7).fill(like(word)));
    }
  }
  const yf = Number(f.year_from), yt = Number(f.year_to);
  if (yf) add('p.grad_year >= ?', yf);
  if (yt) add('p.grad_year <= ?', yt);
  if (f.degree) add('p.degree = ?', f.degree);
  if (f.major) add('p.major = ?', f.major);
  if (f.company?.trim()) add("(p.company LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM careers c WHERE c.user_id = u.id AND c.company LIKE ? ESCAPE '\\'))", like(f.company.trim()), like(f.company.trim()));
  if (f.city?.trim()) add("p.city LIKE ? ESCAPE '\\'", like(f.city.trim()));
  if (f.skill?.trim()) add("(', ' || p.skills || ',') LIKE ? ESCAPE '\\'", like(`, ${f.skill.trim()},`));
  if (f.mentor === '1') add('p.open_to_mentor = 1');
  return { sql: where.join(' AND '), args };
}

export const SORTS: Record<string, string> = {
  name: 'u.last_name, u.first_name',
  newest: 'p.grad_year DESC, u.last_name',
  oldest: 'p.grad_year ASC, u.last_name',
  recent: 'u.created_at DESC',
};
