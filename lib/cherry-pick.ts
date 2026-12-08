/**
 * lib/cherry-pick.ts
 *
 * Pull requests that landed without the Merge button. Some maintainers
 * take a PR's commits with `git cherry-pick -x` (authorship kept, a
 * "(cherry picked from commit <sha>)" trailer added) or by rebasing them
 * onto the default branch by hand, then close the PR. GitHub records it as
 * closed, not merged, so the search results the tracker reads carry no
 * merged_at and the work would otherwise count as a failure. Graphify does
 * this for every contribution; Gaurav Meena had 19 such PRs there.
 *
 * For each closed-unmerged PR that is recent enough, the student's commits
 * on the repository's default branch since the PR was opened are read once
 * per repository, and the PR counts as merged when one of them names a PR
 * commit in a cherry-pick trailer, has the same SHA as a PR commit (pushed
 * as-is), or has the same first line as a PR commit (a cherry-pick without
 * -x). The landing commit's date becomes the merge date, and `landed` on
 * the PR says how it got in. A verdict is kept from the previous cache so a
 * PR is checked once; nothing is undone. A PR found *not* to have landed
 * is remembered too (`landedCheckedAt`), and is not looked at again for
 * RECHECK_DAYS: without that, every refresh re-read the commits of every
 * closed PR from the last 180 days, up to 25 lookups per student, which
 * came to ~2,000 core requests per cron tick on one token — the whole hourly
 * quota of whoever's token the worker held, gone in two ticks.
 */
import type { StudentPR } from './github';
import { readProfileCache, type ProfileCacheEntry } from './profile-cache';

/** How far back a closed PR is still checked; older ones were closed before this existed and stay as they are. */
export const LOOKBACK_DAYS = 180;
/** At most this many pull-request commit lists are fetched per student per refresh. */
export const MAX_PR_LOOKUPS = 25;
/** A PR checked and found not landed is left alone this long before another look. */
export const RECHECK_DAYS = 7;

export interface Landed {
  via: 'cherry-pick' | 'push' | 'same-title';
  sha: string;
  html_url: string;
  /** ISO time the landing commit was committed. */
  at: string;
}

export interface BranchCommit {
  sha: string;
  message: string;
  html_url: string;
  /** ISO committer date. */
  date: string;
}

export interface PRCommit {
  sha: string;
  message: string;
}

const firstLine = (m: string) => m.split('\n', 1)[0].trim().replace(/\s+/g, ' ').toLowerCase();
const TRAILER = /cherry picked from commit ([0-9a-f]{7,40})/gi;

/**
 * The branch commit that carried a PR in, or null. Pure. Trailer and SHA
 * matches are exact; the title match needs the branch commit to be
 * committed after the PR was opened, so an identically named older commit
 * is not mistaken for it.
 */
export function matchLanded(prCommits: PRCommit[], branch: BranchCommit[], prCreatedAt: string): Landed | null {
  if (prCommits.length === 0 || branch.length === 0) return null;
  const prShas = new Set(prCommits.map((c) => c.sha.toLowerCase()));
  for (const b of branch) {
    for (const m of b.message.matchAll(TRAILER)) {
      const ref = m[1].toLowerCase();
      if ([...prShas].some((s) => s.startsWith(ref) || ref.startsWith(s))) return { via: 'cherry-pick', sha: b.sha, html_url: b.html_url, at: b.date };
    }
  }
  for (const b of branch) if (prShas.has(b.sha.toLowerCase())) return { via: 'push', sha: b.sha, html_url: b.html_url, at: b.date };
  const titles = new Set(prCommits.map((c) => firstLine(c.message)).filter((t) => t.length >= 12));
  for (const b of branch) {
    if (b.date < prCreatedAt) continue;
    if (titles.has(firstLine(b.message))) return { via: 'same-title', sha: b.sha, html_url: b.html_url, at: b.date };
  }
  return null;
}

/** Pure: which closed-unmerged PRs are worth checking, newest first. A PR
 *  checked within RECHECK_DAYS and found not landed is skipped. */
export function candidates(prs: StudentPR[], nowMs = Date.now()): StudentPR[] {
  const cutoff = new Date(nowMs - LOOKBACK_DAYS * 86_400_000).toISOString();
  const recheckBefore = new Date(nowMs - RECHECK_DAYS * 86_400_000).toISOString();
  return prs
    .filter((pr) => pr.state === 'closed' && !pr.pull_request?.merged_at && !pr.landed && pr.closed_at && pr.closed_at >= cutoff && pr.repository_url)
    .filter((pr) => !pr.landedCheckedAt || pr.landedCheckedAt < recheckBefore)
    .sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? ''));
}

/** Pure: copy earlier verdicts onto the fresh search results, by PR id —
 *  both "landed" and "checked, not landed" — so a PR is checked once. */
export function carryForwardLanded(prs: StudentPR[], previous: Pick<ProfileCacheEntry, 'prs'> | null | undefined): number {
  if (!previous?.prs) return 0;
  const seen = new Map(previous.prs.filter((p) => p.landed || p.landedCheckedAt).map((p) => [p.id, p]));
  let n = 0;
  for (const pr of prs) {
    const old = seen.get(pr.id);
    if (!old || pr.pull_request?.merged_at) continue;
    if (!old.landed) {
      if (old.landedCheckedAt && !pr.landed) pr.landedCheckedAt = old.landedCheckedAt;
      continue;
    }
    pr.landed = old.landed;
    pr.pull_request = { ...pr.pull_request, merged_at: old.pull_request?.merged_at ?? old.landed.at };
    n++;
  }
  return n;
}

/**
 * Operator kill switch. Set CHERRY_PICK_DISABLED=1 to skip the lookup
 * everywhere (worker refresh, Check Work, profile pages); PRs then stay
 * exactly as GitHub reports them and earlier `landed` verdicts are still
 * carried forward from cache. Added 2026-12-08 to test whether these
 * per-repository and per-PR commit reads are what empties the tracker's
 * GitHub quota every hour.
 */
export function isCherryPickEnabled(): boolean {
  return process.env.CHERRY_PICK_DISABLED !== '1';
}

export interface CherryPickIO {
  /** GET a GitHub REST path; null on any failure (private repo, deleted, rate limit). */
  getJson: (path: string) => Promise<unknown>;
  previous?: Pick<ProfileCacheEntry, 'prs'> | null;
  nowMs?: number;
}

const repoOf = (url: string) => url.replace('https://api.github.com/repos/', '');

/**
 * Marks the PRs that landed by cherry-pick or direct push. Mutates `prs`.
 * One commits-list call per repository with candidates; one PR-commits call
 * per candidate in a repository where the student has any commit since the
 * PR was opened. Returns how many PRs were newly marked.
 */
export async function applyCherryPicks(prs: StudentPR[], username: string, io: CherryPickIO): Promise<number> {
  carryForwardLanded(prs, io.previous);
  const todo = candidates(prs, io.nowMs);
  if (todo.length === 0) return 0;
  const byRepo = new Map<string, StudentPR[]>();
  for (const pr of todo) {
    const repo = repoOf(pr.repository_url);
    (byRepo.get(repo) ?? byRepo.set(repo, []).get(repo)!).push(pr);
  }
  const checkedAt = new Date(io.nowMs ?? Date.now()).toISOString();
  let marked = 0;
  let lookups = 0;
  for (const [repo, group] of byRepo) {
    if (lookups >= MAX_PR_LOOKUPS) break;
    const since = group.reduce((m, pr) => (pr.created_at < m ? pr.created_at : m), group[0].created_at);
    const raw = await io.getJson(`/repos/${repo}/commits?author=${encodeURIComponent(username)}&since=${encodeURIComponent(since)}&per_page=100`);
    if (!Array.isArray(raw)) continue; // could not read: look again next time
    if (raw.length === 0) {
      // No commit by the student on the default branch since the PR opened:
      // nothing landed. Remember that for every PR in the repository.
      for (const pr of group) pr.landedCheckedAt = checkedAt;
      continue;
    }
    const branch: BranchCommit[] = raw
      .map((c: { sha?: string; html_url?: string; commit?: { message?: string; committer?: { date?: string } } }) => ({
        sha: c.sha ?? '',
        message: c.commit?.message ?? '',
        html_url: c.html_url ?? '',
        date: c.commit?.committer?.date ?? '',
      }))
      .filter((c) => c.sha);
    for (const pr of group) {
      if (lookups >= MAX_PR_LOOKUPS) break;
      lookups++;
      const prRaw = await io.getJson(`/repos/${repo}/pulls/${pr.number}/commits?per_page=50`);
      if (!Array.isArray(prRaw)) continue;
      const prCommits: PRCommit[] = prRaw
        .map((c: { sha?: string; commit?: { message?: string } }) => ({ sha: c.sha ?? '', message: c.commit?.message ?? '' }))
        .filter((c) => c.sha);
      const landed = matchLanded(prCommits, branch, pr.created_at);
      if (!landed) {
        pr.landedCheckedAt = checkedAt;
        continue;
      }
      pr.landed = landed;
      pr.pull_request = { ...pr.pull_request, merged_at: landed.at };
      marked++;
    }
  }
  return marked;
}

/** The io a refresh uses: GitHub REST with the caller's headers, previous cache for carry-forward. */
export async function cherryPickIOFor(username: string, headers: HeadersInit): Promise<CherryPickIO> {
  const previous = await readProfileCache(username).catch(() => null);
  return {
    previous,
    getJson: async (path) => {
      try {
        const res = await fetch(`https://api.github.com${path}`, { headers, cache: 'no-store' });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },
  };
}
