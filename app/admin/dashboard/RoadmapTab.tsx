'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ROADMAPS, PHASE_LABEL } from '@/lib/roadmap';
import { type RoadmapProgress } from '@/lib/roadmap-progress-shared';
import { EMPTY_EVIDENCE, describeOrg, placementOf, type Evidence, type Ticks } from '@/lib/roadmap-checks';

interface RosterEntry { github: string; name?: string; campus?: string; year?: string }
interface Report { people: RoadmapProgress[]; roster: RosterEntry[]; evidence?: Record<string, Evidence>; partial?: boolean }
interface Row extends RosterEntry { progress: RoadmapProgress | null }

/**
 * Where every student is on their roadmap: which programme they follow,
 * the step they are on, and how many steps are done. Students tick steps on
 * /roadmap themselves; this view only reads.
 */
export default function RoadmapTab() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [program, setProgram] = useState(ROADMAPS[0].id);
  const [show, setShow] = useState<'all' | 'started' | 'none'>('all');
  const [query, setQuery] = useState('');
  const [campus, setCampus] = useState('');
  const [year, setYear] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/roadmap');
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Could not load progress.'); return; }
      setReport(d as Report); setError(null);
    } catch {
      setError('Could not load progress.');
    }
  }, []);
  useEffect(() => { queueMicrotask(load); }, [load]);

  const roadmap = ROADMAPS.find((r) => r.id === program) ?? ROADMAPS[0];
  const rows = useMemo<Row[]>(() => {
    const byLogin = new Map((report?.people ?? []).map((p) => [p.github.toLowerCase(), p]));
    const out: Row[] = (report?.roster ?? []).map((r) => {
      const p = byLogin.get(r.github.toLowerCase()) ?? null;
      byLogin.delete(r.github.toLowerCase());
      return { ...r, name: r.name || p?.name, progress: p };
    });
    for (const p of byLogin.values()) out.push({ github: p.github, name: p.name, progress: p });
    return out;
  }, [report]);

  const evOf = useCallback((r: Row): Evidence => report?.evidence?.[r.github.toLowerCase()] ?? EMPTY_EVIDENCE, [report]);
  const ticksOf = useCallback((r: Row): Ticks => ({ done: r.progress?.done?.[roadmap.id] ?? [], checks: r.progress?.checks ?? [], orgChecks: r.progress?.orgChecks ?? {} }), [roadmap.id]);
  const placeOf = useCallback((r: Row) => placementOf(roadmap, evOf(r), ticksOf(r)), [roadmap, evOf, ticksOf]);
  const doneOf = useCallback((r: Row) => ticksOf(r).done, [ticksOf]);
  const inGroup = useCallback((r: Row) => (!campus || (r.campus ?? 'none') === campus) && (!year || (r.year ?? 'none') === year), [campus, year]);
  const group = useMemo(() => rows.filter(inGroup), [rows, inGroup]);
  // Started: ticked something on this roadmap, follow it, or picked organisations (their checklist and GitHub evidence count).
  const started = group.filter((r) => doneOf(r).length > 0 || r.progress?.program === roadmap.id || !!report?.evidence?.[r.github.toLowerCase()]);

  // How many students are on each step of this roadmap (the first step they have not done).
  const funnel = useMemo(() => roadmap.steps.map((s, i) => ({
    step: s, number: i + 1,
    count: started.filter((r) => placeOf(r).current?.id === s.id).length,
  })), [roadmap, started, placeOf]);
  const finished = started.filter((r) => placeOf(r).current === null).length;
  const most = Math.max(1, ...funnel.map((f) => f.count), finished);

  const q = query.trim().toLowerCase();
  const list = group
    .filter((r) => { const s = started.includes(r); return show === 'all' || (show === 'started') === s; })
    .filter((r) => !q || r.github.toLowerCase().includes(q) || (r.name ?? '').toLowerCase().includes(q))
    .sort((a, b) => placeOf(b).doneCount - placeOf(a).doneCount || (a.name || a.github).localeCompare(b.name || b.github));

  const campuses = useMemo(() => [...new Set(rows.map((r) => r.campus).filter((c): c is string => !!c))].sort(), [rows]);
  const years = useMemo(() => [...new Set(['1st year', '2nd year', '3rd year', '4th year', ...rows.map((r) => r.year).filter((y): y is string => !!y)])].sort(), [rows]);
  const sel = 'bg-ground border border-line rounded-lg px-2 py-1.5 text-sm text-ink cursor-pointer';

  if (error && !report) return <p className="text-sm text-error-600">{error}</p>;
  if (!report) return <p className="text-sm text-ink-soft">Loading progress…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-ink font-[650] text-lg">Roadmap progress</h2>
        <p className="text-ink-soft text-sm mt-1 max-w-3xl">Where each student is on the <a href="/roadmap" target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">roadmap</a>. Students answer checkpoints for each of their organisations; pull requests, merges and issues on GitHub tick themselves, and a student whose activity puts them further along is placed there, with earlier unanswered steps flagged to cross-check.</p>
        {report.partial && <p className="text-xs text-warning-600 mt-1">Some stored profiles could not be read just now, so GitHub evidence is missing; steps show from what students ticked. Refresh to retry.</p>}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Roadmap">
        {ROADMAPS.map((r) => {
          const n = rows.filter((x) => (x.progress?.done?.[r.id]?.length ?? 0) > 0 || x.progress?.program === r.id).length;
          return (
            <button key={r.id} type="button" aria-pressed={r.id === program} onClick={() => setProgram(r.id)}
              className={`text-xs font-[600] px-3 py-1.5 rounded-lg border cursor-pointer ${r.id === program ? 'bg-brand-500 text-white border-brand-500' : 'bg-ground text-ink-mid border-line hover:text-ink'}`}>
              {r.short}{r.track ? ` (${r.track})` : ''} <span className="tabular-nums opacity-80">{n}</span>
            </button>
          );
        })}
      </div>

      <section className="bg-panel border border-line rounded-xl p-4">
        <h3 className="text-sm font-[650] text-ink mb-3">Students on each step <span className="text-ink-soft font-[500]">({started.length} following {roadmap.short}{roadmap.track ? ` ${roadmap.track}` : ''})</span></h3>
        <ol className="space-y-1.5">
          {funnel.map((f) => (
            <li key={f.step.id} className="grid grid-cols-[2rem_1fr_3rem] items-center gap-2 text-sm">
              <span className="text-ink-faint tabular-nums text-right">{f.number}</span>
              <div className="min-w-0">
                <div className="flex justify-between gap-2 text-xs text-ink-mid"><span className="truncate">{f.step.title}</span><span className="text-ink-faint shrink-0">{PHASE_LABEL[f.step.phase]}</span></div>
                <div className="h-1.5 rounded-full bg-panel-2 overflow-hidden mt-0.5" aria-hidden="true"><div className="h-full bg-brand-500" style={{ width: `${(f.count / most) * 100}%` }} /></div>
              </div>
              <span className="tabular-nums font-[650] text-ink text-right">{f.count}</span>
            </li>
          ))}
          <li className="grid grid-cols-[2rem_1fr_3rem] items-center gap-2 text-sm">
            <span className="text-success-600 text-right">✓</span>
            <div className="text-xs text-ink-mid">Every step done</div>
            <span className="tabular-nums font-[650] text-success-600 text-right">{finished}</span>
          </li>
        </ol>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a student" aria-label="Find a student"
          className="bg-ground border border-line rounded-lg px-3 py-1.5 text-sm text-ink w-56 focus:outline-none focus:border-brand-300" />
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
        <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Which students to list" className={sel}>
          <option value="all">All students ({group.length})</option>
          <option value="started">Following this roadmap ({started.length})</option>
          <option value="none">Not started ({group.length - started.length})</option>
        </select>
        <button type="button" onClick={load} className="text-xs font-[600] text-brand-600 hover:underline underline-offset-2 cursor-pointer">Refresh</button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-ink-faint border-b border-line">
              <th className="text-left font-[600] py-2 pr-3">Student</th>
              <th className="text-left font-[600] px-3">Campus</th>
              <th className="text-left font-[600] px-3">Year</th>
              <th className="text-left font-[600] px-3">Current step</th>
              <th className="text-right font-[600] px-3 w-28">Done</th>
              <th className="text-left font-[600] pl-3">Last update</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const pos = placeOf(r);
              const ev = evOf(r);
              const top = [...ev.orgs].sort((a, b) => b.merged - a.merged || b.prs - a.prs)[0];
              const isStarted = started.includes(r);
              return (
                <tr key={r.github} className="border-b border-line/60 align-top">
                  <td className="py-2 pr-3">
                    <a href={`/contributors/${encodeURIComponent(r.github)}`} target="_blank" rel="noopener noreferrer" className="font-[600] text-ink hover:text-brand-600">{r.name || r.github}</a>
                    <div className="text-[11px] text-ink-faint">@{r.github}</div>
                  </td>
                  <td className="px-3 py-2 text-ink-mid whitespace-nowrap">{r.campus ?? '—'}</td>
                  <td className="px-3 py-2 text-ink-mid whitespace-nowrap">{r.year ?? '—'}</td>
                  <td className="px-3 py-2">
                    {!isStarted ? <span className="text-xs text-ink-faint">Not started</span>
                      : pos.current ? <span className="text-ink">{pos.number}. {pos.current.title}</span>
                      : <span className="text-success-600 font-[600]">Every step done</span>}
                    {isStarted && pos.crossCheck.length > 0 && <div className="text-[11px] text-warning-600">{pos.crossCheck.length} earlier step{pos.crossCheck.length === 1 ? '' : 's'} to cross-check</div>}
                    {ev.prs + ev.issues > 0 && <div className="text-[11px] text-ink-faint">GitHub: {ev.prs} PRs, {ev.merged} merged{top && describeOrg(top) ? ` · most at ${top.name}` : ''}</div>}
                    {(ev.dojo?.length ?? 0) > 0 && <div className="text-[11px] text-ink-faint">🥋 Dojo: {ev.dojo.length}/6 quests merged</div>}
                    {r.progress && r.progress.program !== roadmap.id && isStarted && <div className="text-[11px] text-ink-faint">Now following {ROADMAPS.find((x) => x.id === r.progress!.program)?.short ?? r.progress.program}</div>}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <span className="tabular-nums font-[650] text-ink">{pos.doneCount}</span> <span className="text-ink-faint">of {pos.total}</span>
                    <div className="h-1 rounded-full bg-panel-2 overflow-hidden mt-1" aria-hidden="true"><div className="h-full bg-success-600" style={{ width: `${(pos.doneCount / pos.total) * 100}%` }} /></div>
                  </td>
                  <td className="pl-3 py-2 text-xs text-ink-soft whitespace-nowrap">{r.progress ? new Date(r.progress.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'}</td>
                </tr>
              );
            })}
            {list.length === 0 && <tr><td colSpan={6} className="py-4 text-sm text-ink-soft">No student matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
