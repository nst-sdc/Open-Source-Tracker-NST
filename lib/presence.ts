/**
 * lib/presence.ts
 *
 * "N online now": how many browsers have had the tracker open in the last
 * few minutes.
 *
 * Each open, visible tab sends a heartbeat about once a minute. The server
 * adds that browser's id to a HyperLogLog for the current minute and counts
 * the union of the last WINDOW_MINUTES buckets. A HyperLogLog cannot give
 * ids back, so nothing here says who is online, only how many. Buckets
 * expire on their own.
 */
import { runCommands } from './kv-commands';
import { usageDay } from './usage';

/** Someone counts as online for this long after their last heartbeat. */
export const WINDOW_MINUTES = 3;
export { HEARTBEAT_MS } from './presence-shared';

const bucket = (minute: number) => `presence:${minute}`;
const minuteOf = (nowMs: number) => Math.floor(nowMs / 60_000);
const windowKeys = (minute: number) => Array.from({ length: WINDOW_MINUTES }, (_, i) => bucket(minute - i));

export interface Presence {
  /** Browsers seen in the last WINDOW_MINUTES. */
  online: number;
  /** Different browsers seen today (the usage counter's own figure, Indian day). */
  today: number;
}

/** Marks this browser as online and returns the real counts (null if the store did not answer). */
export async function touchPresence(visitor: string, nowMs = Date.now()): Promise<Presence | null> {
  const minute = minuteOf(nowMs);
  const { ok, results } = await runCommands(
    [
      ['PFADD', bucket(minute), visitor],
      ['EXPIRE', bucket(minute), String((WINDOW_MINUTES + 2) * 60)],
      // Development has no EXPIRE, so the oldest bucket is also removed by hand.
      ['DEL', bucket(minute - WINDOW_MINUTES - 2)],
      ['PFCOUNT', ...windowKeys(minute)],
      ['PFCOUNT', `usage:v:${usageDay(new Date(nowMs))}`],
    ],
    nowMs,
  );
  const online = Number(results[3]);
  if (!ok || !Number.isFinite(online)) return null;
  const shown = Math.max(1, online);
  // The person looking is here today, so today is never below online.
  return { online: shown, today: Math.max(shown, Number(results[4]) || 0) };
}

/** The current count without marking anyone (null if the store did not answer). */
export async function readPresence(nowMs = Date.now()): Promise<number | null> {
  const { ok, results } = await runCommands([['PFCOUNT', ...windowKeys(minuteOf(nowMs))]], nowMs);
  const count = Number(results[0]);
  return ok && Number.isFinite(count) ? count : null;
}
