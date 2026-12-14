'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DEADLINES, countdown, formatCountdown, formatDate, milestoneTime, upcoming, urgentMilestone, deadlineStatus, type DeadlineStatus, type Deadline, type Milestone } from '@/lib/deadlines';

/** A column of small postcards tucked into the right edge of every page, a
 *  little below the navigation: one per programme, because each runs on its
 *  own dates. At rest only each card's stamp shows: the live countdown and the
 *  programme's name. Under the pointer (or keyboard focus) that card slides
 *  out and its own story unfolds beside it: what it is, every date, how sure
 *  they are. Clicking a card goes to that programme's page on this tracker.
 *  Published dates are solid; expected ones are marked "~". */
/** Stamp colours for each status: red and blinking when a date is within a week, blinking green and red while open, grey closed, blue upcoming. */
const STAMP: Record<DeadlineStatus, string> = {
  soon: 'border-red-400 bg-red-500/10 text-red-600 dark:text-red-300 blink-soon',
  open: 'border-success-600/50 bg-success-600/10 text-success-600 blink-open',
  closed: 'border-line-strong bg-ink-faint/10 text-ink-faint',
  upcoming: 'border-brand-500/50 bg-brand-500/8 text-brand-600',
};
const DOT: Record<DeadlineStatus, string> = { soon: 'bg-red-500 live-dot', open: 'bg-success-600 blink-open-dot', closed: 'bg-ink-faint', upcoming: 'bg-brand-500' };
const STATUS_LABEL: Record<DeadlineStatus, string> = { soon: 'Date within 7 days', open: 'Open now', closed: 'Applications closed', upcoming: 'Coming up' };

export function DeadlinePostcard() {
  // The clock starts after mount so the server and first client render agree.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 30_000);
    queueMicrotask(tick);
    return () => window.clearInterval(id);
  }, []);

  const items = upcoming(DEADLINES, now ?? Date.parse('2026-11-24T00:00:00Z'));
  if (items.length === 0) return null;

  return (
    <aside className="fixed top-32 right-0 z-40 flex flex-col items-end gap-2 select-none" aria-label="Upcoming programme dates">
      {items.map(({ deadline, next }, i) => (
        <PostcardChip key={deadline.id} deadline={deadline} next={next} now={now} index={i} />
      ))}
    </aside>
  );
}

function PostcardChip({ deadline, next, now, index }: { deadline: Deadline; next: Milestone; now: number | null; index: number }) {
  const remaining = (m: Milestone) => (now ? `${m.estimated ? '~' : ''}${formatCountdown(countdown(milestoneTime(m.at), now))}` : '…');
  const urgent = now !== null ? urgentMilestone(deadline, now) : null;
  const status: DeadlineStatus = now !== null ? deadlineStatus(deadline, now) : 'upcoming';
  const alsoSoon = urgent && urgent !== next ? urgent : null;

  return (
    <div className="group relative w-[19.5rem] max-w-[calc(100vw-1rem)]" style={{ zIndex: 40 - index }}>
      {/* Unfolds to the left of this card under the pointer or keyboard focus; below it on narrow screens. */}
      <div className="pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto opacity-0 translate-x-2 scale-[0.98] group-hover:opacity-100 group-hover:translate-x-0 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:translate-x-0 group-focus-within:scale-100 transition duration-200 delay-200 group-hover:delay-0 group-focus-within:delay-0 origin-top-right absolute z-50 top-full right-4 pt-2 sm:top-0 sm:pt-0 sm:right-full sm:pr-3 w-[23rem] max-w-[calc(100vw-2rem)]">
        {/* The padding above is part of the hover area, so the pointer can cross from the card to the popup without closing it. */}
        <div className="max-h-[calc(100vh-9rem)] overflow-y-auto bg-ground border border-line rounded-2xl shadow-2xl p-4">
          <ProgrammeStory deadline={deadline} now={now} status={status} />
        </div>
      </div>

      {/* The postcard itself: a stamp with the countdown, the programme and its next date. */}
      <Link href={deadline.more ?? deadline.url} aria-label={`${deadline.program}: ${next.label} ${formatDate(next.at)}. Open the programme page.`}
        className="relative flex items-stretch gap-3 bg-ground border border-r-0 border-line rounded-l-xl shadow-card p-3 pr-7 translate-x-[calc(100%-6.75rem)] group-hover:translate-x-0 group-focus-within:translate-x-0 hover:border-line-strong hover:shadow-2xl transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
        <span className={`shrink-0 flex flex-col items-center justify-center w-[5.25rem] rounded-lg border border-dashed px-1 py-2 text-center ${STAMP[status]}`} aria-hidden="true">
          <span className="text-[15px] leading-none font-[750] tabular-nums whitespace-nowrap">{remaining(next)}</span>
          <span className="text-[10px] leading-none mt-1.5 uppercase tracking-wider opacity-80 truncate max-w-full">{deadline.stamp ?? 'left'}</span>
        </span>
        <span className="min-w-0 flex flex-col justify-center leading-tight">
          <span className="text-[13.5px] font-[700] text-ink truncate">{deadline.short}</span>
          <span className="text-[12px] text-ink-mid leading-snug">{next.label}</span>
          <span className="text-[11px] text-ink-faint tabular-nums mt-0.5">{formatDate(next.at)}{next.note ? ` · ${next.note}` : ''}{next.estimated ? ' · expected' : ''}</span>
          {alsoSoon && <span className="text-[11px] font-[650] text-red-600 dark:text-red-300 mt-0.5 truncate">{alsoSoon.label} · {formatDate(alsoSoon.at)}</span>}
        </span>
        <span className={`absolute top-2.5 right-2.5 w-2 h-2 rounded-full ${deadline.kind === 'published' ? DOT[status] : 'ring-1 ring-ink-faint'}`} aria-hidden="true" />
      </Link>
    </div>
  );
}

function ProgrammeStory({ deadline, now, status }: { deadline: Deadline; now: number | null; status: DeadlineStatus }) {
  return (
    <div className="space-y-3">
      <div>
        <span className="flex flex-wrap gap-1.5">
          <span className={`inline-block text-[10px] font-[700] uppercase tracking-wider px-2 py-0.5 rounded-md border ${STAMP[status].replace(/ blink-\S+/, '')}`}>{STATUS_LABEL[status]}</span>
          <span className={`inline-block text-[10px] font-[700] uppercase tracking-wider px-2 py-0.5 rounded-md ${deadline.kind === 'published' ? 'bg-ink-faint/10 text-ink-mid' : 'bg-amber-300/20 text-amber-700 dark:text-amber-300'}`}>
            {deadline.kind === 'published' ? 'Dates published' : 'Expected from past years'}
          </span>
        </span>
        <h2 className="text-ink font-[700] text-[15px] leading-tight mt-1.5">{deadline.program}</h2>
      </div>
      <p className="text-xs text-ink-mid leading-relaxed">{deadline.about}</p>
      <ul className="space-y-1">
        {deadline.milestones.map((m) => {
          const t = milestoneTime(m.at);
          const past = now !== null && t <= now;
          return (
            <li key={m.at + m.label} className={`flex items-baseline justify-between gap-3 text-xs ${past ? 'text-ink-faint line-through' : 'text-ink'}`}>
              <span>
                {m.url ? <a href={m.url} target={m.url.startsWith('/') ? undefined : '_blank'} rel={m.url.startsWith('/') ? undefined : 'noopener noreferrer'} className="text-brand-600 hover:underline">{m.label}{m.url.startsWith('/') ? '' : ' ↗'}</a> : m.label}
                {m.note ? <span className="text-ink-faint"> · {m.note}</span> : null}
                {m.estimated ? <span className="text-ink-faint"> (estimate)</span> : null}
              </span>
              <span className="tabular-nums whitespace-nowrap">{formatDate(m.at)}{now !== null && !past && !m.info ? <span className={`font-[650] ${t - now <= 7 * 86_400_000 ? 'text-red-600 dark:text-red-300' : 'text-success-600'}`}> · {formatCountdown(countdown(t, now))}</span> : null}</span>
            </li>
          );
        })}
      </ul>
      <ul className="text-[11px] text-ink-mid space-y-0.5 list-disc pl-4">
        {deadline.facts.map((f) => <li key={f}>{f}</li>)}
      </ul>
      <p className="text-[10.5px] text-ink-faint leading-snug">{deadline.source}</p>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-ink-faint">Click the card for the programme page</span>
        <a href={deadline.url} target="_blank" rel="noopener noreferrer" className="font-[600] text-brand-600 hover:underline">Official site ↗</a>
      </div>
    </div>
  );
}
