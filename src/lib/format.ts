const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', o);
const dWeek = f({ weekday: 'short', month: 'short', day: 'numeric' });
const dFull = f({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const tTime = f({ hour: 'numeric', minute: '2-digit' });
const dYear = f({ month: 'short', day: 'numeric', year: 'numeric' });
const mon = f({ month: 'short', timeZone: 'UTC' });
const mOnly = f({ month: 'short' });
const dOnly = f({ day: 'numeric' });

export const dayShort = (ms: number) => dWeek.format(ms);
export const dayFull = (ms: number) => dFull.format(ms);
export const time = (ms: number) => tTime.format(ms);
export const dateOf = (ms: number) => dYear.format(ms);
export const monthShort = (ym: string) => mon.format(new Date(ym + '-01T00:00:00Z'));
export const stamp = (ms: number) => `${dayShort(ms)}, ${time(ms)}`;
export const monthDay = (ms: number) => ({ m: mOnly.format(ms), d: dOnly.format(ms) });

export function ago(ms: number, now = Date.now()) {
  const m = Math.round((now - ms) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} ${d === 1 ? 'day' : 'days'} ago`;
  return dateOf(ms);
}

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const fullName = (p: { first_name: string; last_name: string }) => `${p.first_name} ${p.last_name}`;
export const initials = (p: { first_name: string; last_name: string }) => (p.first_name[0] ?? '') + (p.last_name[0] ?? '');
export const years = (a: number, b: number | null) => (b === null ? `${a} to now` : a === b ? String(a) : `${a} to ${b}`);
export const toLocalInput = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
