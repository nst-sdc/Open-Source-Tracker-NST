/**
 * lib/rank-history.ts
 *
 * Remembers where everyone stood on the leaderboard so a row can show how
 * far it climbed or fell, Cricbuzz-style: ▲3 for three places up, ▼1 for
 * one place down, NEW for someone who was not ranked before.
 *
 * One snapshot per period per day is kept (`rank_snapshot:<period>`), the
 * last few of them. A row's movement is measured against the newest snapshot
 * that is at least a day old, so the arrows mean "since yesterday" and never
 * all reset to zero at the moment a new snapshot is taken. The refresh job
 * patches summaries every 15 minutes; comparing against the previous refresh
 * would flicker and say nothing.
 *
 * Snapshots are taken on the leaderboard read path (buildLeaderboard), which
 * already has the ranked list in hand: at most one small write per period
 * per day, read back once a minute per pod like the summary cache.
 */
import { kvGet, kvSet } from './kv';

export interface RankSnapshot {
  takenAt: string; // ISO timestamp
  /** login (lower-cased) -> rank, 1-based, default (rating) order only. */
  ranks: Record<string, number>;
}

export interface RankHistory {
  snapshots: RankSnapshot[];
}

/** Direction and size of a row's move since the baseline snapshot. */
export interface RankMovement {
  /** Places gained (positive), lost (negative), or 0 for unchanged. */
  delta: number;
  /** Ranked now but absent from the baseline. */
  isNew: boolean;
}

export const SNAPSHOT_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const SNAPSHOTS_KEPT = 4;
const MEMORY_TTL_MS = 60_000;

const keyFor = (period: string) => `rank_snapshot:${period || 'all'}`;

const memory = new Map<string, { value: RankHistory; expiresAt: number }>();

/** Drops the in-process copies (tests, and after an admin reset). */
export function forgetRankHistoryMemory(): void {
  memory.clear();
}

/** The snapshot movements are measured against: the newest one at least a
 *  day old, else the oldest there is, else nothing. Pure. */
export function pickBaseline(history: RankHistory | null, now = Date.now()): RankSnapshot | null {
  if (!history || history.snapshots.length === 0) return null;
  const sorted = [...history.snapshots].sort((a, b) => new Date(a.takenAt).getTime() - new Date(b.takenAt).getTime());
  const old = sorted.filter((s) => now - new Date(s.takenAt).getTime() >= SNAPSHOT_INTERVAL_MS);
  return old.length > 0 ? old[old.length - 1] : sorted[0];
}

/** Whether a new snapshot is due: none yet, or the newest is a day old. Pure. */
export function snapshotDue(history: RankHistory | null, now = Date.now()): boolean {
  if (!history || history.snapshots.length === 0) return true;
  const newest = Math.max(...history.snapshots.map((s) => new Date(s.takenAt).getTime()));
  return now - newest >= SNAPSHOT_INTERVAL_MS;
}

/** Appends a snapshot and drops the oldest beyond SNAPSHOTS_KEPT. Pure. */
export function appendSnapshot(history: RankHistory | null, snapshot: RankSnapshot): RankHistory {
  const snapshots = [...(history?.snapshots ?? []), snapshot]
    .sort((a, b) => new Date(a.takenAt).getTime() - new Date(b.takenAt).getTime())
    .slice(-SNAPSHOTS_KEPT);
  return { snapshots };
}

/** Ranks keyed by lower-cased login from an ordered list of logins. Pure. */
export function ranksOf(orderedLogins: readonly string[]): Record<string, number> {
  const ranks: Record<string, number> = {};
  orderedLogins.forEach((login, i) => {
    ranks[login.toLowerCase()] = i + 1;
  });
  return ranks;
}

/** How one row moved against a baseline. Pure. Returns null without a baseline. */
export function movementFor(baseline: RankSnapshot | null, login: string, rank: number): RankMovement | null {
  if (!baseline) return null;
  const before = baseline.ranks[login.toLowerCase()];
  if (before === undefined) return { delta: 0, isNew: true };
  return { delta: before - rank, isNew: false };
}

async function readHistory(period: string): Promise<RankHistory | null> {
  const key = keyFor(period);
  const hit = memory.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.value;
  const value = await kvGet<RankHistory>(key);
  if (value && Array.isArray(value.snapshots)) {
    memory.set(key, { value, expiresAt: Date.now() + MEMORY_TTL_MS });
    return value;
  }
  return null;
}

/**
 * Returns the baseline to measure today's ranks against, recording today's
 * ranks first when a snapshot is due. `orderedLogins` is the full ranked
 * list for the period in default order. Never throws: without a store the
 * board simply shows no arrows.
 */
export async function rankBaseline(period: string, orderedLogins: readonly string[], now = Date.now()): Promise<RankSnapshot | null> {
  try {
    let history = await readHistory(period);
    if (snapshotDue(history, now) && orderedLogins.length > 0) {
      history = appendSnapshot(history, { takenAt: new Date(now).toISOString(), ranks: ranksOf(orderedLogins) });
      const stored = await kvSet(keyFor(period), history);
      if (stored) memory.set(keyFor(period), { value: history, expiresAt: now + MEMORY_TTL_MS });
    }
    return pickBaseline(history, now);
  } catch (err) {
    console.warn(`[rank-history] could not read or store ranks for ${period}:`, err instanceof Error ? err.message : err);
    return null;
  }
}
