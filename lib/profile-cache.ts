import type { GitHubUser, StudentPR, StudentIssue } from './github';
import { StoreUnavailableError, kvGet, kvRead, kvSet } from './kv';
import { PR_VALUE_VERSION } from './pr-value';

const TTL_MS = 60 * 60 * 1000; // 1 hour (in ms for freshness check)
const TTL_SECS = 30 * 24 * 3600; // 30 days physical cache TTL

export interface ProfileCacheEntry {
  cachedAt: string;
  profile: GitHubUser;
  prs: StudentPR[];
  issues: StudentIssue[];
}

function getCacheKey(username: string): string {
  return `profile_cache:${username.toLowerCase()}`;
}

export async function readProfileCache(username: string): Promise<ProfileCacheEntry | null> {
  return kvGet<ProfileCacheEntry>(getCacheKey(username));
}

/**
 * Reads many profiles for a totals rebuild, telling "the store did not answer"
 * apart from "this student has no profile yet".
 *
 * readProfileCache cannot: a failed read comes back as null, exactly like a
 * student who was never fetched. A rebuild that trusted it turned every
 * failed read into a student with zero pull requests and then saved that as
 * the leaderboard (11 Dec 2026: 193 students with stored work showed zero
 * while about a fifth of store reads were failing). Here each failed read is
 * retried with a short pause, and if any still fails the whole rebuild is
 * refused, so the last correct totals stay in place.
 */
export async function readProfileCachesStrict(
  usernames: string[],
  io: { read: (key: string) => Promise<{ ok: boolean; value: ProfileCacheEntry | null }>; pause: (ms: number) => Promise<void> } = {
    read: (key) => kvRead<ProfileCacheEntry>(key),
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  },
  batchSize = 50,
  attempts = 4,
): Promise<Array<ProfileCacheEntry | null>> {
  const out: Array<ProfileCacheEntry | null> = new Array(usernames.length).fill(null);
  let pending = usernames.map((_, i) => i);
  for (let attempt = 0; attempt < attempts && pending.length > 0; attempt++) {
    if (attempt > 0) await io.pause(250 * attempt);
    const failed: number[] = [];
    for (let i = 0; i < pending.length; i += batchSize) {
      const batch = pending.slice(i, i + batchSize);
      const results = await Promise.all(batch.map((idx) => io.read(getCacheKey(usernames[idx])).catch(() => ({ ok: false, value: null }))));
      results.forEach((r, j) => {
        if (r.ok) out[batch[j]] = r.value;
        else failed.push(batch[j]);
      });
    }
    pending = failed;
  }
  if (pending.length > 0) throw new StoreUnavailableError(`The stored profiles of ${pending.length} of ${usernames.length} students`);
  return out;
}

export function isProfileFresh(entry: ProfileCacheEntry): boolean {
  return Date.now() - new Date(entry.cachedAt).getTime() < TTL_MS;
}

// GitHub's search API returns much more per item (body text, assignees,
// milestone, reactions, etc.) than the app uses. Caching the raw response
// caused prolific accounts to exceed Upstash's 10MB request size limit and
// silently fail to cache at all — trim to exactly what StudentPR/StudentIssue
// declare before writing.
function trimPR(pr: StudentPR): StudentPR {
  return {
    id: pr.id,
    number: pr.number,
    title: pr.title,
    state: pr.state,
    html_url: pr.html_url,
    repository_url: pr.repository_url,
    created_at: pr.created_at,
    updated_at: pr.updated_at,
    closed_at: pr.closed_at,
    draft: pr.draft,
    labels: (pr.labels || []).map((l) => ({ id: l.id, name: l.name, color: l.color })),
    pull_request: pr.pull_request
      ? { merged_at: pr.pull_request.merged_at, html_url: pr.pull_request.html_url }
      : pr.pull_request,
    user: { login: pr.user.login, avatar_url: pr.user.avatar_url, html_url: pr.user.html_url },
    ...(pr.contribution ? { contribution: pr.contribution } : {}),
    // How a closed PR got in without the Merge button (lib/cherry-pick.ts).
    ...(pr.landed ? { landed: pr.landed } : {}),
    ...(pr.landedCheckedAt ? { landedCheckedAt: pr.landedCheckedAt } : {}),
  };
}

function trimIssue(issue: StudentIssue): StudentIssue {
  return {
    id: issue.id,
    number: issue.number,
    title: issue.title,
    state: issue.state,
    html_url: issue.html_url,
    repository_url: issue.repository_url,
    created_at: issue.created_at,
    closed_at: issue.closed_at,
    comments: issue.comments,
    labels: (issue.labels || []).map((l) => ({ id: l.id, name: l.name, color: l.color })),
    user: { login: issue.user.login, avatar_url: issue.user.avatar_url, html_url: issue.user.html_url },
  };
}

/** Newest activity timestamp in a PR list; -Infinity for an empty one. */
function newestActivity(prs: StudentPR[]): number {
  let newest = -Infinity;
  for (const pr of prs) {
    const t = Date.parse(pr.updated_at ?? pr.created_at);
    if (t > newest) newest = t;
  }
  return newest;
}

/**
 * A merged PR's contribution value (lib/pr-value.ts) is measured once and
 * never changes, so every fresh PR list inherits the values the stored
 * cache already holds, by PR id, before anything is measured or written.
 * Returns how many PRs still lack a value.
 */
export function carryForwardContributions(prs: StudentPR[], existing: ProfileCacheEntry | null): number {
  const known = new Map<number, NonNullable<StudentPR['contribution']>>();
  for (const pr of existing?.prs ?? []) {
    if (pr.contribution && pr.contribution.v === PR_VALUE_VERSION) known.set(pr.id, pr.contribution);
  }
  let missing = 0;
  for (const pr of prs) {
    if (!pr.contribution || pr.contribution.v !== PR_VALUE_VERSION) {
      const c = known.get(pr.id);
      if (c) pr.contribution = c;
      else if (pr.pull_request?.merged_at) missing++;
    }
  }
  return missing;
}

/**
 * Writes the cache, unless the incoming PR list is older than what is already
 * stored. GitHub's search index and any intermediate cache can hand back a
 * snapshot from days earlier; stamping that with a fresh cachedAt and writing
 * it would turn merged PRs back into open ones and drop recent ones, which is
 * exactly what happened before this guard existed. Returns false when skipped.
 */
export async function writeProfileCache(
  username: string,
  profile: GitHubUser,
  prs: StudentPR[],
  issues: StudentIssue[]
): Promise<boolean> {
  const existing = await readProfileCache(username);
  // Never drop a measured value: whichever path wrote this list, the values
  // already stored for the same PRs come along.
  carryForwardContributions(prs, existing);
  if (existing && existing.prs.length > 0) {
    const incoming = newestActivity(prs);
    const stored = newestActivity(existing.prs);
    if (incoming < stored) {
      const iso = (t: number) => (Number.isFinite(t) ? new Date(t).toISOString() : 'none');
      console.warn(
        `[profile-cache] Skipped write for ${username}: incoming data (newest PR activity ` +
          `${iso(incoming)}, ${prs.length} PRs) is older than the stored cache ` +
          `(${iso(stored)}, ${existing.prs.length} PRs).`
      );
      return false;
    }
  }
  const entry: ProfileCacheEntry = {
    cachedAt: new Date().toISOString(),
    profile,
    prs: prs.map(trimPR),
    issues: issues.map(trimIssue),
  };
  const ok = await kvSet(getCacheKey(username), entry, TTL_SECS);
  if (!ok) {
    throw new Error(`Failed to write profile cache for ${username} (KV write rejected)`);
  }
  return true;
}
