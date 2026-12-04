/**
 * lib/workshop.ts — when the issue board opens.
 *
 * The board (app/board, lib/board.ts) is built up in private before the
 * workshop: issues are found and checked by admins, invalid ones removed.
 * Students see only a countdown until WORKSHOP_OPENS_AT; at that moment the
 * list appears and claiming starts. Admins see the board throughout.
 *
 * Client-safe: BoardClient imports the pure helpers. Only workshopOpensAt
 * reads the environment, and it is called from API routes.
 */

/** 25 December 2026, 11:00 IST (UTC+5:30). */
export const WORKSHOP_OPENS_AT = '2026-12-25T05:30:00.000Z';

/** The opening time, overridable with WORKSHOP_OPENS_AT (ISO) for a rehearsal. */
export function workshopOpensAt(env: Record<string, string | undefined> = process.env): string {
  const raw = env.WORKSHOP_OPENS_AT;
  if (raw && !Number.isNaN(Date.parse(raw))) return new Date(raw).toISOString();
  return WORKSHOP_OPENS_AT;
}

export const isWorkshopOpen = (opensAt: string, now: number = Date.now()): boolean => now >= Date.parse(opensAt);

export interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Milliseconds left; 0 once open. */
  total: number;
}

/** Whole days/hours/minutes/seconds until opensAt, all zero once open. Pure. */
export function timeLeft(opensAt: string, now: number = Date.now()): TimeLeft {
  const total = Math.max(0, Date.parse(opensAt) - now);
  const s = Math.floor(total / 1000);
  return {
    days: Math.floor(s / 86_400),
    hours: Math.floor((s % 86_400) / 3_600),
    minutes: Math.floor((s % 3_600) / 60),
    seconds: s % 60,
    total,
  };
}

/** "25 Dec 2026, 11:00 IST" — the opening time in Indian time, for every reader. */
export function formatOpensAt(opensAt: string): string {
  const d = new Date(opensAt);
  const date = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${date}, ${time} IST`;
}
