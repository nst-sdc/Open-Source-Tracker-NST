/**
 * lib/dojo.ts
 *
 * Reads Open Source Dojo progress from GitHub. The dojo
 * (github.com/nst-sdc/open-source-dojo) labels every merged quest pull request
 * `quest-N`, so one list of the repository's closed pull requests tells us
 * every student's quests at once: a handful of API calls, not one per student.
 *
 * The result is kept in KV and refreshed at most every ten minutes, reading
 * only pull requests updated since the last look. When GitHub cannot be
 * reached the last known progress is used.
 */
import { kvGet, kvSet } from './kv';
import { getGitHubToken } from './github';

export const DOJO_REPO = process.env.DOJO_REPO || 'nst-sdc/open-source-dojo';
export const DOJO_URL = `https://github.com/${DOJO_REPO}`;
export const DOJO_QUESTS = 6;

const KEY = 'dojo:quests:v1';
const FRESH_MS = 10 * 60 * 1000;
const FIRST_PAGES = 20;
const LATER_PAGES = 5;
const TIMEOUT_MS = 5000;

export interface DojoPull {
  user?: { login?: string } | null;
  merged_at?: string | null;
  updated_at?: string;
  labels?: ReadonlyArray<{ name?: string }>;
}

export interface DojoCache {
  v: 1;
  /** When GitHub was last asked (successfully or not), epoch ms. */
  checkedAt: number;
  /** Newest `updated_at` seen, so the next look stops there. */
  newest: string;
  /** Lowercased GitHub login → quest numbers merged, ascending. */
  byLogin: Record<string, number[]>;
}

export const EMPTY_DOJO: DojoCache = { v: 1, checkedAt: 0, newest: '', byLogin: {} };

/** Quest numbers a pull request clears: merged, with a valid quest-N label. */
export function questsOf(pr: DojoPull): number[] {
  if (!pr.merged_at) return [];
  const out: number[] = [];
  for (const l of pr.labels ?? []) {
    const m = /^quest-(\d+)$/.exec(l.name ?? '');
    const n = m ? Number(m[1]) : 0;
    if (n >= 1 && n <= DOJO_QUESTS) out.push(n);
  }
  return out;
}

/** Adds pull requests to the cache. Idempotent: a pull request seen twice changes nothing. */
export function foldPulls(cache: DojoCache, pulls: ReadonlyArray<DojoPull>): DojoCache {
  const byLogin: Record<string, number[]> = { ...cache.byLogin };
  let newest = cache.newest;
  for (const pr of pulls) {
    if (pr.updated_at && pr.updated_at > newest) newest = pr.updated_at;
    const login = pr.user?.login?.toLowerCase();
    const quests = questsOf(pr);
    if (!login || quests.length === 0) continue;
    byLogin[login] = [...new Set([...(byLogin[login] ?? []), ...quests])].sort((a, b) => a - b);
  }
  return { ...cache, newest, byLogin };
}

async function fetchPage(page: number, token: string | undefined): Promise<DojoPull[] | null> {
  const url = `https://api.github.com/repos/${DOJO_REPO}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`;
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'nst-oss-tracker' };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as DojoPull[];
  } catch {
    return null;
  }
}

/** Reads pull requests updated since the cache's newest, newest first. Null when GitHub could not be read. */
export async function fetchNewPulls(cache: DojoCache, token = getGitHubToken()): Promise<DojoPull[] | null> {
  const pages = cache.newest ? LATER_PAGES : FIRST_PAGES;
  const out: DojoPull[] = [];
  for (let page = 1; page <= pages; page++) {
    const chunk = await fetchPage(page, token);
    if (chunk === null) return page === 1 ? null : out;
    out.push(...chunk);
    const last = chunk[chunk.length - 1];
    if (chunk.length < 100 || (cache.newest && last?.updated_at && last.updated_at <= cache.newest)) break;
  }
  return out;
}

/** Every student's dojo quests, refreshed from GitHub when the stored copy is older than ten minutes. */
export async function readDojo(now = Date.now()): Promise<DojoCache> {
  const stored = (await kvGet<DojoCache>(KEY).catch(() => null)) ?? EMPTY_DOJO;
  const cache = stored.v === 1 ? stored : EMPTY_DOJO;
  if (now - cache.checkedAt < FRESH_MS) return cache;
  const pulls = await fetchNewPulls(cache);
  // Record the attempt even when it failed, so an unreachable GitHub is asked again in ten minutes, not on every request.
  const next = pulls ? foldPulls({ ...cache, checkedAt: now }, pulls) : { ...cache, checkedAt: now };
  await kvSet(KEY, next).catch(() => {});
  return next;
}

/** One student's merged quests (empty when none, or when the dojo cannot be read). */
export function dojoQuestsOf(cache: DojoCache, login: string): number[] {
  return cache.byLogin[login.toLowerCase()] ?? [];
}
