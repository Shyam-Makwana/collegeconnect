import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { EventItem, JobItem, PersonCard, roleLine, type Card, type EventRow, type JobRow } from '../components/People';
import { Avatar, Badge, Button, ClassMark, Empty, LoadError, PageSkel } from '../components/ui';
import { api } from '../lib/api';
import { ago, fullName } from '../lib/format';
import { useData, useRequire, useSession } from '../lib/session';

type Other = { id: string; other_id: string; first_name: string; last_name: string; topic: string; status?: string; company?: string | null; job_title?: string | null; grad_year?: number; major?: string; created_at?: number };
type HomeData = {
  pending?: true; events: EventRow[]; jobs: JobRow[]; unread_messages: number;
  mentors?: Other[]; suggested?: Card[]; requests?: Other[]; my_jobs?: (JobRow & { status: string })[]; classmates?: Card[];
};

export default function Home() {
  const user = useRequire(['student', 'alumnus'], { active: false });
  const { data, error, reload } = useData<HomeData>(user ? '/me/home' : null);
  if (!user) return null;
  if (error) return <LoadError msg={error} retry={reload} />;
  if (!data) return <PageSkel />;
  if (data.pending) return <Waiting />;

  return (
    <div className="wrap page">
      <div className="hello">
        <div>
          <h1>Hi, {user.first_name}</h1>
          <p className="muted">{user.role === 'student' ? <>Class of {user.grad_year}. Here is what is happening across the network.</> : <>Class of {user.grad_year}. Thanks for helping the next class.</>}</p>
        </div>
        <ClassMark year={user.grad_year} size="lg" />
      </div>

      {data.unread_messages > 0 && (
        <Link to="/messages" className="alert alert-info link-alert"><Icon name="chat" /><span>You have {data.unread_messages} unread {data.unread_messages === 1 ? 'message' : 'messages'}.</span><Icon name="chevron" /></Link>
      )}

      <div className="dash">
        <div className="dash-main">
          {user.role === 'alumnus' && (
            <section className="panel pad" aria-labelledby="req-t">
              <div className="panel-head"><h2 id="req-t">Students asking for your help</h2><Link to="/mentorship">All mentoring</Link></div>
              {data.requests!.length ? (
                <ul className="list">
                  {data.requests!.map((r) => (
                    <li key={r.id} className="list-row">
                      <Avatar p={{ ...r, id: r.other_id }} />
                      <div className="grow"><Link to={`/people/${r.other_id}`}><strong>{fullName(r)}</strong></Link> <ClassMark year={r.grad_year} /><p className="muted small">{r.topic}. Asked {ago(r.created_at!)}</p></div>
                      <Link to="/mentorship" className="btn btn-ghost btn-sm">Answer</Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">No requests waiting. Students can find you because your profile says you are open to mentoring.</p>}
            </section>
          )}
          {user.role === 'student' && (
            <section className="panel pad" aria-labelledby="men-t">
              <div className="panel-head"><h2 id="men-t">Your mentors</h2><Link to="/mentorship">All mentoring</Link></div>
              {data.mentors!.length ? (
                <ul className="list">
                  {data.mentors!.map((m) => (
                    <li key={m.id} className="list-row">
                      <Avatar p={{ ...m, id: m.other_id }} />
                      <div className="grow"><Link to={`/people/${m.other_id}`}><strong>{fullName(m)}</strong></Link><p className="muted small">{roleLine({ job_title: m.job_title ?? null, company: m.company ?? null })}. Topic: {m.topic}</p></div>
                      {m.status === 'accepted' ? <Link to={`/messages/${m.other_id}`} className="btn btn-ghost btn-sm">Message</Link> : <Badge status="pending" label="Waiting" />}
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">You have no mentors yet. Alumni below said they are happy to help.</p>}
            </section>
          )}

          <section className="panel pad" aria-labelledby="jobs-t">
            <div className="panel-head"><h2 id="jobs-t">New on the job board</h2><Link to="/jobs">All jobs</Link></div>
            {data.jobs.length ? <ul className="list">{data.jobs.map((j) => <JobItem key={j.id} j={j} />)}</ul> : <p className="muted">No open jobs right now.</p>}
          </section>

          {user.role === 'student' && data.suggested!.length > 0 && (
            <section aria-labelledby="sug-t">
              <div className="panel-head"><h2 id="sug-t">Alumni open to mentoring</h2><Link to="/directory?mentor=1">See all</Link></div>
              <ul className="pgrid">{data.suggested!.map((p) => <PersonCard key={p.id} p={p} />)}</ul>
            </section>
          )}
          {user.role === 'alumnus' && data.classmates!.length > 0 && (
            <section aria-labelledby="cls-t">
              <div className="panel-head"><h2 id="cls-t">Around your class</h2><Link to={`/directory?year_from=${(user.grad_year ?? 0) - 2}&year_to=${(user.grad_year ?? 0) + 2}`}>See all</Link></div>
              <ul className="pgrid">{data.classmates!.map((p) => <PersonCard key={p.id} p={p} />)}</ul>
            </section>
          )}
        </div>

        <aside className="dash-side">
          <section className="panel pad" aria-labelledby="ev-t">
            <div className="panel-head"><h2 id="ev-t">You are going</h2><Link to="/events">All events</Link></div>
            {data.events.length ? <ul className="list">{data.events.map((e) => <EventItem key={e.id} e={e} />)}</ul> : <Empty icon="calendar" title="Nothing yet" text="Find a reunion, talk or meetup."><Link to="/events" className="btn btn-ghost btn-sm">Browse events</Link></Empty>}
          </section>
          {user.role === 'alumnus' && (
            <section className="panel pad" aria-labelledby="mj-t">
              <div className="panel-head"><h2 id="mj-t">Your job posts</h2><Link to="/jobs/new">Post a job</Link></div>
              {data.my_jobs!.length ? (
                <ul className="list">{data.my_jobs!.map((j) => <li key={j.id} className="list-row"><div className="grow"><Link to={`/jobs/${j.id}`}>{j.title}</Link><p className="muted small">{j.company}</p></div><Badge status={j.status} /></li>)}</ul>
              ) : <p className="muted">Hiring? Post a role and students and alumni will see it first.</p>}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function Waiting() {
  const { user, setUser, toast } = useSession();
  const [busy, setBusy] = useState(false);
  const again = async () => {
    setBusy(true);
    try { setUser(await api('/me/review-again', {})); toast('Sent for review again'); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const rejected = user!.status === 'rejected';
  return (
    <div className="wrap page narrow">
      <div className="panel pad stack waiting">
        <ClassMark year={user!.grad_year} size="lg" />
        <h1>{rejected ? 'We could not confirm you yet' : 'Thanks for joining. You are almost in.'}</h1>
        {rejected ? (
          <>
            <p>The alumni office left this note:</p>
            <blockquote>{user!.review_note}</blockquote>
            <p>Fix your details on your profile, then ask for another review.</p>
            <div className="row"><Link to="/profile" className="btn btn-ghost">Edit my profile</Link><Button busy={busy} onClick={again}>Ask for another review</Button></div>
          </>
        ) : (
          <>
            <p>The alumni office checks every new graduate against the class records, usually within a day. You will get a note here and by email when you are in.</p>
            <p>While you wait, add your career history so classmates can find you.</p>
            <div className="row"><Link to="/profile" className="btn btn-primary">Fill in my profile</Link></div>
          </>
        )}
      </div>
    </div>
  );
}
