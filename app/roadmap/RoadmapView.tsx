'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { type Deadline, formatDate, milestoneTime, statusLabel, deadlineStatus } from '@/lib/deadlines';
import { PHASE_LABEL, PHASE_RANK, stepMilestones, type Phase, type Roadmap, type RoadmapStep } from '@/lib/roadmap';
import { type RoadmapProgress } from '@/lib/roadmap-progress-shared';
import {
  EMPTY_EVIDENCE, checkHref, confirmedFor, describeOrg, orgChecksFor, personalChecksFor, placementOf,
  type CheckLink, type Evidence, type OrgEvidence, type StepState, type Ticks,
} from '@/lib/roadmap-checks';
import { WALKTHROUGHS, type Walkthrough } from '@/lib/roadmap-walkthroughs';

type Me = { signedIn: boolean; onRoster: boolean; github?: string; avatarUrl?: string; progress: RoadmapProgress | null; evidence: Evidence } | null;

// ─── Look and feel ────────────────────────────────────────────────────────────

const STEP_ICON: Record<string, string> = {
  setup: '🎒', 'find-orgs': '🧭', judge: '🔍', 'get-inside': '💬', 'run-it': '🧪', 'read-code': '🗺️',
  triage: '🐛', 'first-pr': '🚀', 'review-loop': '🔁', 'level-up': '🧗', 'help-beyond-prs': '🤝', calls: '📞', 'own-area': '🏰',
  bonding: '🤝', coding: '⌨️', final: '🏁', beyond: '🌱',
  'info-session': '🎤', ideas: '💡', projects: '💡', mentors: '🧑‍🏫', proposal: '📝', 'initial-application': '📝',
  'contribution-period': '⚙️', 'final-application': '📮', apply: '📮', submit: '📮', selection: '📣', 'keep-going': '🔥', mentee: '🏆',
};
const PHASES: Phase[] = ['explore', 'join', 'contribute', 'regular', 'apply', 'mentee', 'beyond'];
const PHASE_ICON: Record<Phase, string> = { explore: '🗺️', join: '🚪', contribute: '⚒️', regular: '🏘️', apply: '📜', mentee: '👑', beyond: '🌱' };
const ZONE: Record<Phase, { name: string; tint: string; text: string }> = {
  explore: { name: 'The Explorer\'s Plains', tint: 'from-sky-500/10 to-sky-500/0', text: 'text-sky-600' },
  join: { name: 'The Village Gate', tint: 'from-cyan-500/10 to-cyan-500/0', text: 'text-cyan-600' },
  contribute: { name: 'The Contributor\'s Forge', tint: 'from-amber-500/10 to-amber-500/0', text: 'text-amber-600' },
  regular: { name: 'The Guild Hall', tint: 'from-orange-500/10 to-orange-500/0', text: 'text-orange-600' },
  apply: { name: 'The Proposal Tower', tint: 'from-violet-500/10 to-violet-500/0', text: 'text-violet-600' },
  mentee: { name: 'The Summit', tint: 'from-emerald-500/12 to-emerald-500/0', text: 'text-emerald-600' },
  beyond: { name: 'The Long Road', tint: 'from-lime-500/10 to-lime-500/0', text: 'text-lime-700' },
};
/** Scenery along the road, by zone. Purely decorative. */
const SCENERY: Record<Phase, string[]> = {
  explore: ['🌲', '🌳', '🌾', '🏕️', '⛰️', '🌲'],
  join: ['🏡', '🌳', '🏘️', '⛲', '🌷'],
  contribute: ['🏭', '⚙️', '🪨', '🌲', '🛠️'],
  regular: ['🏛️', '🌳', '🏪', '🎪', '🌻'],
  apply: ['🗼', '📜', '🌲', '🏰', '🪶'],
  mentee: ['🏔️', '⛰️', '🦅', '🌤️', '🏔️'],
  beyond: ['🌱', '🌄', '🌳', '🌱', '🌈'],
};
/** A small deterministic number in [0, 1) so scenery stays put between renders. */
const rand = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return Math.round((x - Math.floor(x)) * 1000) / 1000; };

/** Stars for a stop, saga-map style: one per third of its checkpoints, three when cleared. */
function starsOf(st: StepState): number {
  if (st.done) return 3;
  if (st.total === 0) return 0;
  return Math.min(2, Math.floor((st.answered / st.total) * 3));
}

function Stars({ n, size = 'text-[13px]' }: { n: number; size?: string }) {
  return (
    <span className={`${size} tracking-[-0.05em] leading-none`} aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((k) => <span key={k} className={k < n ? 'text-amber-400 drop-shadow-[0_1px_0_rgba(0,0,0,0.25)]' : 'text-line-strong'}>★</span>)}
    </span>
  );
}

const iconOf = (s: RoadmapStep) => STEP_ICON[s.id] ?? PHASE_ICON[s.phase];

const STATUS_PILL: Record<string, string> = {
  soon: 'bg-red-500/10 text-red-600 border-red-500/30',
  open: 'bg-success-0 text-success-600 border-success-200',
  closed: 'bg-panel-2 text-ink-soft border-line',
  upcoming: 'bg-brand-500/10 text-brand-600 border-brand-100',
};

const ROW = 150; // vertical distance between stops, px
const GAP = 150; // extra room at each world gate, px
const TOP = 90;

function relative(at: string, now: number): string {
  const days = Math.round((milestoneTime(at) - now) / 86_400_000);
  if (days === 0) return 'today';
  if (days > 0) return days === 1 ? 'tomorrow' : `in ${days} days`;
  return days === -1 ? 'yesterday' : `${-days} days ago`;
}

// ─── Small pieces ─────────────────────────────────────────────────────────────

function StepDates({ step, now, chips }: { step: RoadmapStep; now: number | null; chips: ReadonlyArray<Deadline> }) {
  const ms = stepMilestones(step, chips);
  if (ms.length === 0) return step.when?.text ? <p className="text-xs text-ink-soft">⏱ {step.when.text}</p> : null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {ms.map((m) => {
        const past = now !== null && milestoneTime(m.at) <= now;
        return (
          <li key={`${m.label}${m.at}`} className={`text-xs rounded-md border px-2 py-0.5 ${past ? 'border-line text-ink-faint' : 'border-brand-100 text-ink-mid bg-ground'}`}>
            📅 <span className="font-[600]">{formatDate(m.at)}</span> {m.label}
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

function CheckRow({ question, hint, link, org, state, proofNote, onToggle, disabled, onGuide }: {
  question: string; hint?: string; link?: CheckLink; org: string | null;
  state: 'proved' | 'ticked' | 'open' | 'waiting'; proofNote?: string;
  onToggle?: () => void; disabled?: boolean; onGuide?: () => void;
}) {
  const box = state === 'proved' ? 'bg-success-600 border-success-600 text-white'
    : state === 'ticked' ? 'bg-brand-500 border-brand-500 text-white'
    : 'border-line-strong text-transparent';
  const clickable = !!onToggle && !disabled && (state === 'ticked' || state === 'open');
  return (
    <li className="flex items-start gap-2.5 py-2">
      <button type="button" onClick={clickable ? onToggle : undefined} disabled={!clickable} aria-pressed={state === 'ticked' || state === 'proved'} aria-label={question}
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
          {onGuide && state !== 'proved' && state !== 'ticked' && (
            <button type="button" onClick={onGuide} className="text-[11px] font-[650] rounded-md border border-violet-500/30 bg-violet-500/10 text-violet-600 px-1.5 py-0.5 hover:bg-violet-500/15 cursor-pointer">📖 Not yet? Show me how</button>
          )}
        </div>
        {hint && state !== 'proved' && <p className="text-xs text-ink-soft mt-0.5">{hint}</p>}
      </div>
    </li>
  );
}

function orgProofNote(id: string, o: OrgEvidence): string | undefined {
  if (id === 'pr') return `${o.prs} PR${o.prs === 1 ? '' : 's'}`;
  if (id === 'merged' || id === 'merged3') return `${o.merged} merged`;
  if (id === 'issue') return `${o.issues} issue${o.issues === 1 ? '' : 's'}`;
  if (id === 'steady') return `${o.months} months`;
  return undefined;
}

/** A progress ring around a stop: answered checkpoints out of all. */
function Ring({ value, total, color }: { value: number; total: number; color: string }) {
  const r = 38, c = 2 * Math.PI * r;
  const f = total > 0 ? value / total : 0;
  return (
    <svg viewBox="0 0 84 84" className="absolute -inset-[8px] w-[calc(100%+16px)] h-[calc(100%+16px)] -rotate-90 pointer-events-none" aria-hidden="true">
      <circle cx="42" cy="42" r={r} fill="none" stroke="var(--color-line)" strokeWidth="4" />
      {f > 0 && <circle cx="42" cy="42" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} />}
    </svg>
  );
}

interface Badge { icon: string; name: string; how: string; earned: boolean }

function badgesOf(ev: Evidence, states: StepState[], roadmap: Roadmap): Badge[] {
  const stepDone = (id: string) => states[roadmap.steps.findIndex((s) => s.id === id)]?.done ?? false;
  return [
    { icon: '🧭', name: 'Scout', how: 'Add an organisation to My organisations', earned: ev.proved.includes('find-orgs:shortlist') },
    { icon: '🔍', name: 'Sharp eye', how: 'Answer every judging checkpoint for one organisation', earned: stepDone('judge') },
    { icon: '💬', name: 'Insider', how: 'Answer every community checkpoint for one organisation', earned: stepDone('get-inside') },
    { icon: '🗺️', name: 'Code reader', how: 'Map one organisation\'s codebase: layout, one feature traced, its CI', earned: stepDone('read-code') },
    { icon: '🐛', name: 'Bug hunter', how: 'File an issue in an organisation', earned: ev.issues > 0 },
    { icon: '🚀', name: 'First PR', how: 'Open a pull request outside your own repositories', earned: ev.prs > 0 },
    { icon: '🎉', name: 'First merge', how: 'Get a pull request merged', earned: ev.merged > 0 },
    { icon: '⭐', name: 'Five merges', how: 'Get five pull requests merged', earned: ev.merged >= 5 },
    { icon: '🔁', name: 'Review survivor', how: 'Fix CI, answer every review comment and update your branch on a pull request', earned: stepDone('review-loop') },
    { icon: '🔥', name: 'Regular', how: 'Be active in one organisation in three different months', earned: ev.orgs.some((o) => o.proved.includes('steady')) },
    { icon: '🏰', name: 'Area owner', how: 'Propose a change, join a design discussion, and be the person asked about an area', earned: stepDone('own-area') },
  ];
}

// ─── The page ─────────────────────────────────────────────────────────────────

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
  const [narrow, setNarrow] = useState(false);

  const adopt = useCallback((p: RoadmapProgress | null | undefined) => {
    if (!p) return;
    setDone(p.done ?? {});
    setChecks(p.checks ?? []);
    setOrgChecks(p.orgChecks ?? {});
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const set = () => setNarrow(mq.matches);
    queueMicrotask(set);
    mq.addEventListener('change', set);
    return () => mq.removeEventListener('change', set);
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
        setMe({ signedIn: d.signedIn, onRoster: d.onRoster, github: d.github, avatarUrl: d.avatarUrl, progress: d.progress, evidence: d.evidence ?? EMPTY_EVIDENCE });
        adopt(d.progress);
        if (d.progress && !fromUrl && roadmaps.some((x) => x.id === d.progress!.program)) setId(d.progress.program);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [roadmaps, adopt]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const roadmap = roadmaps.find((r) => r.id === id) ?? roadmaps[0];
  const ev = me?.evidence ?? EMPTY_EVIDENCE;
  const ticks: Ticks = useMemo(() => ({ done: done[roadmap.id] ?? [], checks, orgChecks }), [done, roadmap.id, checks, orgChecks]);
  const place = useMemo(() => placementOf(roadmap, ev, ticks), [roadmap, ev, ticks]);
  const deadline = chips.find((d) => d.id === roadmap.deadline);
  const canSave = !!me?.signedIn && me.onRoster;
  const signedIn = !!me?.signedIn;
  const org = ev.orgs.find((o) => o.login.toLowerCase() === orgSel) ?? ev.orgs[0] ?? null;
  const currentIdx = place.current ? roadmap.steps.findIndex((s) => s.id === place.current!.id) : roadmap.steps.length;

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

  // HUD numbers
  const answered = place.states.reduce((n, s) => n + s.answered, 0);
  const totalChecks = place.states.reduce((n, s) => n + s.total, 0);
  const xp = answered * 10 + place.doneCount * 50;
  const badges = badgesOf(ev, place.states, roadmap);

  // Map geometry: x in percent of the map's width, y in px.
  const xs = narrow ? [50, 64, 50, 36] : [50, 76, 50, 24];
  // Each new world starts after a gate, so stops shift down by GAP per world.
  const worldOf = roadmap.steps.map((s) => PHASES.filter((ph) => roadmap.steps.some((x) => x.phase === ph)).indexOf(s.phase));
  const pts = roadmap.steps.map((_, i) => ({ x: xs[i % xs.length], y: TOP + i * ROW + worldOf[i] * GAP }));
  const height = pts[pts.length - 1].y + 140;
  const lastOfWorld = (i: number) => i === roadmap.steps.length - 1 || roadmap.steps[i + 1].phase !== roadmap.steps[i].phase;
  const seg = (a: { x: number; y: number }, b: { x: number; y: number }) => `M ${a.x} ${a.y} C ${a.x} ${(a.y + b.y) / 2}, ${b.x} ${(a.y + b.y) / 2}, ${b.x} ${b.y}`;
  const zones = PHASES.map((ph) => {
    const idx = roadmap.steps.map((s, i) => (s.phase === ph ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return null;
    const first = idx[0], last = idx[idx.length - 1];
    const top = first === 0 ? 0 : (pts[first - 1].y + pts[first].y) / 2;
    const bottom = last === roadmap.steps.length - 1 ? height : (pts[last].y + pts[last + 1].y) / 2;
    const stars = idx.reduce((n, i) => n + starsOf(place.states[i]), 0);
    const cleared = idx.every((i) => place.states[i].done);
    return { ph, top, height: bottom - top, first, stars, max: idx.length * 3, cleared, world: worldOf[first] + 1 };
  }).filter((z): z is NonNullable<typeof z> => !!z);
  const totalStars = zones.reduce((n, z) => n + z.stars, 0);
  const maxStars = zones.reduce((n, z) => n + z.max, 0);

  const openIdx = open ? roadmap.steps.findIndex((s) => s.id === open) : -1;
  const openStep = openIdx >= 0 ? roadmap.steps[openIdx] : null;

  return (
    <main className="min-h-screen bg-panel">
      {/* World select */}
      <header className="border-b border-line bg-ground">
        <div className="max-w-5xl mx-auto px-4 pt-8 pb-6">
          <p className="text-xs uppercase tracking-[0.2em] text-brand-600 font-[650]">Quest map</p>
          <h1 className="text-4xl font-[650] text-ink tracking-tight mt-1">Your road to mentee</h1>
          <p className="mt-2 max-w-2xl text-ink-mid leading-relaxed">
            Pick a programme and walk the real path: explore, get inside, contribute, become a regular, apply, and keep going after. Every stop has checkpoints for each organisation you target; what GitHub already shows ticks itself.
          </p>
          <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Programme">
            {roadmaps.map((r) => {
              const on = r.id === roadmap.id;
              return (
                <button key={r.id} type="button" role="tab" aria-selected={on} onClick={() => pick(r.id)}
                  className={`text-sm px-3.5 py-2 rounded-xl border-2 cursor-pointer transition-all font-[600] ${on ? 'bg-brand-500 text-white border-brand-500 shadow-md -translate-y-0.5' : 'bg-panel text-ink-mid border-line hover:text-ink hover:border-line-strong'}`}>
                  {r.short}{r.track ? ` · ${r.track}` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        {/* HUD */}
        <section className="rounded-2xl border border-line bg-ground p-4 sm:p-5" aria-live="polite">
          {me === null ? (
            <p className="text-sm text-ink-soft">Loading your save…</p>
          ) : !signedIn ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-mid max-w-xl">Sign in to put yourself on the map: your pull requests set your level, and you collect badges as you go. The whole map is readable without signing in.</p>
              <a href={`/api/auth/github?next=${encodeURIComponent('/roadmap')}`} className="text-sm font-[650] rounded-xl bg-ink text-ground px-4 py-2 hover:opacity-90">Sign in with GitHub</a>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="relative">
                  {me.avatarUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={me.avatarUrl} alt="" className="w-14 h-14 rounded-2xl border-2 border-brand-500 object-cover" />
                    : <div className="w-14 h-14 rounded-2xl border-2 border-brand-500 flex items-center justify-center text-2xl">🧑‍💻</div>}
                  <span className="absolute -bottom-2 -right-2 text-[11px] font-[750] bg-brand-500 text-white rounded-lg px-1.5 py-0.5 tabular-nums shadow">Lv {Math.min(place.number, place.total)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-ink-soft">@{me.github}{!me.onRoster && <> · <Link href="/join" className="text-brand-600 hover:underline">join the tracker to save</Link></>}</div>
                  <div className="text-lg font-[650] text-ink leading-tight">
                    {place.current ? <><span className="text-brand-600">{PHASE_RANK[place.current.phase]}</span> · {iconOf(place.current)} {place.current.title}</> : <>🌱 Journey complete</>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <div className="h-2.5 flex-1 min-w-40 max-w-sm rounded-full bg-panel-2 overflow-hidden" aria-hidden="true">
                      <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-success-600 transition-all" style={{ width: `${totalChecks ? (answered / totalChecks) * 100 : 0}%` }} />
                    </div>
                    <span className="text-xs text-ink-mid tabular-nums whitespace-nowrap">⚡ {xp} XP · <span className="text-amber-500">★</span> {totalStars}/{maxStars} · {answered}/{totalChecks} checkpoints · {place.doneCount}/{place.total} stops{saving ? ' · saving…' : ''}</span>
                  </div>
                </div>
                {status && deadline && <span className={`text-xs font-[600] rounded-full border px-2.5 py-1 ${STATUS_PILL[status]}`}>{statusLabel(deadline, now!)}</span>}
              </div>
              <div className="flex flex-wrap gap-2" aria-label="Badges">
                {badges.map((b) => (
                  <span key={b.name} title={b.earned ? `${b.name}: earned` : `${b.name}: ${b.how}`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-[600] transition-all ${b.earned ? 'border-amber-400/60 bg-amber-400/10 text-ink shadow-sm' : 'border-line text-ink-faint grayscale opacity-60'}`}>
                    <span className="text-sm">{b.icon}</span>{b.name}
                  </span>
                ))}
              </div>
              {ev.prs + ev.issues > 0 && (
                <p className="text-sm text-ink-mid">
                  <span className="font-[600] text-ink">GitHub shows</span> {ev.prs} PR{ev.prs === 1 ? '' : 's'}{ev.merged ? ` (${ev.merged} merged)` : ''}{ev.issues ? `, ${ev.issues} issue${ev.issues === 1 ? '' : 's'}` : ''}
                  {place.detected ? <> → that puts you at <span className="font-[600]">stop {roadmap.steps.findIndex((s) => s.id === place.detected!.id) + 1}</span>.</> : '.'}
                </p>
              )}
              {place.crossCheck.length > 0 && (
                <div className="rounded-xl border border-warning-200 bg-warning-0 px-3 py-2 text-sm text-warning-600">
                  ⚠️ <span className="font-[650]">You jumped ahead.</span> {place.crossCheck.length === 1 ? 'One stop behind you has' : `${place.crossCheck.length} stops behind you have`} unanswered checkpoints (the amber <b>!</b> on the map). Have you really read the contributing guide, found the maintainers, read the closed PRs?
                </div>
              )}
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-sm text-error-600">{error}</p>}
        </section>

        {/* Which organisation the checkpoints are for */}
        {signedIn && ev.orgs.length > 0 && (
          <section className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase tracking-wider text-ink-soft font-[650] mr-1">Questing for</span>
            {ev.orgs.map((o) => {
              const conf = confirmedFor(o.login, ev, ticks);
              const total = roadmap.steps.reduce((n, s) => n + orgChecksFor(s.id).length, 0);
              const got = roadmap.steps.reduce((n, s) => n + orgChecksFor(s.id).filter((c) => conf.has(c.id)).length, 0);
              const on = org?.login === o.login;
              return (
                <button key={o.login} type="button" onClick={() => setOrgSel(o.login.toLowerCase())} aria-pressed={on}
                  title={describeOrg(o) || undefined}
                  className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 cursor-pointer transition-all ${on ? 'border-brand-500 bg-brand-500/10 shadow-sm' : 'border-line bg-ground hover:border-line-strong'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://github.com/${encodeURIComponent(o.login)}.png?size=48`} alt="" className="w-6 h-6 rounded-md bg-panel-2" />
                  <span className="text-sm font-[600] text-ink">{o.name}</span>
                  <span className="text-[11px] text-ink-soft tabular-nums">{got}/{total}</span>
                  {!o.chosen && <span className="text-[10px] text-ink-faint">from PRs</span>}
                </button>
              );
            })}
          </section>
        )}

        {/* The map */}
        <section className="relative rounded-3xl border border-line bg-ground overflow-hidden" style={{ height }} aria-label={`${roadmap.name} quest map`}>
          {/* Map paper: a faint survey grid under everything */}
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{
            backgroundImage: 'linear-gradient(to right, color-mix(in srgb, var(--color-line) 55%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--color-line) 55%, transparent) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }} />
          {zones.map((z) => (
            <div key={z.ph} className={`absolute inset-x-0 bg-gradient-to-b ${ZONE[z.ph].tint} border-t border-dashed border-line-strong/50 first:border-t-0`} style={{ top: z.top, height: z.height }}>
              {z.first === 0 && <div className={`absolute left-4 top-3 z-[1] text-[11px] uppercase tracking-[0.18em] font-[700] ${ZONE[z.ph].text}`}>
                World {z.world} · {PHASE_ICON[z.ph]} {PHASE_LABEL[z.ph]}
                <span className="block normal-case tracking-normal font-[500] text-ink-faint text-[11px]">{ZONE[z.ph].name}</span>
                {signedIn && <span className="block mt-0.5 normal-case tracking-normal"><span className="text-amber-500">★</span> <span className="text-ink-soft font-[600] tabular-nums">{z.stars}/{z.max}</span></span>}
              </div>}
            </div>
          ))}

          {/* Terrain: contour hills, then the road */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
            {pts.map((p, i) => {
              const hx = Math.round(p.x > 55 ? 12 + rand(i) * 10 : p.x < 45 ? 88 - rand(i) * 10 : (i % 2 ? 10 : 90));
              const hy = Math.round(p.y + 40 + rand(i + 7) * 40);
              return (
                <g key={`hill-${i}`} opacity={0.5}>
                  {[1, 0.72, 0.46, 0.22].map((k) => (
                    <ellipse key={k} cx={hx} cy={hy} rx={9 * k} ry={58 * k} fill="none" stroke="var(--color-line-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  ))}
                </g>
              );
            })}
            {pts.slice(1).map((p, i) => {
              const d = seg(pts[i], p);
              return (
                <g key={`road-${i}`}>
                  <path d={d} fill="none" stroke="#a8a29e" strokeOpacity="0.55" strokeWidth="34" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  <path d={d} fill="none" stroke="#52525b" strokeWidth="26" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
            {pts.slice(1).map((p, i) => {
              const d = seg(pts[i], p);
              const walked = i + 1 <= currentIdx;
              const next = i === currentIdx && signedIn;
              return walked
                ? <path key={`line-${i}`} d={d} fill="none" stroke="#4ade80" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                : <path key={`line-${i}`} d={d} fill="none" stroke={next ? 'var(--color-brand-500)' : '#fafaf9'} strokeOpacity={next ? 1 : 0.85} strokeWidth={next ? 4 : 2.5}
                    strokeDasharray={next ? '3 11' : '10 12'} strokeLinecap="round" vectorEffect="non-scaling-stroke" className={next ? 'quest-march' : ''} />;
            })}
          </svg>

          {/* Scenery along the roadside */}
          {pts.map((p, i) => {
            const set = SCENERY[roadmap.steps[i].phase];
            const side = p.x > 55 ? 'left' : p.x < 45 ? 'right' : (i % 2 ? 'left' : 'right');
            return [0, 1].map((k) => {
              const n = i * 3 + k;
              const x = Math.round(side === 'left' ? 3 + rand(n) * (narrow ? 8 : 13) : 97 - rand(n) * (narrow ? 8 : 13));
              const y = Math.round(p.y - 30 + k * 62 + rand(n + 11) * 24);
              return (
                <span key={`sc-${i}-${k}`} aria-hidden="true" className="absolute pointer-events-none select-none -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${x}%`, top: y, fontSize: narrow ? 18 : 22 + Math.round(rand(n + 3) * 10), opacity: 0.75 }}>
                  {set[(i + k) % set.length]}
                </span>
              );
            });
          })}

          {/* World gates where the road crosses into the next world */}
          {zones.filter((z) => z.first > 0).map((z) => {
            const a = pts[z.first - 1], b = pts[z.first];
            const prev = zones.find((y) => y.world === z.world - 1);
            const open = !signedIn || !!prev?.cleared;
            // Sit the gate on the road a little past the world boundary, clear of the boss's label.
            const t = 0.66, u = 1 - t, mid = (a.y + b.y) / 2;
            const gx = a.x * (u * u * u + 3 * u * u * t) + b.x * (3 * u * t * t + t * t * t);
            const gy = Math.round(a.y * u * u * u + mid * 3 * u * t + b.y * t * t * t);
            return (
              <div key={`gate-${z.ph}`} className="absolute z-[2] -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ left: `${Math.round(gx * 10) / 10}%`, top: gy }}>
                <div className={`flex items-center gap-2 rounded-2xl border-2 px-3 py-1.5 shadow-lg whitespace-nowrap ${open ? 'bg-ground border-line-strong' : 'bg-panel-2 border-line'}`}>
                  <span className="text-xl" aria-hidden="true">{signedIn ? (open ? '🔓' : '🔒') : '⛩️'}</span>
                  <span className="leading-tight">
                    <span className={`block text-[10px] uppercase tracking-[0.16em] font-[750] ${ZONE[z.ph].text}`}>World {z.world}</span>
                    <span className="block text-sm font-[700] text-ink">{PHASE_ICON[z.ph]} {PHASE_LABEL[z.ph]}{signedIn && <span className="ml-1.5 text-[11px] font-[600] text-ink-soft tabular-nums"><span className="text-amber-500">★</span> {z.stars}/{z.max}</span>}</span>
                    <span className="block text-[10px] text-ink-faint">{ZONE[z.ph].name}</span>
                    {signedIn && !open && <span className="block text-[10px] text-ink-soft">Clear World {z.world - 1} to open the gate</span>}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Start and finish markers, and a compass */}
          <div className="absolute right-4 top-3 text-center pointer-events-none select-none" aria-hidden="true">
            <div className="w-11 h-11 rounded-full border-2 border-line-strong bg-ground/80 flex items-center justify-center text-xl">🧭</div>
            <div className="text-[10px] font-[700] text-ink-soft tracking-widest mt-0.5">N</div>
          </div>
          <div className="absolute pointer-events-none select-none text-[11px] font-[700] uppercase tracking-wider text-ink-soft" aria-hidden="true"
            style={{ left: `calc(${pts[0].x}% - 110px)`, top: pts[0].y - 10 }}>🚩 Start</div>
          <div className="absolute pointer-events-none select-none text-2xl" aria-hidden="true"
            style={{ left: `calc(${pts[pts.length - 1].x}% + 44px)`, top: pts[pts.length - 1].y - 40 }}>🏁</div>

          {roadmap.steps.map((s, i) => {
            const st = place.states[i];
            const p = pts[i];
            const isCurrent = signedIn && place.current?.id === s.id;
            const cross = place.crossCheck.includes(s.id);
            const ahead = signedIn && i > currentIdx;
            const ms = stepMilestones(s, chips).filter((m) => now !== null && milestoneTime(m.at) > now);
            const ringColor = cross ? 'var(--color-warning-400)' : 'var(--color-brand-500)';
            const face = st.done
              ? 'bg-success-600 text-white border-success-600'
              : isCurrent ? 'bg-ground border-brand-500 quest-glow'
              : cross ? 'bg-warning-0 border-warning-400'
              : ahead ? 'bg-panel-2 border-line'
              : 'bg-ground border-line-strong';
            const labelLeft = p.x > 60;
            const labelRight = p.x < 40;
            const boss = lastOfWorld(i);
            const stars = starsOf(st);
            return (
              <div key={s.id} className="absolute" style={{ left: `${p.x}%`, top: p.y }}>
                {isCurrent && (
                  <div className="absolute left-1/2 -top-[86px] quest-bob flex flex-col items-center z-10 pointer-events-none">
                    {me?.avatarUrl
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={me.avatarUrl} alt="" className="w-9 h-9 rounded-full border-2 border-brand-500 shadow-lg" />
                      : <span className="text-2xl">🧑‍💻</span>}
                    <span className="text-[10px] font-[750] uppercase tracking-wide text-white bg-brand-500 rounded px-1.5 mt-0.5 shadow">You</span>
                  </div>
                )}
                <button type="button" onClick={() => setOpen(s.id)} aria-label={`Stop ${i + 1}${boss ? ' (world boss)' : ''}: ${s.title}${st.done ? ', cleared' : isCurrent ? ', you are here' : cross ? ', cross-check' : ''}${signedIn ? `, ${stars} of 3 stars` : ''}`}
                  className={`relative -translate-x-1/2 -translate-y-1/2 ${boss ? 'w-[84px] h-[84px] text-[34px] ring-4 ring-amber-400/70 ring-offset-2 ring-offset-ground' : 'w-[68px] h-[68px] text-[28px]'} rounded-full border-4 flex items-center justify-center cursor-pointer transition-transform hover:scale-110 focus-visible:scale-110 shadow-md ${face}`}>
                  {boss && <span aria-hidden="true" className="absolute -top-5 left-1/2 -translate-x-1/2 text-xl drop-shadow">👑</span>}
                  {signedIn && st.total > 0 && !st.done && <Ring value={st.answered} total={st.total} color={ringColor} />}
                  <span aria-hidden="true" className={ahead ? 'opacity-50' : ''}>{st.done ? '✓' : iconOf(s)}</span>
                  <span className={`absolute -bottom-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full text-[11px] font-[750] flex items-center justify-center border-2 border-ground tabular-nums ${st.done ? 'bg-success-600 text-white' : cross ? 'bg-warning-400 text-white' : isCurrent ? 'bg-brand-500 text-white' : 'bg-panel-2 text-ink-mid'}`}>
                    {cross ? '!' : i + 1}
                  </span>
                </button>
                <div className={`absolute ${narrow ? 'w-[130px]' : 'w-[190px]'} ${labelLeft ? `${boss ? 'right-[58px]' : 'right-[48px]'} text-right -translate-y-1/2` : labelRight ? `${boss ? 'left-[58px]' : 'left-[48px]'} -translate-y-1/2` : `left-1/2 -translate-x-1/2 ${boss ? 'top-[52px]' : 'top-[42px]'} text-center`}`}>
                  <div className={`inline-block rounded-xl bg-ground/90 backdrop-blur-sm border shadow-sm px-2.5 py-1.5 ${boss ? 'border-amber-400/70' : 'border-line/70'}`}>
                    {boss && <div className="text-[10px] uppercase tracking-[0.14em] font-[750] text-amber-600">World {worldOf[i] + 1} boss</div>}
                    <button type="button" onClick={() => setOpen(s.id)} className={`text-sm font-[650] leading-tight cursor-pointer hover:underline ${st.done ? 'text-ink-soft' : ahead ? 'text-ink-mid' : 'text-ink'}`}>{s.title}</button>
                    {signedIn && <div className="mt-0.5"><Stars n={stars} /></div>}
                    {((signedIn && st.total > 0) || (ms[0] && now !== null)) && (
                      <div className="text-[11px] text-ink-soft mt-0.5 tabular-nums">
                        {signedIn && st.total > 0 ? `${st.answered}/${st.total} checkpoints` : null}
                        {ms[0] && now !== null && <span className="block text-brand-600">📅 {formatDate(ms[0].at)} · {relative(ms[0].at, now)}</span>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        <section className="rounded-2xl border border-line bg-ground p-4 text-sm text-ink-mid space-y-2">
          <div className="font-[650] text-ink">{roadmap.name}</div>
          <p>{roadmap.intro}</p>
          <ul className="list-disc pl-5 space-y-1 text-ink-soft">{roadmap.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          {deadline && <p className="text-xs text-ink-faint">Dates: {deadline.source} <a href={deadline.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">Official page ↗</a></p>}
        </section>
      </div>

      {/* Stop details */}
      {openStep && (
        <>
          <div className="fixed inset-0 bg-black/30 z-40" onClick={() => setOpen(null)} aria-hidden="true" />
          <aside role="dialog" aria-modal="true" aria-label={openStep.title}
            className="quest-drawer fixed z-50 inset-y-0 right-0 w-full sm:w-[480px] bg-ground border-l border-line shadow-2xl overflow-y-auto">
            <StopPanel key={openStep.id}
              step={openStep} index={openIdx} total={roadmap.steps.length} state={place.states[openIdx]}
              isCurrent={signedIn && place.current?.id === openStep.id} cross={place.crossCheck.includes(openStep.id)}
              manual={ticks.done.includes(openStep.id)} canSave={canSave} saving={saving} signedIn={signedIn}
              ev={ev} org={org} checks={checks} orgTicked={new Set(org ? ticks.orgChecks[org.login.toLowerCase()] ?? [] : [])}
              now={now} chips={chips}
              onClose={() => setOpen(null)}
              onPrev={openIdx > 0 ? () => setOpen(roadmap.steps[openIdx - 1].id) : undefined}
              onNext={openIdx < roadmap.steps.length - 1 ? () => setOpen(roadmap.steps[openIdx + 1].id) : undefined}
              onToggleStep={() => toggleStep(openStep.id)} onToggleCheck={toggleCheck} onToggleOrgCheck={toggleOrgCheck}
            />
          </aside>
        </>
      )}
    </main>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}
      className="absolute top-1.5 right-1.5 text-[10px] font-[650] rounded border border-white/20 text-zinc-300 px-1.5 py-0.5 hover:bg-white/10 cursor-pointer">
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

/** A numbered, step-by-step guide for people doing this for the first time. */
function WalkthroughBox({ w, open, onToggle, boxRef }: { w: Walkthrough; open: boolean; onToggle: () => void; boxRef: Ref<HTMLDivElement> }) {
  return (
    <div ref={boxRef} className="rounded-2xl border-2 border-violet-500/30 bg-violet-500/[0.04] scroll-mt-4">
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left cursor-pointer">
        <span>
          <span className="block text-xs font-[700] text-violet-600 uppercase tracking-wider">📖 First time? Step-by-step guide</span>
          <span className="block text-sm font-[650] text-ink">{w.title} <span className="text-ink-soft font-[500]">· {w.time}</span></span>
        </span>
        <span className="text-ink-soft text-lg">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 space-y-3">
          <p className="text-sm text-ink-mid">{w.intro}</p>
          <ol className="space-y-3">
            {w.steps.map((st, i) => (
              <li key={st.title} className="flex gap-2.5">
                <span className="shrink-0 w-6 h-6 rounded-full bg-violet-600 text-white text-xs font-[700] flex items-center justify-center tabular-nums">{i + 1}</span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-sm font-[650] text-ink">{st.title}</div>
                  <p className="text-sm text-ink-mid">{st.body}</p>
                  {st.code && (
                    <div className="relative">
                      <pre className="rounded-lg bg-zinc-900 text-zinc-100 text-[12px] leading-relaxed px-3 py-2 pr-14 overflow-x-auto"><code>{st.code}</code></pre>
                      <CopyButton text={st.code} />
                    </div>
                  )}
                  {st.link && (st.link.href.startsWith('/')
                    ? <Link href={st.link.href} className="inline-block text-xs font-[600] text-brand-600 hover:underline">{st.link.label} →</Link>
                    : <a href={st.link.href} target="_blank" rel="noopener noreferrer" className="inline-block text-xs font-[600] text-brand-600 hover:underline">{st.link.label} ↗</a>)}
                </div>
              </li>
            ))}
          </ol>
          {w.stuck && (
            <div className="rounded-xl border border-warning-200 bg-warning-0 px-3 py-2">
              <div className="text-xs font-[700] text-warning-600 uppercase tracking-wider mb-1">🆘 If you get stuck</div>
              <ul className="list-disc pl-5 text-sm text-ink-mid space-y-1">{w.stuck.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
          {w.links && (
            <div className="flex flex-wrap gap-2">
              {w.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="text-xs font-[600] rounded-lg border border-line text-ink-mid px-2.5 py-1 hover:text-ink">{l.label} ↗</a>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StopPanel(props: {
  step: RoadmapStep; index: number; total: number; state: StepState; isCurrent: boolean; cross: boolean; manual: boolean;
  canSave: boolean; saving: boolean; signedIn: boolean; ev: Evidence; org: OrgEvidence | null; checks: string[];
  orgTicked: Set<string>; now: number | null; chips: ReadonlyArray<Deadline>;
  onClose: () => void; onPrev?: () => void; onNext?: () => void;
  onToggleStep: () => void; onToggleCheck: (key: string) => void; onToggleOrgCheck: (login: string, id: string) => void;
}) {
  const { step: s, state: st, org, ev } = props;
  const personal = personalChecksFor(s.id);
  const orgList = orgChecksFor(s.id);
  const byChecks = st.done && !props.manual;
  const walk = WALKTHROUGHS[s.id];
  // Open the guide straight away for someone on this stop who has not done its guided checkpoint yet.
  const needsGuide = !!walk && [
    ...personal.filter((c) => c.guide).map((c) => ev.proved.includes(`${s.id}:${c.id}`) || props.checks.includes(`${s.id}:${c.id}`)),
    ...orgList.filter((c) => c.guide).map((c) => !!org && (org.proved.includes(c.id) || props.orgTicked.has(c.id))),
  ].some((v) => !v);
  const [guideOpen, setGuideOpen] = useState(needsGuide && (props.isCurrent || !props.signedIn));
  const guideRef = useRef<HTMLDivElement>(null);
  const showGuide = () => { setGuideOpen(true); requestAnimationFrame(() => guideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const navBtn = 'text-xs font-[600] rounded-lg border border-line px-2.5 py-1 text-ink-mid hover:text-ink disabled:opacity-40 cursor-pointer disabled:cursor-default';
  return (
    <div className="p-5 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button type="button" onClick={props.onPrev} disabled={!props.onPrev} className={navBtn}>← Prev stop</button>
          <button type="button" onClick={props.onNext} disabled={!props.onNext} className={navBtn}>Next stop →</button>
        </div>
        <button type="button" onClick={props.onClose} aria-label="Close" className="text-ink-soft hover:text-ink text-2xl leading-none cursor-pointer px-1">×</button>
      </div>

      <div className="flex items-start gap-3">
        <div className={`w-14 h-14 shrink-0 rounded-2xl border-2 flex items-center justify-center text-3xl ${st.done ? 'bg-success-600 border-success-600 text-white' : props.cross ? 'bg-warning-0 border-warning-400' : 'bg-panel border-brand-500'}`}>
          {st.done ? '✓' : iconOf(s)}
        </div>
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-[0.16em] text-ink-soft font-[650]">Stop {props.index + 1} of {props.total} · {PHASE_LABEL[s.phase]}</div>
          <h2 className="text-xl font-[650] text-ink leading-tight">{s.title}</h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {props.isCurrent && <span className="text-[10px] uppercase tracking-wide font-[700] text-white bg-brand-500 rounded px-1.5 py-0.5">You are here</span>}
            {props.cross && <span className="text-[10px] uppercase tracking-wide font-[700] text-warning-600 bg-warning-0 border border-warning-200 rounded px-1.5 py-0.5">Cross-check</span>}
            {st.done && <span className="text-[10px] uppercase tracking-wide font-[700] text-success-600 bg-success-0 rounded px-1.5 py-0.5">Cleared</span>}
          </div>
        </div>
      </div>
      <p className="text-sm text-ink-mid leading-relaxed">{s.summary}</p>
      {s.doneWhen && (
        <div className="rounded-xl border border-success-200 bg-success-0 px-3 py-2 text-sm text-ink">
          <span className="font-[700] text-success-600">🏳️ Cleared when: </span>{s.doneWhen}
        </div>
      )}
      <StepDates step={s} now={props.now} chips={props.chips} />

      {(personal.length > 0 || orgList.length > 0) && (
        <div className="rounded-2xl border border-line bg-panel px-3 py-2">
          <div className="flex items-center justify-between pt-1">
            <div className="text-xs font-[700] text-ink-soft uppercase tracking-wider">
              🎯 Checkpoints{orgList.length > 0 && org ? <> · <span className="text-ink normal-case tracking-normal">{org.name}</span></> : null}
            </div>
            {props.signedIn && st.total > 0 && <span className="text-xs text-ink-soft tabular-nums">{st.answered}/{st.total}</span>}
          </div>
          <ul className="divide-y divide-line">
            {personal.map((c) => {
              const key = `${s.id}:${c.id}`;
              const state = ev.proved.includes(key) ? 'proved' : props.checks.includes(key) ? 'ticked' : 'open';
              return <CheckRow key={key} question={c.question} org={null} state={state} onToggle={() => props.onToggleCheck(key)} disabled={!props.canSave || props.saving} onGuide={walk && c.guide ? showGuide : undefined} />;
            })}
            {orgList.length > 0 && !org && (
              <>
                {orgList.map((c) => <CheckRow key={c.id} question={c.question} hint={c.hint} org={null} state="open" disabled onGuide={walk && c.guide ? showGuide : undefined} />)}
                <li className="py-2 text-xs text-ink-soft">
                  {props.signedIn
                    ? <>Add organisations to <Link href="/organizations" className="text-brand-600 hover:underline">My organisations</Link> to answer these for each one, with links straight to its pull requests and guides.</>
                    : <>Sign in to answer these for each organisation you target.</>}
                </li>
              </>
            )}
            {org && orgList.map((c) => {
              const provedHere = org.proved.includes(c.id);
              const state = provedHere ? 'proved' : props.orgTicked.has(c.id) ? 'ticked' : c.proofOnly ? 'waiting' : 'open';
              return (
                <CheckRow key={c.id} question={c.question} hint={c.hint} link={c.link} org={org.login} state={state}
                  proofNote={provedHere ? orgProofNote(c.id, org) : undefined}
                  onToggle={() => props.onToggleOrgCheck(org.login, c.id)} disabled={!props.canSave || props.saving || c.proofOnly}
                  onGuide={walk && c.guide ? showGuide : undefined} />
              );
            })}
          </ul>
          {org && orgList.length > 1 && ev.orgs.length > 1 && (
            <p className="text-[11px] text-ink-faint pb-1">Switch organisation under &ldquo;Questing for&rdquo; to answer for another. A stop is cleared once every checkpoint is answered for one organisation.</p>
          )}
        </div>
      )}

      {walk && <WalkthroughBox w={walk} open={guideOpen} onToggle={() => setGuideOpen((o) => !o)} boxRef={guideRef} />}

      <div>
        <div className="text-xs font-[700] text-ink-soft uppercase tracking-wider mb-1.5">🗒️ How to do it</div>
        <ol className="list-decimal pl-5 text-sm text-ink space-y-1">{s.actions.map((a) => <li key={a}>{a}</li>)}</ol>
      </div>
      {s.reality && (
        <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 px-3 py-2">
          <div className="text-xs font-[700] text-violet-600 uppercase tracking-wider mb-1">🎯 What really happens</div>
          <ul className="list-disc pl-5 text-sm text-ink-mid space-y-1">{s.reality.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
      {s.avoid && (
        <div>
          <div className="text-xs font-[700] text-red-600 uppercase tracking-wider mb-1.5">☠️ Traps</div>
          <ul className="list-disc pl-5 text-sm text-ink-mid space-y-1">{s.avoid.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
      {(s.tools || s.links) && (
        <div className="flex flex-wrap gap-2">
          {s.tools?.map((t) => <Link key={t.href} href={t.href} className="text-xs font-[600] rounded-lg border border-brand-100 bg-brand-500/5 text-brand-600 px-2.5 py-1 hover:bg-brand-500/10">{t.label} →</Link>)}
          {s.links?.map((t) => <a key={t.href} href={t.href} target="_blank" rel="noopener noreferrer" className="text-xs font-[600] rounded-lg border border-line text-ink-mid px-2.5 py-1 hover:text-ink">{t.label} ↗</a>)}
        </div>
      )}

      {props.signedIn && (
        <button type="button" onClick={props.onToggleStep} disabled={!props.canSave || props.saving || byChecks}
          className={`w-full rounded-xl py-2.5 text-sm font-[650] cursor-pointer disabled:cursor-default transition-colors ${st.done ? 'bg-success-0 text-success-600 border border-success-200' : 'bg-brand-500 text-white hover:bg-brand-600 disabled:opacity-50'}`}>
          {byChecks ? '✓ Cleared: every checkpoint answered' : props.manual ? 'Cleared · click to undo' : props.canSave ? 'Mark this stop cleared' : 'Join the tracker to save'}
        </button>
      )}
    </div>
  );
}
