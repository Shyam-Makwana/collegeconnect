import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { DEGREES, MAJORS, type Me, type Role } from '../../shared/schema';
import { Icon } from '../components/Icon';
import { Button, DemoCode, Field, FormError } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { homeFor, useSession } from '../lib/session';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
type Challenge = { challenge: string; sent_to: string; demo_code?: string };

const REASON: Record<string, string> = { expired: 'Your session ended. Please sign in again.' };

export default function Auth({ mode }: { mode: Mode }) {
  const [p] = useSearchParams();
  const { token } = useParams();
  const nav = useNavigate();
  const { setUser, demo, toast } = useSession();
  const [f, setF] = useState<Record<string, string>>({ role: p.get('role') === 'alumnus' ? 'alumnus' : 'student', degree: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<Challenge | null>(null);
  const [done, setDone] = useState(false);
  const next = p.get('next');
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const signedIn = (u: Me) => { setUser(u); toast(`Welcome, ${u.first_name}`); nav(next && next.startsWith('/') && !next.startsWith('//') ? next : homeFor(u), { replace: true }); };
  const y = new Date().getFullYear();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErrs({}); setMsg(null);
    try { await fn(); } catch (e) { const x = e as ApiError; setErrs(x.fields ?? {}); setMsg(x.message); } finally { setBusy(false); }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (code) return signedIn(await api<Me>('/auth/verify', { challenge: code.challenge, code: f.code ?? '' }));
      if (mode === 'login') {
        const r = await api<Me & { verify?: Challenge }>('/auth/login', { email: f.email ?? '', password: f.password ?? '' });
        if (r.verify) { setCode(r.verify); return; }
        return signedIn(r);
      }
      if (mode === 'signup') { setCode(await api<Challenge>('/auth/signup', f)); return; }
      if (mode === 'forgot') { await api('/auth/forgot', { email: f.email ?? '' }); setDone(true); return; }
      await api('/auth/reset', { token, password: f.password ?? '' }); setDone(true);
    });
  };
  const resend = () => run(async () => { setCode(await api<Challenge>('/auth/resend', { challenge: code!.challenge })); toast('We sent a new code'); });
  const tryDemo = (r: Role) => run(async () => signedIn(await demo(r)));

  const title = code ? 'Check your email' : { login: 'Sign in', signup: 'Join the network', forgot: 'Reset your password', reset: 'Choose a new password' }[mode];
  return (
    <div className="wrap page auth">
      <div className="auth-card">
        <div><h1>{title}</h1>
          {!code && mode === 'login' && <p className="muted">New here? <Link to={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></p>}
          {!code && mode === 'signup' && <p className="muted">Already a member? <Link to="/login">Sign in</Link></p>}
        </div>
        {p.get('reason') && REASON[p.get('reason')!] && <div className="alert alert-info"><Icon name="info" /><span>{REASON[p.get('reason')!]}</span></div>}
        <form className="panel pad stack" onSubmit={submit} noValidate>
          <FormError msg={msg} />
          {done ? (
            <>
              <div className="alert alert-ok" role="status"><Icon name="check" /><span>{mode === 'forgot' ? 'If that email has an account, a reset link is on its way. It works for 1 hour.' : 'Your password is changed and every device was signed out.'}</span></div>
              <Link to="/login" className="btn btn-primary">Go to sign in</Link>
            </>
          ) : code ? (
            <>
              <p>We sent a 6 digit code to <strong>{code.sent_to}</strong>. It works for 10 minutes.</p>
              {code.demo_code && <DemoCode code={code.demo_code} />}
              <Field id="code" label="Code" error={errs.code}><input id="code" className="input code-input num" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={f.code ?? ''} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '') })} /></Field>
              <Button busy={busy}>Confirm email</Button>
              <div className="row between small"><button type="button" className="link" onClick={resend}>Send a new code</button><button type="button" className="link" onClick={() => { setCode(null); setF({ ...f, code: '' }); }}>Use another email</button></div>
            </>
          ) : (
            <>
              {mode === 'signup' && (
                <fieldset className="choice">
                  <legend className="sr-only">I am</legend>
                  <label><input type="radio" name="role" checked={f.role === 'student'} onChange={() => setF({ ...f, role: 'student' })} /><strong><Icon name="cap" />A student</strong><span>Find mentors, events and internships</span></label>
                  <label><input type="radio" name="role" checked={f.role === 'alumnus'} onChange={() => setF({ ...f, role: 'alumnus' })} /><strong><Icon name="briefcase" />A graduate</strong><span>An admin checks the class records first</span></label>
                </fieldset>
              )}
              {mode === 'signup' && (
                <div className="grid2">
                  <Field id="first_name" label="First name" error={errs.first_name}><input id="first_name" className="input" autoComplete="given-name" value={f.first_name ?? ''} onChange={set('first_name')} /></Field>
                  <Field id="last_name" label="Last name" error={errs.last_name}><input id="last_name" className="input" autoComplete="family-name" value={f.last_name ?? ''} onChange={set('last_name')} /></Field>
                </div>
              )}
              {mode !== 'reset' && <Field id="email" label="Email" error={errs.email}><input id="email" className="input" type="email" autoComplete="email" value={f.email ?? ''} onChange={set('email')} /></Field>}
              {(mode === 'signup' || mode === 'reset' || mode === 'login') && (
                <Field id="password" label={mode === 'reset' ? 'New password' : 'Password'} error={errs.password} hint={mode !== 'login' ? 'At least 10 characters' : <Link to="/forgot">Forgot your password?</Link>}>
                  <input id="password" className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password ?? ''} onChange={set('password')} />
                </Field>
              )}
              {mode === 'signup' && (
                <>
                  <div className="grid3">
                    <Field id="grad_year" label={f.role === 'student' ? 'Graduating in' : 'Class of'} error={errs.grad_year}>
                      <input id="grad_year" className="input num" inputMode="numeric" maxLength={4} placeholder={String(f.role === 'student' ? y + 2 : y - 6)} value={f.grad_year ?? ''} onChange={set('grad_year')} />
                    </Field>
                    <Field id="degree" label="Degree" error={errs.degree}>
                      <select id="degree" className="input" value={f.degree} onChange={set('degree')}><option value="">Pick one</option>{DEGREES.map((d) => <option key={d}>{d}</option>)}</select>
                    </Field>
                    <Field id="major" label="Major" error={errs.major}>
                      <input id="major" className="input" list="majors" value={f.major ?? ''} onChange={set('major')} />
                      <datalist id="majors">{MAJORS.map((m) => <option key={m} value={m} />)}</datalist>
                    </Field>
                  </div>
                  {f.role === 'alumnus' && (
                    <div className="grid2">
                      <Field id="job_title" label="Current title" error={errs.job_title} hint="Optional"><input id="job_title" className="input" autoComplete="organization-title" value={f.job_title ?? ''} onChange={set('job_title')} /></Field>
                      <Field id="company" label="Company" error={errs.company} hint="Optional"><input id="company" className="input" autoComplete="organization" value={f.company ?? ''} onChange={set('company')} /></Field>
                    </div>
                  )}
                </>
              )}
              <Button busy={busy}>{{ login: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Save new password' }[mode]}</Button>
            </>
          )}
        </form>
        {(mode === 'login' || mode === 'signup') && !code && (
          <div className="stack">
            <div className="or">or look around with a demo account</div>
            <div className="row center">
              <button className="btn btn-ghost btn-sm" onClick={() => tryDemo('student')} disabled={busy}>Student</button>
              <button className="btn btn-ghost btn-sm" onClick={() => tryDemo('alumnus')} disabled={busy}>Alumnus</button>
              <button className="btn btn-ghost btn-sm" onClick={() => tryDemo('admin')} disabled={busy}>Alumni office</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
