'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { type Deadline, formatDate, milestoneTime, statusLabel, deadlineStatus } from '@/lib/deadlines';
import { PHASE_LABEL, stepMilestones, type Roadmap, type RoadmapStep } from '@/lib/roadmap';
import { type RoadmapProgress } from '@/lib/roadmap-progress-shared';
import {
  EMPTY_EVIDENCE, checkHref, confirmedFor, describeOrg, orgChecksFor, personalChecksFor, placementOf,
  type CheckLink, type Evidence, type OrgEvidence, type Ticks,
} from '@/lib/roadmap-checks';

type Me = { signedIn: boolean; onRoster: boolean; progress: RoadmapProgress | null; evidence: Evidence } | null;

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

function CheckLinkChip({ link, org }: { link: CheckLink; org: string | null }) {
  if (link.href.includes('{org}') && !org) return null;
  const href = org ? checkHref(link, org) : link.href;
  const cls = 'text-[11px] font-[600] rounded-md border px-1.5 py-0.5 whitespace-nowrap';
  return href.startsWith('/')
    ? <Link href={href} className={`${cls} border-brand-100 text-brand-600 hover:bg-brand-500/10`}>{link.label} →</Link>
    : <a href={href} target="_blank" rel="noopener noreferrer" className={`${cls} border-line text-ink-mid hover:text-ink`}>{link.label} ↗</a>;
}

/** One checkpoint row: proved by GitHub, ticked by hand, or still a question. */
function CheckRow({ question, hint, link, org, state, proofNote, onToggle, disabled }: {
  question: string; hint?: string; link?: CheckLink; org: string | null;
  state: 'proved' | 'ticked' | 'open' | 'waiting'; proofNote?: string;
  onToggle?: () => void; disabled?: boolean;
}) {
  const box = state === 'proved' ? 'bg-success-600 border-success-600 text-white'
    : state === 'ticked' ? 'bg-brand-500 border-brand-500 text-white'
    : 'border-line-strong text-transparent';
  const clickable = !!onToggle && !disabled && (state === 'ticked' || state === 'open');
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <button type="button" onClick={clickable ? onToggle : undefined} disabled={!clickable} aria-pressed={state === 'ticked' || state === 'proved'}
        aria-label={question}
        title={state === 'proved' ? 'GitHub shows this' : state === 'waiting' ? 'GitHub ticks this when it happens' : clickable ? (state === 'ticked' ? 'Untick' : 'Tick if yes') : 'Sign in and join the tracker to tick'}
        className={`mt-0.5 w-[18px] h-[18px] shrink-0 rounded border-2 flex items-center justify-center text-[11px] leading-none ${box} ${clickable ? 'cursor-pointer hover:border-brand-500' : 'cursor-default'}`}>
        ✓
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`text-sm ${state === 'proved' || state === 'ticked' ? 'text-ink-mid' : 'text-ink'}`}>{question}</span>
          {state === 'proved' && <span className="text-[11px] font-[600] text-success-600">GitHub shows it{proofNote ? `: ${proofNote}` : ''}</span>}
          {state === 'waiting' && <span className="text-[11px] text-ink-faint">ticks itself once GitHub shows it</span>}
          {link && <CheckLinkChip link={link} org={org} />}
        </div>
        {hint && state !== 'proved' && <p className="text-xs text-ink-soft mt-0.5">{hint}</p>}
      </div>
    </li>
  );
}

function orgProofNote(id: string, o: OrgEvidence): string | undefined {
  if (id === 'pr') return `${o.prs} PR${o.prs === 1 ? '' : 's'}`;
  if (id === 'merged') return `${o.merged} merged`;
  if (id === 'issue') return `${o.issues} issue${o.issues === 1 ? '' : 's'}`;
  if (id === 'steady') return `${o.months} months`;
  return undefined;
}

export default function RoadmapView({ roadmaps, chips }: { roadmaps: ReadonlyArray<Roadmap>; chips: ReadonlyArray<Deadline> }) {
  const [id, setId] = useState(roadmaps[0].id);
  const [me, setMe] = useState<Me>(null);
  const [done, setDone] = useState<Record<string, string[]>>({});
  const [checks, setChecks] = useState<string[]>([]);
  const [orgChecks, setOrgChecks] = useState<Record<string, string[]>>({});
  const [orgSel, setOrgSel] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);

  const adopt = useCallback((p: RoadmapProgress | null | undefined) => {
    if (!p) return;
    setDone(p.done ?? {});
    setChecks(p.checks ?? []);
    setOrgChecks(p.orgChecks ?? {});
  }, []);

  // The programme comes from ?program= on first load, else the one the person last followed.
  useEffect(() => {
    queueMicrotask(() => setNow(Date.now()));
    const fromUrl = new URLSearchParams(window.location.search).get('program');
    if (fromUrl && roadmaps.some((r) => r.id === fromUrl)) queueMicrotask(() => setId(fromUrl));
    let alive = true;
    fetch('/api/roadmap')
      .then(async (r) => {
        const d = (await r.json().catch(() => null)) as (NonNullable<Me> & { error?: string }) | null;
        if (!alive || !d) return;
        if (!r.ok) { setError(d.error ?? 'Could not load your progress.'); return; }
        setMe({ signedIn: d.signedIn, onRoster: d.onRoster, progress: d.progress, evidence: d.evidence ?? EMPTY_EVIDENCE });
        adopt(d.progress);
        if (d.progress && !fromUrl && roadmaps.some((x) => x.id === d.progress!.program)) setId(d.progress.program);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [roadmaps, adopt]);

  const roadmap = roadmaps.find((r) => r.id === id) ?? roadmaps[0];
  const ev = me?.evidence ?? EMPTY_EVIDENCE;
  const ticks: Ticks = useMemo(() => ({ done: done[roadmap.id] ?? [], checks, orgChecks }), [done, roadmap.id, checks, orgChecks]);
  const place = useMemo(() => placementOf(roadmap, ev, ticks), [roadmap, ev, ticks]);
  const deadline = chips.find((d) => d.id === roadmap.deadline);
  const canSave = !!me?.signedIn && me.onRoster;
  const org = ev.orgs.find((o) => o.login.toLowerCase() === orgSel) ?? ev.orgs[0] ?? null;

  const pick = (next: string) => {
    setId(next); setOpen(null);
    const url = new URL(window.location.href);
    url.searchParams.set('program', next);
    window.history.replaceState(null, '', url);
  };

  /** Optimistic save: show the change, send it, roll back if the server refuses. */
  const send = useCallback(async (body: object, apply: () => void, rollback: () => void) => {
    if (!canSave || saving) return;
    apply();
    setSaving(true); setError(null);
    try {
      const r = await fetch('/api/roadmap', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = (await r.json().catch(() => ({}))) as { progress?: RoadmapProgress; error?: string };
      if (!r.ok || !d.progress) { rollback(); setError(d.error ?? 'Could not save right now. Try again shortly.'); }
      else adopt(d.progress);
    } catch {
      rollback(); setError('Could not save right now. Try again shortly.');
    } finally {
      setSaving(false);
    }
  }, [canSave, saving, adopt]);

  const toggleStep = (stepId: string) => {
    const before = done;
    const set = new Set(ticks.done);
    if (set.has(stepId)) set.delete(stepId); else set.add(stepId);
    const next = roadmap.steps.filter((s) => set.has(s.id)).map((s) => s.id);
    void send({ program: roadmap.id, done: next }, () => setDone({ ...done, [roadmap.id]: next }), () => setDone(before));
  };
  const toggleCheck = (key: string) => {
    const before = checks;
    const next = checks.includes(key) ? checks.filter((c) => c !== key) : [...checks, key];
    void send({ checks: next }, () => setChecks(next), () => setChecks(before));
  };
  const toggleOrgCheck = (login: string, checkId: string) => {
    const k = login.toLowerCase();
    const before = orgChecks;
    const cur = orgChecks[k] ?? [];
    const next = cur.includes(checkId) ? cur.filter((c) => c !== checkId) : [...cur, checkId];
    void send({ org: k, checks: next }, () => setOrgChecks({ ...orgChecks, [k]: next }), () => setOrgChecks(before));
  };

  const status = deadline && now !== null ? deadlineStatus(deadline, now) : null;
  const shown = open ?? place.current?.id ?? null;
  const detectedNumber = place.detected ? roadmap.steps.findIndex((s) => s.id === place.detected!.id) + 1 : 0;
  const topOrg = [...ev.orgs].sort((a, b) => b.merged - a.merged || b.prs - a.prs)[0];

  return (
    <main className="min-h-screen bg-panel">
      <header className="border-b border-line bg-ground">
        <div className="max-w-4xl mx-auto px-4 pt-8 pb-8">
          <h1 className="text-4xl font-[650] text-ink tracking-tight">Your open source roadmap</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-mid">
            Every step from finding an organisation to becoming a mentee, with a checklist for each organisation you target. What your GitHub already shows ticks itself; the rest are questions to answer honestly.
          </p>
          <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Programme">
            {roadmaps.map((r) => (
              <button key={r.id} type="button" role="tab" aria-selected={r.id === roadmap.id} onClick={() => pick(r.id)}
                className={`text-sm px-3 py-1.5 rounded-full border cursor-pointer transition-colors ${r.id === roadmap.id ? 'bg-brand-500 text-white border-brand-500' : 'bg-panel text-ink-mid border-line hover:text-ink'}`}>
                {r.short}{r.track ? ` (${r.track})` : ''}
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

        <section className="bg-ground border border-line rounded-2xl p-5 space-y-3" aria-live="polite">
          {me === null ? (
            <p className="text-sm text-ink-soft">Checking your sign-in…</p>
          ) : !me.signedIn ? (
            <p className="text-sm text-ink-mid">
              <a href={`/api/auth/github?next=${encodeURIComponent('/roadmap')}`} className="font-[600] text-brand-600 hover:underline">Sign in with GitHub</a> to see where your own pull requests put you, get a checklist for each of your organisations, and save your progress. You can read the whole roadmap without signing in.
            </p>
          ) : !me.onRoster ? (
            <p className="text-sm text-ink-mid">Only students on the tracker can save progress. <Link href="/join" className="font-[600] text-brand-600 hover:underline">Join the tracker</Link> first.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-ink">
                  {place.current ? <>You are on <span className="font-[650]">step {place.number}: {place.current.title}</span></> : <span className="font-[650]">Every step done. Well done.</span>}
                </p>
                <p className="text-xs text-ink-soft tabular-nums">{place.doneCount} of {place.total} steps done{saving ? ' · saving…' : ''}</p>
              </div>
              <div className="h-2 rounded-full bg-panel-2 overflow-hidden" aria-hidden="true">
                <div className="h-full bg-success-600 transition-all" style={{ width: `${(place.doneCount / place.total) * 100}%` }} />
              </div>
              {ev.prs + ev.issues > 0 && (
                <p className="text-sm text-ink-mid">
                  <span className="font-[600] text-ink">Your GitHub shows</span> {ev.prs} pull request{ev.prs === 1 ? '' : 's'}{ev.merged ? ` (${ev.merged} merged)` : ''}{ev.issues ? ` and ${ev.issues} issue${ev.issues === 1 ? '' : 's'}` : ''} outside your own repositories
                  {topOrg && (topOrg.prs + topOrg.issues) > 0 ? <>, most at <span className="font-[600]">{topOrg.name}</span></> : null}
                  {place.detected ? <>: that is step {detectedNumber}, {place.detected.title.toLowerCase()}.</> : '.'}
                </p>
              )}
              {place.crossCheck.length > 0 && (
                <div className="rounded-xl border border-warning-200 bg-warning-0 px-4 py-3 text-sm text-warning-600">
                  <span className="font-[650]">Cross-check {place.crossCheck.length === 1 ? 'one earlier step' : `${place.crossCheck.length} earlier steps`}.</span>{' '}
                  Your activity puts you past {place.crossCheck.length === 1 ? 'it' : 'them'}, but some questions are unanswered: have you really read the contributing guide, found the maintainers, read the closed pull requests? Answer them so nothing is skipped.
                  <span className="block mt-1">
                    {place.crossCheck.map((sid) => {
                      const n = roadmap.steps.findIndex((s) => s.id === sid) + 1;
                      const s = roadmap.steps[n - 1];
                      return <button key={sid} type="button" onClick={() => setOpen(sid)} className="mr-3 underline cursor-pointer">Step {n}: {s.title}</button>;
                    })}
                  </span>
                </div>
              )}
            </>
          )}
          {error && <p role="alert" className="text-sm text-error-600">{error}</p>}
        </section>

        {me?.signedIn && ev.orgs.length > 0 && (
          <section className="bg-ground border border-line rounded-2xl p-4">
            <div className="text-xs uppercase tracking-wider text-ink-soft font-[600] mb-2">Checklist for</div>
            <div className="flex flex-wrap gap-2">
              {ev.orgs.map((o) => {
                const conf = confirmedFor(o.login, ev, ticks);
                const total = roadmap.steps.reduce((n, s) => n + orgChecksFor(s.id).length, 0);
                const answered = roadmap.steps.reduce((n, s) => n + orgChecksFor(s.id).filter((c) => conf.has(c.id)).length, 0);
                const on = org?.login === o.login;
                return (
                  <button key={o.login} type="button" onClick={() => setOrgSel(o.login.toLowerCase())} aria-pressed={on}
                    className={`text-left rounded-xl border px-3 py-2 cursor-pointer transition-colors ${on ? 'border-brand-300 bg-brand-500/5 ring-1 ring-brand-100' : 'border-line hover:border-line-strong'}`}>
                    <div className="text-sm font-[600] text-ink">{o.name}</div>
                    <div className="text-[11px] text-ink-soft tabular-nums">
                      {answered}/{total} checked{describeOrg(o) ? ` · ${describeOrg(o)}` : ''}{o.chosen ? '' : ' · from your PRs'}
                    </div>
                  </button>
                );
              })}
            </div>
            {ev.orgs.some((o) => !o.chosen) && (
              <p className="text-xs text-ink-soft mt-2">Organisations marked &ldquo;from your PRs&rdquo; are where you already contribute. <Link href="/organizations" className="text-brand-600 hover:underline">Add them to My organisations</Link> if you are aiming for them.</p>
            )}
          </section>
        )}

        <ol className="space-y-3">
          {roadmap.steps.map((s, i) => {
            const st = place.states[i];
            const isCurrent = place.current?.id === s.id;
            const cross = place.crossCheck.includes(s.id);
            const expanded = shown === s.id;
            const newPhase = i === 0 || roadmap.steps[i - 1].phase !== s.phase;
            const personal = personalChecksFor(s.id);
            const orgList = orgChecksFor(s.id);
            const manual = ticks.done.includes(s.id);
            const byChecks = st.done && !manual;
            const conf = org ? confirmedFor(org.login, ev, ticks) : new Set<string>();
            const orgTicked = new Set(org ? ticks.orgChecks[org.login.toLowerCase()] ?? [] : []);
            return (
              <li key={s.id}>
                {newPhase && <h3 className="text-[11px] uppercase tracking-widest text-ink-faint font-[600] mt-6 mb-2">{PHASE_LABEL[s.phase]}</h3>}
                <div className={`rounded-xl border bg-ground transition-colors ${isCurrent ? 'border-brand-300 ring-1 ring-brand-100' : cross ? 'border-warning-200' : 'border-line'}`}>
                  <div className="flex items-start gap-3 p-4">
                    <button type="button" onClick={() => toggleStep(s.id)} disabled={!canSave || saving || byChecks} aria-pressed={st.done}
                      aria-label={st.done ? `Step ${i + 1} done` : `Mark step ${i + 1} as done`}
                      title={byChecks ? 'Done: every checkpoint answered' : canSave ? (manual ? 'Mark as not done' : 'Mark as done') : 'Sign in and join the tracker to save progress'}
                      className={`mt-0.5 w-7 h-7 shrink-0 rounded-full border-2 flex items-center justify-center text-xs font-[650] tabular-nums transition-colors ${st.done ? 'bg-success-600 border-success-600 text-white' : isCurrent ? 'border-brand-500 text-brand-600' : cross ? 'border-warning-600 text-warning-600' : 'border-line-strong text-ink-soft'} ${canSave && !byChecks ? 'cursor-pointer hover:border-success-600' : 'cursor-default'}`}>
                      {st.done ? '✓' : i + 1}
                    </button>
                    <button type="button" onClick={() => setOpen(expanded ? '' : s.id)} aria-expanded={expanded} className="flex-1 text-left cursor-pointer">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-[650] ${st.done ? 'text-ink-soft line-through decoration-ink-faint' : 'text-ink'}`}>{s.title}</span>
                        {isCurrent && canSave && <span className="text-[10px] uppercase tracking-wide font-[650] text-brand-600 bg-brand-500/10 rounded px-1.5 py-0.5">You are here</span>}
                        {cross && <span className="text-[10px] uppercase tracking-wide font-[650] text-warning-600 bg-warning-0 border border-warning-200 rounded px-1.5 py-0.5">Cross-check</span>}
                        {st.total > 0 && me?.signedIn && <span className="text-[11px] text-ink-soft tabular-nums">{st.answered}/{st.total} checkpoints</span>}
                      </div>
                      <p className="text-sm text-ink-mid mt-0.5">{s.summary}</p>
                    </button>
                  </div>
                  {expanded && (
                    <div className="px-4 pb-4 pl-14 space-y-4">
                      {(personal.length > 0 || orgList.length > 0) && (
                        <div className="rounded-xl border border-line bg-panel px-3 py-2">
                          <div className="text-xs font-[650] text-ink-soft uppercase tracking-wider pt-1">
                            Checkpoints{orgList.length > 0 && org ? <> for <span className="text-ink normal-case tracking-normal">{org.name}</span></> : null}
                          </div>
                          <ul className="divide-y divide-line">
                            {personal.map((c) => {
                              const key = `${s.id}:${c.id}`;
                              const state = ev.proved.includes(key) ? 'proved' : checks.includes(key) ? 'ticked' : 'open';
                              return <CheckRow key={key} question={c.question} org={null} state={state} onToggle={() => toggleCheck(key)} disabled={!canSave || saving} />;
                            })}
                            {orgList.length > 0 && !org && (
                              <>
                                {orgList.map((c) => <CheckRow key={c.id} question={c.question} hint={c.hint} org={null} state="open" disabled />)}
                                <li className="py-2 text-xs text-ink-soft">
                                  {me?.signedIn
                                    ? <>Add organisations to <Link href="/organizations" className="text-brand-600 hover:underline">My organisations</Link> to answer these for each one, with links straight to its pull requests and guides.</>
                                    : <>Sign in to answer these for each organisation you target.</>}
                                </li>
                              </>
                            )}
                            {org && orgList.map((c) => {
                              const provedHere = org.proved.includes(c.id);
                              const state = provedHere ? 'proved' : orgTicked.has(c.id) ? 'ticked' : c.proofOnly ? 'waiting' : 'open';
                              return (
                                <CheckRow key={c.id} question={c.question} hint={c.hint} link={c.link} org={org.login} state={state}
                                  proofNote={provedHere ? orgProofNote(c.id, org) : undefined}
                                  onToggle={() => toggleOrgCheck(org.login, c.id)} disabled={!canSave || saving || c.proofOnly} />
                              );
                            })}
                          </ul>
                          {org && orgList.length > 0 && !orgList.every((c) => conf.has(c.id)) && ev.orgs.length > 1 && (
                            <p className="text-[11px] text-ink-faint pb-1">Switch organisation above to answer for another one. A step is done once every checkpoint is answered for at least one organisation.</p>
                          )}
                        </div>
                      )}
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
