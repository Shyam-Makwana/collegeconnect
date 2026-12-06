import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Icon } from '../components/Icon';
import { roleLine, type Card } from '../components/People';
import { Avatar, Badge, Button, ClassMark, Dialog, Field, FormError, LoadError, PageSkel } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { fullName, years } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

export type Career = { id: string; company: string; title: string; city: string | null; start_year: number; end_year: number | null; summary: string | null };
type Profile = Card & { bio: string | null; linkedin: string | null; careers: Career[]; mentorship: { id: string; status: string } | null };

export function CareerPath({ careers }: { careers: Career[] }) {
  return (
    <ol className="path">
      {careers.map((c) => (
        <li key={c.id} className={c.end_year === null ? 'now' : ''}>
          <span className="path-years num">{years(c.start_year, c.end_year)}</span>
          <div>
            <strong>{c.title}</strong>
            <p>{c.company}{c.city ? `, ${c.city}` : ''}</p>
            {c.summary && <p className="muted small">{c.summary}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function Person() {
  const user = useRequire();
  const { id } = useParams();
  const { data: p, error, reload } = useData<Profile>(user ? `/people/${id}` : null);
  const [asking, setAsking] = useState(false);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!p) return <PageSkel />;

  const me = p.id === user.id;
  const line = roleLine(p);
  const canAsk = user.role === 'student' && p.role === 'alumnus' && p.open_to_mentor === 1 && !p.mentorship;
  const canMessage = !me && !(user.role === 'student' && p.role === 'student');
  const skills = p.skills.split(',').map((s) => s.trim()).filter(Boolean);

  return (
    <div className="wrap page">
      <Link to="/directory" className="back"><Icon name="back" />Directory</Link>
      <header className="profile-head">
        <Avatar p={p} size="lg" />
        <div className="grow">
          <h1>{fullName(p)}</h1>
          {p.headline && <p className="lede">{p.headline}</p>}
          <p className="profile-facts">
            {line && p.role !== 'student' && <span><Icon name="briefcase" />{line}</span>}
            {p.city && <span><Icon name="pin" />{p.city}</span>}
            <span><Icon name="cap" />{p.degree} {p.major}{p.role === 'student' ? ', student' : ''}</span>
          </p>
          <div className="row">
            {me && <Link to="/profile" className="btn btn-ghost"><Icon name="edit" />Edit my profile</Link>}
            {canMessage && <Link to={`/messages/${p.id}`} className="btn btn-ghost"><Icon name="chat" />Message</Link>}
            {canAsk && <button className="btn btn-primary" onClick={() => setAsking(true)}><Icon name="compass" />Ask {p.first_name} to mentor you</button>}
            {p.mentorship && <Badge status={p.mentorship.status} label={p.mentorship.status === 'pending' ? 'Mentoring request waiting' : 'Mentoring together'} />}
            {user.role === 'admin' && <Link to={`/admin/people/${p.id}`} className="btn btn-ghost">Edit record</Link>}
          </div>
        </div>
        <ClassMark year={p.grad_year} size="lg" />
      </header>

      <div className="profile-grid">
        <section className="panel pad" aria-labelledby="path-t">
          <h2 id="path-t">Career path</h2>
          {p.careers.length ? <CareerPath careers={p.careers} /> : <p className="muted">{me ? 'Add your roles on your profile so classmates can see your path.' : `${p.first_name} has not added any roles yet.`}</p>}
        </section>
        <div className="stack">
          {p.bio && <section className="panel pad" aria-labelledby="about-t"><h2 id="about-t">About</h2><p className="pre">{p.bio}</p></section>}
          {skills.length > 0 && (
            <section className="panel pad" aria-labelledby="sk-t"><h2 id="sk-t">Skills</h2>
              <div className="chips">{skills.map((s) => <Link key={s} className="chip" to={`/directory?skill=${encodeURIComponent(s)}`}>{s}</Link>)}</div>
            </section>
          )}
          {p.open_to_mentor === 1 && <div className="alert alert-gold"><Icon name="compass" /><span>{p.first_name} is open to mentoring students.</span></div>}
          {p.linkedin && <a className="btn btn-ghost" href={p.linkedin} target="_blank" rel="noreferrer nofollow"><Icon name="link" />LinkedIn profile</a>}
        </div>
      </div>
      {asking && <AskDialog p={p} onClose={() => setAsking(false)} onDone={() => { setAsking(false); reload(); }} />}
    </div>
  );
}

function AskDialog({ p, onClose, onDone }: { p: Profile; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [f, setF] = useState({ topic: '', message: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErrs({}); setMsg(null);
    try { await api('/mentorship', { mentor_id: p.id, ...f }); toast(`Request sent to ${p.first_name}`); onDone(); }
    catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); }
    finally { setBusy(false); }
  };
  return (
    <Dialog title={`Ask ${p.first_name} to mentor you`} onClose={onClose}>
      <form className="stack" onSubmit={send} noValidate>
        <FormError msg={msg} />
        <Field id="topic" label="What do you want help with?" error={errs.topic}><input id="topic" className="input" placeholder="For example, internship interviews" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} /></Field>
        <Field id="message" label="Message" error={errs.message} hint="Say who you are and what a good first chat would look like."><textarea id="message" className="input" rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field>
        <div className="row end"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy}>Send request</Button></div>
      </form>
    </Dialog>
  );
}
