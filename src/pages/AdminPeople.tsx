import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { DEGREES, MAJORS } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { Badge, Button, ClassMark, Empty, Field, FormError, LoadError, PageHead, PageSkel, Pager } from '../components/ui';
import { api, ApiError, qs } from '../lib/api';
import { ago, dateOf, fullName, years } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Row = { id: string; email: string; role: string; first_name: string; last_name: string; status: string; grad_year: number | null; degree: string | null; major: string | null; company: string | null; job_title: string | null; city: string | null; skills: string | null; created_at: number };

export function AdminPeople() {
  const user = useRequire(['admin']);
  const [p, setP] = useSearchParams();
  const f = { q: p.get('q') ?? '', role: p.get('role') ?? '', status: p.get('status') ?? '', page: p.get('page') ?? '' };
  const { data, error, reload } = useData<{ items: Row[]; total: number; page: number; pages: number }>(user ? '/admin/people' + qs(f) : null);
  const [q, setQ] = useState(f.q);
  if (!user) return null;
  const set = (patch: Record<string, string>) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k); if (!('page' in patch)) n.delete('page'); setP(n, { replace: true }); };

  return (
    <div className="wrap page">
      <PageHead title="Records" sub="Every member, including people waiting for review and suspended accounts.">
        <a className="btn btn-ghost" href={'/api/admin/export.csv' + qs({ ...f, page: '' })} download><Icon name="download" />Export as CSV</a>
        <Link to="/admin/people/new" className="btn btn-primary"><Icon name="plus" />Add a record</Link>
      </PageHead>
      <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q }); }}>
        <Icon name="search" />
        <input className="input" type="search" aria-label="Search records" placeholder="Name, email, company or skill" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary">Search</button>
      </form>
      <div className="row wraprow">
        <select className="input input-sm auto" aria-label="Role" value={f.role} onChange={(e) => set({ role: e.target.value })}><option value="">Everyone</option><option value="alumnus">Alumni</option><option value="student">Students</option><option value="admin">Alumni office</option></select>
        <select className="input input-sm auto" aria-label="Status" value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">Any status</option><option value="active">Active</option><option value="pending">Waiting for review</option><option value="rejected">Not approved</option><option value="suspended">Suspended</option></select>
        {data && <span className="muted small">{data.total} {data.total === 1 ? 'record' : 'records'}</span>}
      </div>
      {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.items.length ? (
        <>
          <div className="table-wrap panel">
            <table className="tbl">
              <thead><tr><th scope="col">Name</th><th scope="col">Class</th><th scope="col">Now</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Joined</th></tr></thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id}>
                    <td className="main"><Link to={`/admin/people/${r.id}`}><strong>{fullName(r)}</strong></Link><span className="muted small block">{r.email}</span></td>
                    <td data-label="Class"><ClassMark year={r.grad_year} />{r.major && <span className="muted small block">{r.degree} {r.major}</span>}</td>
                    <td data-label="Now">{r.job_title ? `${r.job_title}, ${r.company}` : <span className="muted">Not given</span>}</td>
                    <td data-label="Role"><Badge status={r.role} /></td>
                    <td data-label="Status"><Badge status={r.status} /></td>
                    <td data-label="Joined" className="nowrap">{dateOf(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} pages={data.pages} onPage={(n) => set({ page: String(n) })} />
        </>
      ) : <Empty icon="users" title="No records match" />}
    </div>
  );
}

type Record_ = Row & { headline: string | null; bio: string | null; open_to_mentor: number; email_verified: number; review_note: string | null;
  careers: { id: string; company: string; title: string; city: string | null; start_year: number; end_year: number | null }[];
  stats: { jobs: number; rsvps: number; mentorships: number; last_seen: number | null } };

export function AdminRecord() {
  const user = useRequire(['admin']);
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useSession();
  const { data: r, error, reload } = useData<Record_>(user && id ? `/admin/people/${id}` : null);
  const [f, setF] = useState<Record<string, string>>({ degree: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (r) setF({ first_name: r.first_name, last_name: r.last_name, email: r.email, grad_year: String(r.grad_year ?? ''), degree: r.degree ?? '', major: r.major ?? '', city: r.city ?? '', skills: r.skills ?? '' }); }, [r]);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (id && !r) return <PageSkel />;

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErrs({}); setMsg(null);
    try { await fn(); } catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); } finally { setBusy(false); }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (id) { await api(`/admin/people/${id}`, f, 'PUT'); toast('Record saved'); reload(); }
      else { const x = await api<{ id: string }>('/admin/people', f); toast('Record added'); nav(`/admin/people/${x.id}`, { replace: true }); }
    });
  };
  const status = (s: 'active' | 'suspended') => run(async () => {
    if (s === 'suspended' && !confirm(`Suspend ${r!.first_name}? They are signed out and hidden from the directory.`)) return;
    await api(`/admin/people/${id}/status`, { status: s }); toast(s === 'suspended' ? 'Member suspended' : 'Member active again'); reload();
  });
  const remove = () => run(async () => {
    if (!confirm(`Delete ${r!.first_name} ${r!.last_name} for good? Their profile, messages and posts go too. This cannot be undone.`)) return;
    await api(`/admin/people/${id}`, undefined, 'DELETE'); toast('Record deleted'); nav('/admin/people', { replace: true });
  });
  const isAdmin = r?.role === 'admin';

  return (
    <div className="wrap page">
      <PageHead title={r ? fullName(r) : 'Add an alumni record'} back={{ to: '/admin/people', label: 'Records' }}
        sub={r ? <>{r.email}{r.email_verified ? '' : ', email not confirmed'}. Joined {dateOf(r.created_at)}{r.stats.last_seen ? `, last seen ${ago(r.stats.last_seen)}` : ''}.</> : 'For graduates who are not on the network yet. They can claim the record later with "Forgot your password".'}>
        {r && r.status === 'active' && r.role !== 'admin' && <Link to={`/people/${r.id}`} className="btn btn-ghost">See public profile</Link>}
      </PageHead>
      <div className="profile-grid">
        <form className="panel pad stack" onSubmit={save} noValidate aria-labelledby="rf-t">
          <h2 id="rf-t">Record</h2>
          {isAdmin && <div className="alert alert-info"><Icon name="info" /><span>Alumni office accounts are changed from their own profile.</span></div>}
          <FormError msg={msg} />
          <fieldset className="plain stack" disabled={isAdmin}>
            <div className="grid2">
              <Field id="first_name" label="First name" error={errs.first_name}><input id="first_name" className="input" value={f.first_name ?? ''} onChange={set('first_name')} /></Field>
              <Field id="last_name" label="Last name" error={errs.last_name}><input id="last_name" className="input" value={f.last_name ?? ''} onChange={set('last_name')} /></Field>
            </div>
            <Field id="email" label="Email" error={errs.email}><input id="email" className="input" type="email" value={f.email ?? ''} onChange={set('email')} /></Field>
            <div className="grid3">
              <Field id="grad_year" label="Class of" error={errs.grad_year}><input id="grad_year" className="input num" inputMode="numeric" maxLength={4} value={f.grad_year ?? ''} onChange={set('grad_year')} /></Field>
              <Field id="degree" label="Degree" error={errs.degree}><select id="degree" className="input" value={f.degree} onChange={set('degree')}><option value="">Pick one</option>{DEGREES.map((d) => <option key={d}>{d}</option>)}</select></Field>
              <Field id="major" label="Major" error={errs.major}><input id="major" className="input" list="majors" value={f.major ?? ''} onChange={set('major')} /><datalist id="majors">{MAJORS.map((m) => <option key={m} value={m} />)}</datalist></Field>
            </div>
            {!id && (
              <div className="grid2">
                <Field id="job_title" label="Current title" error={errs.job_title} hint="Optional"><input id="job_title" className="input" value={f.job_title ?? ''} onChange={set('job_title')} /></Field>
                <Field id="company" label="Company" error={errs.company} hint="Optional"><input id="company" className="input" value={f.company ?? ''} onChange={set('company')} /></Field>
              </div>
            )}
            <div className="grid2">
              <Field id="city" label="City" error={errs.city}><input id="city" className="input" value={f.city ?? ''} onChange={set('city')} /></Field>
              <Field id="skills" label="Skills" error={errs.skills} hint="Separate with commas"><input id="skills" className="input" value={f.skills ?? ''} onChange={set('skills')} /></Field>
            </div>
            <div className="row end"><Button busy={busy}>{id ? 'Save record' : 'Add record'}</Button></div>
          </fieldset>
        </form>
        {r && (
          <div className="stack">
            <section className="panel pad stack" aria-labelledby="st-t">
              <h2 id="st-t">Status</h2>
              <div className="row"><Badge status={r.role} /><Badge status={r.status} /></div>
              {r.review_note && <p className="pre reply"><span className="muted small">Review note</span>{r.review_note}</p>}
              <p className="muted small">{r.stats.jobs} job posts, {r.stats.rsvps} event replies, {r.stats.mentorships} mentoring requests.</p>
              {!isAdmin && (
                <div className="row">
                  {r.status === 'pending' && <Link to="/admin/review" className="btn btn-primary btn-sm">Review sign up</Link>}
                  {r.status === 'suspended' ? <Button className="btn btn-ghost btn-sm" busy={busy} onClick={() => status('active')}>Make active again</Button>
                    : r.status === 'active' && <Button className="btn btn-ghost btn-sm" busy={busy} onClick={() => status('suspended')}>Suspend</Button>}
                  <Button className="btn btn-danger btn-sm" busy={busy} onClick={remove}><Icon name="trash" />Delete</Button>
                </div>
              )}
            </section>
            <section className="panel pad" aria-labelledby="ch-t">
              <h2 id="ch-t">Career history</h2>
              {r.careers.length ? <ul className="list">{r.careers.map((c) => <li key={c.id} className="list-row"><div className="grow"><strong>{c.title}</strong><p className="small">{c.company}</p></div><span className="muted small num nowrap">{years(c.start_year, c.end_year)}</span></li>)}</ul>
                : <p className="muted">No roles yet. Members add these themselves.</p>}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
