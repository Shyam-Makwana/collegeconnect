import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { Me, Role } from '../../shared/schema';
import { api, setSignedOutHandler } from './api';

type Counts = { notifications: number; messages: number };
type Ctx = {
  user: Me | null | undefined;
  setUser: (u: Me | null) => void;
  counts: Counts;
  refreshCounts: () => void;
  toast: (msg: string) => void;
  demo: (role: Role) => Promise<Me>;
  logout: () => Promise<void>;
};
const C = createContext<Ctx>(null!);
export const useSession = () => useContext(C);

export const homeFor = (u: Me) => (u.role === 'admin' ? '/admin' : '/home');

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null | undefined>(undefined);
  const [counts, setCounts] = useState<Counts>({ notifications: 0, messages: 0 });
  const [msg, setMsg] = useState<string | null>(null);
  const nav = useNavigate();

  useEffect(() => { api<Me | null>('/auth/me').then(setUser).catch(() => setUser(null)); }, []);

  const toast = useCallback((m: string) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 3600);
  }, []);

  useEffect(() => setSignedOutHandler(() => setUser((u) => {
    if (u) nav(`/login?reason=expired&next=${encodeURIComponent(location.pathname)}`, { replace: true });
    return null;
  })), [nav]);

  const refreshCounts = useCallback(() => {
    if (!user) return setCounts({ notifications: 0, messages: 0 });
    api<Counts>('/me/counts').then(setCounts).catch(() => {});
  }, [user]);

  useEffect(() => {
    refreshCounts();
    if (!user) return;
    const i = setInterval(() => document.visibilityState === 'visible' && refreshCounts(), 60_000);
    return () => clearInterval(i);
  }, [user, refreshCounts]);

  const demo = async (role: Role) => {
    const u = await api<Me>('/auth/demo', { role });
    setUser(u);
    return u;
  };
  const logout = async () => {
    await api('/auth/logout', {}).catch(() => {});
    setUser(null);
    nav('/', { replace: true });
    toast('You are signed out');
  };

  return (
    <C.Provider value={{ user, setUser, counts, refreshCounts, toast, demo, logout }}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </C.Provider>
  );
}

// Sends signed out visitors to sign in, then back. Optionally limits a page to some roles or to approved members.
export function useRequire(roles?: Role[], opts: { active?: boolean } = { active: true }) {
  const { user } = useSession();
  const nav = useNavigate();
  const allowed = !!user && (!roles || roles.includes(user.role)) && (!opts.active || user.status === 'active');
  useEffect(() => {
    if (user === null) nav(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    else if (user && !allowed) nav(user.status !== 'active' ? '/home' : homeFor(user), { replace: true });
  }, [user, nav, allowed]);
  return allowed ? user : null;
}

// Loads JSON for a page and exposes a reload.
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setError(null);
    api<T>(path).then((d) => live && setData(d)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [path, tick]);
  return { data, error, reload: () => setTick((t) => t + 1), setData };
}
