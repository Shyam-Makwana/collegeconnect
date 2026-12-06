import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { Avatar, Badge, Bars, Button, ClassMark, Dialog, Empty, Field, FormError, LoadError, PageHead, PageSkel, Stat, Tabs } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { ago, fullName, monthShort, plural, stamp, years } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Overview = { alumni: number; students: number; pending: number; suspended: number; events: number; jobs: number; mentorships: number; signups: { month: string; n: number }[]; majors: { label: string; n: number }[] };

export function AdminOverview() {
  const user = useRequire(['admin']);
  const { data, error, reload } = useData<Overview>(user ? '/admin/overview' : null);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  const maxMajor = Math.max(1, ...data.majors.map((m) => m.n));
  return (
    <div className="wrap page">
      <PageHead title={`Good to see you, ${user.first_name}`} sub="The Alder Bay alumni office at a glance.">
        <a className="btn btn-ghost" href="/api/admin/export.csv?status=active&role=alumnus" download><Icon name="download" />Export alumni as CSV</a>
        <Link to="/admin/people/new" className="btn btn-primary"><Icon name="plus" />Add a record</Link>
      </PageHead>
      {data.pending > 0 && <Link to="/admin/review" className="alert alert-gold link-alert"><Icon name="shield" /><span>{plural(data.pending, 'new graduate is', 'new graduates are')} waiting for you to check the class records.</span><Icon name="chevron" /></Link>}
      <div className="stats">
        <Stat label="Alumni in the directory" value={data.alumni} to="/admin/people?role=alumnus&status=active" />
        <Stat label="Students" value={data.students} to="/admin/people?role=student" />
        <Stat label="Waiting for review" value={data.pending} to="/admin/review" />
        <Stat label="Events coming up" value={data.events} to="/events" />
        <Stat label="Open jobs" value={data.jobs} to="/jobs" />
        <Stat label="Mentorships going" value={data.mentorships} />
      </div>
      <div className="profile-grid">
        <section className="panel pad" aria-labelledby="su-t">
          <h2 id="su-t">New members by month</h2>
          <Bars label="New members by month, last 12 months" data={data.signups.map((s) => ({ key: s.month, label: monthShort(s.month), value: s.n }))} />
        </section>
        <section className="panel pad" aria-labelledby="mj-t">
          <h2 id="mj-t">Biggest majors</h2>
          <ul className="hbars">
            {data.majors.map((m) => <li key={m.label}><span>{m.label}</span><span className="hbar"><span style={{ width: `${(m.n / maxMajor) * 100}%` }} /></span><span className="num">{m.n}</span></li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}

type Pending = { id: string; first_name: string; last_name: string; email: string; grad_year: number; degree: string; major: string; city: string | null; created_at: number; review_note: string | null;
  careers: { company: string; title: string; start_year: number; end_year: number | null }[]; classmates: number };

export function AdminReview() {
  const user = useRequire(['admin']);
  const [tab, setTab] = useState<'pending' | 'rejected'>('pending');
  const { data, error, reload } = useData<Pending[]>(user ? `/admin/review?status=${tab}` : null);
  const [rejecting, setRejecting] = useState<Pending | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast } = useSession();
  if (!user) return null;
  const approve = async (p: Pending) => {
    setBusy(p.id);
    try { await api(`/admin/review/${p.id}`, { decision: 'approve' }); toast(`${p.first_name} is now in the directory`); reload(); } catch (x) { toast((x as Error).message); } finally { setBusy(null); }
  };
  return (
    <div className="wrap page">
      <PageHead title="Review new alumni" sub="Check each sign up against the class records before it shows in the directory." />
      <Tabs label="Which sign ups" value={tab} onChange={setTab} items={[['pending', 'Waiting'], ['rejected', 'Not approved']]} />
      {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.length ? (
        <ul className="mlist">
          {data.map((p) => (
            <li key={p.id} className="mcard panel pad">
              <div className="mcard-who">
                <Avatar p={p} />
                <div className="grow"><strong>{fullName(p)}</strong> <ClassMark year={p.grad_year} /><p className="muted small">{p.email}. Signed up {ago(p.created_at)}</p></div>
                <Badge status={tab} />
              </div>
              <dl className="facts">
                <div><dt>Says they finished</dt><dd>{p.degree} {p.major}, class of {p.grad_year}</dd></div>
                <div><dt>City</dt><dd>{p.city ?? 'Not given'}</dd></div>
                <div><dt>Work</dt><dd>{p.careers.length ? p.careers.map((c) => `${c.title} at ${c.company} (${years(c.start_year, c.end_year)})`).join('; ') : 'Nothing added yet'}</dd></div>
                <div><dt>Approved classmates</dt><dd>{p.classmates ? `${plural(p.classmates, 'person', 'people')} with the same year and major` : 'None with the same year and major'}</dd></div>
              </dl>
              {p.review_note && <p className="pre reply"><span className="muted small">Your note</span>{p.review_note}</p>}
              {tab === 'pending' && (
                <div className="row">
                  <Button className="btn btn-primary btn-sm" busy={busy === p.id} onClick={() => approve(p)}><Icon name="check" />Approve</Button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setRejecting(p)}>Not approved</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : <Empty icon="shield" title={tab === 'pending' ? 'No one is waiting' : 'No sign ups were turned down'} text={tab === 'pending' ? 'New graduates show up here when they sign up.' : undefined} />}
      {rejecting && <RejectDialog p={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); reload(); }} />}
    </div>
  );
}

function RejectDialog({ p, onClose, onDone }: { p: Pending; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [note, setNote] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try { await api(`/admin/review/${p.id}`, { decision: 'reject', note }); toast(`${p.first_name} was told what to fix`); onDone(); }
    catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); } finally { setBusy(false); }
  };
  return (
    <Dialog title={`Do not approve ${p.first_name} yet`} onClose={onClose}>
      <form className="stack" onSubmit={send} noValidate>
        <FormError msg={msg} />
        <Field id="note" label={`What should ${p.first_name} fix?`} error={errs.note} hint="They see this note and can ask for another review."><textarea id="note" className="input" rows={4} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="row end"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy} className="btn btn-danger">Send note</Button></div>
      </form>
    </Dialog>
  );
}

type Entry = { id: string; action: string; target: string | null; detail: string | null; created_at: number; first_name: string | null; last_name: string | null; role: string | null };
const ACTIONS: Record<string, string> = {
  signup: 'signed up', alumnus_approved: 'approved a graduate', alumnus_rejected: 'did not approve a graduate', review_requested: 'asked for another review', record_added: 'added a record',
  record_updated: 'edited a record', record_deleted: 'deleted a record', user_suspended: 'suspended a member', user_reactivated: 'reactivated a member', export_csv: 'exported the directory',
  event_created: 'created an event', event_updated: 'edited an event', event_cancelled: 'cancelled an event', rsvp: 'said they are going', rsvp_cancelled: 'dropped out of an event',
  job_posted: 'posted a job', job_updated: 'edited a job', job_closed: 'closed a job', job_open: 'opened a job again', job_removed: 'removed a job', mentor_requested: 'asked for mentoring',
  mentor_accepted: 'accepted a mentee', mentor_declined: 'declined a mentee', mentor_cancelled: 'took back a request', mentor_ended: 'ended a mentorship', profile_updated: 'updated their profile',
  password_changed: 'changed their password', password_reset: 'reset their password', password_reset_requested: 'asked for a password reset', login_failed: 'typed a wrong password', login_locked: 'got locked out',
};

export function AdminAudit() {
  const user = useRequire(['admin']);
  const { data, error, reload } = useData<Entry[]>(user ? '/admin/audit' : null);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  return (
    <div className="wrap page narrow">
      <PageHead title="Activity log" sub="Who changed what, newest first. Sign ins are left out." back={{ to: '/admin', label: 'Overview' }} />
      <ul className="inbox panel">
        {data.map((a) => {
          const detail = a.detail ? JSON.parse(a.detail) as Record<string, unknown> : null;
          return (
            <li key={a.id} className="inbox-row">
              <span className="grow"><span><strong>{a.first_name ? `${a.first_name} ${a.last_name}` : 'Someone'}</strong> {ACTIONS[a.action] ?? a.action.replace(/_/g, ' ')}
                {detail?.title ? `: ${String(detail.title)}` : detail?.name ? `: ${String(detail.name)}` : detail?.rows !== undefined ? ` (${String(detail.rows)} rows)` : ''}</span>
              <span className="muted small">{stamp(a.created_at)}</span></span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
