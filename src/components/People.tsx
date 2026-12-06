import { Link } from 'react-router';
import { EVENT_KINDS, JOB_KINDS, type EventKind, type JobKind } from '../../shared/schema';
import { ago, fullName, monthDay, time } from '../lib/format';
import { Icon } from './Icon';
import { Avatar, Badge, ClassMark } from './ui';

export type Card = {
  id: string; first_name: string; last_name: string; role: string; grad_year: number; degree: string; major: string; headline: string | null;
  company: string | null; job_title: string | null; city: string | null; skills: string; open_to_mentor: number;
};

export const roleLine = (p: { job_title: string | null; company: string | null }) =>
  p.job_title && p.company ? `${p.job_title} at ${p.company}` : p.job_title ?? p.company ?? null;

export function PersonCard({ p }: { p: Card }) {
  const line = roleLine(p);
  return (
    <li className="pcard">
      <Avatar p={p} />
      <div className="pcard-body">
        <div className="pcard-top">
          <Link to={`/people/${p.id}`} className="pcard-name">{fullName(p)}</Link>
          <ClassMark year={p.grad_year} />
        </div>
        <p className="pcard-line">{p.role === 'student' ? `${p.major} student` : line ?? `${p.degree} ${p.major}`}</p>
        <p className="pcard-meta muted">
          {p.city && <span><Icon name="pin" />{p.city}</span>}
          {p.role !== 'student' && <span><Icon name="cap" />{p.degree} {p.major}</span>}
        </p>
        {p.open_to_mentor === 1 && <span className="tag tag-gold"><Icon name="compass" />Open to mentoring</span>}
      </div>
    </li>
  );
}

export type EventRow = { id: string; title: string; kind: EventKind; starts_at: number; ends_at?: number; location: string; capacity?: number; going?: number; waiting?: number; status?: string; my_status?: string | null };

export function EventItem({ e }: { e: EventRow }) {
  const md = monthDay(e.starts_at);
  const full = e.capacity !== undefined && e.going !== undefined && e.going >= e.capacity;
  return (
    <li className={`erow${e.status === 'cancelled' ? ' is-off' : ''}`}>
      <span className="cal" aria-hidden="true"><span className="cal-m">{md.m}</span><span className="cal-d num">{md.d}</span></span>
      <div className="erow-body">
        <Link to={`/events/${e.id}`} className="erow-title">{e.title}</Link>
        <p className="muted small">{EVENT_KINDS[e.kind]}, {time(e.starts_at)}. {e.location}</p>
        <div className="row tight">
          {e.status === 'cancelled' && <Badge status="cancelled" />}
          {e.my_status && e.status !== 'cancelled' && <Badge status={e.my_status} />}
          {!e.my_status && e.status !== 'cancelled' && full && <span className="tag">Full, waitlist open</span>}
          {e.going !== undefined && e.capacity !== undefined && e.status !== 'cancelled' && <span className="muted small num">{e.going} of {e.capacity} going</span>}
        </div>
      </div>
    </li>
  );
}

export type JobRow = { id: string; title: string; company: string; city: string; remote: number; kind: JobKind; created_at: number; status?: string; poster_first?: string; poster_last?: string; poster_year?: number | null };

export function JobItem({ j, showStatus }: { j: JobRow; showStatus?: boolean }) {
  return (
    <li className="jrow">
      <div>
        <Link to={`/jobs/${j.id}`} className="jrow-title">{j.title}</Link>
        <p className="muted small">{j.company}, {j.city}{j.remote ? ' or remote' : ''}</p>
      </div>
      <div className="jrow-side">
        <span className="tag">{JOB_KINDS[j.kind]}</span>
        {showStatus && j.status && <Badge status={j.status} />}
        <span className="muted small">{j.poster_first ? <>Posted by {j.poster_first} {j.poster_last} <ClassMark year={j.poster_year} />, </> : 'Posted '}{ago(j.created_at)}</span>
      </div>
    </li>
  );
}
