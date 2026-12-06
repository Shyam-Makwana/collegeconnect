// End to end API checks for every role. Usage: node scripts/flows.mjs http://localhost:5189
// Resets the local demo world first, so run it against local dev only.
import { execSync } from 'node:child_process';

const BASE = process.argv[2] ?? 'http://localhost:5189';
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error('Run this against local dev only.'); process.exit(1); }
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ok  ', name); } else { fail++; console.log('  FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function client() {
  const jar = {};
  const call = async (path, body, method) => {
    const headers = { 'x-requested-with': 'fetch', origin: BASE, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(BASE + '/api' + path, { method: method ?? (body !== undefined ? 'POST' : 'GET'), headers, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); }
    const type = res.headers.get('content-type') ?? '';
    const data = res.status === 204 ? null : type.includes('json') ? await res.json().catch(() => null) : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  return call;
}
const demo = async (role) => { const c = client(); const r = await c('/auth/demo', { role }); if (r.status !== 200) throw new Error(`demo ${role} ${r.status} ${JSON.stringify(r.data)}`); return c; };

// Removing one seeded person makes the next demo sign in rebuild the whole demo world.
execSync(`npx wrangler d1 execute collegeconnect --local --command "DELETE FROM users WHERE id = 'demo-student'; DELETE FROM rate_limits"`, { stdio: 'ignore' });

console.log('Security');
{
  const c = client();
  ok((await c('/people')).status === 401, 'directory needs sign in');
  const r = await fetch(BASE + '/api/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"role":"student"}' });
  ok(r.status === 403, 'write without x-requested-with is blocked');
  const r2 = await fetch(BASE + '/api/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch', origin: 'https://evil.example' }, body: '{"role":"student"}' });
  ok(r2.status === 403, 'cross origin write is blocked');
}

const nia = await demo('student');
const marcus = await demo('alumnus');
const helen = await demo('admin');
{
  const s = await client()('/stats');
  ok(s.status === 200 && s.data.totals.alumni > 100 && s.data.years.length > 20, 'public class wall has every class', s.data?.totals);
}

console.log('Roles are enforced');
ok((await nia('/admin/overview')).status === 403, 'student cannot open admin');
ok((await marcus('/admin/people')).status === 403, 'alumnus cannot open admin');
ok((await nia('/jobs', { title: 'x' })).status === 403, 'student cannot post a job');
ok((await nia('/events', { title: 'x' })).status === 403, 'student cannot create an event');

console.log('Student sign up and sign in');
const stEmail = `s${Date.now()}@example.com`;
const real = client();
{
  const bad = await real('/auth/signup', { role: 'student', email: 'nope', password: 'short', first_name: '', last_name: 'X', grad_year: 1990, degree: 'B.S.', major: 'CS' });
  ok(bad.status === 422 && bad.data.error.fields.email && bad.data.error.fields.password && bad.data.error.fields.first_name, 'bad sign up shows field errors', bad.data?.error?.fields);
  const y = new Date().getFullYear();
  const s = await real('/auth/signup', { role: 'student', email: stEmail, password: 'correct horse battery', first_name: 'Test', last_name: 'Student', grad_year: y + 2, degree: 'B.S.', major: 'Computer Science' });
  ok(s.status === 201 && s.data.demo_code, 'sign up sends a code', s.data);
  ok((await real('/auth/verify', { challenge: s.data.challenge, code: s.data.demo_code === '000000' ? '111111' : '000000' })).status === 422, 'wrong code rejected');
  const v = await real('/auth/verify', { challenge: s.data.challenge, code: s.data.demo_code });
  ok(v.status === 200 && v.data.status === 'active' && v.data.role === 'student', 'right code signs the student in, active right away', v.data);
  ok((await real('/auth/verify', { challenge: s.data.challenge, code: s.data.demo_code })).status === 410, 'code cannot be reused');
  const d = await real('/people?q=Marcus');
  ok(d.status === 200 && d.data.items.some((p) => p.id === 'demo-alumnus'), 'real student can search the directory');
  const again = client();
  const l = await again('/auth/login', { email: stEmail, password: 'correct horse battery' });
  ok(l.status === 200 && l.data.email === stEmail, 'password sign in works');
  const out = await again('/auth/logout', {});
  ok(out.status === 204 && (await again('/people')).status === 401, 'sign out ends the session');
  const locker = client();
  for (let i = 0; i < 5; i++) await locker('/auth/login', { email: stEmail, password: 'wrong password here' });
  ok((await locker('/auth/login', { email: stEmail, password: 'correct horse battery' })).status === 423, 'locked after 5 wrong passwords');
  ok((await client()('/auth/forgot', { email: stEmail })).status === 204, 'forgot password answers the same way');
}

console.log('Alumni sign up waits for review');
const alEmail = `a${Date.now()}@example.com`;
const realAl = client();
let realAlId;
{
  const y = new Date().getFullYear();
  const future = await realAl('/auth/signup', { role: 'alumnus', email: alEmail, password: 'correct horse battery', first_name: 'Real', last_name: 'Grad', grad_year: y + 1, degree: 'B.A.', major: 'English' });
  ok(future.status === 422 && future.data.error.fields.grad_year, 'alumni cannot pick a future class year');
  const s = await realAl('/auth/signup', { role: 'alumnus', email: alEmail, password: 'correct horse battery', first_name: 'Real', last_name: 'Grad', grad_year: 2012, degree: 'B.A.', major: 'English', company: 'Harrow Books', job_title: 'Editor' });
  const v = await realAl('/auth/verify', { challenge: s.data.challenge, code: s.data.demo_code });
  realAlId = v.data.id;
  ok(v.status === 200 && v.data.status === 'pending', 'new alumnus is pending', v.data);
  ok((await realAl('/people')).status === 403, 'pending alumnus cannot see the directory');
  ok((await realAl('/me/home')).data.pending === true, 'home says the review is pending');
  const prof = await realAl('/me/profile');
  ok(prof.data.careers.length === 1 && prof.data.profile.company === 'Harrow Books', 'sign up role became the first career entry', prof.data);
  const add = await realAl('/me/careers', { company: 'Paper Lantern Films', title: 'Writer', start_year: 2015, end_year: 2012 });
  ok(add.status === 422 && add.data.error.fields.end_year, 'end year before start year is rejected');
  ok((await realAl('/me/careers', { company: 'Paper Lantern Films', title: 'Writer', start_year: 2013, end_year: 2016 })).status === 201, 'pending alumnus can add career history');
  const pu = await realAl('/me/profile', { first_name: 'Real', last_name: 'Grad', grad_year: 2012, degree: 'B.A.', major: 'English', headline: 'Editor', city: 'Austin, TX', skills: 'Editing, Writing, Editing', open_to_mentor: true }, 'PUT');
  ok(pu.status === 200, 'pending alumnus can edit the profile');
  const h = await helen('/admin/review');
  ok(!h.data.some((p) => p.id === realAlId), 'demo admin never sees real sign ups');
  ok((await helen(`/admin/people/${realAlId}`)).status === 404, 'demo admin cannot open a real record');
}

console.log('Directory search and filters');
{
  const all = await nia('/people');
  ok(all.data.total > 100 && all.data.items.length === 24, 'directory pages 24 at a time', all.data.total);
  ok(!all.data.items.some((p) => p.role !== 'alumnus'), 'students only see alumni');
  const st = await nia('/people?role=student');
  ok(st.data.items.every((p) => p.role === 'alumnus'), 'students cannot list students');
  const yr = await nia('/people?year_from=2014&year_to=2014');
  ok(yr.data.items.length > 0 && yr.data.items.every((p) => p.grad_year === 2014), 'class year filter');
  const past = await nia('/people?company=Kestrel');
  ok(past.data.items.some((p) => p.id === 'demo-alumnus'), 'company filter finds past employers too');
  const sk = await nia('/people?skill=Robotics');
  ok(sk.data.items.some((p) => p.id === 'demo-alumnus') && sk.data.items.every((p) => p.skills.includes('Robotics')), 'skill filter');
  const city = await nia('/people?city=Seattle&degree=B.Eng.');
  ok(city.data.items.length > 0 && city.data.items.every((p) => p.city.includes('Seattle') && p.degree === 'B.Eng.'), 'city and degree filters together');
  const m = await nia('/people?mentor=1');
  ok(m.data.items.every((p) => p.open_to_mentor === 1), 'open to mentoring filter');
  const q = await nia('/people?q=' + encodeURIComponent("100%_x"));
  ok(q.status === 200 && q.data.total === 0, 'wildcards in search are treated as text');
  const f = await nia('/people/facets');
  ok(f.data.majors.length > 5 && f.data.skills.length > 5 && f.data.years.min <= 1999, 'filter choices load');
  const p = await nia('/people/demo-alumnus');
  ok(p.data.careers.length === 3 && p.data.careers[0].end_year === null, 'profile shows full career path, current first');
  ok((await nia('/people/st-leo')).status === 404, 'students cannot open other students');
  ok((await marcus('/people/st-leo')).status === 200, 'alumni can open student profiles');
  ok((await nia('/people/al-new-ava')).status === 404, 'pending alumni are hidden');
  ok(p.data.email === undefined, 'emails are never shown to members');
}

console.log('Mentoring');
{
  ok((await nia('/mentorship', { mentor_id: 'al-priya', topic: 'Again', message: 'This is a second request to Priya for help.' })).status === 409, 'cannot ask an existing mentor again');
  ok((await nia('/mentorship', { mentor_id: 'al-ethan', topic: 'Frontend', message: 'Could you help me learn about frontend jobs?' })).status === 409, 'cannot ask someone not mentoring');
  ok((await nia('/mentorship', { mentor_id: 'al-sofia', topic: 'Hi', message: 'short' })).status === 422, 'request needs a real message');
  const a = await nia('/mentorship', { mentor_id: 'al-sofia', topic: 'Biotech software', message: 'Hi Sofia, how do software people work in biotech labs?' });
  const b = await nia('/mentorship', { mentor_id: 'al-ben', topic: 'Security again', message: 'Hi Ben, maybe you have more time this term to chat?' });
  ok(a.status === 201 && b.status === 201, 'student sends new requests');
  const c = await nia('/mentorship', { mentor_id: 'al-james', topic: 'Startups', message: 'Hi James, I would love advice on joining a startup.' });
  ok(c.status === 409, 'no more than 3 requests waiting', c.data);
  ok((await nia(`/mentorship/${a.data.id}/close`, {})).status === 204, 'student takes back a request');
  const list = await marcus('/mentorship');
  const fromNia = list.data.find((m) => m.other_id === 'demo-student' && m.status === 'pending');
  const fromLeo = list.data.find((m) => m.other_id === 'st-leo' && m.status === 'pending');
  ok(fromNia && fromLeo, 'alumnus sees requests waiting');
  ok((await nia(`/mentorship/${fromNia.id}/reply`, { decision: 'accepted' })).status === 403, 'student cannot answer requests');
  ok((await marcus(`/mentorship/${fromNia.id}/reply`, { decision: 'accepted', reply: 'Yes! Let us talk Thursday.' })).status === 204, 'alumnus says yes');
  ok((await marcus(`/mentorship/${fromNia.id}/reply`, { decision: 'declined' })).status === 409, 'cannot answer twice');
  ok((await marcus(`/mentorship/${fromLeo.id}/reply`, { decision: 'declined', reply: 'Try Tomas.' })).status === 204, 'alumnus declines');
  await wait(300);
  const n = await nia('/me/notifications');
  ok(n.data.some((x) => x.title.includes('Marcus Bell accepted')), 'student is told about the yes');
  const prof = await nia('/people/demo-alumnus');
  ok(prof.data.mentorship?.status === 'accepted', 'profile shows the mentorship');
  ok((await marcus(`/mentorship/${fromNia.id}/close`, {})).status === 204, 'either side can end a mentorship');
}

console.log('Events and waitlist');
{
  const up = await nia('/events');
  ok(up.data.length >= 5 && up.data.every((e, i, a) => i === 0 || a[i - 1].starts_at <= e.starts_at), 'upcoming events in date order');
  const seattle = (await nia('/events/ev-seattle-night')).data;
  ok(seattle.going === 8 && seattle.capacity === 8 && seattle.waiting === 1, 'Seattle night is full with one waiting', seattle);
  const r = await nia('/events/ev-seattle-night/rsvp', {});
  ok(r.data.status === 'waitlist', 'full event puts you on the waitlist');
  ok((await marcus('/events/ev-seattle-night/rsvp', undefined, 'DELETE')).status === 204, 'someone going drops out');
  await wait(500);
  const after = (await nia('/events/ev-seattle-night')).data;
  ok(after.going === 8 && after.waiting === 1 && after.my_status === 'waitlist', 'first person waiting got the spot, not later ones', after);
  const past = await nia('/events?when=past');
  ok(past.data.length >= 2 && past.data.every((e) => e.ends_at < Date.now()), 'past events');
  ok((await nia('/events/ev-portfolio/rsvp', {})).status === 409, 'cannot say yes to a past event');
  ok((await nia('/events/ev-boston/rsvp', {})).status === 409, 'cannot say yes to a cancelled event');
  const mine = await nia('/events?when=mine');
  ok(mine.data.some((e) => e.id === 'ev-career-fair'), 'my events list');
  const start = Date.now() + 20 * 86400_000;
  const bad = await helen('/events', { title: 'Bad times', kind: 'talk', description: 'A talk that ends before it starts, which is wrong.', starts_at: start, ends_at: start - 1000, location: 'Hall', capacity: 10 });
  ok(bad.status === 422 && bad.data.error.fields.ends_at, 'event must end after it starts');
  const ev = await helen('/events', { title: 'Alumni book club', kind: 'online', description: 'We read one book a month written by an Alder Bay graduate.', starts_at: start, ends_at: start + 3600_000, location: 'Online', capacity: 2 });
  ok(ev.status === 201, 'admin creates an event');
  ok((await nia(`/events/${ev.data.id}/rsvp`, {})).data.status === 'going', 'student says yes');
  ok((await helen(`/events/${ev.data.id}`, { title: 'Alumni book club', kind: 'online', description: 'We read one book a month written by an Alder Bay graduate.', starts_at: start + 86400_000, ends_at: start + 86400_000 + 3600_000, location: 'Online', capacity: 3 }, 'PUT')).status === 204, 'admin edits the event');
  ok((await helen(`/events/${ev.data.id}/cancel`, {})).status === 204, 'admin cancels the event');
  await wait(400);
  const notes = (await nia('/me/notifications')).data;
  ok(notes.some((x) => x.title.startsWith('New time for')) && notes.some((x) => x.title.startsWith('Cancelled: Alumni book club')), 'attendees hear about time changes and cancellations');
}

console.log('Jobs');
let jobId;
{
  const bad = await marcus('/jobs', { title: 'Engineer', company: 'Tidewater Robotics', city: 'Seattle, WA', kind: 'full_time', description: 'Too short', apply_url: 'http://not-secure' });
  ok(bad.status === 422 && bad.data.error.fields.description && bad.data.error.fields.apply_url, 'job form checks description and link');
  const j = await marcus('/jobs', { title: 'Controls engineer', company: 'Tidewater Robotics', city: 'Seattle, WA', remote: false, kind: 'full_time', description: 'Write the motion control software for our grippers. C++ and some robotics background.', apply_url: 'https://example.com/apply' });
  ok(j.status === 201, 'alumnus posts a job');
  jobId = j.data.id;
  const list = await nia('/jobs?q=Controls');
  ok(list.data.some((x) => x.id === jobId), 'student finds it on the board');
  const remote = await nia('/jobs?remote=1');
  ok(remote.data.length > 0 && remote.data.every((x) => x.remote === 1), 'remote filter');
  const intern = await nia('/jobs?kind=internship');
  ok(intern.data.length >= 2 && intern.data.every((x) => x.kind === 'internship'), 'job type filter');
  ok((await nia(`/jobs/${jobId}`, { title: 'x' }, 'PUT')).status === 403, 'student cannot edit a job');
  ok((await (await demo('alumnus'))(`/jobs/job-cedar-de`, { title: 'Hacked', company: 'x', city: 'x', kind: 'full_time', description: 'x'.repeat(50) }, 'PUT')).status === 403, 'alumnus cannot edit someone else\'s job');
  ok((await marcus(`/jobs/${jobId}/status`, { status: 'closed' })).status === 204, 'poster closes the job');
  ok(!(await nia('/jobs')).data.some((x) => x.id === jobId), 'closed jobs leave the board');
  ok((await marcus('/jobs?mine=1')).data.some((x) => x.id === jobId && x.status === 'closed'), 'poster still sees it under my posts');
  ok((await helen('/jobs/job-brightline/status', { status: 'removed' })).status === 204, 'admin removes a posting');
  ok((await nia('/jobs/job-brightline')).status === 404, 'removed posting is gone for members');
}

console.log('Messages');
{
  const before = (await marcus('/me/counts')).data.messages;
  ok(before >= 1, 'alumnus has unread messages', before);
  const inbox = await marcus('/messages');
  ok(inbox.data[0].id === 'al-ethan' && inbox.data[0].unread === 1, 'newest thread first with unread count', inbox.data[0]);
  const t = await marcus('/messages/al-ethan');
  ok(t.data.messages.length === 2 && t.data.person.first_name === 'Ethan', 'thread loads in order');
  ok((await marcus('/me/counts')).data.messages === before - 1, 'opening a thread marks it read');
  const s = await nia('/messages/demo-alumnus', { body: 'Thanks for saying yes! Thursday works.' });
  ok(s.status === 201, 'student messages an alumnus');
  ok((await nia('/messages/st-leo', { body: 'hi' })).status === 403, 'students cannot message students');
  ok((await nia('/messages/demo-alumnus', { body: '   ' })).status === 422, 'empty message rejected');
  ok((await nia('/messages/demo-admin', { body: 'Question about the career fair.' })).status === 201, 'student can write to the alumni office');
  ok((await nia(`/messages/${realAlId}`, { body: 'hi' })).status === 404, 'demo users cannot reach real members');
}

console.log('Admin review, records and export');
{
  const ov = await helen('/admin/overview');
  ok(ov.data.pending === 3 && ov.data.alumni > 100 && ov.data.signups.length === 12, 'overview numbers', { pending: ov.data.pending, alumni: ov.data.alumni });
  const q = await helen('/admin/review');
  ok(q.data.length === 3 && q.data.every((p) => p.status === 'pending'), 'three sign ups waiting');
  ok((await helen('/admin/review/al-new-ryan', { decision: 'reject' })).status === 422, 'turning someone down needs a note');
  ok((await helen('/admin/review/al-new-ava', { decision: 'approve' })).status === 204, 'admin approves a graduate');
  ok((await helen('/admin/review/al-new-ava', { decision: 'approve' })).status === 409, 'cannot review twice');
  ok((await helen('/admin/review/al-new-ryan', { decision: 'reject', note: 'Please check your class year.' })).status === 204, 'admin turns one down with a note');
  ok((await nia('/people/al-new-ava')).status === 200, 'approved graduate shows in the directory');
  const rej = await helen('/admin/review?status=rejected');
  ok(rej.data.some((p) => p.id === 'al-new-ryan' && p.review_note), 'rejected list keeps the note');

  const add = await helen('/admin/people', { first_name: '=HYPERLINK("x")', last_name: 'Formula', email: 'formula@collegeconnect.test', grad_year: 2001, degree: 'B.A.', major: 'English', company: 'Harrow Books', job_title: 'Editor', city: 'Boston, MA', skills: 'Editing' });
  ok(add.status === 201, 'admin adds a record by hand');
  ok((await helen('/admin/people', { first_name: 'Dup', last_name: 'X', email: 'formula@collegeconnect.test', grad_year: 2001, degree: 'B.A.', major: 'English' })).status === 409, 'email must be unique');
  const rec = await helen(`/admin/people/${add.data.id}`);
  ok(rec.data.company === 'Harrow Books' && rec.data.careers.length === 1, 'record has the current role');
  ok((await helen(`/admin/people/${add.data.id}`, { first_name: '=HYPERLINK("x")', last_name: 'Formula', email: 'formula2@collegeconnect.test', grad_year: 2002, degree: 'B.A.', major: 'English', city: 'Boston, MA', skills: 'Editing, Publishing' }, 'PUT')).status === 204, 'admin edits a record');
  const csv = await helen('/admin/export.csv?role=alumnus&status=active');
  const lines = csv.data.trim().split(/\r\n/);
  ok(csv.status === 200 && csv.headers.get('content-type').startsWith('text/csv') && /attachment/.test(csv.headers.get('content-disposition')), 'CSV download headers');
  ok(lines[0].includes('First name,Last name,Email') && lines.length > 100, 'CSV has a header and every alumnus', lines.length);
  ok(lines.some((l) => l.startsWith(`"'=HYPERLINK(""x"")"`)), 'CSV defuses spreadsheet formulas');
  const filtered = await helen('/admin/export.csv?role=alumnus&status=active&year_from=2014&year_to=2014');
  ok(filtered.data.trim().split(/\r\n/).length - 1 === (await nia('/people?year_from=2014&year_to=2014')).data.total, 'CSV follows the directory filters');
  ok((await nia('/admin/export.csv')).status === 403, 'only admins can export');
  ok((await helen(`/admin/people/demo-alumnus/status`, { status: 'suspended' })).status === 204, 'admin suspends a member');
  ok((await marcus('/me/home')).status === 401, 'suspended member is signed out');
  ok((await helen(`/admin/people/demo-alumnus/status`, { status: 'active' })).status === 204, 'admin reactivates');
  ok((await helen('/admin/people/demo-admin', undefined, 'DELETE')).status === 403, 'cannot delete an admin');
  ok((await helen(`/admin/people/${add.data.id}`, undefined, 'DELETE')).status === 204, 'admin deletes a record');
  const people = await helen('/admin/people?status=pending');
  ok(people.data.items.every((p) => p.status === 'pending'), 'records filter by status');
  const audit = await helen('/admin/audit');
  ok(audit.data.some((a) => a.action === 'export_csv') && audit.data.some((a) => a.action === 'alumnus_approved'), 'activity log records admin actions');
}

console.log('Student home');
{
  const h = await nia('/me/home');
  ok(h.status === 200 && Array.isArray(h.data.suggested) && h.data.events.length >= 1 && h.data.jobs.length >= 1, 'student home loads');
  const mh = await (await demo('alumnus'))('/me/home');
  ok(mh.status === 200 && Array.isArray(mh.data.classmates) && mh.data.classmates.length > 0, 'alumnus home loads with classmates');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
