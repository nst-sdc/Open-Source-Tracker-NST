'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { type Deadline, formatDate, milestoneTime, statusLabel, deadlineStatus } from '@/lib/deadlines';
import { PHASE_LABEL, stepMilestones, type Roadmap, type RoadmapStep } from '@/lib/roadmap';
import { positionOf, type RoadmapProgress } from '@/lib/roadmap-progress-shared';

type Me = { signedIn: boolean; onRoster: boolean; progress: RoadmapProgress | null } | null;

const STATUS_PILL: Record<string, string> = {
  soon: 'bg-red-500/10 text-red-600 border-red-500/30',
  open: 'bg-success-0 text-success-600 border-success-200',
  closed: 'bg-panel-2 text-ink-soft border-line',
  upcoming: 'bg-brand-500/10 text-brand-600 border-brand-100',
};

function relative(at: string, now: number): string {
  const days = Math.round((milestoneTime(at) - now) / 86_400_000);
  if (days === 0) return 'today';
  if (days > 0) return days === 1 ? 'tomorrow' : `in ${days} days`;
  return days === -1 ? 'yesterday' : `${-days} days ago`;
}

function StepDates({ step, now, chips }: { step: RoadmapStep; now: number | null; chips: ReadonlyArray<Deadline> }) {
  const ms = stepMilestones(step, chips);
  if (ms.length === 0) return step.when?.text ? <p className="text-xs text-ink-soft">When: {step.when.text}</p> : null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {ms.map((m) => {
        const past = now !== null && milestoneTime(m.at) <= now;
        return (
          <li key={`${m.label}${m.at}`} className={`text-xs rounded-md border px-2 py-0.5 ${past ? 'border-line text-ink-faint' : 'border-brand-100 text-ink-mid bg-ground'}`}>
            <span className="font-[600]">{formatDate(m.at)}</span> {m.label}
            {m.note ? ` · ${m.note}` : ''}
            {m.estimated ? ' (estimated)' : ''}
            {now !== null && <span className={past ? '' : 'text-brand-600'}> · {relative(m.at, now)}</span>}
            {m.url && !past && <> · <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">join</a></>}
          </li>
        );
      })}
    </ul>
  );
}

export default function RoadmapView({ roadmaps, chips }: { roadmaps: ReadonlyArray<Roadmap>; chips: ReadonlyArray<Deadline> }) {
  const [id, setId] = useState(roadmaps[0].id);
  const [me, setMe] = useState<Me>(null);
  const [done, setDone] = useState<Record<string, string[]>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);

  // The programme comes from ?program= on first load, else the one the person last followed.
  useEffect(() => {
    queueMicrotask(() => setNow(Date.now()));
    const fromUrl = new URLSearchParams(window.location.search).get('program');
    if (fromUrl && roadmaps.some((r) => r.id === fromUrl)) queueMicrotask(() => setId(fromUrl));
    let alive = true;
    fetch('/api/roadmap')
      .then(async (r) => {
        const d = (await r.json().catch(() => null)) as (Me & { error?: string }) | null;
        if (!alive || !d) return;
        if (!r.ok) { setError(d.error ?? 'Could not load your progress.'); return; }
        setMe({ signedIn: d.signedIn, onRoster: d.onRoster, progress: d.progress });
        if (d.progress) {
          setDone(d.progress.done ?? {});
          if (!fromUrl && roadmaps.some((x) => x.id === d.progress!.program)) setId(d.progress.program);
        }
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [roadmaps]);

  const roadmap = roadmaps.find((r) => r.id === id) ?? roadmaps[0];
  const mine = useMemo(() => done[roadmap.id] ?? [], [done, roadmap.id]);
  const pos = positionOf(roadmap, mine);
  const deadline = chips.find((d) => d.id === roadmap.deadline);
  const canSave = !!me?.signedIn && me.onRoster;

  const pick = (next: string) => {
    setId(next); setOpen(null);
    const url = new URL(window.location.href);
    url.searchParams.set('program', next);
    window.history.replaceState(null, '', url);
  };

  const toggle = useCallback(async (stepId: string) => {
    if (!canSave || saving) return;
    const before = done;
    const set = new Set(mine);
    if (set.has(stepId)) set.delete(stepId); else set.add(stepId);
    const next = roadmap.steps.filter((s) => set.has(s.id)).map((s) => s.id);
    setDone({ ...done, [roadmap.id]: next });
    setSaving(true); setError(null);
    try {
      const r = await fetch('/api/roadmap', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ program: roadmap.id, done: next }) });
      const d = (await r.json().catch(() => ({}))) as { progress?: RoadmapProgress; error?: string };
      if (!r.ok || !d.progress) { setDone(before); setError(d.error ?? 'Could not save right now. Try again shortly.'); }
      else setDone(d.progress.done);
    } catch {
      setDone(before); setError('Could not save right now. Try again shortly.');
    } finally {
      setSaving(false);
    }
  }, [canSave, saving, done, mine, roadmap]);

  const status = deadline && now !== null ? deadlineStatus(deadline, now) : null;
  const shown = open ?? pos.current?.id ?? null;

  return (
    <main className="min-h-screen bg-panel">
      <header className="border-b border-line bg-ground">
        <div className="max-w-4xl mx-auto px-4 pt-8 pb-8">
          <h1 className="text-4xl font-[650] text-ink tracking-tight">Your open source roadmap</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-mid">
            Every step from finding an organisation to becoming a mentee, in order, with this cycle&apos;s dates. Tick steps off as you go; your progress is saved to your account.
          </p>
          <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Programme">
            {roadmaps.map((r) => (
              <button key={r.id} type="button" role="tab" aria-selected={r.id === roadmap.id} onClick={() => pick(r.id)}
                className={`text-sm px-3 py-1.5 rounded-full border cursor-pointer transition-colors ${r.id === roadmap.id ? 'bg-brand-500 text-white border-brand-500' : 'bg-panel text-ink-mid border-line hover:text-ink'}`}>
                {r.short}{r.track ? ` (${r.track})` : ''}
                {(done[r.id]?.length ?? 0) > 0 && <span className="ml-1.5 tabular-nums opacity-80">{done[r.id].length}/{r.steps.length}</span>}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <section className="bg-ground border border-line rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-[650] text-ink">{roadmap.name}</h2>
            {status && deadline && <span className={`text-xs font-[600] rounded-full border px-2 py-0.5 ${STATUS_PILL[status]}`}>{statusLabel(deadline, now!)}</span>}
          </div>
          <p className="text-sm text-ink-mid leading-relaxed">{roadmap.intro}</p>
          <ul className="text-sm text-ink-soft list-disc pl-5 space-y-1">
            {roadmap.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
          {deadline && <p className="text-xs text-ink-faint">Dates: {deadline.source} <a href={deadline.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">Official page ↗</a></p>}
        </section>

        <section className="bg-ground border border-line rounded-2xl p-5" aria-live="polite">
          {me === null ? (
            <p className="text-sm text-ink-soft">Checking your sign-in…</p>
          ) : !me.signedIn ? (
            <p className="text-sm text-ink-mid">
              <a href={`/api/auth/github?next=${encodeURIComponent('/roadmap')}`} className="font-[600] text-brand-600 hover:underline">Sign in with GitHub</a> to tick off steps and save your progress. You can read the whole roadmap without signing in.
            </p>
          ) : !me.onRoster ? (
            <p className="text-sm text-ink-mid">Only students on the tracker can save progress. <Link href="/join" className="font-[600] text-brand-600 hover:underline">Join the tracker</Link> first.</p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-ink">
                  {pos.current ? <>You are on <span className="font-[650]">step {pos.number}: {pos.current.title}</span></> : <span className="font-[650]">Every step done. Well done.</span>}
                </p>
                <p className="text-xs text-ink-soft tabular-nums">{pos.doneCount} of {pos.total} done{saving ? ' · saving…' : ''}</p>
              </div>
              <div className="h-2 rounded-full bg-panel-2 overflow-hidden" aria-hidden="true">
                <div className="h-full bg-success-600 transition-all" style={{ width: `${(pos.doneCount / pos.total) * 100}%` }} />
              </div>
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-sm text-error-600">{error}</p>}
        </section>

        <ol className="space-y-3">
          {roadmap.steps.map((s, i) => {
            const isDone = mine.includes(s.id);
            const isCurrent = pos.current?.id === s.id;
            const expanded = shown === s.id;
            const newPhase = i === 0 || roadmap.steps[i - 1].phase !== s.phase;
            return (
              <li key={s.id}>
                {newPhase && <h3 className="text-[11px] uppercase tracking-widest text-ink-faint font-[600] mt-6 mb-2">{PHASE_LABEL[s.phase]}</h3>}
                <div className={`rounded-xl border bg-ground transition-colors ${isCurrent ? 'border-brand-300 ring-1 ring-brand-100' : 'border-line'}`}>
                  <div className="flex items-start gap-3 p-4">
                    <button type="button" onClick={() => toggle(s.id)} disabled={!canSave || saving} aria-pressed={isDone}
                      aria-label={isDone ? `Mark step ${i + 1} as not done` : `Mark step ${i + 1} as done`}
                      title={canSave ? (isDone ? 'Mark as not done' : 'Mark as done') : 'Sign in and join the tracker to save progress'}
                      className={`mt-0.5 w-7 h-7 shrink-0 rounded-full border-2 flex items-center justify-center text-xs font-[650] tabular-nums transition-colors ${isDone ? 'bg-success-600 border-success-600 text-white' : isCurrent ? 'border-brand-500 text-brand-600' : 'border-line-strong text-ink-soft'} ${canSave ? 'cursor-pointer hover:border-success-600' : 'cursor-default'}`}>
                      {isDone ? '✓' : i + 1}
                    </button>
                    <button type="button" onClick={() => setOpen(expanded ? '' : s.id)} aria-expanded={expanded} className="flex-1 text-left cursor-pointer">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-[650] ${isDone ? 'text-ink-soft line-through decoration-ink-faint' : 'text-ink'}`}>{s.title}</span>
                        {isCurrent && canSave && <span className="text-[10px] uppercase tracking-wide font-[650] text-brand-600 bg-brand-500/10 rounded px-1.5 py-0.5">You are here</span>}
                      </div>
                      <p className="text-sm text-ink-mid mt-0.5">{s.summary}</p>
                    </button>
                  </div>
                  {expanded && (
                    <div className="px-4 pb-4 pl-14 space-y-3">
                      <StepDates step={s} now={now} chips={chips} />
                      <ol className="list-decimal pl-5 text-sm text-ink space-y-1">
                        {s.actions.map((a) => <li key={a}>{a}</li>)}
                      </ol>
                      {s.avoid && (
                        <div className="text-sm">
                          <div className="text-xs font-[650] text-red-600 mb-1">Avoid</div>
                          <ul className="list-disc pl-5 text-ink-mid space-y-1">{s.avoid.map((a) => <li key={a}>{a}</li>)}</ul>
                        </div>
                      )}
                      {(s.tools || s.links) && (
                        <div className="flex flex-wrap gap-2">
                          {s.tools?.map((t) => <Link key={t.href} href={t.href} className="text-xs font-[600] rounded-lg border border-brand-100 bg-brand-500/5 text-brand-600 px-2.5 py-1 hover:bg-brand-500/10">{t.label} →</Link>)}
                          {s.links?.map((t) => <a key={t.href} href={t.href} target="_blank" rel="noopener noreferrer" className="text-xs font-[600] rounded-lg border border-line text-ink-mid px-2.5 py-1 hover:text-ink">{t.label} ↗</a>)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}
