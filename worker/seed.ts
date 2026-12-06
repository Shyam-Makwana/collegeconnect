import type { Env } from './env';
import { hashPassword, newId, randomToken } from './lib/crypto';
import { ALUMNI, CLASS_LIST, DEMO, EVENTS, JOBS, PENDING, STUDENTS, type SeedPerson } from './seed-data';

export const DEMO_EMAILS = { student: DEMO.student.email, alumnus: DEMO.alumnus.email, admin: DEMO.admin.email } as const;
const DAY = 86400_000, H = 3600_000;

export async function ensureDemo(env: Env) {
  const row = await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(DEMO.student.id).first();
  if (!row) await seedDemo(env);
}

const emailOf = (p: { id: string; first: string; last: string }) =>
  p.id.startsWith('demo-') ? (DEMO as Record<string, { email: string }>)[p.id.slice(5)].email : `${p.first}.${p.last}`.toLowerCase().replace(/[^a-z.]/g, '') + '@collegeconnect.test';

// Puts the demo world back to the same story: people, careers, events, jobs, mentoring and messages.
export async function seedDemo(env: Env) {
  const db = env.DB;
  const t = Date.now();
  const midnight = Math.floor(t / DAY) * DAY;
  const hash = await hashPassword(randomToken());
  const people: SeedPerson[] = [...ALUMNI, ...CLASS_LIST, ...PENDING, ...STUDENTS];
  const ids = [...people.map((x) => x.id), DEMO.admin.id];
  const s: D1PreparedStatement[] = [];
  const q = (sql: string, ...args: unknown[]) => s.push(db.prepare(sql).bind(...args));
  const demoIds = 'SELECT id FROM users WHERE is_demo = 1';

  // Anything the demo world made goes, including records the demo admin added.
  q('DELETE FROM users WHERE is_demo = 1 AND id NOT IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
  q(`DELETE FROM messages WHERE from_id IN (${demoIds}) OR to_id IN (${demoIds})`);
  q(`DELETE FROM mentorships WHERE student_id IN (${demoIds}) OR mentor_id IN (${demoIds})`);
  q(`DELETE FROM jobs WHERE poster_id IN (${demoIds})`);
  q('DELETE FROM events WHERE is_demo = 1');
  for (const tbl of ['rsvps', 'notifications', 'sessions', 'codes', 'password_resets', 'careers']) q(`DELETE FROM ${tbl} WHERE user_id IN (${demoIds})`);
  q(`DELETE FROM audit WHERE actor_id IN (${demoIds})`);
  // Frees every demo email first, so renamed seed people never collide with each other.
  q("UPDATE users SET email = id || '@reset.invalid' WHERE is_demo = 1");

  const upsertUser = (id: string, email: string, role: string, first: string, last: string, status: string, note: string | null, created: number) =>
    q(`INSERT INTO users (id, email, password_hash, role, first_name, last_name, status, review_note, email_verified, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET email = excluded.email, role = excluded.role, first_name = excluded.first_name, last_name = excluded.last_name, status = excluded.status,
         review_note = excluded.review_note, failed_logins = 0, locked_until = NULL, is_demo = 1, created_at = excluded.created_at, updated_at = excluded.updated_at`,
      id, email, hash, role, first, last, status, note, created, created);

  upsertUser(DEMO.admin.id, DEMO.admin.email, 'admin', DEMO.admin.first, DEMO.admin.last, 'active', null, t - 900 * DAY);
  people.forEach((x, i) => {
    const created = x.status === 'active' ? t - (5 + ((i * 37) % 700)) * DAY : t - (1 + (i % 3)) * DAY - i * H;
    upsertUser(x.id, emailOf(x), x.role, x.first, x.last, x.status, x.note ?? null, created);
    const now = x.jobs.find((j) => j[4] === null);
    q(`INSERT INTO profiles (user_id, grad_year, degree, major, headline, bio, company, job_title, city, skills, linkedin, open_to_mentor, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET grad_year = excluded.grad_year, degree = excluded.degree, major = excluded.major, headline = excluded.headline, bio = excluded.bio,
         company = excluded.company, job_title = excluded.job_title, city = excluded.city, skills = excluded.skills, linkedin = NULL, open_to_mentor = excluded.open_to_mentor, updated_at = excluded.updated_at`,
      x.id, x.year, x.degree, x.major, x.headline, x.bio, now?.[0] ?? null, now?.[1] ?? null, x.city, x.skills, x.mentor ? 1 : 0, created);
    x.jobs.forEach(([company, title, city, start, end, summary], j) =>
      q('INSERT INTO careers (id, user_id, company, title, city, start_year, end_year, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        `${x.id}-c${j}`, x.id, company, title, city, start, end, summary, created));
  });

  for (const e of EVENTS) {
    const start = midnight + e.days * DAY + e.hour * H;
    q(`INSERT INTO events (id, title, kind, description, starts_at, ends_at, location, capacity, status, is_demo, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      e.id, e.title, e.kind, e.description, start, start + e.hours * H, e.location, e.capacity, e.cancelled ? 'cancelled' : 'live', DEMO.admin.id, t - 60 * DAY, t - 60 * DAY);
    e.going.forEach((u, i) => q('INSERT INTO rsvps (event_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', e.id, u, i < e.capacity ? 'going' : 'waitlist', t - (20 - i) * DAY));
  }
  // Nia is going to the career fair and the ML talk; the Seattle night is full, so a student waits.
  q("INSERT INTO rsvps (event_id, user_id, status, created_at) VALUES ('ev-career-fair', 'demo-student', 'going', ?)", t - 3 * DAY);
  q("INSERT INTO rsvps (event_id, user_id, status, created_at) VALUES ('ev-ml-talk', 'demo-student', 'going', ?)", t - 2 * DAY);
  q("INSERT INTO rsvps (event_id, user_id, status, created_at) VALUES ('ev-seattle-night', 'st-leo', 'waitlist', ?)", t - DAY);

  for (const j of JOBS) {
    q(`INSERT INTO jobs (id, poster_id, title, company, city, remote, kind, description, apply_url, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      j.id, j.poster, j.title, j.company, j.city, j.remote ? 1 : 0, j.kind, j.description, j.url, j.status ?? 'open', t - j.days * DAY, t - j.days * DAY);
  }

  const mentor = (id: string, student: string, mentorId: string, topic: string, message: string, status: string, reply: string | null, ago: number) =>
    q('INSERT INTO mentorships (id, student_id, mentor_id, topic, message, status, reply, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, student, mentorId, topic, message, status, reply, t - ago, t - ago + (status === 'pending' ? 0 : DAY));
  mentor('m-nia-priya', 'demo-student', 'al-priya', 'Software internship interviews', 'Hi Priya, I am a senior in CS and have my first internship interviews next month. Could you help me practice and look at my resume?', 'accepted',
    'Happy to, Nia. Send me your resume and let us find 30 minutes next week.', 18 * DAY);
  mentor('m-nia-marcus', 'demo-student', 'demo-alumnus', 'Robotics careers', 'Hi Marcus, I am in the robotics club like you were. I am curious how software people fit into a hardware company like Tidewater. Could we talk sometime?', 'pending', null, 2 * DAY);
  mentor('m-leo-marcus', 'st-leo', 'demo-alumnus', 'Mechanical engineering internships', 'Hello Marcus, I captain the robotics club now. I would love advice on getting a mechanical internship next summer, and on whether to do a masters.', 'pending', null, 5 * H);
  mentor('m-kai-marcus', 'st-kai', 'demo-alumnus', 'Moving to Seattle', 'Hi! I am graduating this spring and moving to Seattle. Any tips on meeting people in the industry there?', 'accepted', 'Of course. Come to the Seattle alumni night and I will introduce you around.', 40 * DAY);
  mentor('m-amara-sofia', 'st-amara', 'al-sofia', 'Research in biotech', 'Hi Sofia, I am a sophomore in biology. How did you get your first lab job?', 'accepted', 'Start by asking professors here. I will send you a list.', 30 * DAY);
  mentor('m-nia-ben', 'demo-student', 'al-ben', 'Security careers', 'Hi Ben, is security a good first job or should I start in general software?', 'declined', 'Sorry Nia, I am traveling a lot this term. Try Priya, she is great with new grads.', 45 * DAY);

  const msg = (from: string, to: string, body: string, ago: number, read: boolean) =>
    q('INSERT INTO messages (id, from_id, to_id, body, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?)', newId(), from, to, body, read ? t - ago + 60_000 : null, t - ago);
  msg('demo-student', 'al-priya', 'Thanks so much for agreeing to help! Here is my resume link. Does Tuesday at 4 work?', 17 * DAY, true);
  msg('al-priya', 'demo-student', 'Tuesday at 4 works. A few quick notes: lead with your projects, and cut the high school section.', 16 * DAY, true);
  msg('demo-student', 'al-priya', 'Done. I moved the hospital scheduling app to the top.', 3 * DAY, true);
  msg('al-priya', 'demo-student', 'Much better. Also, we just posted a new grad data engineer role. Worth a look for next year.', 20 * H, false);
  msg('al-ethan', 'demo-alumnus', 'Hey Marcus, are you going to the Seattle alumni night? I can bring a few folks from Lumen.', 8 * H, false);
  msg('demo-alumnus', 'al-ethan', 'Yes, I will be there. Bring them along.', 30 * DAY, true);
  msg('al-george', 'demo-admin', 'Helen, can we get a bigger tent for the alumni area at homecoming this year?', 26 * H, false);
  msg('st-kai', 'demo-alumnus', 'Thanks for the intro to the Tidewater recruiters!', 6 * DAY, true);

  const note = (user: string, type: string, title: string, body: string, link: string | null, ago: number, read = false) =>
    q('INSERT INTO notifications (id, user_id, type, title, body, link, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', newId(), user, type, title, body, link, read ? t - ago : null, t - ago);
  note('demo-student', 'message', 'New message from Priya Raman', 'Much better. Also, we just posted a new grad data engineer role...', '/messages/al-priya', 20 * H);
  note('demo-student', 'event', 'Winter career fair is in 5 days', 'Bring a printed resume. 25 companies are coming.', '/events/ev-career-fair', 4 * H);
  note('demo-student', 'mentor', 'Priya Raman accepted your request', 'Happy to, Nia. Send me your resume and let us find 30 minutes next week.', '/mentorship', 17 * DAY, true);
  note('demo-student', 'mentor', 'Ben Nakamura could not take your request', 'Sorry Nia, I am traveling a lot this term.', '/mentorship', 44 * DAY, true);
  note('demo-alumnus', 'mentor', 'Leo Martinez asked you for mentoring', 'Mechanical engineering internships', '/mentorship', 5 * H);
  note('demo-alumnus', 'mentor', 'Nia Okafor asked you for mentoring', 'Robotics careers', '/mentorship', 2 * DAY);
  note('demo-alumnus', 'message', 'New message from Ethan Cho', 'Hey Marcus, are you going to the Seattle alumni night?', '/messages/al-ethan', 8 * H);
  note('demo-alumnus', 'job', 'Your intern posting has 12 views', 'Mechanical engineering intern, summer at Tidewater Robotics.', '/jobs/job-tw-intern', 2 * DAY, true);
  note('demo-admin', 'review', '3 alumni sign ups are waiting', 'Ava Thompson, Ryan Patel and Zoe Martin asked to join.', '/admin/review', 3 * H);
  note('demo-admin', 'message', 'New message from George Abbott', 'Helen, can we get a bigger tent for the alumni area at homecoming this year?', '/messages/al-george', 26 * H);

  const audit = (actor: string, action: string, target: string, ago: number) => q('INSERT INTO audit (id, actor_id, action, target, created_at) VALUES (?, ?, ?, ?, ?)', newId(), actor, action, target, t - ago);
  audit('demo-admin', 'alumnus_approved', 'al-jordan', 160 * DAY);
  audit('demo-admin', 'event_created', 'ev-homecoming', 60 * DAY);
  audit('demo-admin', 'alumnus_rejected', 'al-new-luke', 2 * DAY);
  audit('demo-alumnus', 'job_posted', 'job-tw-intern', 3 * DAY);
  audit('al-new-ava', 'signup', 'al-new-ava', DAY);

  for (let i = 0; i < s.length; i += 80) await db.batch(s.slice(i, i + 80));
}
