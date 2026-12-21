'use client';

import { useSyncExternalStore } from 'react';
import {
  countdown,
  deadlineStatus,
  formatDate,
  milestoneTime,
  nextMilestone,
  statusLabel,
  type Deadline,
  type DeadlineStatus,
  type Milestone,
} from '@/lib/deadlines';

/*
 * Everything on /programs that depends on the clock. One shared ticker drives
 * every countdown. The server snapshot is 0 and so is the first client
 * render, so hydration matches; the real clock takes over once subscribed.
 * Dates and statuses come from the same chips as the postcard.
 */
const subscribers = new Set<() => void>();
let currentNow = 0;
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(onChange: () => void) {
  subscribers.add(onChange);
  if (!timer) {
    currentNow = Date.now();
    timer = setInterval(() => { currentNow = Date.now(); subscribers.forEach((fn) => fn()); }, 1000);
  }
  return () => {
    subscribers.delete(onChange);
    if (subscribers.size === 0 && timer) { clearInterval(timer); timer = null; }
  };
}

function useNow(): number {
  return useSyncExternalStore(subscribe, () => currentNow, () => 0);
}

const pad = (n: number) => String(n).padStart(2, '0');

const TONE: Record<DeadlineStatus, string> = {
  soon: 'bg-red-500/10 text-red-600 border-red-300 dark:text-red-300',
  open: 'bg-success-600/10 text-success-600 border-success-600/40',
  closed: 'bg-ink-faint/10 text-ink-soft border-line-strong',
  upcoming: 'bg-brand-500/8 text-brand-600 border-brand-500/40',
};

/** The chip's status words, with "expected" when every date ahead is an estimate. */
function statusOf(d: Deadline, now: number): { status: DeadlineStatus; label: string; estimated: boolean } {
  const ahead = d.milestones.filter((m) => milestoneTime(m.at) > now);
  const estimated = ahead.length > 0 && ahead.every((m) => m.estimated);
  return { status: deadlineStatus(d, now), label: statusLabel(d, now), estimated };
}

/** The soonest countdown target among a programme's chips. */
function soonest(chips: ReadonlyArray<Deadline>, now: number): { chip: Deadline; next: Milestone } | null {
  let best: { chip: Deadline; next: Milestone } | null = null;
  for (const chip of chips) {
    const next = nextMilestone(chip, now);
    if (next && (!best || milestoneTime(next.at) < milestoneTime(best.next.at))) best = { chip, next };
  }
  return best;
}

function Clock({ target, now, size = 'sm' }: { target: number; now: number; size?: 'sm' | 'lg' }) {
  const c = countdown(target, now);
  const s = Math.floor((c.totalMs % 60_000) / 1000);
  const parts: Array<[string, string]> = [[String(c.days), 'd'], [pad(c.hours), 'h'], [pad(c.minutes), 'm'], [pad(s), 's']];
  return (
    <span className="inline-flex items-baseline gap-1.5" aria-label={`${c.days} days ${c.hours} hours ${c.minutes} minutes`}>
      {parts.map(([v, u]) => (
        <span key={u} className="inline-flex items-baseline gap-0.5">
          <span className={`tabular-nums font-[650] text-ink ${size === 'lg' ? 'text-3xl' : 'text-sm'}`}>{v}</span>
          <span className={`text-ink-soft ${size === 'lg' ? 'text-sm' : 'text-[11px]'}`}>{u}</span>
        </span>
      ))}
    </span>
  );
}

function Pill({ status, label, estimated }: { status: DeadlineStatus; label: string; estimated: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-[600] ${TONE[status]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${status === 'soon' ? 'bg-red-500 live-dot' : status === 'open' ? 'bg-success-600 live-dot' : status === 'closed' ? 'bg-ink-faint' : 'bg-brand-500'}`} />
      {label}{estimated && status !== 'closed' ? ' · expected' : ''}
    </span>
  );
}

/** Hero: the soonest date across every programme. */
export function NextUp({ programs }: { programs: Array<{ id: string; short: string; chips: Deadline[] }> }) {
  const now = useNow();
  if (now === 0) return <div className="h-[5.5rem]" aria-hidden="true" />;
  let best: { id: string; short: string; chip: Deadline; next: Milestone } | null = null;
  for (const p of programs) {
    const s = soonest(p.chips, now);
    if (s && (!best || milestoneTime(s.next.at) < milestoneTime(best.next.at))) best = { id: p.id, short: p.short, ...s };
  }
  if (!best) return null;
  return (
    <a href={`#${best.id}`} className="inline-flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-ground px-6 py-3 hover:border-brand-400 transition-colors">
      <span className="text-xs text-ink-soft">
        Next up: <span className="font-[600] text-ink">{best.short}</span>
        {best.chip.stamp ? ` · ${best.chip.stamp}` : ''} — {best.next.estimated ? '~ ' : ''}{best.next.label}, {formatDate(best.next.at)}
      </span>
      <Clock target={milestoneTime(best.next.at)} now={now} size="lg" />
    </a>
  );
}

/** Comparison card line: status and the soonest countdown for a programme. */
export function ProgramCompact({ chips }: { chips: Deadline[] }) {
  const now = useNow();
  if (now === 0) return <div className="h-10" aria-hidden="true" />;
  const s = soonest(chips, now);
  if (!s) return <div className="text-xs text-ink-faint pt-1">No dates ahead yet.</div>;
  const st = statusOf(s.chip, now);
  return (
    <div className="pt-2 mt-1 border-t border-line space-y-1.5">
      <Pill {...st} />
      <div className="text-[11px] text-ink-soft">{s.next.estimated ? '~ ' : ''}{s.next.label} · {formatDate(s.next.at)}</div>
      <Clock target={milestoneTime(s.next.at)} now={now} />
    </div>
  );
}

/** One track's full story: status, countdown, every date, facts and source. */
export function TrackTimeline({ chip, showTitle }: { chip: Deadline; showTitle: boolean }) {
  const now = useNow();
  const next = now ? nextMilestone(chip, now) : null;
  const st = now ? statusOf(chip, now) : null;
  const ordered = [...chip.milestones].sort((a, b) => milestoneTime(a.at) - milestoneTime(b.at));

  return (
    <div className="p-6 border-t border-line">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          {showTitle && <div className="text-ink font-[650]">{chip.stamp ?? chip.short} <span className="text-ink-soft font-[450] text-sm">· {chip.program}</span></div>}
          {!showTitle && <div className="text-ink-soft text-xs uppercase tracking-wide font-[550]">Timeline · {chip.program}</div>}
          {st && <div className="mt-1.5"><Pill {...st} /></div>}
        </div>
        {next && now > 0 && (
          <div className="text-right">
            <div className="text-[11px] text-ink-soft mb-0.5">until {next.label}{next.estimated ? ' (estimate)' : ''}</div>
            <Clock target={milestoneTime(next.at)} now={now} />
          </div>
        )}
        {now > 0 && !next && <div className="text-xs text-ink-faint">Every date in this round has passed.</div>}
      </div>

      {showTitle && <p className="text-ink-mid text-sm leading-relaxed mb-4">{chip.about}</p>}

      <ol className="relative border-l border-line ml-1.5 space-y-2.5">
        {ordered.map((m, i) => {
          const t = milestoneTime(m.at);
          const past = now > 0 && t <= now;
          const isNext = next === m || (next && next.label === m.label && next.at === m.at);
          return (
            <li key={`${m.label}-${i}`} className={`pl-4 relative ${past ? 'opacity-55' : ''}`}>
              <span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full border-2 ${isNext ? 'bg-brand-500 border-brand-500' : past ? 'bg-ink-faint border-ink-faint' : m.window ? 'bg-ground border-success-600' : 'bg-ground border-line-strong'}`} />
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                <span className={`tabular-nums text-xs w-24 shrink-0 ${isNext ? 'text-brand-600 font-[600]' : 'text-ink-soft'}`}>{m.estimated ? '~' : ''}{formatDate(m.at)}</span>
                <span className={`${isNext ? 'text-ink font-[600]' : 'text-ink-mid'} ${past ? 'line-through decoration-ink-faint/50' : ''}`}>{m.label}</span>
                {m.window === 'open' && <span className="text-[10px] font-[600] uppercase tracking-wide text-success-600">opens</span>}
                {m.window === 'close' && <span className="text-[10px] font-[600] uppercase tracking-wide text-red-600">deadline</span>}
                {m.info && <span className="text-[10px] font-[600] uppercase tracking-wide text-ink-faint">info</span>}
                {m.estimated && <span className="text-[10px] font-[600] uppercase tracking-wide text-warning-600">expected</span>}
                {m.note && <span className="text-xs text-ink-soft">({m.note})</span>}
                {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-600 hover:underline">link ↗</a>}
              </div>
            </li>
          );
        })}
      </ol>

      {chip.facts.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {chip.facts.map((f, i) => (
            <li key={i} className="flex gap-2 text-sm text-ink-mid"><span className="text-ink-faint">•</span>{f}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 text-xs text-ink-soft">
        Source: {chip.source} <a href={chip.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">Official dates ↗</a>
      </div>
    </div>
  );
}
