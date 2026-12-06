import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { EVENT_KINDS } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { EventItem, type EventRow } from '../components/People';
import { Avatar, Badge, Button, ClassMark, Dialog, Empty, Field, FormError, LoadError, PageHead, PageSkel, Tabs } from '../components/ui';
import { api, ApiError, qs } from '../lib/api';
import { dayFull, fullName, plural, time, toLocalInput } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Full = EventRow & { description: string; ends_at: number; capacity: number; going: number; waiting: number; status: string; attendees: { id: string; first_name: string; last_name: string; role: string; grad_year: number | null }[] };

export function Events() {
  const user = useRequire();
  const [p, setP] = useSearchParams();
  const when = (p.get('when') ?? 'upcoming') as 'upcoming' | 'mine' | 'past';
  const kind = p.get('kind') ?? '';
  const { data, error, reload } = useData<EventRow[]>(user ? '/events' + qs({ when, kind }) : null);
  const [creating, setCreating] = useState(false);
  if (!user) return null;
  const set = (k: string, v: string) => { const n = new URLSearchParams(p); v ? n.set(k, v) : n.delete(k); setP(n, { replace: true }); };

  return (
    <div className="wrap page">
      <PageHead title="Events" sub="Reunions, talks, career fairs and city meetups.">
        {user.role === 'admin' && <button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" />New event</button>}
      </PageHead>
      <div className="row between wraprow">
        <Tabs label="Which events" value={when} onChange={(v) => set('when', v === 'upcoming' ? '' : v)} items={[['upcoming', 'Coming up'], ['mine', 'I am going'], ['past', 'Past']]} />
        <select className="input input-sm auto" aria-label="Kind of event" value={kind} onChange={(e) => set('kind', e.target.value)}>
          <option value="">Every kind</option>{Object.entries(EVENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {error ? <LoadError msg={error} retry={reload} /> : !data ? <PageSkel /> : data.length ? (
        <ul className="list events">{data.map((e) => <EventItem key={e.id} e={e} />)}</ul>
      ) : <Empty icon="calendar" title={when === 'mine' ? 'You have not said yes to anything yet' : 'No events here'} text={when === 'mine' ? 'Pick an event that is coming up and say you are going.' : 'Try another kind or check back soon.'} />}
      {creating && <EventDialog onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />}
    </div>
  );
}

export function EventPage() {
  const user = useRequire();
  const { id } = useParams();
  const { toast } = useSession();
  const { data: e, error, reload } = useData<Full>(user ? `/events/${id}` : null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!e) return <PageSkel />;

  const past = (e.ends_at ?? 0) < Date.now();
  const full = e.going >= e.capacity;
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); toast(done); reload(); } catch (x) { toast((x as Error).message); } finally { setBusy(false); }
  };
  const rsvp = () => act(async () => { const r = await api<{ status: string }>(`/events/${e.id}/rsvp`, {}); if (r.status === 'waitlist') toast('The room is full, so you are on the waitlist'); }, 'You are going');
  const leave = () => act(() => api(`/events/${e.id}/rsvp`, undefined, 'DELETE'), e.my_status === 'waitlist' ? 'You left the waitlist' : 'You are no longer going');
  const cancel = () => confirm('Cancel this event for everyone? Everyone who said yes gets a note.') && act(() => api(`/events/${e.id}/cancel`, {}), 'Event cancelled');

  return (
    <div className="wrap page">
      <Link to="/events" className="back"><Icon name="back" />Events</Link>
      <div className="event-head">
        <div>
          <p className="kind">{EVENT_KINDS[e.kind]}</p>
          <h1>{e.title}</h1>
          <p className="profile-facts">
            <span><Icon name="calendar" />{dayFull(e.starts_at)}</span>
            <span><Icon name="clock" />{time(e.starts_at)} to {time(e.ends_at)}</span>
            <span><Icon name="pin" />{e.location}</span>
          </p>
        </div>
        <div className="rsvp panel pad stack">
          {e.status === 'cancelled' ? <Badge status="cancelled" label="This event was cancelled" /> : past ? <p className="muted">This event is over.</p> : (
            <>
              <p className="rsvp-n"><span className="num">{e.going}</span> of <span className="num">{e.capacity}</span> going{e.waiting > 0 && <span className="muted">, {e.waiting} waiting</span>}</p>
              <div className="meter" aria-hidden="true"><span style={{ width: `${Math.min(100, (e.going / e.capacity) * 100)}%` }} /></div>
              {e.my_status ? (
                <>
                  <Badge status={e.my_status} />
                  {e.my_status === 'waitlist' && <p className="small muted">If someone drops out, you get their spot and a note.</p>}
                  <Button className="btn btn-ghost" busy={busy} onClick={leave}>{e.my_status === 'waitlist' ? 'Leave the waitlist' : 'I can no longer go'}</Button>
                </>
              ) : <Button busy={busy} onClick={rsvp}>{full ? 'Join the waitlist' : 'I am going'}</Button>}
            </>
          )}
          {user.role === 'admin' && e.status === 'live' && !past && (
            <div className="row"><button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}><Icon name="edit" />Edit</button><button className="btn btn-danger btn-sm" onClick={cancel} disabled={busy}>Cancel event</button></div>
          )}
        </div>
      </div>
      <div className="profile-grid">
        <section className="panel pad" aria-labelledby="ed-t"><h2 id="ed-t">About this event</h2><p className="pre">{e.description}</p></section>
        <section className="panel pad" aria-labelledby="ea-t">
          <h2 id="ea-t">Who is going</h2>
          {e.attendees.length ? (
            <ul className="faces">
              {e.attendees.map((a) => (
                <li key={a.id}>
                  {a.role === 'student' && user.role === 'student' && a.id !== user.id
                    ? <span className="face"><Avatar p={a} size="sm" /><span>{fullName(a)}</span></span>
                    : <Link className="face" to={`/people/${a.id}`}><Avatar p={a} size="sm" /><span>{fullName(a)}</span><ClassMark year={a.grad_year} /></Link>}
                </li>
              ))}
            </ul>
          ) : <p className="muted">No one yet. Be the first.</p>}
          {e.going > e.attendees.length && <p className="muted small">and {plural(e.going - e.attendees.length, 'more person', 'more people')}</p>}
        </section>
      </div>
      {editing && <EventDialog e={e} onClose={() => setEditing(false)} onDone={() => { setEditing(false); reload(); }} />}
    </div>
  );
}

function EventDialog({ e, onClose, onDone }: { e?: Full; onClose: () => void; onDone: () => void }) {
  const { toast } = useSession();
  const start = e?.starts_at ?? Math.ceil((Date.now() + 14 * 86400_000) / 3600_000) * 3600_000;
  const [f, setF] = useState<Record<string, string>>({ title: e?.title ?? '', kind: e?.kind ?? 'networking', description: e?.description ?? '', location: e?.location ?? '',
    capacity: String(e?.capacity ?? 50), starts_at: toLocalInput(start), ends_at: toLocalInput(e?.ends_at ?? start + 2 * 3600_000) });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: ev.target.value });
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setBusy(true); setErrs({}); setMsg(null);
    const payload = { ...f, starts_at: new Date(f.starts_at).getTime() || 0, ends_at: new Date(f.ends_at).getTime() || 0 };
    try { await api(e ? `/events/${e.id}` : '/events', payload, e ? 'PUT' : 'POST'); toast(e ? 'Event saved' : 'Event created'); onDone(); }
    catch (x) { const a = x as ApiError; setErrs(a.fields); setMsg(a.message); }
    finally { setBusy(false); }
  };
  return (
    <Dialog title={e ? 'Edit event' : 'New event'} onClose={onClose} wide>
      <form className="stack" onSubmit={save} noValidate>
        <FormError msg={msg} />
        <Field id="e-title" label="Title" error={errs.title}><input id="e-title" className="input" value={f.title} onChange={set('title')} /></Field>
        <div className="grid2">
          <Field id="e-kind" label="Kind" error={errs.kind}><select id="e-kind" className="input" value={f.kind} onChange={set('kind')}>{Object.entries(EVENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field id="e-cap" label="Room size" error={errs.capacity}><input id="e-cap" className="input num" inputMode="numeric" value={f.capacity} onChange={set('capacity')} /></Field>
        </div>
        <div className="grid2">
          <Field id="e-start" label="Starts" error={errs.starts_at}><input id="e-start" className="input" type="datetime-local" value={f.starts_at} onChange={set('starts_at')} /></Field>
          <Field id="e-end" label="Ends" error={errs.ends_at}><input id="e-end" className="input" type="datetime-local" value={f.ends_at} onChange={set('ends_at')} /></Field>
        </div>
        <Field id="e-loc" label="Where" error={errs.location}><input id="e-loc" className="input" value={f.location} onChange={set('location')} /></Field>
        <Field id="e-desc" label="Description" error={errs.description}><textarea id="e-desc" className="input" rows={5} value={f.description} onChange={set('description')} /></Field>
        <div className="row end"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><Button busy={busy}>{e ? 'Save event' : 'Create event'}</Button></div>
      </form>
    </Dialog>
  );
}

