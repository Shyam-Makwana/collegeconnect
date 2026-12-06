import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Icon, type IconName } from '../components/Icon';
import { Button, Empty, Field, FormError, LoadError, PageHead, PageSkel } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { ago } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Note = { id: string; type: string; title: string; body: string; link: string | null; read_at: number | null; created_at: number };
const ICON: Record<string, IconName> = { message: 'chat', mentor: 'compass', event: 'calendar', job: 'briefcase', review: 'shield', welcome: 'cap', security: 'shield' };

export function Notifications() {
  const user = useRequire(undefined, { active: false });
  const { refreshCounts } = useSession();
  const { data, error, reload } = useData<Note[]>(user ? '/me/notifications' : null);
  const unread = data?.filter((n) => !n.read_at).length ?? 0;
  useEffect(() => {
    if (!data || !unread) return;
    const t = setTimeout(() => api('/me/notifications/read', {}).then(refreshCounts).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [data, unread, refreshCounts]);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  return (
    <div className="wrap page narrow">
      <PageHead title="Notifications" sub={unread ? `${unread} new` : 'You are all caught up'} />
      {data.length ? (
        <ul className="inbox panel">
          {data.map((n) => {
            const body = <><span className="note-ic"><Icon name={ICON[n.type] ?? 'bell'} /></span><span className="grow"><strong>{n.title}</strong><span className="inbox-last">{n.body}</span><span className="muted small">{ago(n.created_at)}</span></span></>;
            return <li key={n.id}>{n.link ? <Link to={n.link} className={`inbox-row${n.read_at ? '' : ' unread'}`}>{body}</Link> : <div className={`inbox-row${n.read_at ? '' : ' unread'}`}>{body}</div>}</li>;
          })}
        </ul>
      ) : <Empty icon="bell" title="Nothing here yet" text="Replies, mentoring answers and event changes show up here." />}
    </div>
  );
}

export function Account() {
  const user = useRequire(undefined, { active: false });
  const { setUser, toast } = useSession();
  const nav = useNavigate();
  const [f, setF] = useState({ current: '', next: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErrs({}); setMsg(null);
    try { await api('/me/password', f); setF({ current: '', next: '' }); toast('Password changed. Other devices were signed out.'); }
    catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); } finally { setBusy(false); }
  };
  const everywhere = async () => {
    if (!confirm('Sign out on every device, including this one?')) return;
    await api('/auth/logout-all', {}).catch(() => {});
    setUser(null); nav('/login'); toast('Signed out everywhere');
  };
  return (
    <div className="wrap page narrow">
      <PageHead title="Password and sign in" sub={`Signed in as ${user.email}`} />
      <form className="panel pad stack" onSubmit={save} noValidate aria-labelledby="pw-t">
        <h2 id="pw-t">Change your password</h2>
        {user.is_demo === 1 && <div className="alert alert-info"><Icon name="info" /><span>Demo accounts cannot change the password. Create your own account to try this.</span></div>}
        <FormError msg={msg} />
        <Field id="current" label="Current password" error={errs.current}><input id="current" className="input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
        <Field id="next" label="New password" error={errs.next} hint="At least 10 characters"><input id="next" className="input" type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
        <div className="row end"><Button busy={busy} disabled={user.is_demo === 1}>Change password</Button></div>
      </form>
      <section className="panel pad stack" aria-labelledby="so-t">
        <h2 id="so-t">Sign out everywhere</h2>
        <p className="muted">Lost a phone or used a shared computer? This ends every session.</p>
        <div><button className="btn btn-ghost" onClick={everywhere}><Icon name="logout" />Sign out on all devices</button></div>
      </section>
    </div>
  );
}
