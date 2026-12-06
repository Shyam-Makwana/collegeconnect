import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import type { Me } from '../../shared/schema';
import { homeFor, useSession } from '../lib/session';
import { Icon, Logo, type IconName } from './Icon';
import { Avatar, PageSkel } from './ui';

export function useTheme() {
  const [theme, setTheme] = useState<string | undefined>(() => document.documentElement.dataset.theme);
  const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const toggle = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('cc-theme', next); } catch { /* private mode */ }
    setTheme(next);
  };
  return { dark, toggle };
}

type Item = { to: string; label: string; short?: string; icon: IconName; end?: boolean };
export const ROLE_LABEL = { student: 'Student', alumnus: 'Alumnus', admin: 'Alumni office' } as const;

export function navFor(u: Me): Item[] {
  if (u.status !== 'active') return [{ to: '/home', label: 'Home', icon: 'home' }, { to: '/profile', label: 'Profile', icon: 'user' }];
  if (u.role === 'admin') return [
    { to: '/admin', label: 'Overview', icon: 'chart', end: true }, { to: '/admin/review', label: 'Review', icon: 'shield' },
    { to: '/admin/people', label: 'Records', icon: 'users' }, { to: '/events', label: 'Events', icon: 'calendar' }, { to: '/jobs', label: 'Jobs', icon: 'briefcase' },
  ];
  return [
    { to: '/home', label: 'Home', icon: 'home' }, { to: '/directory', label: 'Directory', short: 'People', icon: 'users' },
    { to: '/events', label: 'Events', icon: 'calendar' }, { to: '/jobs', label: 'Jobs', icon: 'briefcase' }, { to: '/mentorship', label: 'Mentoring', short: 'Mentors', icon: 'compass' },
  ];
}

function AccountMenu({ user }: { user: Me }) {
  const { logout } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const c = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', c); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', c); document.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button className="who" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}>
        <Avatar p={user} size="sm" />
        <span className="who-t"><strong>{user.first_name}</strong><span>{ROLE_LABEL[user.role]}</span></span>
        <Icon name="down" />
      </button>
      {open && (
        <div className="menu-pop" role="menu">
          {user.role !== 'admin' && <Link role="menuitem" to="/profile"><Icon name="user" />Edit my profile</Link>}
          {user.role !== 'admin' && user.status === 'active' && <Link role="menuitem" to={`/people/${user.id}`}><Icon name="cap" />See my public profile</Link>}
          {user.role === 'admin' && <Link role="menuitem" to="/directory"><Icon name="users" />Directory</Link>}
          {user.role === 'admin' && <Link role="menuitem" to="/admin/audit"><Icon name="shield" />Activity log</Link>}
          <Link role="menuitem" to="/notifications"><Icon name="bell" />Notifications</Link>
          <Link role="menuitem" to="/account"><Icon name="shield" />Password and sign in</Link>
          <button role="menuitem" onClick={() => logout()}><Icon name="logout" />Sign out</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, counts } = useSession();
  const { dark, toggle } = useTheme();
  const { pathname } = useLocation();
  useEffect(() => { if (!location.hash) window.scrollTo(0, 0); }, [pathname]);
  const nav = user ? navFor(user) : null;

  return (
    <div className={`shell${nav ? ' signed-in' : ''}`}>
      <a href="#main" className="skip">Skip to content</a>
      <header className="top">
        <div className="wrap top-in">
          <Link to={user ? homeFor(user) : '/'} className="brand" aria-label="CollegeConnect home"><Logo /><span className="brand-t"><strong>CollegeConnect</strong><span>Alder Bay College</span></span></Link>
          <nav className="top-nav" aria-label="Main">
            {nav ? nav.map((i) => <NavLink key={i.to} to={i.to} end={i.end}>{i.label}</NavLink>) : (
              <><NavLink to="/about">How it works</NavLink><a href="/#try">Try it</a></>
            )}
          </nav>
          <div className="top-actions">
            <button className="icon-btn" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}><Icon name={dark ? 'sun' : 'moon'} /></button>
            {user?.status === 'active' && <Link to="/messages" className="icon-btn" aria-label={`Messages${counts.messages ? `, ${counts.messages} unread` : ''}`}><Icon name="chat" />{counts.messages > 0 && <span className="dot num">{counts.messages > 9 ? '9+' : counts.messages}</span>}</Link>}
            {user && <Link to="/notifications" className="icon-btn" aria-label={`Notifications${counts.notifications ? `, ${counts.notifications} unread` : ''}`}><Icon name="bell" />{counts.notifications > 0 && <span className="dot num">{counts.notifications > 9 ? '9+' : counts.notifications}</span>}</Link>}
            {user ? <AccountMenu user={user} /> : user === null && (
              <><Link to="/login" className="btn btn-ghost btn-sm">Sign in</Link><Link to="/signup" className="btn btn-primary btn-sm hide-xs">Join</Link></>
            )}
          </div>
        </div>
      </header>
      {user?.is_demo === 1 && (
        <div className="demo-bar"><div className="wrap">
          <span>You are looking around as {user.first_name}, {user.role === 'admin' ? 'from the alumni office' : `a ${ROLE_LABEL[user.role].toLowerCase()}`}. Demo data resets every night.</span>
          <a href="/#try">Switch role</a>
        </div></div>
      )}
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<PageSkel />}><Outlet /></Suspense>
      </main>
      <footer className="foot">
        <div className="wrap foot-in">
          <div className="foot-brand">
            <Link to="/" className="brand"><Logo /><span className="brand-t"><strong>CollegeConnect</strong><span>Alder Bay College</span></span></Link>
            <p>Started as a college project. Alder Bay College and everyone in it are made up.</p>
          </div>
          <nav aria-label="More" className="foot-links">
            <Link to="/about">How it works</Link>
            <a href="https://github.com/Shyam-Makwana/collegeconnect" target="_blank" rel="noreferrer">GitHub</a>
            <a href="https://shyammakwana.com" target="_blank" rel="noreferrer">shyammakwana.com</a>
          </nav>
        </div>
      </footer>
      {nav && (
        <nav className="tabbar" aria-label="Main">
          {nav.map((i) => <NavLink key={i.to} to={i.to} end={i.end}><Icon name={i.icon} />{i.short ?? i.label}</NavLink>)}
        </nav>
      )}
    </div>
  );
}
