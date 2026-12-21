'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardStats, Claim, Difficulty } from '@/lib/board';

/**
 * Issue board: who holds what. Close an issue once its pull request is in
 * (that frees the student's slot), take one back from a student who went
 * quiet, or remove an issue that turned out not to be a real problem.
 */
type Row = Claim & { title: string; repo: string; orgName: string; difficulty: Difficulty; labels: string[] };
interface Removed { id: string; reason: string; title: string; repo: string }
type Filter = 'submitted' | 'claimed' | 'solved' | 'all';

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const btn = 'border border-line hover:border-line-strong text-ink-mid font-[550] px-3 py-1.5 rounded-lg text-xs transition-all disabled:opacity-40';

export default function BoardTab() {
  const [stats, setStats] = useState<BoardStats | null>(null);
  const [claims, setClaims] = useState<Row[]>([]);
  const [removed, setRemoved] = useState<Removed[]>([]);
  const [filter, setFilter] = useState<Filter>('submitted');
  const [q, setQ] = useState('');
  const [removeId, setRemoveId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uploadedAt, setUploadedAt] = useState('');
  const [uploadNote, setUploadNote] = useState('');
  const [projectNote, setProjectNote] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/board', { cache: 'no-store' }).catch(() => null);
    if (!res || !res.ok) { setError('Could not load the board.'); return; }
    const d = await res.json();
    setStats(d.stats); setClaims(d.claims); setRemoved(d.removed); setUploadedAt(d.uploadedAt ?? '');
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function act(action: string, id: string, reason?: string) {
    setBusy(true); setError('');
    const res = await fetch('/api/admin/board', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, id, reason }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) setError(d.error ?? 'That did not work.');
    await load();
    setBusy(false);
  }

  /** Replace the whole list with a JSON file (the output of scripts/board_build.py). */
  async function uploadProjects(file: File) {
    setBusy(true); setError(''); setProjectNote('');
    try {
      const res = await fetch('/api/admin/board/projects', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: await file.text() });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(d.error ?? 'The upload did not work.');
      else setProjectNote(`Uploaded ${Number(d.count).toLocaleString('en-IN')} projects across ${d.orgs} organisations (was ${Number(d.before).toLocaleString('en-IN')}).`);
    } catch { setError('The upload did not work.'); } finally { setBusy(false); }
  }

  async function upload(file: File) {
    setBusy(true); setError(''); setUploadNote('');
    try {
      const res = await fetch('/api/admin/board/issues', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: await file.text() });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(d.error ?? 'The upload did not work.');
      else setUploadNote(`Uploaded ${Number(d.count).toLocaleString('en-IN')} issues across ${d.orgs} organisations (was ${Number(d.before).toLocaleString('en-IN')}).`);
      await load();
    } catch { setError('The upload did not work.'); } finally { setBusy(false); if (fileInput.current) fileInput.current.value = ''; }
  }

  const needle = q.trim().toLowerCase();
  const shown = claims.filter((c) => (filter === 'all' || c.status === filter) && (!needle || `${c.login} ${c.title} ${c.repo}`.toLowerCase().includes(needle)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-[650] text-ink">Issue board</h2>
          <p className="text-ink-soft text-sm mt-0.5 max-w-2xl">Students hold up to three issues. Close one when its pull request is in and the slot comes back; release takes an issue away from its holder; remove takes an invalid issue off the board for everyone.</p>
        </div>
        <a href="/api/admin/board?format=csv" className={btn}>Download CSV</a>
      </div>
      <div className="bg-panel border border-line rounded-xl px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div className="min-w-0 flex-1 basis-72">
          <div className="text-ink font-[550]">Issue list</div>
          <div className="text-ink-soft text-xs">
            {uploadedAt ? `Uploaded ${when(uploadedAt)}.` : 'No list uploaded yet.'} The list never goes in the repository (it is public); upload the JSON from scripts/board_build.py here. Ids are kept across uploads, so claims survive.
          </div>
          {uploadNote && <div className="text-success-600 text-xs mt-1">{uploadNote}</div>}
        </div>
        <div className="flex gap-2 shrink-0">
          <input ref={fileInput} type="file" accept="application/json,.json" aria-label="Issue list JSON" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} className="text-xs text-ink-mid file:mr-2 file:rounded-lg file:border file:border-line file:bg-ground file:px-3 file:py-1.5 file:text-xs file:font-[550] file:text-ink-mid" />
          <a href="/api/admin/board/issues" className={btn}>Download JSON</a>
        </div>
      </div>
      <div className="bg-panel border border-line rounded-xl px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div className="min-w-0 flex-1 basis-72">
          <div className="text-ink font-[550]">Project list</div>
          <div className="text-ink-soft text-xs">GSoC projects to continue, shown at /board/projects. Upload the JSON from scripts/board_projects.py; like the issue list it never goes in the repository.</div>
          {projectNote && <div className="text-success-600 text-xs mt-1">{projectNote}</div>}
        </div>
        <div className="flex gap-2 shrink-0">
          <input type="file" accept="application/json,.json" aria-label="Project list JSON" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadProjects(f); e.target.value = ''; }} className="text-xs text-ink-mid file:mr-2 file:rounded-lg file:border file:border-line file:bg-ground file:px-3 file:py-1.5 file:text-xs file:font-[550] file:text-ink-mid" />
          <a href="/api/admin/board/projects" className={btn}>Download JSON</a>
        </div>
      </div>
      {stats && (
        <div className="flex flex-wrap gap-3">
          {[['On the board', stats.total], ['Open', stats.open], ['Claimed', stats.claimed], ['PR sent', stats.submitted], ['Solved', stats.solved], ['Students', stats.students]].map(([l, v]) => (
            <div key={l} className="bg-panel border border-line rounded-xl px-4 py-3 min-w-[8rem]">
              <div className="text-ink-soft text-xs">{l}</div>
              <div className="text-ink text-2xl font-[600] tabular-nums mt-0.5">{Number(v).toLocaleString('en-IN')}</div>
            </div>
          ))}
        </div>
      )}
      {error && <p role="alert" className="text-warning-600 text-sm">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {([['submitted', 'PR sent'], ['claimed', 'Claimed'], ['solved', 'Solved'], ['all', 'All']] as Array<[Filter, string]>).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setFilter(v)} className={`rounded-full border px-3 py-1 text-xs ${filter === v ? 'border-brand-500 bg-brand-0 text-brand-700 font-[550]' : 'border-line text-ink-mid'}`}>{l} ({v === 'all' ? claims.length : claims.filter((c) => c.status === v).length})</button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search login, title, repo" aria-label="Search claims" className="bg-ground border border-line rounded-lg px-3 py-1.5 text-sm text-ink placeholder:text-ink-soft focus:outline-none focus:border-line-strong ml-auto w-64" />
      </div>
      {shown.length === 0 ? <p className="text-ink-soft text-sm">Nothing here.</p> : (
        <ul className="space-y-2">
          {shown.map((c) => (
            <li key={c.issueId} className="bg-panel border border-line rounded-xl px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <a href={`https://github.com/${c.login}`} target="_blank" rel="noreferrer" className="text-ink font-[550] hover:underline shrink-0">@{c.login}</a>
              <div className="min-w-0 flex-1 basis-72">
                <div className="text-ink break-words">{c.title}</div>
                <div className="text-ink-soft text-xs">{c.repo} · {c.difficulty} · {c.labels.join(', ')} · claimed {when(c.claimedAt)}{c.submittedAt ? ` · PR sent ${when(c.submittedAt)}` : ''}{c.solvedAt ? ` · closed ${when(c.solvedAt)}` : ''}</div>
              </div>
              {c.prUrl && <a href={c.prUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline shrink-0">Pull request</a>}
              <div className="flex gap-2 shrink-0">
                {c.status !== 'solved' && <button type="button" disabled={busy} onClick={() => act('close', c.issueId)} className={`${btn} bg-ink text-ground border-ink`}>Close as solved</button>}
                {c.status === 'solved' && <button type="button" disabled={busy} onClick={() => act('reopen', c.issueId)} className={btn}>Reopen</button>}
                {c.status !== 'solved' && <button type="button" disabled={busy} onClick={() => { if (confirm(`Take this issue back from @${c.login}?`)) void act('release', c.issueId); }} className={btn}>Release</button>}
                <button type="button" disabled={busy} onClick={() => { const r = prompt('Why is this issue invalid? (shown only here)'); if (r !== null) void act('remove', c.issueId, r); }} className={btn}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-line pt-5 space-y-3">
        <h3 className="text-sm font-[650] text-ink">Removed issues ({removed.length})</h3>
        <form onSubmit={(e) => { e.preventDefault(); const id = removeId.trim(); if (id) { setRemoveId(''); void act('remove', id, 'removed by admin'); } }} className="flex items-center gap-2">
          <input value={removeId} onChange={(e) => setRemoveId(e.target.value)} placeholder="Issue id, to remove one nobody holds" aria-label="Issue id" className="bg-ground border border-line rounded-lg px-3 py-1.5 text-sm text-ink placeholder:text-ink-soft w-80 focus:outline-none focus:border-line-strong" />
          <button type="submit" disabled={busy || !removeId.trim()} className={btn}>Remove</button>
        </form>
        <ul className="space-y-1.5">
          {removed.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 text-sm text-ink-mid">
              <span className="min-w-0 flex-1 break-words">{r.title} <span className="text-ink-soft">· {r.repo} · {r.reason}</span></span>
              <button type="button" disabled={busy} onClick={() => act('restore', r.id)} className={btn}>Restore</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
