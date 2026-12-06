import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Icon } from '../components/Icon';
import { PersonCard, type Card } from '../components/People';
import { Empty, LoadError, PageHead, Pager, Skel } from '../components/ui';
import { qs } from '../lib/api';
import { plural } from '../lib/format';
import { useData, useRequire } from '../lib/session';

type Facet = { value: string; count: number };
type Facets = { years: { min: number; max: number } | null; degrees: Facet[]; majors: Facet[]; cities: Facet[]; companies: Facet[]; skills: Facet[] };
type Result = { items: Card[]; total: number; page: number; pages: number };
const KEYS = ['q', 'role', 'year_from', 'year_to', 'degree', 'major', 'company', 'city', 'skill', 'mentor', 'sort', 'page'] as const;

export default function Directory() {
  const user = useRequire();
  const [p, setP] = useSearchParams();
  const params = Object.fromEntries(KEYS.map((k) => [k, p.get(k) ?? ''])) as Record<(typeof KEYS)[number], string>;
  const { data, error, reload } = useData<Result>(user ? '/people' + qs(params) : null);
  const { data: facets } = useData<Facets>(user ? '/people/facets' : null);
  const [q, setQ] = useState(params.q);
  useEffect(() => setQ(params.q), [params.q]);
  if (!user) return null;

  const set = (patch: Partial<typeof params>) => {
    const next = new URLSearchParams(p);
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    if (!('page' in patch)) next.delete('page');
    setP(next, { replace: true });
  };
  const active = KEYS.filter((k) => !['sort', 'page', 'role'].includes(k) && params[k]).length;
  const students = params.role === 'student';
  const yearOpts = facets?.years ? Array.from({ length: facets.years.max - facets.years.min + 1 }, (_, i) => facets.years!.max - i) : [];
  const exportHref = '/api/admin/export.csv' + qs({ ...params, page: undefined, status: 'active', role: params.role || 'alumnus' });

  const filters = (
    <div className="filters stack">
      <div className="field">
        <label htmlFor="f-year-from">Class year</label>
        <div className="row tight nowrap">
          <select id="f-year-from" className="input" aria-label="From class year" value={params.year_from} onChange={(e) => set({ year_from: e.target.value })}><option value="">Any</option>{yearOpts.map((y) => <option key={y}>{y}</option>)}</select>
          <span className="muted">to</span>
          <select className="input" aria-label="To class year" value={params.year_to} onChange={(e) => set({ year_to: e.target.value })}><option value="">Any</option>{yearOpts.map((y) => <option key={y}>{y}</option>)}</select>
        </div>
      </div>
      <div className="field"><label htmlFor="f-degree">Degree</label>
        <select id="f-degree" className="input" value={params.degree} onChange={(e) => set({ degree: e.target.value })}><option value="">Any degree</option>{facets?.degrees.map((d) => <option key={d.value} value={d.value}>{d.value} ({d.count})</option>)}</select></div>
      <div className="field"><label htmlFor="f-major">Major</label>
        <select id="f-major" className="input" value={params.major} onChange={(e) => set({ major: e.target.value })}><option value="">Any major</option>{facets?.majors.map((d) => <option key={d.value} value={d.value}>{d.value} ({d.count})</option>)}</select></div>
      <div className="field"><label htmlFor="f-company">Company, now or before</label>
        <input id="f-company" className="input" list="f-companies" defaultValue={params.company} key={'c' + params.company} onBlur={(e) => e.target.value !== params.company && set({ company: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && set({ company: e.currentTarget.value })} />
        <datalist id="f-companies">{facets?.companies.map((c) => <option key={c.value} value={c.value} />)}</datalist></div>
      <div className="field"><label htmlFor="f-city">City</label>
        <input id="f-city" className="input" list="f-cities" defaultValue={params.city} key={'t' + params.city} onBlur={(e) => e.target.value !== params.city && set({ city: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && set({ city: e.currentTarget.value })} />
        <datalist id="f-cities">{facets?.cities.map((c) => <option key={c.value} value={c.value} />)}</datalist></div>
      <fieldset className="field chips-field">
        <legend>Skills</legend>
        <div className="chips">
          {facets?.skills.map((s) => (
            <button key={s.value} type="button" className={`chip${params.skill === s.value ? ' on' : ''}`} aria-pressed={params.skill === s.value} onClick={() => set({ skill: params.skill === s.value ? '' : s.value })}>{s.value}</button>
          ))}
        </div>
      </fieldset>
      {!students && <label className="check"><input type="checkbox" checked={params.mentor === '1'} onChange={(e) => set({ mentor: e.target.checked ? '1' : '' })} />Open to mentoring</label>}
      {active > 0 && <button className="link" onClick={() => setP(params.role ? { role: params.role } : {}, { replace: true })}>Clear all filters</button>}
    </div>
  );

  return (
    <div className="wrap page">
      <PageHead title="Directory" sub={data ? `${plural(data.total, students ? 'student' : 'graduate')}${active ? ' match your filters' : ' of Alder Bay College'}` : 'Search alumni by name, company, skill or class'}>
        {user.role === 'admin' && <a className="btn btn-ghost" href={exportHref} download><Icon name="download" />Export these as CSV</a>}
      </PageHead>
      <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q }); }}>
        <Icon name="search" />
        <input className="input" type="search" aria-label="Search the directory" placeholder="Name, company, title or skill" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary">Search</button>
      </form>
      <div className="dir">
        <aside className="dir-side" aria-label="Filters">
          <details className="filter-toggle" open={matchMedia('(min-width: 900px)').matches}>
            <summary><Icon name="filter" />Filters{active > 0 && <span className="tab-n num">{active}</span>}</summary>
            {filters}
          </details>
        </aside>
        <section className="dir-main" aria-label="Results">
          <div className="row between dir-bar">
            {user.role !== 'student' ? (
              <div className="seg" role="group" aria-label="Show">
                <button className={!students ? 'on' : ''} aria-pressed={!students} onClick={() => set({ role: '' })}>Alumni</button>
                <button className={students ? 'on' : ''} aria-pressed={students} onClick={() => set({ role: 'student' })}>Students</button>
              </div>
            ) : <span />}
            <label className="row tight nowrap small"><span className="muted">Sort</span>
              <select className="input input-sm" value={params.sort} onChange={(e) => set({ sort: e.target.value })}>
                <option value="">Last name</option><option value="newest">Newest class</option><option value="oldest">Oldest class</option><option value="recent">Recently joined</option>
              </select>
            </label>
          </div>
          {error ? <LoadError msg={error} retry={reload} /> : !data ? <div className="pgrid">{[1, 2, 3, 4].map((i) => <Skel key={i} h={120} />)}</div> : data.items.length ? (
            <>
              <ul className="pgrid">{data.items.map((x) => <PersonCard key={x.id} p={x} />)}</ul>
              <Pager page={data.page} pages={data.pages} onPage={(n) => { set({ page: String(n) }); window.scrollTo(0, 0); }} />
            </>
          ) : (
            <Empty icon="users" title="No one matches yet" text="Try fewer filters, or search a company someone used to work at.">
              <button className="btn btn-ghost" onClick={() => setP({}, { replace: true })}>Clear the search</button>
            </Empty>
          )}
        </section>
      </div>
    </div>
  );
}
