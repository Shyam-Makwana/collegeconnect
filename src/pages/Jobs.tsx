import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { JOB_KINDS } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { JobItem, type JobRow } from '../components/People';
import { Badge, Button, ClassMark, Empty, Field, FormError, LoadError, PageHead, PageSkel, Tabs } from '../components/ui';
import { api, ApiError, qs } from '../lib/api';
import { ago } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Job = JobRow & { description: string; apply_url: string | null; status: string; poster_id: string; poster_title: string | null; poster_company: string | null; can_edit: boolean };

export function Jobs() {
  const user = useRequire();
  const [p, setP] = useSearchParams();
  const f = { q: p.get('q') ?? '', kind: p.get('kind') ?? '', remote: p.get('remote') ?? '', mine: p.get('mine') ?? '' };
  const { data, error, reload } = useData<JobRow[]>(user ? '/jobs' + qs(f) : null);
  const [q, setQ] = useState(f.q);
  useEffect(() => setQ(f.q), [f.q]);
  if (!user) return null;
  const set = (patch: Record<string, string>) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k); setP(n, { replace: true }); };
  const canPost = user.role !== 'student';

  return (
    <div className="wrap page">
      <PageHead title="Job board" sub="Internships and jobs posted by Alder Bay graduates at their own companies.">
        {canPost && <Link to="/jobs/new" className="btn btn-primary"><Icon name="plus" />Post a job</Link>}
      </PageHead>
      {canPost && <Tabs label="Which jobs" value={f.mine ? 'mine' : 'all'} onChange={(v) => set({ mine: v === 'mine' ? '1' : '' })} items={[['all', 'Open jobs'], ['mine', 'My posts']]} />}
      <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q }); }}>
        <Icon name="search" />
        <input className="input" type="search" aria-label="Search jobs" placeholder="Title, company or city" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary">Search</button>
      </form>
      <div className="row wraprow">
        <div className="chips" role="group" aria-label="Job type">
          <button className={`chip${!f.kind ? ' on' : ''}`} aria-pressed={!f.kind} onClick={() => set({ kind: '' })}>Any type</button>
          {Object.entries(JOB_KINDS).map(([k, l]) => <button key={k} className={`chip${f.kind === k ? ' on' : ''}`} aria-pressed={f.kind === k} onClick={() => set({ kind: f.kind === k ? '' : k })}>{l}</button>)}
        </div>
        <label className="check"><input type="checkbox" checked={f.remote === '1'} onChange={(e) => set({ remote: e.target.checked ? '1' : '' })} />Remote is fine</label>
      </div>
      {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.length ? (
        <ul className="list jobs panel">{data.map((j) => <JobItem key={j.id} j={j} showStatus={!!f.mine} />)}</ul>
      ) : <Empty icon="briefcase" title={f.mine ? 'You have not posted a job yet' : 'No jobs match'} text={f.mine ? 'Hiring at your company? Post it here and students see it first.' : 'Try another type or a shorter search.'}>
        {f.mine && <Link to="/jobs/new" className="btn btn-primary">Post a job</Link>}
      </Empty>}
    </div>
  );
}

export function JobPage() {
  const user = useRequire();
  const { id } = useParams();
  const { toast } = useSession();
  const { data: j, error, reload } = useData<Job>(user ? `/jobs/${id}` : null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!j) return <PageSkel />;
  const status = async (s: string, done: string) => {
    if (s === 'removed' && !confirm('Remove this posting from the board? The poster gets a note.')) return;
    setBusy(true);
    try { await api(`/jobs/${j.id}/status`, { status: s }); toast(done); reload(); } catch (x) { toast((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="wrap page">
      <Link to="/jobs" className="back"><Icon name="back" />Job board</Link>
      <div className="event-head">
        <div>
          <p className="kind">{JOB_KINDS[j.kind]}{j.remote ? ', remote is fine' : ''}</p>
          <h1>{j.title}</h1>
          <p className="profile-facts"><span><Icon name="building" />{j.company}</span><span><Icon name="pin" />{j.city}</span><span><Icon name="clock" />Posted {ago(j.created_at)}</span></p>
        </div>
        <div className="rsvp panel pad stack">
          {j.status !== 'open' && <Badge status={j.status} label={j.status === 'closed' ? 'No longer taking applications' : 'Removed by the alumni office'} />}
          {j.status === 'open' && (j.apply_url ? <a className="btn btn-primary" href={j.apply_url} target="_blank" rel="noreferrer nofollow">Apply on the company site</a>
            : j.poster_id !== user.id && <Link className="btn btn-primary" to={`/messages/${j.poster_id}`}>Message {j.poster_first} to apply</Link>)}
          <div className="poster">
            <span className="muted small">Posted by</span>
            <span><Link to={`/people/${j.poster_id}`}><strong>{j.poster_first} {j.poster_last}</strong></Link> <ClassMark year={j.poster_year} /></span>
            {j.poster_title && <p className="muted small">{j.poster_title}{j.poster_company ? ` at ${j.poster_company}` : ''}</p>}
          </div>
          {j.poster_id !== user.id && j.status === 'open' && j.apply_url && <Link className="btn btn-ghost btn-sm" to={`/messages/${j.poster_id}`}><Icon name="chat" />Ask {j.poster_first} about it</Link>}
          {j.can_edit && j.status !== 'removed' && (
            <div className="row">
              <Link to={`/jobs/${j.id}/edit`} className="btn btn-ghost btn-sm"><Icon name="edit" />Edit</Link>
              {j.status === 'open' ? <Button className="btn btn-ghost btn-sm" busy={busy} onClick={() => status('closed', 'Posting closed')}>Close posting</Button>
                : <Button className="btn btn-ghost btn-sm" busy={busy} onClick={() => status('open', 'Posting open again')}>Open again</Button>}
            </div>
          )}
          {user.role === 'admin' && !j.can_edit && j.status !== 'removed' && <Button className="btn btn-danger btn-sm" busy={busy} onClick={() => status('removed', 'Posting removed')}>Remove from the board</Button>}
        </div>
      </div>
      <section className="panel pad narrow-text" aria-labelledby="jd-t"><h2 id="jd-t">About the role</h2><p className="pre">{j.description}</p></section>
    </div>
  );
}

export function JobEdit() {
  const user = useRequire(['alumnus', 'admin']);
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useSession();
  const { data: j } = useData<Job>(user && id ? `/jobs/${id}` : null);
  const [f, setF] = useState<Record<string, string | boolean>>({ kind: 'full_time', remote: false });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (j) setF({ title: j.title, company: j.company, city: j.city, remote: !!j.remote, kind: j.kind, description: j.description, apply_url: j.apply_url ?? '' }); }, [j]);
  if (!user) return null;
  if (id && !j) return <PageSkel />;
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErrs({}); setMsg(null);
    try {
      const r = await api<{ id: string } | undefined>(id ? `/jobs/${id}` : '/jobs', f, id ? 'PUT' : 'POST');
      toast(id ? 'Posting saved' : 'Job posted');
      nav(`/jobs/${id ?? r!.id}`);
    } catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); } finally { setBusy(false); }
  };
  return (
    <div className="wrap page narrow">
      <PageHead title={id ? 'Edit posting' : 'Post a job'} back={{ to: id ? `/jobs/${id}` : '/jobs', label: id ? 'Back to the posting' : 'Job board' }} sub="Students and alumni see it right away. You can close it when the role is filled." />
      <form className="panel pad stack" onSubmit={save} noValidate>
        <FormError msg={msg} />
        <Field id="j-title" label="Job title" error={errs.title}><input id="j-title" className="input" value={String(f.title ?? '')} onChange={set('title')} /></Field>
        <div className="grid2">
          <Field id="j-company" label="Company" error={errs.company}><input id="j-company" className="input" value={String(f.company ?? '')} onChange={set('company')} /></Field>
          <Field id="j-city" label="City" error={errs.city}><input id="j-city" className="input" value={String(f.city ?? '')} onChange={set('city')} /></Field>
        </div>
        <div className="grid2">
          <Field id="j-kind" label="Type" error={errs.kind}><select id="j-kind" className="input" value={String(f.kind)} onChange={set('kind')}>{Object.entries(JOB_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <label className="check field-check"><input type="checkbox" checked={!!f.remote} onChange={(e) => setF({ ...f, remote: e.target.checked })} />Remote is fine</label>
        </div>
        <Field id="j-desc" label="About the role" error={errs.description} hint="What the person will do, who you are looking for, and pay if you can share it."><textarea id="j-desc" className="input" rows={8} value={String(f.description ?? '')} onChange={set('description')} /></Field>
        <Field id="j-url" label="Link to apply" error={errs.apply_url} hint="Optional. Without a link, people message you to apply."><input id="j-url" className="input" type="url" placeholder="https://" value={String(f.apply_url ?? '')} onChange={set('apply_url')} /></Field>
        <div className="row end"><Button busy={busy}>{id ? 'Save posting' : 'Post job'}</Button></div>
      </form>
    </div>
  );
}
