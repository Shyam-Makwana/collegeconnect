import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Icon } from '../components/Icon';
import { roleLine } from '../components/People';
import { Avatar, ClassMark, Empty, LoadError, PageHead, PageSkel } from '../components/ui';
import { api } from '../lib/api';
import { ago, fullName, stamp } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type ThreadRow = { id: string; first_name: string; last_name: string; role: string; grad_year: number | null; last_at: number; unread: number; last_body: string; last_mine: number };
type Msg = { id: string; from_id: string; body: string; read_at: number | null; created_at: number };
type Thread = { person: { id: string; first_name: string; last_name: string; role: string; grad_year: number | null; company: string | null; job_title: string | null }; messages: Msg[] };

export function Inbox() {
  const user = useRequire();
  const { data, error, reload } = useData<ThreadRow[]>(user ? '/messages' : null);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  return (
    <div className="wrap page narrow">
      <PageHead title="Messages" sub="Talk with alumni, students and the alumni office. Start a chat from anyone's profile." />
      {data.length ? (
        <ul className="inbox panel">
          {data.map((t) => (
            <li key={t.id}>
              <Link to={`/messages/${t.id}`} className={`inbox-row${t.unread ? ' unread' : ''}`}>
                <Avatar p={t} />
                <span className="grow">
                  <span className="row between nowrap"><strong>{fullName(t)} <ClassMark year={t.role === 'admin' ? null : t.grad_year} /></strong><span className="muted small nowrap">{ago(t.last_at)}</span></span>
                  <span className="inbox-last">{t.last_mine ? 'You: ' : ''}{t.last_body}</span>
                </span>
                {t.unread > 0 && <span className="dot num static" aria-label={`${t.unread} unread`}>{t.unread}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty icon="chat" title="No messages yet" text="Open someone's profile in the directory and press Message."><Link to="/directory" className="btn btn-primary">Go to the directory</Link></Empty>}
    </div>
  );
}

export function Thread() {
  const user = useRequire();
  const { id } = useParams();
  const { refreshCounts, toast } = useSession();
  const { data, error, reload, setData } = useData<Thread>(user ? `/messages/${id}` : null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (data) { refreshCounts(); end.current?.scrollIntoView({ block: 'end' }); } }, [data, refreshCounts]);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;

  const p = data.person;
  const blocked = user.role === 'student' && p.role === 'student';
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { const m = await api<Msg>(`/messages/${p.id}`, { body: text }); setData({ ...data, messages: [...data.messages, m] }); setText(''); }
    catch (x) { toast((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="wrap page narrow">
      <Link to="/messages" className="back"><Icon name="back" />Messages</Link>
      <div className="thread-head">
        <Avatar p={p} />
        <div className="grow">
          <h1 className="h2">{p.role === 'admin' ? fullName(p) : <Link to={`/people/${p.id}`}>{fullName(p)}</Link>} <ClassMark year={p.role === 'admin' ? null : p.grad_year} /></h1>
          <p className="muted small">{p.role === 'admin' ? 'Alder Bay alumni office' : p.role === 'student' ? 'Student' : roleLine(p) ?? 'Alumnus'}</p>
        </div>
      </div>
      <div className="thread panel" aria-live="polite">
        {data.messages.length === 0 && <p className="muted center">Say hello. Keep it short and say why you are writing.</p>}
        {data.messages.map((m) => (
          <div key={m.id} className={`bubble${m.from_id === user.id ? ' mine' : ''}`}>
            <p className="pre">{m.body}</p>
            <span className="bubble-t">{stamp(m.created_at)}{m.from_id === user.id && m.read_at ? ', seen' : ''}</span>
          </div>
        ))}
        <div ref={end} />
      </div>
      {blocked ? <p className="muted">Students can message alumni and the alumni office.</p> : (
        <form className="composer" onSubmit={send}>
          <label htmlFor="msg" className="sr-only">Message to {p.first_name}</label>
          <textarea id="msg" className="input" rows={2} maxLength={2000} placeholder={`Write to ${p.first_name}`} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }} />
          <button className="btn btn-primary" disabled={busy || !text.trim()}><Icon name="send" />Send</button>
        </form>
      )}
    </div>
  );
}
