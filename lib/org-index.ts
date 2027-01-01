import { kvGet, kvRead, kvSet } from './kv';
import { readProfileCache, type ProfileCacheEntry } from './profile-cache';
import type { Student } from './kv-students';

/**
 * Which students have contributed to which organisation, precomputed.
 *
 * The question the org filter asks -- "who contributed to apache?" -- is
 * already answered by data we hold: every PR carries a repository_url, and the
 * owner falls straight out of it. Deriving that per request meant opening all
 * ~1,890 profile caches on every keystroke (~11,000 KV commands to type one
 * org name), which is what exhausted Upstash's bandwidth allowance and
 * suspended the production database.
 *
 * So it is derived once per refresh instead, inside the loop that is already
 * holding each student's PRs in memory: no extra GitHub calls, no extra KV
 * reads. Building it there also fixes the bootstrap problem -- the previous
 * org map was only ever written when someone already had `?org=` in the URL,
 * which could only come from clicking a suggestion, which required the map to
 * be populated. On a fresh deploy it stayed empty forever.
 *
 * `contributors` holds merged-PR counts per student so the org view can rank
 * by contribution to THAT org rather than by global leaderboard position.
 */
export interface OrgIndexEntry {
  login: string;
  contributors: Record<string, number>;
  mergedPRs: number;
  /** Per contributor, their merged PRs per repository (owner/name) in this
   *  organisation, so a page can point at the repository we work in most.
   *  Optional: entries written before this field exist without it. */
  contributorRepos?: Record<string, Record<string, number>>;
}

/** The repository our students have merged into most in this organisation, and its count. */
export function busiestRepo(entry: Pick<OrgIndexEntry, 'contributorRepos'>): { repo: string; merged: number } | null {
  const totals = new Map<string, number>();
  for (const repos of Object.values(entry.contributorRepos ?? {})) {
    for (const [repo, n] of Object.entries(repos)) totals.set(repo, (totals.get(repo) ?? 0) + n);
  }
  let best: { repo: string; merged: number } | null = null;
  for (const [repo, merged] of totals) if (!best || merged > best.merged) best = { repo, merged };
  return best;
}

export type OrgIndex = Record<string, OrgIndexEntry>;

const KV_KEY = 'org_index';

export async function readOrgIndex(): Promise<OrgIndex> {
  return (await kvGet<OrgIndex>(KV_KEY)) || {};
}

/**
 * For writers. `ok: false` means the store did not answer, and the caller
 * must not fold into `index` and write it back: that replaces the whole
 * index with the handful of students in the current tick. It happened once,
 * during the KV outage, and the apache view then listed 22 of 35 students
 * until the index was rebuilt.
 */
export async function readOrgIndexForWrite(): Promise<{ ok: boolean; index: OrgIndex }> {
  const { ok, value } = await kvRead<OrgIndex>(KV_KEY);
  return { ok, index: value || {} };
}

export async function writeOrgIndex(index: OrgIndex): Promise<void> {
  await kvSet(KV_KEY, index);
}

function ownerOf(repositoryUrl: string | undefined): string | null {
  if (!repositoryUrl) return null;
  const repo = repositoryUrl.replace('https://api.github.com/repos/', '');
  const owner = repo.split('/')[0]?.trim();
  // Single-character owners are real on GitHub but are far more often a
  // malformed URL, and they pollute autocomplete; the previous implementation
  // skipped them too.
  return owner && owner.length >= 2 ? owner : null;
}

/**
 * Folds one student's merged PRs into the index. Call once per student while
 * their profile is already in hand; `index` is mutated.
 */
export interface IndexFilters {
  /** `${owner}/${repo}#${number}` of PRs an admin has flagged as junk. */
  flaggedPRIds?: Set<string>;
  /** Repos that failed star/activity validation; their PRs do not count. */
  isRepoValid?: (repoFullName: string) => boolean;
  /**
   * The summary's own rule (lib/repo-cache.ts prExcludedBy plus admin
   * own-repo exceptions). When given, the index agrees with the leaderboard
   * exactly, which is what lets orgIndexLooksIncomplete be strict.
   */
  excludesPR?: (repoFullName: string, mergedAt: string | null | undefined) => boolean;
}

export function indexStudentContributions(
  index: OrgIndex,
  login: string,
  profile: Pick<ProfileCacheEntry, 'prs'>,
  filters: IndexFilters = {},
): void {
  // Keyed lowercased, like the index itself: GitHub preserves owner casing in
  // the API URL but treats it case-insensitively, so the same organisation can
  // arrive spelled differently across PRs. Keying on raw casing silently split
  // one org into two and, on re-index, dropped the student from it entirely.
  const perOwner = new Map<string, { login: string; count: number; repos: Record<string, number> }>();

  for (const pr of profile.prs ?? []) {
    if (!pr.pull_request?.merged_at) continue;
    if (!pr.repository_url) continue;
    const repo = pr.repository_url.replace('https://api.github.com/repos/', '');

    // Count only what the org page will actually display. Without this the
    // dropdown advertised numbers the page then contradicted -- nst-sdc read
    // "79 contributors" and listed 7, because almost all of those PRs are
    // self-merges into the students' own org and are filtered on render.
    if (filters.flaggedPRIds?.has(`${repo}#${pr.number}`)) continue;
    if (filters.isRepoValid && !filters.isRepoValid(repo)) continue;
    if (filters.excludesPR?.(repo, pr.pull_request.merged_at)) continue;

    const owner = ownerOf(pr.repository_url);
    if (!owner) continue;
    const key = owner.toLowerCase();
    const seen = perOwner.get(key) ?? { login: owner, count: 0, repos: {} };
    seen.count += 1;
    seen.repos[repo] = (seen.repos[repo] ?? 0) + 1;
    perOwner.set(key, seen);
  }

  for (const [key, { login: owner, count, repos }] of perOwner) {
    const entry = (index[key] ??= { login: owner, contributors: {}, mergedPRs: 0 });
    // Recompute rather than add: a student can be folded in again on a later
    // refresh, and their count should replace the old one, not stack onto it.
    entry.mergedPRs += count - (entry.contributors[login] ?? 0);
    entry.contributors[login] = count;
    (entry.contributorRepos ??= {})[login] = repos;
  }

  // A student may have had their last PR to an org removed (flagged, or the
  // repo failed validation), in which case they must drop out of that org.
  for (const [key, entry] of Object.entries(index)) {
    if (perOwner.has(key) || entry.contributors[login] === undefined) continue;
    entry.mergedPRs -= entry.contributors[login];
    delete entry.contributors[login];
    if (entry.contributorRepos) delete entry.contributorRepos[login];
    if (Object.keys(entry.contributors).length === 0) delete index[key];
  }
}

/**
 * Lowercased logins of students with at least one merged PR to this org.
 *
 * Lowercased deliberately: the index is keyed by the roster spelling of a
 * username while summaries carry GitHub's own casing, and the two differ often
 * enough to silently drop contributors from the org view if compared directly.
 */
export function contributorsForOrg(index: OrgIndex, orgLogin: string): Set<string> {
  return new Set(
    Object.keys(index[orgLogin.toLowerCase()]?.contributors ?? {}).map((l) => l.toLowerCase()),
  );
}

/** Lowercased logins of every student the index knows about. */
export function indexedStudents(index: OrgIndex): Set<string> {
  const out = new Set<string>();
  for (const entry of Object.values(index)) {
    for (const login of Object.keys(entry.contributors)) out.add(login.toLowerCase());
  }
  return out;
}

/**
 * Students who, per the summary cache, have counted merged PRs but are
 * missing from the index. Both are built from the same profiles with the
 * same exclusion rule, so this should be empty; anyone listed means the
 * index was wiped, never backfilled, or a read failed. Pure, so testable.
 */
export function studentsMissingFromIndex(
  index: OrgIndex,
  summaries: Array<{ profile: { login: string }; mergedPRs: number }>,
): string[] {
  const known = indexedStudents(index);
  return summaries
    .filter((s) => s.mergedPRs > 0 && !known.has(s.profile.login.toLowerCase()))
    .map((s) => s.profile.login);
}

export function orgIndexLooksIncomplete(
  index: OrgIndex,
  summaries: Array<{ profile: { login: string }; mergedPRs: number }>,
): boolean {
  return studentsMissingFromIndex(index, summaries).length > 0;
}

/**
 * Folds one freshly fetched student into the stored index. For the refresh of
 * a single student (the "Fetch latest" button on a profile): the background
 * refresh always takes the stalest profiles, so a student who was just
 * refreshed by hand goes to the back of that queue, and without this their
 * new merge stayed off the organisation pages until their turn came round.
 * Returns false, and writes nothing, when the store did not answer.
 */
export async function foldStudentIntoStoredIndex(
  login: string,
  profile: Pick<ProfileCacheEntry, 'prs'>,
  filters: IndexFilters = {},
): Promise<boolean> {
  const { ok, index } = await readOrgIndexForWrite();
  if (!ok) return false;
  indexStudentContributions(index, login, profile, filters);
  await writeOrgIndex(index);
  return true;
}

const REBUILT_AT_KEY = 'org_index_rebuilt_at';
export const REBUILD_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** When the last full rebuild ran, or null if never (e.g. first tick after this shipped). */
export async function orgIndexRebuiltAt(): Promise<Date | null> {
  const at = await kvGet<string>(REBUILT_AT_KEY);
  return typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? new Date(at) : null;
}

/** True if a full rebuild ran recently enough that another would be waste. */
export async function orgIndexRebuiltRecently(nowMs = Date.now()): Promise<boolean> {
  const at = await orgIndexRebuiltAt();
  return at !== null && nowMs - at.getTime() < REBUILD_MIN_INTERVAL_MS;
}

/**
 * Rebuilds the whole index from every student's profile cache. One KV read
 * per student (batched), which is why it runs only when the index is
 * visibly incomplete and at most every REBUILD_MIN_INTERVAL_MS, never per
 * request. Returns the new index, or null if the store was unreachable.
 */
export async function rebuildOrgIndex(
  students: Student[],
  filtersFor: IndexFilters | ((student: Student) => IndexFilters),
  readProfile: (login: string) => Promise<Pick<ProfileCacheEntry, 'prs'> | null> = readProfileCache,
): Promise<OrgIndex | null> {
  const index: OrgIndex = {};
  const BATCH = 50;
  let read = 0;
  let failed = 0;
  // One retry per failed read: a burst of 50 concurrent reads loses a few
  // under load, and a lost read here would silently drop a student from
  // every org search until the next rebuild.
  const readOnce = async (login: string) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await readProfile(login);
      } catch {
        if (attempt === 1) failed++;
      }
    }
    return null;
  };
  for (let i = 0; i < students.length; i += BATCH) {
    const batch = students.slice(i, i + BATCH);
    const profiles = await Promise.all(batch.map((s) => readOnce(s.github)));
    profiles.forEach((profile, j) => {
      if (!profile) return;
      read++;
      const filters = typeof filtersFor === 'function' ? filtersFor(batch[j]) : filtersFor;
      indexStudentContributions(index, batch[j].github, profile, filters);
    });
  }
  if (failed > 0) console.warn(`[org-index] ${failed} profile reads failed twice during rebuild`);
  const written = await kvSet(KV_KEY, index);
  if (!written) return null;
  await kvSet(REBUILT_AT_KEY, new Date().toISOString());
  console.log(`[org-index] rebuilt from ${read} profile caches: ${Object.keys(index).length} organisations`);
  return index;
}
