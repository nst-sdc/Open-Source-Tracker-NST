'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { BoardProject } from '@/lib/board';
import { formatOpensAt } from '@/lib/workshop';

type Project = BoardProject & { openIssues: number };
type Phase = 'loading' | 'ready' | 'anonymous' | 'locked' | 'unavailable';
const PAGE = 30;

const chip = 'rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer select-none';
const chipOn = 'border-brand-500 bg-brand-0 text-brand-700 font-[550]';
const chipOff = 'border-line text-ink-mid hover:border-line-strong';
const ghost = 'rounded-xl px-3.5 py-2 text-sm font-[550] border border-line text-ink-mid hover:border-line-strong transition-all';
const h3 = 'text-xs uppercase tracking-wider text-ink-soft mb-1.5';

function List({ items }: { items: string[] }) {
  return <ul className="list-disc pl-5 space-y-1">{items.map((t, i) => <li key={i} className="break-words">{t}</li>)}</ul>;
}

/** Merged against closed-unmerged pull requests, as one plain sentence and a bar. */
function PrRecord({ prs }: { prs: NonNullable<BoardProject['prs']> }) {
  const decided = prs.merged + prs.closed;
  if (decided === 0) return <p className="text-ink-soft">No pull request has been decided in this repository yet.</p>;
  const pct = Math.round((prs.merged / decided) * 100);
  return (
    <div>
      <div className="h-2 rounded-full bg-line overflow-hidden" role="img" aria-label={`${pct}% of decided pull requests were merged`}>
        <div className="h-full bg-success-600" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5">
        {prs.merged.toLocaleString('en-IN')} merged, {prs.closed.toLocaleString('en-IN')} closed without merging, {prs.open.toLocaleString('en-IN')} open ({pct}% of decided pull requests merged).
      </p>
    </div>
  );
}

export function ProjectsClient() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [opensAt, setOpensAt] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [q, setQ] = useState('');
  const [org, setOrg] = useState('');
  const [only, setOnly] = useState<'' | 'pending' | 'checked' | 'issues'>('pending');
  const [shown, setShown] = useState({ sig: '', n: PAGE });
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/board/projects', { cache: 'no-store' });
        if (res.status === 423) { setOpensAt((await res.json()).opensAt ?? ''); setPhase('locked'); return; }
        if (res.status === 401) { setPhase('anonymous'); return; }
        if (!res.ok) { setPhase('unavailable'); return; }
        setProjects((await res.json()).projects ?? []); setPhase('ready');
      } catch { setPhase('unavailable'); }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const orgs = useMemo(() => [...new Map(projects.map((p) => [p.org, p.orgName])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [projects]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return projects.filter((p) => {
      if (org && p.org !== org) return false;
      if (only === 'pending' && p.pending.length === 0) return false;
      if (only === 'checked' && !p.checked) return false;
      if (only === 'issues' && p.openIssues === 0) return false;
      if (needle && !`${p.title} ${p.orgName} ${p.repo} ${p.tech.join(' ')}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [projects, q, org, only]);
  const sig = [q, org, only].join('|');
  const n = shown.sig === sig ? shown.n : PAGE;

  const shell = (body: React.ReactNode) => <main className="min-h-screen bg-panel flex items-center justify-center text-ink-soft text-sm px-4 text-center">{body}</main>;
  if (phase === 'loading') return shell('Loading the projects…');
  if (phase === 'unavailable') return shell('The projects are not reachable right now. Refresh in a moment.');
  if (phase === 'locked') return shell(<span>The project list opens with the workshop{opensAt ? ` on ${formatOpensAt(opensAt)}` : ''}. <Link href="/board" className="text-brand-600 hover:underline">See the countdown</Link>.</span>);
  if (phase === 'anonymous') {
    return shell(
      <span className="max-w-md">
        <span className="block text-4xl font-[650] text-ink tracking-tight mb-3">Projects to continue</span>
        <span className="block mb-6">Finished GSoC projects with what is still left to do in each. Sign in with GitHub to see them.</span>
        <a href={`/api/auth/github?next=${encodeURIComponent('/board')}`} className="rounded-xl px-6 py-3 text-sm font-[550] bg-ink text-ground inline-block">Sign in with GitHub</a>
      </span>,
    );
  }

  return (
    <main className="min-h-screen bg-panel">
      <div className="max-w-6xl mx-auto px-4 pt-12 pb-24">
        <header className="mb-8">
          <p className="text-sm mb-3"><Link href="/board" className="text-brand-600 hover:underline">← Issue Board</Link></p>
          <h1 className="text-4xl md:text-5xl font-[650] text-ink tracking-tight mb-3">Projects to continue</h1>
          <p className="text-ink-soft max-w-3xl">
            Every GSoC 2026 project ended with a final report, and most reports say what was left undone. That is a good place to start: the mentors already wanted the work, and the groundwork exists.
            Read the report, read how the repository treats pull requests, then pick one pending item.
          </p>
        </header>

        <section className="bg-ground border border-line rounded-2xl p-4 mb-6 space-y-3">
          <div className="flex flex-wrap gap-3">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search project, organisation, repository or technology" aria-label="Search projects" className="flex-1 min-w-[16rem] rounded-xl border border-line bg-panel px-3.5 py-2 text-sm text-ink" />
            <select value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Organisation" className="rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink max-w-[18rem]">
              <option value="">All organisations ({orgs.length})</option>
              {orgs.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {([['pending', 'Has work left'], ['issues', 'Has open board issues'], ['checked', 'Checked by hand'], ['', 'All']] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={only === v} onClick={() => setOnly(v)} className={`${chip} ${only === v ? chipOn : chipOff}`}>{l}</button>
            ))}
          </div>
          <p className="text-ink-soft text-xs">{filtered.length.toLocaleString('en-IN')} {filtered.length === 1 ? 'project' : 'projects'}</p>
        </section>

        <ul className="space-y-2">
          {filtered.slice(0, n).map((p) => {
            const open = openId === p.id;
            return (
              <li key={p.id} className="bg-ground border border-line rounded-2xl">
                <button type="button" onClick={() => setOpenId(open ? null : p.id)} aria-expanded={open} className="w-full text-left px-5 py-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="text-ink text-sm font-[550] min-w-0 flex-1 basis-72 break-words">{p.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs">
                    {p.checked && <span className="rounded-full border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 px-2 py-0.5 text-[11px] font-[550]">Checked by hand</span>}
                    {p.rules.length > 0 && <span className="rounded-full border border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200 px-2 py-0.5 text-[11px] font-[550]">Has contribution rules</span>}
                    {p.pending.length > 0 && <span className="rounded-full border border-line bg-panel px-2 py-0.5 text-[11px] text-ink-mid">{p.pending.length} left to do</span>}
                    <span className="text-ink-soft ml-1">{p.orgName}{p.repo ? ` · ${p.repo}` : ''}</span>
                  </span>
                </button>
                {open && (
                  <div className="px-5 pb-5 border-t border-line pt-4 text-sm text-ink-mid space-y-4">
                    {p.summary && <p>{p.summary}</p>}
                    <p className="text-xs text-ink-soft">
                      GSoC 2026 · contributor {p.contributor || 'unknown'}{p.mentors.length ? ` · mentors ${p.mentors.join(', ')}` : ''}{p.tech.length ? ` · ${p.tech.join(', ')}` : ''}
                    </p>
                    {p.archived && <p className="rounded-xl border border-warning-100 bg-warning-0 text-warning-600 px-4 py-3">This repository is archived: it no longer accepts pull requests.</p>}
                    {p.done.length > 0 && <div><h3 className={h3}>What was finished</h3><List items={p.done} /></div>}
                    <div>
                      <h3 className={h3}>What is left</h3>
                      {p.pending.length > 0 ? <List items={p.pending} /> : <p className="text-ink-soft">The report lists nothing as pending. Read it for ideas of your own.</p>}
                      {!p.checked && p.pending.length > 0 && <p className="text-xs text-ink-soft mt-1.5">Taken from the contributor&apos;s report by a script. Some of it may be done by now: check the repository first.</p>}
                    </div>
                    {p.repo && p.prs && <div><h3 className={h3}>How pull requests fare in {p.repo}</h3><PrRecord prs={p.prs} /></div>}
                    {p.closedWhy.length > 0 && <div><h3 className={h3}>Why pull requests get closed</h3><List items={p.closedWhy} /></div>}
                    {p.rules.length > 0 && <div><h3 className={h3}>The repository&apos;s own rules</h3><List items={p.rules} /></div>}
                    {p.howTo.length > 0 && <div><h3 className={h3}>How to work here</h3><ol className="list-decimal pl-5 space-y-1">{p.howTo.map((t, i) => <li key={i} className="break-words">{t}</li>)}</ol></div>}
                    <div className="flex flex-wrap items-center gap-3">
                      {p.reportUrl && <a href={p.reportUrl} target="_blank" rel="noreferrer" className={ghost}>Read the final report</a>}
                      {p.repo && <a href={`https://github.com/${p.repo}`} target="_blank" rel="noreferrer" className={ghost}>Open {p.repo}</a>}
                      {p.openIssues > 0 && <Link href={`/board?project=${encodeURIComponent(p.id)}`} className={ghost}>{p.openIssues} open on the board</Link>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {filtered.length === 0 && <p className="text-center text-ink-soft text-sm py-16">Nothing matches these filters.</p>}
        {filtered.length > n && <div className="text-center mt-6"><button type="button" onClick={() => setShown({ sig, n: n + PAGE })} className={ghost}>Show {Math.min(PAGE, filtered.length - n)} more</button></div>}
      </div>
    </main>
  );
}
