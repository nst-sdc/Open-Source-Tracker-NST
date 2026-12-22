import type { StudentSummary } from './github';
import type { MonthBucket } from './community-timeline';
import { readCommunityTimeline, seriesFor } from './community-timeline';
import { getStudentsKV } from './kv-students';
import { kvGet, kvSet } from './kv';

/** Minimum gap between public refreshes (5 minutes) */
export const REFRESH_COOLDOWN_MS = 5 * 60 * 1000;

export interface SummaryCache {
  cachedAt: string; // ISO timestamp
  summaries: StudentSummary[];
}

/** Lightweight aggregate stored alongside the full caches.
 *  The homepage reads only this key instead of the 3.3MB summary caches,
 *  the 1 MB community timeline, and the 487 KB student roster. */
export interface HomepageStats {
  cachedAt: string;
  totalPRs: number;
  totalMerged: number;
  activeContributors: number;
  totalStudents: number;
  topWeekly: StudentSummary[]; // top 5 by scoreMergedPRs from the week cache
  communitySeries: MonthBucket[]; // last 12 months — pre-computed by writeHomepageStats
}

function getCacheKey(period = 'all'): string {
  return `summary_cache:${period || 'all'}`;
}

/* Why this exists: summary_cache:all is a ~3.3MB blob, and every page render
   used to fetch the whole thing from Upstash. At ~423KB average per command
   that is what exhausted the 10GB/month bandwidth allowance and got the
   database suspended -- the command count was never the binding limit.

   Holding it in process memory for a minute makes read bandwidth scale with
   TIME rather than TRAFFIC: one fetch per key per minute per pod, however many
   people are browsing. Each pod keeps its own copy, which is fine -- the data
   is already a cache, and a minute of staleness is far less than the 15-minute
   refresh interval that produces it.

   Writers must NOT share this object: both refresh routes mutate
   `existingCache.summaries` in place before writing it back, and handing them
   the cached instance would let a half-finished patch become visible to
   readers (or survive a failed write). They pass { bypassMemory: true }. */
const MEMORY_TTL_MS = 60_000;
const memory = new Map<string, { value: SummaryCache; expiresAt: number }>();

/** Escape hatch: set SUMMARY_CACHE_MEMORY_TTL_MS=0 to disable in-process caching. */
function memoryTtlMs(): number {
  const raw = process.env.SUMMARY_CACHE_MEMORY_TTL_MS;
  if (raw === undefined) return MEMORY_TTL_MS;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : MEMORY_TTL_MS;
}

export async function readSummaryCache(
  period = 'all',
  options: { bypassMemory?: boolean } = {},
): Promise<SummaryCache | null> {
  const key = getCacheKey(period);
  const ttl = memoryTtlMs();

  if (!options.bypassMemory && ttl > 0) {
    const hit = memory.get(key);
    if (hit && Date.now() < hit.expiresAt) return hit.value;
  }

  const value = await kvGet<SummaryCache>(key);
  // Only cache on the read path. A bypassMemory caller is about to mutate what
  // it gets back, so storing that instance would publish a half-finished patch
  // to every reader -- and keep it there if the write never lands.
  if (value && ttl > 0 && !options.bypassMemory) {
    memory.set(key, { value, expiresAt: Date.now() + ttl });
  }
  return value;
}

/** Drops the in-process copy so the next read goes to KV. */
export function forgetSummaryCacheMemory(period?: string): void {
  if (period === undefined) memory.clear();
  else memory.delete(getCacheKey(period));
}

/** The store did not accept the summary cache; nothing was changed. */
export class SummaryCacheWriteError extends Error {
  constructor(period: string) {
    super(`The summary cache for "${period}" could not be written to the store; the previous cache is still in place.`);
    this.name = 'SummaryCacheWriteError';
  }
}

export async function writeSummaryCache(
  summaries: StudentSummary[],
  period = 'all',
  options: { cachedAt?: string } = {},
): Promise<void> {
  const cache: SummaryCache = {
    cachedAt: options.cachedAt ?? new Date().toISOString(),
    summaries,
  };
  // Store summary caches permanently. They are ONLY updated incrementally
  // by background jobs, preventing the leaderboard from ever dropping to zero.
  //
  // A write that did not land must not look like one that did: the "all"
  // rebuild once reported ok while the proxy had closed the socket on the
  // 3.5 MB SET, and the leaderboard kept pre-gate totals for hours.
  const stored = await kvSet(getCacheKey(period), cache);
  if (!stored) {
    throw new SummaryCacheWriteError(period);
  }
  // Drop the in-process copy rather than populating it with `summaries`: that
  // array belongs to the caller and the refresh routes keep mutating theirs.
  // The next read re-fetches once and caches a parsed copy nobody else holds.
  memory.delete(getCacheKey(period));

  // Keep the homepage aggregate fresh. Fire-and-forget: a failed update here
  // just means the next homepage visit uses the previous stats for a minute.
  // Skipped in unit tests: the background reads would race with getCalls resets.
  if ((period === 'all' || period === 'week') && !process.env.VITEST) {
    updateHomepageStats(summaries, period).catch(() => {});
  }
}

async function updateHomepageStats(summaries: StudentSummary[], period: string): Promise<void> {
  const companion = period === 'all'
    ? await readSummaryCache('week')
    : await readSummaryCache('all');
  if (!companion) return;
  const [allS, weekS] = period === 'all' ? [summaries, companion.summaries] : [companion.summaries, summaries];
  const [students, timeline] = await Promise.all([getStudentsKV(), readCommunityTimeline()]);
  await writeHomepageStats(allS, weekS, {
    totalStudents: students.length,
    communitySeries: seriesFor(timeline, {}, 12),
  });
}

const HOMEPAGE_KEY = 'homepage_stats';
const homepageMemory = { value: null as HomepageStats | null, expiresAt: 0 };

export async function readHomepageStats(): Promise<HomepageStats | null> {
  if (homepageMemory.value && Date.now() < homepageMemory.expiresAt) {
    return homepageMemory.value;
  }
  const value = await kvGet<HomepageStats>(HOMEPAGE_KEY);
  if (value) homepageMemory.value = value, homepageMemory.expiresAt = Date.now() + MEMORY_TTL_MS;
  return value;
}

/** Called by writeSummaryCache whenever 'all' or 'week' is updated. */
export async function writeHomepageStats(
  allSummaries: StudentSummary[],
  weekSummaries: StudentSummary[],
  extras: { totalStudents?: number; communitySeries?: MonthBucket[] } = {},
): Promise<void> {
  const prev = homepageMemory.value;
  const stats: HomepageStats = {
    cachedAt: new Date().toISOString(),
    totalPRs: allSummaries.reduce((s, c) => s + c.totalPRs, 0),
    totalMerged: allSummaries.reduce((s, c) => s + c.mergedPRs, 0),
    activeContributors: allSummaries.filter((s) => s.totalPRs > 0 || (s.issuesCount ?? 0) > 0).length,
    totalStudents: extras.totalStudents ?? prev?.totalStudents ?? 0,
    topWeekly: weekSummaries.slice(0, 5),
    communitySeries: extras.communitySeries ?? prev?.communitySeries ?? [],
  };
  await kvSet(HOMEPAGE_KEY, stats);
  homepageMemory.value = stats;
  homepageMemory.expiresAt = Date.now() + MEMORY_TTL_MS;
}

/** Returns true if the cache is younger than the cooldown window */
export function isCacheFresh(cache: SummaryCache): boolean {
  const ageMs = Date.now() - new Date(cache.cachedAt).getTime();
  return ageMs < REFRESH_COOLDOWN_MS;
}

/** Stamps cachedAt as epoch so all predefined caches are immediately stale (used after flagging) */
/** The cachedAt value that marks a cache as invalidated and due a full rebuild. */
export const INVALIDATED_AT = '1970-01-01T00:00:00.000Z';

export async function invalidateSummaryCache(): Promise<void> {
  const periods = ['all', 'week', 'month', '1day', '2months', '3months', '6months', 'year'];
  forgetSummaryCacheMemory();
  for (const period of periods) {
    try {
      const cache = await readSummaryCache(period, { bypassMemory: true });
      if (cache) {
        // Passed explicitly: setting cache.cachedAt and writing the summaries
        // stamped the cache with the current time, so no invalidation ever
        // reached the store and the flag / gate-rule / vouch paths that call
        // this were silently no-ops.
        await writeSummaryCache(cache.summaries, period, { cachedAt: INVALIDATED_AT });
      }
    } catch (err) {
      // A missing cache is nothing to invalidate; a write failure is worth a
      // line, because that period will keep serving pre-change totals.
      console.warn(`[summary-cache] could not invalidate ${period}:`, err instanceof Error ? err.message : err);
    }
  }
}

/**
 * Keeps only summaries whose login is on the roster. A period cache is patched
 * in place by the incremental refresh and never rebuilt on its own ("all" in
 * particular), so a student removed or renamed on the roster lingered in it —
 * and the Students figure, which was the array length, drifted apart between
 * periods (2,193 / 2,100 / 2,088 for the same roster). Pure; cheap.
 */
export function pruneToRoster<T extends { profile: { login: string } }>(
  summaries: T[],
  roster: ReadonlyArray<{ github: string }>
): T[] {
  const allowed = new Set(roster.map((s) => s.github.toLowerCase()));
  return summaries.filter((s) => allowed.has(s.profile.login.toLowerCase()));
}
