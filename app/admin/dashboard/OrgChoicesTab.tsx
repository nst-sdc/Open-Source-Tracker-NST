'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Spread, UserChoices } from '@/lib/org-choices-shared';

interface RosterEntry { github: string; name?: string; campus?: string; year?: string }
interface Report { max: number; people: UserChoices[]; spread: Spread; roster?: RosterEntry[] }
interface StudentRow { github: string; name?: string; campus?: string; year?: string; orgs: UserChoices['orgs'] }

function Tile({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="bg-panel border border-line rounded-xl px-4 py-3">
      <div className="text-ink-soft text-xs">{label}</div>
      <div className="text-ink text-2xl font-[600] tabular-nums mt-0.5">{value}</div>
      {note && <div className="text-ink-soft text-xs mt-0.5">{note}</div>}
    </div>
  );
}

/**
 * Who chose which organisations ("My organisations" on the organisations
 * page), as a table of students or a table of organisations, to see how the choices are spread.
 * An admin can remove a choice; adding is only ever done by the person.
 */
export default function OrgChoicesTab() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'people' | 'orgs'>('people');
  const [show, setShow] = useState<'all' | 'chose' | 'none'>('all');
  const [query, setQuery] = useState('');
  const [campus, setCampus] = useState('');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/org-choices');
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Could not load the choices.'); return; }
      setReport(d as Report); setError(null);
    } catch {
      setError('Could not load the choices.');
    }
  }, []);
  useEffect(() => { queueMicrotask(load); }, [load]);

  const remove = async (github: string, org: string, name: string) => {
    if (!window.confirm(`Remove ${name} from ${github}'s organisations?`)) return;
    setBusy(`${github}/${org}`);
    try {
      const r = await fetch(`/api/admin/org-choices?github=${encodeURIComponent(github)}&org=${encodeURIComponent(org)}`, { method: 'DELETE' });
      if (!r.ok) setError(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not remove it.');
      await load();
    } finally {
      setBusy(null);
    }
  };

  const q = query.trim().toLowerCase();
  // Every student on the roster, with what they chose; anyone who chose but is no longer on the roster is kept at the end.
  const students = useMemo<StudentRow[]>(() => {
    const chosen = new Map((report?.people ?? []).map((p) => [p.github.toLowerCase(), p]));
    const rows: StudentRow[] = (report?.roster ?? []).map((r) => {
      const c = chosen.get(r.github.toLowerCase());
      chosen.delete(r.github.toLowerCase());
      return { ...r, name: r.name || c?.name, orgs: c?.orgs ?? [] };
    });
    for (const c of chosen.values()) rows.push({ github: c.github, name: c.name, orgs: c.orgs });
    return rows.sort((a, b) => b.orgs.length - a.orgs.length || (a.name || a.github).localeCompare(b.name || b.github));
  }, [report]);
  const inGroup = useCallback((p: { campus?: string; year?: string }) => (!campus || (p.campus ?? 'none') === campus) && (!year || (p.year ?? 'none') === year), [campus, year]);
  const group = useMemo(() => students.filter(inGroup), [students, inGroup]);
  const campuses = useMemo(() => [...new Set(students.map((p) => p.campus).filter((c): c is string => !!c))].sort(), [students]);
  // All four years are always offered, even when the roster has nobody in one of them yet.
  const years = useMemo(() => [...new Set(['1st year', '2nd year', '3rd year', '4th year', ...students.map((p) => p.year).filter((y): y is string => !!y)])].sort(), [students]);
  // The organisations table counts only the students in the chosen campus and year.
  const orgs = useMemo(() => {
    const logins = new Set(group.map((p) => p.github.toLowerCase()));
    return (report?.spread.orgs ?? [])
      .map((o) => ({ ...o, people: o.people.filter((p) => logins.has(p.toLowerCase())) }))
      .filter((o) => o.people.length > 0 && (!q || o.name.toLowerCase().includes(q) || o.login.toLowerCase().includes(q) || o.people.some((p) => p.toLowerCase().includes(q))))
      .sort((a, b) => b.people.length - a.people.length || a.name.localeCompare(b.name));
  }, [report, q, group]);
  const people = useMemo(() => group.filter((p) => (show === 'all' || (show === 'chose') === p.orgs.length > 0)
    && (!q || p.github.toLowerCase().includes(q) || (p.name ?? '').toLowerCase().includes(q) || (p.campus ?? '').toLowerCase().includes(q) || p.orgs.some((o) => o.name.toLowerCase().includes(q) || o.login.toLowerCase().includes(q)))), [group, q, show]);
  const waiting = group.filter((p) => p.orgs.length === 0).length;

  if (error && !report) return <p className="text-sm text-error-600">{error}</p>;
  if (!report) return <p className="text-sm text-ink-soft">Loading choices…</p>;
  const s = report.spread;
  const most = orgs[0]?.people.length ?? 0;
  const chose = group.length - waiting;
  const sel = 'bg-ground border border-line rounded-lg px-2 py-1.5 text-sm text-ink cursor-pointer';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-ink font-[650] text-lg">Organisation choices</h2>
        <p className="text-ink-soft text-sm mt-1 max-w-3xl">What each signed-in person added to &ldquo;My organisations&rdquo; on the organisations page, up to {report.max} each. Use it to see whether people are spreading out or crowding into the same few organisations.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Tile label="People who chose" value={s.people} />
        <Tile label="Choices in total" value={s.picks} note={s.people ? `${(s.picks / s.people).toFixed(1)} a person` : undefined} />
        <Tile label="Organisations chosen" value={s.orgs.length} />
        <Tile label="Chosen by one person only" value={s.soloOrgs} note={s.orgs.length ? `${Math.round((s.soloOrgs / s.orgs.length) * 100)}% of the organisations` : undefined} />
        <Tile label="In the three most chosen" value={`${s.topThreeShare}%`} note="share of all choices" />
      </div>

      {error && <p role="alert" className="text-sm text-error-600">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-line overflow-hidden text-xs font-[600]" role="group" aria-label="Show the table of">
          {(['people', 'orgs'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`px-3 py-1.5 cursor-pointer transition-colors ${view === v ? 'bg-brand-500 text-white' : 'bg-ground text-ink-mid hover:text-ink'}`}>
              {v === 'orgs' ? 'Organisations' : 'Students'}
            </button>
          ))}
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a person or an organisation" aria-label="Find a person or an organisation"
          className="bg-ground border border-line rounded-lg px-3 py-1.5 text-sm text-ink w-64 focus:outline-none focus:border-brand-300" />
        <select value={campus} onChange={(e) => setCampus(e.target.value)} aria-label="Campus" className={sel}>
          <option value="">All campuses</option>
          {campuses.map((c) => <option key={c} value={c}>{c}</option>)}
          <option value="none">No campus set</option>
        </select>
        <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year" className={sel}>
          <option value="">All years</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
          <option value="none">No year set</option>
        </select>
        {view === 'people' && (
          <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Which students to list" className="bg-ground border border-line rounded-lg px-2 py-1.5 text-sm text-ink cursor-pointer">
            <option value="all">All students ({group.length})</option>
            <option value="chose">Have chosen ({chose})</option>
            <option value="none">Nothing chosen yet ({waiting})</option>
          </select>
        )}
        <button type="button" onClick={load} className="text-xs font-[600] text-brand-600 hover:underline underline-offset-2 cursor-pointer">Refresh</button>
      </div>

      <p className="text-sm text-ink-mid" aria-live="polite">
        <span className="font-[650] text-ink tabular-nums">{chose}</span> of <span className="tabular-nums">{group.length}</span> students{campus || year ? ` in ${[campus === 'none' ? 'no campus set' : campus, year === 'none' ? 'no year set' : year].filter(Boolean).join(', ')}` : ''} have chosen{group.length ? ` (${Math.round((chose / group.length) * 100)}%)` : ''}; <span className="tabular-nums">{waiting}</span> have not.
      </p>

      {view === 'orgs' && orgs.length === 0 ? (
        <p className="text-sm text-ink-soft">No organisation chosen here yet.</p>
      ) : view === 'orgs' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-ink-faint border-b border-line">
                <th className="text-left font-[600] py-2 pr-3">Organisation</th>
                <th className="text-right font-[600] px-3 w-20">People</th>
                <th className="text-left font-[600] pl-3">Who</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.login} className="border-b border-line/60 align-top">
                  <td className="py-2 pr-3">
                    <a href={`/organizations?q=${encodeURIComponent(o.name)}`} target="_blank" rel="noopener noreferrer" className="font-[600] text-ink hover:text-brand-600">{o.name}</a>
                    <div className="text-[11px] text-ink-faint">{o.login}</div>
                  </td>
                  <td className="px-3 text-right tabular-nums">
                    <div className="font-[650] text-ink">{o.people.length}</div>
                    <div className="mt-1 h-1.5 rounded-full bg-panel-2 overflow-hidden" aria-hidden="true"><div className="h-full bg-brand-500" style={{ width: `${most ? (o.people.length / most) * 100 : 0}%` }} /></div>
                  </td>
                  <td className="pl-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {o.people.map((p) => (
                        <span key={p} className="inline-flex items-center gap-1 rounded-full border border-line bg-ground text-xs text-ink-mid pl-2 pr-1 py-0.5">
                          <a href={`/contributors/${encodeURIComponent(p)}`} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600">{p}</a>
                          <button type="button" onClick={() => remove(p, o.login, o.name)} disabled={busy === `${p}/${o.login}`} aria-label={`Remove ${o.name} from ${p}`} title="Remove this choice" className="w-4 h-4 inline-flex items-center justify-center rounded-full text-ink-faint hover:text-error-600 hover:bg-panel cursor-pointer disabled:opacity-50">×</button>
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-ink-faint border-b border-line">
                <th className="text-left font-[600] py-2 pr-3">Student</th>
                <th className="text-left font-[600] px-3">Campus</th>
                <th className="text-left font-[600] px-3">Year</th>
                <th className="text-right font-[600] px-3 w-20">Chosen</th>
                <th className="text-left font-[600] pl-3">Organisations</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.github} className="border-b border-line/60 align-top">
                  <td className="py-2 pr-3">
                    <a href={`/contributors/${encodeURIComponent(p.github)}`} target="_blank" rel="noopener noreferrer" className="font-[600] text-ink hover:text-brand-600">{p.name || p.github}</a>
                    <div className="text-[11px] text-ink-faint">@{p.github}</div>
                  </td>
                  <td className="px-3 py-2 text-ink-mid whitespace-nowrap">{p.campus ?? '—'}</td>
                  <td className="px-3 py-2 text-ink-mid whitespace-nowrap">{p.year ?? '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-[650] text-ink whitespace-nowrap">{p.orgs.length} <span className="text-ink-faint font-[500]">of {report.max}</span></td>
                  <td className="pl-3 py-2">
                    {p.orgs.length === 0 && <span className="text-xs text-ink-faint">Nothing chosen yet</span>}
                    <div className="flex flex-wrap gap-1.5">
                      {p.orgs.map((o) => (
                        <span key={o.login} className="inline-flex items-center gap-1 rounded-full border border-line bg-ground text-xs text-ink-mid pl-2 pr-1 py-0.5">
                          {o.name}
                          <button type="button" onClick={() => remove(p.github, o.login, o.name)} disabled={busy === `${p.github}/${o.login}`} aria-label={`Remove ${o.name} from ${p.github}`} title="Remove this choice" className="w-4 h-4 inline-flex items-center justify-center rounded-full text-ink-faint hover:text-error-600 hover:bg-panel cursor-pointer disabled:opacity-50">×</button>
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
              {people.length === 0 && <tr><td colSpan={5} className="py-4 text-sm text-ink-soft">No student matches.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
