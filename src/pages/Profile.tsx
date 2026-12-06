import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { DEGREES, MAJORS } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { Button, Dialog, Field, FormError, LoadError, PageHead, PageSkel } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { years } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';
import type { Career } from './Person';

type P = { grad_year: number; degree: string; major: string; headline: string | null; bio: string | null; city: string | null; skills: string; linkedin: string | null; open_to_mentor: number; company: string | null; job_title: string | null };

export default function Profile() {
  const user = useRequire(['student', 'alumnus'], { active: false });
  const { setUser, toast } = useSession();
  const { data, error, reload } = useData<{ profile: P | null; careers: Career[] }>(user ? '/me/profile' : null);
  const [f, setF] = useState<Record<string, string | boolean>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<Career | 'new' | null>(null);

  useEffect(() => {
    if (!data || !user) return;
    const p = data.profile;
    setF({ first_name: user.first_name, last_name: user.last_name, grad_year: String(p?.grad_year ?? ''), degree: p?.degree ?? '', major: p?.major ?? '', headline: p?.headline ?? '',
      bio: p?.bio ?? '', city: p?.city ?? '', skills: p?.skills ?? '', linkedin: p?.linkedin ?? '', open_to_mentor: !!p?.open_to_mentor });
  }, [data]);

  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErrs({}); setMsg(null);
    try { setUser(await api('/me/profile', f, 'PUT')); toast('Profile saved'); }
    catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); }
    finally { setBusy(false); }
  };
  const remove = async (c: Career) => {
    if (!confirm(`Remove ${c.title} at ${c.company} from your history?`)) return;
    try { await api(`/me/careers/${c.id}`, undefined, 'DELETE'); toast('Role removed'); reload(); } catch (x) { toast((x as Error).message); }
  };

  return (
    <div className="wrap page">
      <PageHead title="Your profile" sub="This is what members see in the directory. Your email is never shown.">
        {user.status === 'active' && <Link to={`/people/${user.id}`} className="btn btn-ghost">See it as others do</Link>}
      </PageHead>
      <div className="profile-grid">
        <form className="panel pad stack" onSubmit={save} noValidate aria-labelledby="pf-t">
          <h2 id="pf-t">About you</h2>
          <FormError msg={msg} />
          <div className="grid2">
            <Field id="first_name" label="First name" error={errs.first_name}><input id="first_name" className="input" value={String(f.first_name ?? '')} onChange={set('first_name')} /></Field>
            <Field id="last_name" label="Last name" error={errs.last_name}><input id="last_name" className="input" value={String(f.last_name ?? '')} onChange={set('last_name')} /></Field>
          </div>
          <div className="grid3">
            <Field id="grad_year" label={user.role === 'student' ? 'Graduating in' : 'Class of'} error={errs.grad_year}><input id="grad_year" className="input num" inputMode="numeric" maxLength={4} value={String(f.grad_year ?? '')} onChange={set('grad_year')} /></Field>
            <Field id="degree" label="Degree" error={errs.degree}><select id="degree" className="input" value={String(f.degree ?? '')} onChange={set('degree')}><option value="">Pick one</option>{DEGREES.map((d) => <option key={d}>{d}</option>)}</select></Field>
            <Field id="major" label="Major" error={errs.major}><input id="major" className="input" list="majors" value={String(f.major ?? '')} onChange={set('major')} /><datalist id="majors">{MAJORS.map((m) => <option key={m} value={m} />)}</datalist></Field>
          </div>
          <Field id="headline" label="Headline" error={errs.headline} hint="One line people see under your name"><input id="headline" className="input" maxLength={120} value={String(f.headline ?? '')} onChange={set('headline')} /></Field>
          <Field id="city" label="City" error={errs.city}><input id="city" className="input" autoComplete="address-level2" placeholder="Seattle, WA" value={String(f.city ?? '')} onChange={set('city')} /></Field>
          <Field id="bio" label="About" error={errs.bio}><textarea id="bio" className="input" rows={5} maxLength={1200} value={String(f.bio ?? '')} onChange={set('bio')} /></Field>
          <Field id="skills" label="Skills" error={errs.skills} hint="Separate with commas, up to 15"><input id="skills" className="input" value={String(f.skills ?? '')} onChange={set('skills')} /></Field>
          <Field id="linkedin" label="LinkedIn link" error={errs.linkedin} hint="Optional"><input id="linkedin" className="input" type="url" placeholder="https://www.linkedin.com/in/..." value={String(f.linkedin ?? '')} onChange={set('linkedin')} /></Field>
          {user.role === 'alumnus' && (
            <label className="check big"><input type="checkbox" checked={!!f.open_to_mentor} onChange={(e) => setF({ ...f, open_to_mentor: e.target.checked })} />
              <span><strong>I am open to mentoring students</strong><span className="muted">Students can send you a request. You choose who to say yes to.</span></span></label>
          )}
          <div className="row end"><Button busy={busy}>Save profile</Button></div>
        </form>

        <section className="panel pad" aria-labelledby="cp-t">
          <div className="panel-head"><h2 id="cp-t">Career history</h2><button className="btn btn-ghost btn-sm" onClick={() => setEdit('new')}><Icon name="plus" />Add a role</button></div>
          <p className="muted small profile-hint">Your newest current role shows as your title in the directory.{data.profile?.job_title ? ` Right now: ${data.profile.job_title} at ${data.profile.company}.` : ''}</p>
          {data.careers.length ? (
            <ul className="list">
              {data.careers.map((c) => (
                <li key={c.id} className="list-row">
                  <div className="grow"><strong>{c.title}</strong><p className="small">{c.company}{c.city ? `, ${c.city}` : ''}</p><p className="muted small num">{years(c.start_year, c.end_year)}</p></div>
                  <button className="icon-btn" aria-label={`Edit ${c.title}`} onClick={() => setEdit(c)}><Icon name="edit" /></button>
                  <button className="icon-btn" aria-label={`Remove ${c.title}`} onClick={() => remove(c)}><Icon name="trash" /></button>
                </li>
              ))}
            </ul>
          ) : <p className="muted">{user.role === 'student' ? 'Add campus jobs and internships here.' : 'No roles yet. Start with your current job.'}</p>}
        </section>
      </div>
      {edit && <CareerDialog c={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function CareerDialog({ c, onClose, onDone }: { c: Career | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [f, setF] = useState<Record<string, string | boolean>>({ company: c?.company ?? '', title: c?.title ?? '', city: c?.city ?? '', start_year: String(c?.start_year ?? ''), end_year: c?.end_year ? String(c.end_year) : '', current: c ? c.end_year === null : true, summary: c?.summary ?? '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErrs({}); setMsg(null);
    const payload = { ...f, end_year: f.current ? null : f.end_year };
    try { await api(c ? `/me/careers/${c.id}` : '/me/careers', payload, c ? 'PUT' : 'POST'); toast(c ? 'Role saved' : 'Role added'); onDone(); }
    catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); }
    finally { setBusy(false); }
  };
  return (
    <Dialog title={c ? 'Edit role' : 'Add a role'} onClose={onClose}>
      <form className="stack" onSubmit={save} noValidate>
        <FormError msg={msg} />
        <Field id="c-title" label="Title" error={errs.title}><input id="c-title" className="input" value={String(f.title)} onChange={set('title')} /></Field>
        <div className="grid2">
          <Field id="c-company" label="Company" error={errs.company}><input id="c-company" className="input" value={String(f.company)} onChange={set('company')} /></Field>
          <Field id="c-city" label="City" error={errs.city}><input id="c-city" className="input" value={String(f.city)} onChange={set('city')} /></Field>
        </div>
        <div className="grid2">
          <Field id="c-start" label="Start year" error={errs.start_year}><input id="c-start" className="input num" inputMode="numeric" maxLength={4} value={String(f.start_year)} onChange={set('start_year')} /></Field>
          <Field id="c-end" label="End year" error={errs.end_year}><input id="c-end" className="input num" inputMode="numeric" maxLength={4} disabled={!!f.current} value={f.current ? '' : String(f.end_year)} onChange={set('end_year')} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={!!f.current} onChange={(e) => setF({ ...f, current: e.target.checked })} />I work here now</label>
        <Field id="c-summary" label="What you did" error={errs.summary} hint="Optional, one or two lines"><textarea id="c-summary" className="input" rows={3} value={String(f.summary)} onChange={set('summary')} /></Field>
        <div className="row end"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy}>{c ? 'Save role' : 'Add role'}</Button></div>
      </form>
    </Dialog>
  );
}
