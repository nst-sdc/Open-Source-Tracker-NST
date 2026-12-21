'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BoardIssue, BoardRow, BoardStats, Difficulty, Proof } from '@/lib/board';
import { formatOpensAt } from '@/lib/workshop';
import { WorkshopCountdown } from './Countdown';

type Detail = Omit<BoardIssue, 'evidence'> & { evidence: Array<{ path: string; line: number; text: string; url: string }> };
interface Viewer { login: string; name: string; avatarUrl: string }
type Phase = 'loading' | 'locked' | 'anonymous' | 'ready' | 'unavailable';
interface Lock { opensAt: string; waiting?: { issues: number; orgs: number } }
type Show = 'open' | 'mine' | 'taken' | 'solved' | 'all';

const PAGE = 40;
const DIFF_CLASS: Record<Difficulty, string> = {
  easy: 'bg-success-0 text-success-600 border-success-100',
  medium: 'bg-warning-0 text-warning-600 border-warning-100',
  hard: 'bg-violet-0 text-violet-600 border-violet-100',
};
const chip = 'rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer select-none';
const chipOn = 'border-brand-500 bg-brand-0 text-brand-700 font-[550]';
const chipOff = 'border-line text-ink-mid hover:border-line-strong';
const button = 'rounded-xl px-3.5 py-2 text-sm font-[550] transition-all disabled:opacity-40';
const primary = `${button} bg-ink text-ground hover:opacity-90`;
const ghost = `${button} border border-line text-ink-mid hover:border-line-strong`;

const PROOF: Record<Proof, { label: string; hint: string; cls: string }> = {
  live: { label: 'Seen live', hint: 'Seen in a browser on the live site. Open the live page and follow the steps to see it yourself.', cls: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' },
  source: { label: 'In source', hint: 'The quoted line exists in the repository at the linked commit. It was not checked on a live site.', cls: 'border-line bg-panel text-ink-mid' },
  report: { label: 'From GSoC report', hint: 'A GSoC contributor listed this as pending in their final report. Nobody has checked whether it is still open.', cls: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200' },
};

function Label({ text }: { text: string }) {
  return <span className="rounded-full border border-line bg-panel px-2 py-0.5 text-[11px] text-ink-mid">{text}</span>;
}

export function BoardClient() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [lock, setLock] = useState<Lock | null>(null);
  const [preview, setPreview] = useState<{ opensAt: string } | null>(null);
  const [rows, setRows] = useState<BoardRow[]>([]);
  const [stats, setStats] = useState<BoardStats | null>(null);
  const [limit, setLimit] = useState(3);
  const [q, setQ] = useState('');
  const [diff, setDiff] = useState<Difficulty | ''>('');
  const [label, setLabel] = useState('');
  const [proof, setProof] = useState<Proof | ''>('');
  const [org, setOrg] = useState('');
  const [project, setProject] = useState('');
  const [show, setShow] = useState<Show>('open');
  const [more, setMore] = useState({ sig: '', n: PAGE });
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prInputs, setPrInputs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/board', { cache: 'no-store' });
      if (res.status === 423) { setLock(await res.json()); setPhase('locked'); return; }
      if (res.status === 401) { setPhase('anonymous'); return; }
      if (!res.ok) { setPhase('unavailable'); return; }
      const d = await res.json();
      setViewer(d.viewer); setRows(d.issues); setStats(d.stats); setLimit(d.limit); setPreview(d.preview ?? null); setPhase('ready');
    } catch { setPhase('unavailable'); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  // /board?project=<id> (from the Projects page) shows only that project's pending items
  useEffect(() => { const t = setTimeout(() => setProject(new URLSearchParams(window.location.search).get('project') ?? ''), 0); return () => clearTimeout(t); }, []);

  const mine = useMemo(() => rows.filter((r) => r.mine), [rows]);
  const active = mine.filter((r) => r.state !== 'solved').length;
  const labels = useMemo(() => [...new Set(rows.flatMap((r) => r.labels))].sort(), [rows]);
  const orgs = useMemo(() => [...new Map(rows.map((r) => [r.org, r.orgName])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (show === 'open' && r.state !== 'open') return false;
      if (show === 'mine' && !r.mine) return false;
      if (show === 'taken' && (r.state === 'open' || r.state === 'solved')) return false;
      if (show === 'solved' && r.state !== 'solved') return false;
      if (diff && r.difficulty !== diff) return false;
      if (label && !r.labels.includes(label)) return false;
      if (proof && r.proof !== proof) return false;
      if (project && r.project !== project) return false;
      if (org && r.org !== org) return false;
      if (needle && !`${r.title} ${r.repo} ${r.orgName}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [rows, q, diff, label, proof, project, org, show]);
  // "Show more" resets whenever a filter changes.
  const sig = [q, diff, label, proof, project, org, show].join('|');
  const shown = more.sig === sig ? more.n : PAGE;

  async function toggle(id: string) {
    setError('');
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    if (!details[id]) {
      const res = await fetch(`/api/board/${id}`).catch(() => null);
      const d = res && res.ok ? await res.json().catch(() => null) : null;
      if (d?.issue) setDetails((prev) => ({ ...prev, [id]: d.issue }));
    }
  }

  async function act(action: 'claim' | 'release' | 'submit', id: string, prUrl?: string) {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/board', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, id, prUrl }) });
      const d = await res.json().catch(() => ({}));
      if (res.status === 401) { setPhase('anonymous'); return; }
      if (!res.ok) setError(d.error ?? 'That did not work. Try again.');
      await load();
    } catch { setError('Network problem. Try again.'); } finally { setBusy(false); }
  }

  if (phase === 'loading') return <main className="min-h-screen bg-panel flex items-center justify-center text-ink-soft text-sm">Loading the board…</main>;
  if (phase === 'locked' && lock) return <WorkshopCountdown opensAt={lock.opensAt} waiting={lock.waiting} onOpen={load} />;
  if (phase === 'unavailable') return <main className="min-h-screen bg-panel flex items-center justify-center text-ink-soft text-sm px-4 text-center">The board is not reachable right now. Refresh in a moment.</main>;
  if (phase === 'anonymous') {
    return (
      <main className="min-h-screen bg-panel flex items-center justify-center px-4">
        <div className="max-w-md text-center">
          <h1 className="text-4xl font-[650] text-ink tracking-tight mb-3">Issue Board</h1>
          <p className="text-ink-soft mb-2">Real problems in GSoC organisations&apos; repositories and websites, picked for this cohort. Claim one, fix it upstream, get it closed, claim the next.</p>
          <p className="text-ink-soft text-sm mb-8">Sign in with GitHub to see the list. A claim is tied to your account so two people never send the same fix to the same project.</p>
          <a href={`/api/auth/github?next=${encodeURIComponent('/board')}`} className={`${primary} inline-block px-6 py-3`}>Sign in with GitHub</a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-panel">
      <div className="max-w-6xl mx-auto px-4 pt-12 pb-24">
        {preview && (
          <p className="mb-6 rounded-xl border border-warning-100 bg-warning-0 text-warning-600 text-sm px-4 py-3">
            Admin preview. Students see a countdown until the workshop opens on {formatOpensAt(preview.opensAt)}; keep adding and checking issues until then.
          </p>
        )}
        <header className="mb-8">
          <h1 className="text-4xl md:text-5xl font-[650] text-ink tracking-tight mb-3">Issue Board</h1>
          <p className="text-ink-soft max-w-3xl">
            Problems we found in GSoC organisations&apos; own repositories and sites. They are not filed upstream: claim one here, check it is still there, then open the pull request (and an issue first, if the project asks for one).
            You can hold {limit} at a time; a slot comes back when an admin closes your issue.
          </p>
          <p className="mt-3 text-sm"><a href="/board/projects" className="text-brand-600 hover:underline">Projects to continue →</a> <span className="text-ink-soft">finished GSoC projects, what is left in each, and how each repository treats pull requests.</span></p>
          {stats && (
            <div className="flex flex-wrap gap-3 mt-6">
              {[['Open', stats.open], ['Being worked on', stats.claimed + stats.submitted], ['Solved', stats.solved], ['Students', stats.students]].map(([l, v]) => (
                <div key={l} className="bg-ground border border-line rounded-2xl px-6 py-3">
                  <div className="text-2xl font-[650] text-ink tabular-nums">{Number(v).toLocaleString('en-IN')}</div>
                  <div className="text-ink-soft text-xs mt-0.5">{l}</div>
                </div>
              ))}
              <div className="bg-ground border border-line rounded-2xl px-6 py-3">
                <div className="text-2xl font-[650] text-ink tabular-nums">{active} / {limit}</div>
                <div className="text-ink-soft text-xs mt-0.5">Your slots, @{viewer?.login}</div>
              </div>
            </div>
          )}
        </header>

        {mine.length > 0 && (
          <section className="mb-8 bg-ground border border-line rounded-2xl p-5">
            <h2 className="text-sm font-[650] text-ink mb-3">Your issues</h2>
            <ul className="space-y-3">
              {mine.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] ${r.state === 'solved' ? 'bg-success-0 text-success-600 border-success-100' : r.state === 'submitted' ? 'bg-brand-0 text-brand-700 border-brand-100' : 'bg-panel text-ink-mid border-line'}`}>
                    {r.state === 'solved' ? 'Closed' : r.state === 'submitted' ? 'PR sent, waiting for an admin' : 'Claimed'}
                  </span>
                  <button type="button" onClick={() => toggle(r.id)} className="text-ink text-left hover:underline min-w-0 flex-1 basis-64">{r.title} <span className="text-ink-soft">· {r.repo}</span></button>
                  {r.prUrl && <a href={r.prUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline shrink-0">Pull request</a>}
                  {r.state !== 'solved' && (
                    <form onSubmit={(e) => { e.preventDefault(); void act('submit', r.id, prInputs[r.id] ?? ''); }} className="flex items-center gap-2 shrink-0">
                      <input value={prInputs[r.id] ?? ''} onChange={(e) => setPrInputs((p) => ({ ...p, [r.id]: e.target.value }))} placeholder={`https://github.com/${r.repo}/pull/…`} aria-label="Pull request link" className="bg-panel border border-line rounded-lg px-3 py-1.5 text-xs text-ink placeholder:text-ink-soft w-64 focus:outline-none focus:border-line-strong" />
                      <button type="submit" disabled={busy || !(prInputs[r.id] ?? '').trim()} className={`${ghost} py-1.5 text-xs`}>{r.prUrl ? 'Update link' : 'Submit PR'}</button>
                      <button type="button" disabled={busy} onClick={() => { if (confirm('Give this issue back so someone else can take it?')) void act('release', r.id); }} className="text-xs text-ink-soft hover:text-ink underline">Release</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {error && <p role="alert" className="mb-4 rounded-xl border border-warning-100 bg-warning-0 text-warning-600 text-sm px-4 py-3">{error}</p>}

        <section className="mb-5 space-y-3">
          <div className="flex flex-wrap gap-3">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, repository or organisation" aria-label="Search issues" className="flex-1 min-w-[16rem] bg-ground border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:outline-none focus:border-line-strong" />
            <select value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Organisation" className="bg-ground border border-line rounded-xl px-3 py-2.5 text-sm text-ink max-w-[16rem]">
              <option value="">All organisations ({orgs.length})</option>
              {orgs.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {([['open', 'Open'], ['mine', 'Mine'], ['taken', 'Being worked on'], ['solved', 'Solved'], ['all', 'All']] as Array<[Show, string]>).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={show === v} onClick={() => setShow(v)} className={`${chip} ${show === v ? chipOn : chipOff}`}>{l}</button>
            ))}
            <span className="w-px h-5 bg-line mx-1" aria-hidden="true" />
            {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
              <button key={d} type="button" aria-pressed={diff === d} onClick={() => setDiff(diff === d ? '' : d)} className={`${chip} ${diff === d ? chipOn : chipOff}`}>{d}</button>
            ))}
            <span className="w-px h-5 bg-line mx-1" aria-hidden="true" />
            {(Object.keys(PROOF) as Proof[]).map((p) => (
              <button key={p} type="button" title={PROOF[p].hint} aria-pressed={proof === p} onClick={() => setProof(proof === p ? '' : p)} className={`${chip} ${proof === p ? chipOn : chipOff}`}>{PROOF[p].label}</button>
            ))}
            <span className="w-px h-5 bg-line mx-1" aria-hidden="true" />
            {labels.map((l) => (
              <button key={l} type="button" aria-pressed={label === l} onClick={() => setLabel(label === l ? '' : l)} className={`${chip} ${label === l ? chipOn : chipOff}`}>{l}</button>
            ))}
          </div>
          <p className="text-ink-soft text-xs">
            {filtered.length.toLocaleString('en-IN')} {filtered.length === 1 ? 'issue' : 'issues'}
            {project && <> from one GSoC project · <button type="button" onClick={() => setProject('')} className="underline hover:text-ink">show all</button></>}
          </p>
        </section>

        <ul className="space-y-2">
          {filtered.slice(0, shown).map((r) => {
            const d = details[r.id];
            const open = openId === r.id;
            return (
              <li key={r.id} className="bg-ground border border-line rounded-2xl">
                <button type="button" onClick={() => toggle(r.id)} aria-expanded={open} className="w-full text-left px-5 py-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-[550] ${DIFF_CLASS[r.difficulty]}`}>{r.difficulty}</span>
                  <span className="text-ink text-sm font-[550] min-w-0 flex-1 basis-72 break-words">{r.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span title={PROOF[r.proof].hint} className={`rounded-full border px-2 py-0.5 text-[11px] font-[550] ${PROOF[r.proof].cls}`}>{PROOF[r.proof].label}</span>
                    {r.labels.map((l) => <Label key={l} text={l} />)}
                    <span className="text-ink-soft text-xs ml-1">{r.orgName} · {r.repo}</span>
                    {r.state !== 'open' && <span className="text-xs text-ink-mid ml-1">{r.state === 'solved' ? 'solved by' : 'held by'} @{r.by}</span>}
                  </span>
                </button>
                {open && (
                  <div className="px-5 pb-5 border-t border-line pt-4 text-sm text-ink-mid space-y-4">
                    {!d ? <p className="text-ink-soft">Loading…</p> : (
                      <>
                        <div><h3 className="text-xs uppercase tracking-wider text-ink-soft mb-1">What is wrong</h3><p>{d.why}</p></div>
                        {(d.liveUrl || d.repro) && (
                          <div>
                            <h3 className="text-xs uppercase tracking-wider text-ink-soft mb-1">See it yourself</h3>
                            {d.liveUrl && <p><a href={d.liveUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline break-all">{d.liveUrl}</a></p>}
                            {d.repro && <p className="mt-1 whitespace-pre-line">{d.repro}</p>}
                          </div>
                        )}
                        <p className="text-xs text-ink-soft">{PROOF[r.proof].hint}</p>
                        <div>
                          <h3 className="text-xs uppercase tracking-wider text-ink-soft mb-1">Where{d.count > d.evidence.length ? ` (first ${d.evidence.length} of ${d.count})` : ''}</h3>
                          <ul className="space-y-1.5">
                            {d.evidence.map((e, i) => (
                              <li key={i} className="min-w-0">
                                <a href={e.url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline break-all">{e.line > 0 ? `${e.path}:${e.line}` : e.path}</a>
                                <code className="block mt-0.5 text-xs text-ink-soft bg-panel border border-line rounded-lg px-2.5 py-1.5 overflow-x-auto whitespace-pre">{e.text}</code>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div><h3 className="text-xs uppercase tracking-wider text-ink-soft mb-1">How to fix it</h3><p>{d.fix}</p></div>
                        {d.rules && d.rules.length > 0 && (
                          <div className="rounded-xl border border-warning-100 bg-warning-0 text-warning-600 px-4 py-3">
                            <h3 className="text-xs uppercase tracking-wider mb-1">This repository&apos;s rules</h3>
                            <ul className="list-disc pl-5 space-y-0.5">{d.rules.map((t, i) => <li key={i}>{t}</li>)}</ul>
                            {d.rulesUrl && <a href={d.rulesUrl} target="_blank" rel="noreferrer" className="underline text-xs mt-1 inline-block">Read the guidelines</a>}
                          </div>
                        )}
                        <p className="text-xs text-ink-soft">Before you start: open the file on the default branch and confirm the problem is still there, search the repository&apos;s open issues and pull requests for the same fix, and read its CONTRIBUTING file. Write the pull request yourself and explain what you checked.</p>
                      </>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      {r.liveUrl && <a href={r.liveUrl} target="_blank" rel="noreferrer" className={ghost}>Open live page</a>}
                      <a href={`https://github.com/${r.repo}`} target="_blank" rel="noreferrer" className={ghost}>Open {r.repo}</a>
                      {r.state === 'open' && <button type="button" disabled={busy || active >= limit} onClick={() => act('claim', r.id)} className={primary}>{active >= limit ? `You hold ${limit} already` : 'Claim this issue'}</button>}
                      {r.prUrl && <a href={r.prUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">Pull request</a>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {filtered.length === 0 && <p className="text-center text-ink-soft text-sm py-16">Nothing matches these filters.</p>}
        {filtered.length > shown && <div className="text-center mt-6"><button type="button" onClick={() => setMore({ sig, n: shown + PAGE })} className={ghost}>Show {Math.min(PAGE, filtered.length - shown)} more</button></div>}
      </div>
    </main>
  );
}
