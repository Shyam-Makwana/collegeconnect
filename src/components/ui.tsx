import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { classMark } from '../../shared/schema';
import { initials } from '../lib/format';
import { Icon, type IconName } from './Icon';

export const Spinner = () => <span className="spinner" aria-hidden="true" />;

export function Button({ busy, children, className = 'btn btn-primary', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return <button className={className} disabled={busy || p.disabled} aria-busy={busy || undefined} {...p}>{busy ? <Spinner /> : null}{children}</button>;
}

export function Field({ label, error, hint, id, children, className }: { label: string; error?: string; hint?: ReactNode; id: string; children: ReactNode; className?: string }) {
  return (
    <div className={`field${error ? ' invalid' : ''}${className ? ' ' + className : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <span className="hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="err" id={`${id}-err`} role="alert">{error}</span>}
    </div>
  );
}

export function FormError({ msg }: { msg: string | null }) {
  return msg ? <div className="alert alert-err" role="alert"><Icon name="info" /><span>{msg}</span></div> : null;
}

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.icon-btn)')?.focus();
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; prev?.focus?.(); };
  }, []);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div className="dialog-head"><h2 id="dlg-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon = 'search', title, text, children }: { icon?: IconName; title: string; text?: string; children?: ReactNode }) {
  return <div className="empty"><span className="empty-ic"><Icon name={icon} /></span><p className="empty-t">{title}</p>{text && <p className="muted">{text}</p>}{children}</div>;
}

export function Skel({ h = 16, w = '100%' }: { h?: number; w?: string | number }) {
  return <div className="skel" style={{ height: h, width: w }} />;
}
export const PageSkel = () => <div className="wrap page" aria-busy="true" aria-label="Loading"><Skel h={34} w="40%" /><div className="gap" /><Skel h={160} /><div className="gap" /><Skel h={160} /></div>;
export const LoadError = ({ msg, retry }: { msg: string; retry?: () => void }) => (
  <div className="wrap page"><Empty icon="info" title="This page did not load" text={msg}>{retry && <button className="btn btn-ghost" onClick={retry}>Try again</button>}</Empty></div>
);

export function PageHead({ title, sub, back, children }: { title: ReactNode; sub?: ReactNode; back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {back && <Link to={back.to} className="back"><Icon name="back" />{back.label}</Link>}
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

const TONE: Record<string, string> = {
  active: 'b-ok', pending: 'b-amber', rejected: 'b-red', suspended: 'b-red', accepted: 'b-ok', declined: 'b-red', cancelled: '', ended: '',
  going: 'b-ok', waitlist: 'b-amber', open: 'b-ok', closed: '', removed: 'b-red', live: 'b-ok', student: 'b-blue', alumnus: 'b-maroon', admin: 'b-amber',
};
const LABEL: Record<string, string> = {
  active: 'Active', pending: 'Waiting for review', rejected: 'Not approved', suspended: 'Suspended', accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled', ended: 'Ended',
  going: 'Going', waitlist: 'On the waitlist', open: 'Open', closed: 'Closed', removed: 'Removed', live: 'On', student: 'Student', alumnus: 'Alumnus', admin: 'Admin',
};
export const Badge = ({ status, label }: { status: string; label?: string }) => <span className={`badge ${TONE[status] ?? ''}`}>{label ?? LABEL[status] ?? status}</span>;

// The class year as a pennant tab, like a varsity letter.
export const ClassMark = ({ year, size }: { year: number | null | undefined; size?: 'lg' }) =>
  year ? <span className={`mark${size ? ' mark-' + size : ''}`} title={`Class of ${year}`}><span className="sr-only">Class of </span><span aria-hidden="true">{classMark(year)}</span><span className="sr-only">{year}</span></span> : null;

export const Avatar = ({ p, size }: { p: { first_name: string; last_name: string; id?: string }; size?: 'lg' | 'sm' }) => {
  const hue = [...(p.id ?? p.first_name)].reduce((a, ch) => (a + ch.charCodeAt(0)) % 4, 0);
  return <span className={`avatar av-${hue}${size ? ' avatar-' + size : ''}`} aria-hidden="true">{initials(p)}</span>;
};

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: [T, string, number?][]; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map(([v, l, n]) => (
        <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}{n !== undefined && <span className="tab-n num">{n}</span>}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, to }: { label: string; value: ReactNode; sub?: ReactNode; to?: string }) {
  const inner = <><span className="stat-v num">{value}</span><span className="stat-l">{label}</span>{sub && <span className="stat-s">{sub}</span>}</>;
  return to ? <Link to={to} className="stat stat-link">{inner}</Link> : <div className="stat">{inner}</div>;
}

export function Bars({ data, label }: { data: { key: string; label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure className="bars" aria-label={label}>
      <div className="bars-plot">
        {data.map((d) => (
          <div key={d.key} className="bar-col" title={`${d.label}: ${d.value}`}>
            <span className="sr-only">{d.label}: {d.value}</span>
            <span className="bar-n num" aria-hidden="true">{d.value || ''}</span>
            <div className="bar" style={{ height: `${Math.max(d.value ? 4 : 0, (d.value / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="bars-x" aria-hidden="true">{data.map((d) => <span key={d.key}>{d.label}</span>)}</div>
    </figure>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Pages">
      <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><Icon name="back" />Previous</button>
      <span className="muted num">Page {page} of {pages}</span>
      <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next<Icon name="chevron" /></button>
    </nav>
  );
}

export const DemoCode = ({ code }: { code: string }) => (
  <div className="alert alert-info"><Icon name="info" /><span>Email is off on this copy, so here is your code: <strong className="num">{code}</strong>.</span></div>
);
