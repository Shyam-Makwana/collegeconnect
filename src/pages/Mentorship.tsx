import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { roleLine } from '../components/People';
import { Avatar, Badge, Button, ClassMark, Dialog, Empty, Field, FormError, LoadError, PageHead, PageSkel } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { ago, fullName } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type M = { id: string; topic: string; message: string; status: string; reply: string | null; created_at: number; updated_at: number; other_id: string; first_name: string; last_name: string; grad_year: number; major: string; company: string | null; job_title: string | null };

export default function Mentorship() {
  const user = useRequire(['student', 'alumnus']);
  const { toast } = useSession();
  const { data, error, reload } = useData<M[]>(user ? '/mentorship' : null);
  const [answer, setAnswer] = useState<{ m: M; decision: 'accepted' | 'declined' } | null>(null);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;

  const student = user.role === 'student';
  const groups: [string, string, M[]][] = [
    ['pending', student ? 'Waiting for an answer' : 'Asking for your help', data.filter((m) => m.status === 'pending')],
    ['accepted', student ? 'Your mentors' : 'Students you mentor', data.filter((m) => m.status === 'accepted')],
    ['past', 'Past requests', data.filter((m) => !['pending', 'accepted'].includes(m.status))],
  ];
  const close = async (m: M) => {
    const ask = m.status === 'pending' ? 'Take back this request?' : `End your mentorship with ${m.first_name}? They get a note.`;
    if (!confirm(ask)) return;
    try { await api(`/mentorship/${m.id}/close`, {}); toast(m.status === 'pending' ? 'Request taken back' : 'Mentorship ended'); reload(); } catch (x) { toast((x as Error).message); }
  };

  return (
    <div className="wrap page">
      <PageHead title="Mentoring" sub={student ? 'Ask graduates for advice on classes, internships and first jobs. You can have 3 requests waiting at once.' : 'Students ask for your time here. Say yes to the ones you can help.'}>
        {student ? <Link to="/directory?mentor=1" className="btn btn-primary"><Icon name="search" />Find a mentor</Link> : <Link to="/profile" className="btn btn-ghost">Mentoring settings</Link>}
      </PageHead>
      {data.length === 0 && (student
        ? <Empty icon="compass" title="No requests yet" text="Find an alumnus in your field who is open to mentoring and send a short note."><Link to="/directory?mentor=1" className="btn btn-primary">Find a mentor</Link></Empty>
        : <Empty icon="compass" title="No requests yet" text="Turn on mentoring in your profile so students can find you." />)}
      {groups.filter(([, , list]) => list.length).map(([key, title, list]) => (
        <section key={key} className="sec-tight" aria-labelledby={`g-${key}`}>
          <h2 id={`g-${key}`}>{title} <span className="muted num">{list.length}</span></h2>
          <ul className="mlist">
            {list.map((m) => (
              <li key={m.id} className={`mcard panel pad${key === 'past' ? ' is-off' : ''}`}>
                <div className="mcard-who">
                  <Avatar p={{ ...m, id: m.other_id }} />
                  <div className="grow">
                    <Link to={`/people/${m.other_id}`}><strong>{fullName(m)}</strong></Link> <ClassMark year={m.grad_year} />
                    <p className="muted small">{student ? roleLine(m) : `${m.major} student`}</p>
                  </div>
                  <Badge status={m.status} />
                </div>
                <p className="mcard-topic"><strong>{m.topic}</strong> <span className="muted small">asked {ago(m.created_at)}</span></p>
                <p className="pre quote">{m.message}</p>
                {m.reply && <p className="pre reply"><span className="muted small">{student ? `${m.first_name} replied` : 'You replied'}</span>{m.reply}</p>}
                <div className="row">
                  {!student && m.status === 'pending' && <>
                    <button className="btn btn-primary btn-sm" onClick={() => setAnswer({ m, decision: 'accepted' })}><Icon name="check" />Say yes</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setAnswer({ m, decision: 'declined' })}>Not right now</button>
                  </>}
                  {student && m.status === 'pending' && <button className="btn btn-ghost btn-sm" onClick={() => close(m)}>Take back request</button>}
                  {m.status === 'accepted' && <>
                    <Link to={`/messages/${m.other_id}`} className="btn btn-primary btn-sm"><Icon name="chat" />Message {m.first_name}</Link>
                    <button className="btn btn-ghost btn-sm" onClick={() => close(m)}>End mentorship</button>
                  </>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {answer && <AnswerDialog {...answer} onClose={() => setAnswer(null)} onDone={() => { setAnswer(null); reload(); }} />}
    </div>
  );
}

function AnswerDialog({ m, decision, onClose, onDone }: { m: M; decision: 'accepted' | 'declined'; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const [reply, setReply] = useState(decision === 'accepted' ? `Happy to help, ${m.first_name}. ` : '');
  const [msg, setMsg] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try { await api(`/mentorship/${m.id}/reply`, { decision, reply }); toast(decision === 'accepted' ? `You are now mentoring ${m.first_name}` : 'Request declined'); onDone(); }
    catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); } finally { setBusy(false); }
  };
  return (
    <Dialog title={decision === 'accepted' ? `Say yes to ${m.first_name}` : `Decline ${m.first_name}'s request`} onClose={onClose}>
      <form className="stack" onSubmit={send} noValidate>
        <FormError msg={msg} />
        <Field id="reply" label={`Note to ${m.first_name}`} error={errs.reply} hint={decision === 'accepted' ? 'Suggest a first step, like a time to talk.' : 'Optional. A kind word and another name to try helps a lot.'}>
          <textarea id="reply" className="input" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} />
        </Field>
        <div className="row end"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy} className={decision === 'accepted' ? 'btn btn-primary' : 'btn btn-danger'}>{decision === 'accepted' ? 'Say yes' : 'Decline request'}</Button></div>
      </form>
    </Dialog>
  );
}
