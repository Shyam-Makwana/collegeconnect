import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EVENT_KINDS, FIRST_CLASS, type EventKind, type Role } from '../../shared/schema';
import { Icon, type IconName } from '../components/Icon';
import { dayShort, plural } from '../lib/format';
import { homeFor, useData, useSession } from '../lib/session';

type Stats = {
  years: { year: number; n: number }[];
  totals: { alumni: number; companies: number; cities: number; mentors: number };
  events: { id: string; title: string; kind: EventKind; starts_at: number; location: string }[];
};

const TRY: { role: Role; name: string; who: string; icon: IconName; text: string }[] = [
  { role: 'student', name: 'Nia Okafor', who: 'Student, class of 2027', icon: 'cap', text: 'A mentor already said yes, one request is waiting, and the career fair is in 5 days.' },
  { role: 'alumnus', name: 'Marcus Bell', who: 'Alumnus, class of 2014', icon: 'briefcase', text: 'Two students want mentoring, his intern posting is live, and a classmate sent a message.' },
  { role: 'admin', name: 'Helen Park', who: 'Alumni office', icon: 'shield', text: 'Three new alumni sign ups to check, events to run, and the whole directory to export.' },
];

export default function Landing() {
  const { user, demo, toast } = useSession();
  const nav = useNavigate();
  const [busy, setBusy] = useState<Role | null>(null);
  const { data } = useData<Stats>('/stats');
  const tryAs = async (role: Role) => {
    setBusy(role);
    try { const u = await demo(role); toast(`Signed in as ${u.first_name}`); nav(homeFor(u)); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(null); }
  };

  const thisYear = new Date().getFullYear();
  const counts = new Map(data?.years.map((y) => [y.year, y.n]) ?? []);
  const wall = Array.from({ length: thisYear - FIRST_CLASS + 1 }, (_, i) => FIRST_CLASS + i);
  const max = Math.max(1, ...counts.values());

  return (
    <div className="landing">
      <section className="hero">
        <div className="wrap hero-in">
          <div className="hero-copy">
            <h1>Find the people who walked the same quad.</h1>
            <p className="lede">CollegeConnect is the alumni network for Alder Bay College. Look up classmates, see where they work now, come to reunions, find jobs posted by graduates, and ask an alumnus to mentor you.</p>
            <div className="row">
              {user ? <Link to={homeFor(user)} className="btn btn-primary">Go to your home</Link> : <a href="#try" className="btn btn-primary">Try it without signing up</a>}
              {!user && <Link to="/signup" className="btn btn-ghost">Join the network</Link>}
            </div>
          </div>
          <figure className="wall" aria-labelledby="wall-cap">
            <figcaption id="wall-cap"><strong>Every class since {FIRST_CLASS}</strong><span className="muted">{data ? `${plural(data.totals.alumni, 'graduate')} in the directory` : 'Loading the classes'}</span></figcaption>
            <ol className="wall-grid">
              {wall.map((y) => {
                const n = counts.get(y) ?? 0;
                const heat = n ? Math.ceil((n / max) * 3) : 0;
                const label = `Class of ${y}: ${n ? plural(n, 'graduate') : y > thisYear - 1 ? 'still on campus' : 'no one yet'}`;
                return (
                  <li key={y} className={`wall-y h${heat}`}>
                    {user?.status === 'active' && n ? <Link to={`/directory?year_from=${y}&year_to=${y}`} aria-label={label} title={label}>{`’${String(y).slice(-2)}`}</Link>
                      : <span aria-label={label} title={label}>{`’${String(y).slice(-2)}`}</span>}
                  </li>
                );
              })}
            </ol>
          </figure>
        </div>
      </section>

      <section className="wrap sec" id="try" aria-labelledby="try-t">
        <div className="sec-head">
          <h2 id="try-t">{user ? 'Switch who you are' : 'Try it as someone'}</h2>
          <p className="muted">One click signs you in to a demo account with a full story already going. Nothing you do here is kept: the demo resets every night.</p>
        </div>
        <div className="try">
          {TRY.map((t) => {
            const current = user?.is_demo === 1 && user.role === t.role;
            return (
              <button key={t.role} className="try-card" onClick={() => tryAs(t.role)} disabled={!!busy || current}>
                <span className="try-ic"><Icon name={t.icon} /></span>
                <span className="try-name">{t.name}</span>
                <span className="try-who">{t.who}</span>
                <span className="try-text">{t.text}</span>
                <span className="try-go">{current ? 'You are signed in as this person' : busy === t.role ? 'Signing in' : `Try it as ${t.name.split(' ')[0]}`}{!current && <Icon name="chevron" />}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="wrap sec" aria-labelledby="inside-t">
        <div className="sec-head"><h2 id="inside-t">What members do here</h2></div>
        <dl className="inside">
          <div><dt><Icon name="users" />Look people up</dt><dd>Search the directory by class year, degree, company, city or skill. Every profile shows the full career path, not just the current job.</dd></div>
          <div><dt><Icon name="calendar" />Show up</dt><dd>Reunions, talks and city meetups. Say you are going, and if the room is full you join a waitlist that moves on its own.</dd></div>
          <div><dt><Icon name="briefcase" />Hire and get hired</dt><dd>Alumni post internships and jobs at their own companies. Students see them first.</dd></div>
          <div><dt><Icon name="compass" />Ask for advice</dt><dd>Students ask an alumnus to mentor them. The alumnus says yes or no, and the conversation moves to messages.</dd></div>
        </dl>
      </section>

      {data && data.events.length > 0 && (
        <section className="wrap sec" aria-labelledby="ev-t">
          <div className="sec-head"><h2 id="ev-t">Coming up</h2></div>
          <ul className="ev-strip">
            {data.events.map((e) => (
              <li key={e.id}><span className="ev-when num">{dayShort(e.starts_at)}</span><strong>{e.title}</strong><span className="muted">{EVENT_KINDS[e.kind]}. {e.location}</span></li>
            ))}
          </ul>
        </section>
      )}

      <section className="wrap sec numbers" aria-label="The network in numbers">
        {data && <p>{plural(data.totals.alumni, 'graduate')} at {data.totals.companies} companies in {data.totals.cities} cities. {data.totals.mentors} of them are open to mentoring right now.</p>}
      </section>
    </div>
  );
}
