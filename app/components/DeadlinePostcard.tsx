'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BOOKING_URL, nextBookingWindow } from '@/lib/booking';
import { DEADLINES, countdown, formatCountdown, formatDate, milestoneTime, upcoming, urgentMilestone, deadlineStatus, statusLabel, type DeadlineStatus, type Deadline, type Milestone } from '@/lib/deadlines';

/** A column of small postcards tucked into the right edge of every page, a
 *  little below the navigation: one per programme, because each runs on its
 *  own dates. At rest only each card's stamp shows: the live countdown and the
 *  programme's name. When the pointer settles on it (or keyboard focus) that
 *  card slides out and its own story unfolds beside it: what it is, every date, how sure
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

export function DeadlinePostcard() {
  // The clock starts after mount so the server and first client render agree.
  const [now, setNow] = useState<number | null>(null);
  // The list in code renders first; the admin-edited list replaces it once fetched.
  const [chips, setChips] = useState<ReadonlyArray<Deadline>>(DEADLINES);

  useEffect(() => {
    let live = true;
    fetch('/api/deadlines')
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { chips?: Deadline[] } | null) => { if (live && Array.isArray(j?.chips)) setChips(j.chips); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 30_000);
    queueMicrotask(tick);
    return () => window.clearInterval(id);
  }, []);

  const items = upcoming(chips, now ?? Date.parse('2026-11-24T00:00:00Z'));
  const hover = useHoverIntent();

  return (
    <aside className="postcard-rail pointer-events-none fixed top-32 right-0 z-40 flex flex-col items-end gap-2 select-none" aria-label="Upcoming programme dates">
      {items.map(({ deadline, next }, i) => (
        <PostcardChip key={deadline.id} deadline={deadline} next={next} now={now} index={i} hover={hover.props(deadline.id)} />
      ))}
      <BookingChip now={now} index={items.length} hover={hover.props('booking')} />
    </aside>
  );
}

/** How long the pointer rests on a card before its story opens, so sweeping across the rail opens nothing. */
const OPEN_MS = 140;
/** How long a story stays after the pointer leaves, so it can cross the gap into it. */
const CLOSE_MS = 220;

type HoverProps = { 'data-open'?: ''; onPointerEnter: () => void; onPointerLeave: () => void; onClick: (e: React.MouseEvent) => void };

/**
 * One card open at a time, with hover intent: a card opens after the pointer
 * rests on it briefly, or at once when moving over from a card that is already
 * open; leaving starts a short grace period, and entering another card cuts
 * it, so the old story never lingers over the new one.
 */
function useHoverIntent() {
  const path = usePathname();
  // Remembered with the page it was opened on, so going to another page closes it.
  const [state, setState] = useState<{ id: string; path: string } | null>(null);
  const open = state && state.path === path ? state.id : null;
  const openRef = useRef<string | null>(null);
  const pathRef = useRef(path);
  const timer = useRef(0);
  useEffect(() => {
    pathRef.current = path;
    openRef.current = null;
  }, [path]);
  const set = useCallback((id: string | null) => {
    openRef.current = id;
    setState(id ? { id, path: pathRef.current } : null);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const props = (id: string): HoverProps => ({
    ...(open === id ? { 'data-open': '' as const } : {}),
    onPointerEnter: () => {
      window.clearTimeout(timer.current);
      if (openRef.current === id) return;
      if (openRef.current) set(id);
      else timer.current = window.setTimeout(() => set(id), OPEN_MS);
    },
    onPointerLeave: () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => set(null), CLOSE_MS);
    },
    // A click on the card (it opens the programme page) puts it straight back in its slot.
    onClick: (e) => {
      if (!(e.target as Element).closest('.postcard-pop')) {
        window.clearTimeout(timer.current);
        set(null);
        (document.activeElement as HTMLElement | null)?.blur?.();
      }
    },
  });
  return { props };
}

function PostcardChip({ deadline, next, now, index, hover }: { deadline: Deadline; next: Milestone; now: number | null; index: number; hover: HoverProps }) {
  const remaining = (m: Milestone) => (now ? `${m.estimated ? '~' : ''}${formatCountdown(countdown(milestoneTime(m.at), now))}` : '…');
  const urgent = now !== null ? urgentMilestone(deadline, now) : null;
  const status: DeadlineStatus = now !== null ? deadlineStatus(deadline, now) : 'upcoming';
  const alsoSoon = urgent && urgent !== next ? urgent : null;

  return (
    <div {...hover} className="group pointer-events-none relative w-[19.5rem] max-w-[calc(100vw-1rem)]" style={{ zIndex: 40 - index }}>
      {/* Unfolds to the left of this card under the pointer or keyboard focus; below it on narrow screens. */}
      <div className="postcard-pop pointer-events-auto invisible group-data-[open]:visible group-has-[:focus-visible]:visible transition-[opacity,transform,visibility] opacity-0 translate-x-2 scale-[0.98] group-data-[open]:opacity-100 group-data-[open]:translate-x-0 group-data-[open]:scale-100 group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:translate-x-0 group-has-[:focus-visible]:scale-100 duration-150 origin-top-right absolute z-50 top-full right-4 pt-2 sm:top-0 sm:pt-0 sm:right-full sm:pr-3 w-[23rem] max-w-[calc(100vw-2rem)]">
        {/* The padding above is part of the hover area, so the pointer can cross from the card to the popup without closing it. */}
        <div data-eye-read className="relative max-h-[calc(100vh-9rem)] overflow-y-auto bg-ground border border-line rounded-2xl shadow-2xl p-4">
          <ProgrammeStory deadline={deadline} now={now} status={status} />
        </div>
      </div>

      {/* The postcard itself: a stamp with the countdown, the programme and its next date. */}
      <Link href={deadline.more ?? deadline.url} aria-label={`${deadline.program}: ${next.label} ${formatDate(next.at)}. Open the programme page.`}
        className="pointer-events-auto relative flex items-stretch gap-3 bg-ground border border-r-0 border-line rounded-l-xl shadow-card p-3 pr-7 translate-x-[calc(100%-6.75rem)] group-data-[open]:translate-x-0 group-has-[:focus-visible]:translate-x-0 group-data-[open]:border-line-strong group-data-[open]:shadow-2xl transition duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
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

/** Always the last chip: book a 30-minute 1:1 with Sai, weekdays 3 to 6 PM IST.
 *  Green while today's afternoon is under way, blue otherwise; it never counts down. */
function BookingChip({ now, index, hover }: { now: number | null; index: number; hover: HoverProps }) {
  const w = now !== null ? nextBookingWindow(now) : null;
  const when = !w ? 'weekdays' : w.live ? 'open now' : w.day;
  const tone = w?.live ? 'border-success-600/50 bg-success-600/10 text-success-600' : 'border-brand-500/50 bg-brand-500/8 text-brand-600';

  return (
    <div {...hover} className="group pointer-events-none relative w-[19.5rem] max-w-[calc(100vw-1rem)]" style={{ zIndex: 40 - index }}>
      <div className="postcard-pop pointer-events-auto invisible group-data-[open]:visible group-has-[:focus-visible]:visible transition-[opacity,transform,visibility] opacity-0 translate-x-2 scale-[0.98] group-data-[open]:opacity-100 group-data-[open]:translate-x-0 group-data-[open]:scale-100 group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:translate-x-0 group-has-[:focus-visible]:scale-100 duration-150 origin-top-right absolute z-50 top-full right-4 pt-2 sm:top-0 sm:pt-0 sm:right-full sm:pr-3 w-[23rem] max-w-[calc(100vw-2rem)]">
        <div data-eye-read className="relative bg-ground border border-line rounded-2xl shadow-2xl p-4 space-y-3">
          <h2 className="text-ink font-[700] text-[15px] leading-tight">Book a 1:1 with Sai</h2>
          <p className="text-xs text-ink-mid leading-relaxed">
            30 minutes on Google Meet for help with open source, GSoC or LFX: picking an organisation, an issue you are stuck on, or your proposal.
          </p>
          <ul className="text-[11px] text-ink-mid space-y-0.5 list-disc pl-4">
            <li>Weekdays, 3:00 to 6:00 PM IST. Free slots show on the booking page.</li>
            <li>Bring your GitHub username and one specific question.</li>
          </ul>
          <a href={BOOKING_URL} target="_blank" rel="noopener noreferrer" className="inline-block rounded-lg bg-brand-solid px-3.5 py-2 text-xs font-[650] text-white hover:bg-brand-solid-hover transition-colors">Pick a slot ↗</a>
        </div>
      </div>

      <a href={BOOKING_URL} target="_blank" rel="noopener noreferrer" aria-label="Book a 30-minute 1:1 with Sai, weekdays 3 to 6 PM IST. Opens Google Calendar."
        className="pointer-events-auto relative flex items-stretch gap-3 bg-ground border border-r-0 border-line rounded-l-xl shadow-card p-3 pr-7 translate-x-[calc(100%-6.75rem)] group-data-[open]:translate-x-0 group-has-[:focus-visible]:translate-x-0 group-data-[open]:border-line-strong group-data-[open]:shadow-2xl transition duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
        <span className={`shrink-0 flex flex-col items-center justify-center w-[5.25rem] rounded-lg border border-dashed px-1 py-2 text-center ${tone}`} aria-hidden="true">
          <span className="text-[15px] leading-none font-[750] whitespace-nowrap">1:1</span>
          <span className="text-[10px] leading-none mt-1.5 uppercase tracking-wider opacity-80 truncate max-w-full">{when}</span>
        </span>
        <span className="min-w-0 flex flex-col justify-center leading-tight">
          <span className="text-[13.5px] font-[700] text-ink truncate">Book a 1:1</span>
          <span className="text-[12px] text-ink-mid leading-snug">with Sai, 30 min</span>
          <span className="text-[11px] text-ink-faint mt-0.5">{w && !w.live ? `${w.day === 'today' || w.day === 'tomorrow' ? w.day[0].toUpperCase() + w.day.slice(1) : w.day}, ` : ''}3–6 PM IST</span>
        </span>
        <span className={`absolute top-2.5 right-2.5 w-2 h-2 rounded-full ${w?.live ? 'bg-success-600 live-dot' : 'bg-brand-500'}`} aria-hidden="true" />
      </a>
    </div>
  );
}

function ProgrammeStory({ deadline, now, status }: { deadline: Deadline; now: number | null; status: DeadlineStatus }) {
  return (
    <div className="space-y-3">
      <div>
        <span className="flex flex-wrap gap-1.5">
          <span className={`inline-block text-[10px] font-[700] uppercase tracking-wider px-2 py-0.5 rounded-md border ${STAMP[status].replace(/ blink-\S+/, '')}`}>{now !== null ? statusLabel(deadline, now) : 'Coming up'}</span>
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
