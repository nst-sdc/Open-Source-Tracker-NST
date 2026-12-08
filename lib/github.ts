import { getStudentsKV, applyRosterUpdates, type RosterUpdate, type Student } from "./kv-students";
import { primeVouchedOrgs } from "./kv-vouched-orgs";
import { primePrValueWeighting } from "./kv-pr-value";
import { prValue, valueOfPR, PR_VALUE_VERSION, type PRContribution } from "./pr-value";
import { buildGateContext } from "./gate-rules";
import { selectWorkerTokens, type SkippedToken, type TokenBudget, type TokenCandidate } from "./worker-tokens";
import {
  getExceptionRepoSetForUser,
  getOwnRepoExceptions,
  buildOwnRepoExceptionMap,
  EMPTY_REPO_SET,
} from "./kv-own-repo-exceptions";
import {
  getRepoCache,
  saveRepoCache,
  isEntryStale,
  MIN_PRS_FOR_AVG_SCORE,
  prExcludedBy,
  buildOrgPriors,
} from "./repo-cache";
import {
  RepoSignals,
  REPO_SCHEMA_VERSION,
  repoMultiplier,
  legacyMultiplier,
  NEUTRAL_MULTIPLIER,
  aggregateMergedPRScore,
  gateDecision,
  isConcentrated,
  CONCENTRATED_DECAY,
  PER_REPO_DECAY,
} from "./repo-score";
import {
  readProfileCache,
  writeProfileCache,
  type ProfileCacheEntry,
  carryForwardContributions,
} from "./profile-cache";
import { applyCherryPicks, cherryPickIOFor, isCherryPickEnabled } from "./cherry-pick";
import { execSync } from "child_process";
import { cookies } from "next/headers";
import { kvGet, kvSet } from "./kv";

let cachedToken: string | undefined = process.env.GITHUB_TOKEN;
let checkedGhCli = false;
let warnedCherryPickOff = false;

export function getGitHubToken(): string | undefined {
  if (cachedToken) return cachedToken;
  if (checkedGhCli) return undefined;
  checkedGhCli = true;
  try {
    const token = execSync("gh auth token", {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (token && token.startsWith("gh")) {
      console.log("Successfully loaded GitHub token from GitHub CLI.");
      cachedToken = token;
      return token;
    }
  } catch {
    // gh CLI not installed or not logged in
  }
  return undefined;
}

const GITHUB_TOKEN =
  process.env.GITHUB_TOKEN ||
  (typeof window === "undefined" ? getGitHubToken() : undefined);

export class GitHubRateLimitError extends Error {
  constructor(message = "GitHub API rate limit exceeded") {
    super(message);
    this.name = "GitHubRateLimitError";
  }
}

/** Thrown when an explicitly-passed token (e.g. a pool token assigned to a
 * parallel refresh worker) is rejected as unauthorized — distinct from a
 * cookie-session token being invalid, so callers can evict it from the pool. */
export class InvalidTokenError extends Error {
  constructor(message = "GitHub token is invalid or revoked") {
    super(message);
    this.name = "InvalidTokenError";
  }
}

let memoryTokenPool: string[] | null = null;
let lastPoolFetch = 0;

export async function getGitHubHeaders(
  explicitToken?: string,
): Promise<HeadersInit> {
  // An explicit token (e.g. one worker's assigned slice of the token pool
  // during a parallelized batch refresh) always wins over cookie/pool lookup.
  if (explicitToken) {
    return {
      Accept: "application/vnd.github.v3+json",
      Authorization: `Bearer ${explicitToken}`,
    };
  }

  let token: string | undefined = undefined;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get("github_oauth_token")?.value;
  } catch {
    // cookies() can throw when evaluated outside of request contexts (e.g. static rendering)
  }

  // If no session token, pick a random token from the pool (cached in memory for 60s)
  if (!token) {
    const now = Date.now();
    if (!memoryTokenPool || now - lastPoolFetch > 60000) {
      try {
        const pool = await kvGet<Record<string, string>>("github_token_pool");
        if (pool) {
          memoryTokenPool = Object.values(pool);
        } else {
          memoryTokenPool = [];
        }
        lastPoolFetch = now;
      } catch {
        memoryTokenPool = memoryTokenPool || [];
      }
    }

    if (memoryTokenPool && memoryTokenPool.length > 0) {
      token =
        memoryTokenPool[Math.floor(Math.random() * memoryTokenPool.length)];
    }
  }

  if (!token) {
    token = GITHUB_TOKEN;
  }

  return {
    Accept: "application/vnd.github.v3+json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

const TOKEN_POOL_KEY = "github_token_pool";

/**
 * The GitHub login behind the system GITHUB_TOKEN, looked up once per
 * process (one core call) so pool tokens from the same account can be told
 * apart from genuinely independent budgets. Null when there is no system
 * token or GitHub did not answer; re-asked after an hour or on failure.
 */
let systemLoginCache: { login: string | null; at: number } | null = null;
const SYSTEM_LOGIN_TTL_MS = 60 * 60 * 1000;
async function systemTokenLogin(): Promise<string | null> {
  if (!GITHUB_TOKEN) return null;
  const now = Date.now();
  if (systemLoginCache && now - systemLoginCache.at < SYSTEM_LOGIN_TTL_MS) return systemLoginCache.login;
  let login: string | null = null;
  try {
    const res = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: "application/vnd.github.v3+json" },
      cache: "no-store",
    });
    if (res.ok) {
      const body = (await res.json()) as { login?: unknown };
      if (typeof body?.login === "string") login = body.login;
    }
  } catch {
    // network trouble: treated as unknown this tick
  }
  // A failed lookup is retried next tick rather than remembered for an hour.
  systemLoginCache = { login, at: login ? now : 0 };
  return login;
}

/**
 * Remaining core and search calls for one token. GET /rate_limit does not
 * count against the quota, so asking every tick costs nothing. Null when
 * GitHub did not answer, which the caller treats as "unknown, use it".
 */
async function tokenBudget(token: string): Promise<TokenBudget> {
  try {
    const res = await fetch("https://api.github.com/rate_limit", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github.v3+json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      resources?: { core?: { remaining?: number }; search?: { remaining?: number } };
    };
    const core = body?.resources?.core?.remaining;
    const search = body?.resources?.search?.remaining;
    if (typeof core !== "number" || typeof search !== "number") return null;
    return { core, search };
  } catch {
    return null;
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return out;
}

/**
 * The tokens a refresh tick may spread its work across: the system
 * GITHUB_TOKEN plus every OAuth token contributed to the pool by logged-in
 * users, minus any that would not add budget. More logged-in users over
 * time => more independent quotas => proportionally more students refreshed
 * per incremental cron tick, with no code change needed as the pool grows.
 *
 * GitHub's quota is per account, so a pool token from the same account as
 * the system token is left out (it would only double that account's share),
 * and so is any account with fewer than WORKER_MIN_CORE_REMAINING core calls
 * left, which keeps room for its owner to sign in and read pages this hour.
 * `candidates` says how many tokens existed before filtering, so a tick can
 * tell "nothing configured" from "everything spent".
 */
export async function getAvailableTokens(): Promise<{
  tokens: string[];
  skipped: SkippedToken[];
  candidates: number;
}> {
  const candidates: TokenCandidate[] = [];
  if (GITHUB_TOKEN) {
    candidates.push({ token: GITHUB_TOKEN, login: await systemTokenLogin(), source: "system" });
  }
  try {
    const pool = await kvGet<Record<string, string>>(TOKEN_POOL_KEY);
    if (pool) {
      for (const [login, t] of Object.entries(pool)) {
        if (t) candidates.push({ token: t, login, source: "pool" });
      }
    }
  } catch (err) {
    console.error("Failed to read github_token_pool:", err);
  }
  const distinct = [...new Set(candidates.map((c) => c.token))];
  const looked = await mapLimit(distinct, 8, tokenBudget);
  const budgetByToken = new Map(distinct.map((t, i) => [t, looked[i]] as const));
  const budgetOf = (t: string) => budgetByToken.get(t) ?? null;
  const { tokens, skipped } = selectWorkerTokens(candidates, budgetOf);
  return { tokens, skipped, candidates: candidates.length };
}

/** Evicts a specific token from the shared pool — used when a pool token
 * turns out to be revoked/expired, so it stops being handed to future
 * refresh workers. Never removes the system GITHUB_TOKEN (it isn't stored
 * in the pool map to begin with). */
export async function removePoolToken(token: string): Promise<void> {
  try {
    const pool = await kvGet<Record<string, string>>(TOKEN_POOL_KEY);
    if (!pool) return;
    const entries = Object.entries(pool).filter(([, v]) => v !== token);
    if (entries.length === Object.keys(pool).length) return; // wasn't in the pool
    await kvSet(TOKEN_POOL_KEY, Object.fromEntries(entries));
    console.warn("Evicted invalid/revoked token from github_token_pool.");
  } catch (err) {
    console.error("Failed to evict token from github_token_pool:", err);
  }
}

async function githubSearch<T>(
  q: string,
  page = 1,
  perPage = 100,
  retryWithSystemToken = true,
  token?: string,
): Promise<{ total_count: number; items: T[] } | null> {
  let headers = await getGitHubHeaders(token);
  let res = await fetch(
    `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=created&order=desc&per_page=${perPage}&page=${page}`,
    // no-store, never revalidate: with `next: { revalidate }` each server
    // instance kept its own copy of this response and served it stale past the
    // hour. A refresh that landed on a cold instance then wrote days-old PR
    // states over a newer cache written by another instance.
    { headers, cache: "no-store" },
  );
  if (!res.ok) {
    if (res.status === 401 && token) {
      // An explicitly-assigned token (pool worker) is invalid/revoked — let
      // the caller evict it instead of silently falling back, so a dead
      // token doesn't keep getting handed to future batches.
      throw new InvalidTokenError();
    }
    if (res.status === 401 && retryWithSystemToken && GITHUB_TOKEN) {
      console.warn(
        "OAuth token in cookie was unauthorized. Retrying with system GITHUB_TOKEN...",
      );
      headers = {
        Accept: "application/vnd.github.v3+json",
        Authorization: `Bearer ${GITHUB_TOKEN}`,
      };
      res = await fetch(
        `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=created&order=desc&per_page=${perPage}&page=${page}`,
        { headers, cache: "no-store" },
      );
      if (res.ok) {
        return completeSearchResult(await res.json());
      }
    }
    if (res.status === 403 || res.status === 429) {
      throw new GitHubRateLimitError();
    }
    return null;
  }
  return completeSearchResult(await res.json());
}

/** GitHub sets incomplete_results when the search timed out and returned only
 *  part of the matches. Persisting that would drop PRs from the student's
 *  cache, so it is treated as a failed call. */
function completeSearchResult<T>(
  data: { total_count: number; items: T[]; incomplete_results?: boolean },
): { total_count: number; items: T[] } | null {
  return data.incomplete_results ? null : data;
}

async function githubSearchAll<T>(
  q: string,
  token?: string,
): Promise<{ total_count: number; items: T[] } | null> {
  const allItems: T[] = [];
  let page = 1;
  const maxPages = token || GITHUB_TOKEN ? 10 : 3;
  let totalCount = 0;

  while (page <= maxPages) {
    const data = await githubSearch<T>(q, page, 100, true, token);
    // A failed later page used to end the loop and return what had been
    // collected, so a transient error silently shortened the student's PR
    // list. Fail the whole fetch instead; the caller keeps the old cache.
    if (!data) return null;
    totalCount = data.total_count;
    allItems.push(...data.items);
    if (allItems.length >= data.total_count || data.items.length < 100) break;
    page++;
    if (page <= maxPages) {
      await new Promise((r) =>
        setTimeout(r, token || GITHUB_TOKEN ? 200 : 1000),
      );
    }
  }

  return { total_count: totalCount, items: allItems };
}

export interface StudentPR {
  id: number;
  number: number;
  title: string;
  state: "open" | "closed";
  html_url: string;
  repository_url: string;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  draft: boolean;
  labels: Array<{ id: number; name: string; color: string }>;
  pull_request: {
    merged_at: string | null;
    html_url: string;
  };
  user: {
    login: string;
    avatar_url: string;
    html_url: string;
  };
  /** What the change itself was worth (lib/pr-value.ts); measured once per
   *  merged PR by the refresh and kept in the profile cache. */
  contribution?: PRContribution;
  /** Set when a closed PR's commits reached the default branch without the
   *  Merge button (lib/cherry-pick.ts); merged_at is then the landing
   *  commit's date. */
  landed?: import('./cherry-pick').Landed;
  /** ISO time a closed PR was last checked for a cherry-pick and found not landed (lib/cherry-pick.ts). */
  landedCheckedAt?: string;
}

export interface GitHubUser {
  /** Numeric id; stable across renames. Optional only because old cache
   *  entries and the zero-PR placeholders do not carry one. */
  id?: number;
  login: string;
  avatar_url: string;
  html_url: string;
  name: string | null;
  bio: string | null;
  public_repos: number;
  followers: number;
  following: number;
  company: string | null;
  location: string | null;
  blog: string | null;
  twitter_username: string | null;
  created_at: string;
}

export type { Student } from "./kv-students";

export interface StudentSummary {
  organizations: string[];
  profile: GitHubUser;
  totalPRs: number;
  mergedPRs: number;
  openPRs: number;
  closedPRs: number;
  /** Ranking score: each valid merged PR weighted by its repo's stars/forks
   * (see computeRepoWeight in lib/repo-cache.ts), not a plain count. Junk
   * (flagged, or below the star-validity threshold) is excluded before this
   * is computed, same as mergedPRs. Fractional — display mergedPRs for the
   * actual PR count. */
  scoreMergedPRs: number;
  /** Plain mean of each merged PR's own repo multiplier (M) — a secondary
   * "project impact" signal, not used for ranking. Answers a different
   * question than the total score: not "how much have they done" but "when
   * they do contribute, how significant are the projects they land in."
   * Deliberately NOT scoreMergedPRs / mergedPRs: that total is decayed and
   * capped for anti-farming reasons, which would otherwise crush a genuine,
   * sustained single-project contributor's impact for the same reason their
   * score growth slows down — the wrong answer for a pure quality signal.
   * Undefined below MIN_PRS_FOR_AVG_SCORE (see lib/repo-cache.ts) — a 1-PR
   * average is noise, not a signal, and would otherwise let one lucky
   * mega-repo PR read as a perfect score. */
  avgScore?: number;
  issuesCount: number;
  year?: "1st year" | "2nd year" | "3rd year" | "4th year";
  campus?: "Rishihood" | "ADYPU" | "SVYASA" | "SMRU";
  cachedAt?: string;
}

// getStudents() has been replaced with getStudentsKV() from './kv-students'

export async function getStudentProfile(
  username: string,
  retryWithSystemToken = true,
  token?: string,
): Promise<GitHubUser | null> {
  let headers = await getGitHubHeaders(token);
  let res = await fetch(`https://api.github.com/users/${username}`, {
    headers,
    next: { revalidate: 3600 },
  });
  if (!res.ok) {
    if (res.status === 401 && token) {
      throw new InvalidTokenError();
    }
    if (res.status === 401 && retryWithSystemToken && GITHUB_TOKEN) {
      console.warn(
        "OAuth token in cookie was unauthorized. Retrying with system GITHUB_TOKEN...",
      );
      headers = {
        Accept: "application/vnd.github.v3+json",
        Authorization: `Bearer ${GITHUB_TOKEN}`,
      };
      res = await fetch(`https://api.github.com/users/${username}`, {
        headers,
        next: { revalidate: 3600 },
      });
      if (res.ok) return res.json();
    }
    if (res.status === 404) {
      return null;
    }
    if (res.status === 403 || res.status === 429) {
      throw new GitHubRateLimitError();
    }
    throw new Error(
      `GitHub API returned status ${res.status}: ${res.statusText}`,
    );
  }
  return res.json();
}

/**
 * Looks a user up by numeric id. This is how a renamed account is found
 * again: /users/<old-login> 404s, /user/<id> answers with the new login.
 * null means GitHub has no such account any more (deleted or suspended).
 */
export async function getGitHubUserById(
  id: number,
  token?: string,
): Promise<GitHubUser | null> {
  const headers = await getGitHubHeaders(token);
  const res = await fetch(`https://api.github.com/user/${id}`, {
    headers,
    cache: "no-store",
  });
  if (res.ok) return res.json();
  if (res.status === 404) return null;
  if (res.status === 401 && token) throw new InvalidTokenError();
  if (res.status === 403 || res.status === 429) throw new GitHubRateLimitError();
  throw new Error(`GitHub API returned status ${res.status}: ${res.statusText}`);
}

/** Fetches missing repository metadata from GitHub and updates the repo cache */
/** Fields fetched per repo — everything repo-score.ts wants, in one query.
 * GraphQL costs 1 rate-limit point per ~repo regardless of how many fields we
 * ask for, where gathering the same signals over REST would take 4-5 calls. */
const REPO_SIGNALS_QUERY_FIELDS = `
  nameWithOwner
  stargazerCount
  forkCount
  watchers { totalCount }
  releases { totalCount }
  mentionableUsers { totalCount }
  languages { totalCount }
  repositoryTopics(first: 20) { nodes { topic { name } } }
  licenseInfo { spdxId }
  isArchived
  archivedAt
  isFork
  createdAt
  pushedAt
  owner { login __typename }
  mergedPRs: pullRequests(states: MERGED) { totalCount }
  closedIssues: issues(states: CLOSED) { totalCount }
  defaultBranchRef {
    target { ... on Commit { history(since: $since) { totalCount } } }
  }
`;

interface GraphQLRepoNode {
  stargazerCount: number;
  forkCount: number;
  watchers: { totalCount: number };
  releases: { totalCount: number };
  mentionableUsers: { totalCount: number };
  languages: { totalCount: number };
  repositoryTopics: { nodes: Array<{ topic: { name: string } }> };
  licenseInfo: { spdxId: string | null } | null;
  isArchived: boolean;
  archivedAt?: string | null;
  isFork: boolean;
  createdAt: string;
  pushedAt: string;
  owner: { login: string; __typename?: string };
  mergedPRs: { totalCount: number };
  closedIssues: { totalCount: number };
  defaultBranchRef: {
    target: { history: { totalCount: number } } | null;
  } | null;
}

function signalsFromNode(node: GraphQLRepoNode): RepoSignals {
  return {
    stars: node.stargazerCount ?? 0,
    forks: node.forkCount ?? 0,
    watchers: node.watchers?.totalCount ?? 0,
    releases: node.releases?.totalCount ?? 0,
    contributors: node.mentionableUsers?.totalCount ?? 0,
    commitsLastYear: node.defaultBranchRef?.target?.history?.totalCount ?? 0,
    mergedPRCount: node.mergedPRs?.totalCount ?? 0,
    closedIssueCount: node.closedIssues?.totalCount ?? 0,
    languageCount: node.languages?.totalCount ?? 0,
    topics: (node.repositoryTopics?.nodes ?? []).map((n) => n.topic.name),
    licenseSpdxId: node.licenseInfo?.spdxId ?? null,
    isFork: node.isFork ?? false,
    isArchived: node.isArchived ?? false,
    archivedAt: node.archivedAt ?? null,
    ownerLogin: node.owner?.login ?? "",
    ownerType: node.owner?.__typename === "Organization" ? "Organization" : node.owner?.__typename === "User" ? "User" : undefined,
    createdAt: node.createdAt,
    pushedAt: node.pushedAt,
  };
}

/** Entry for a repo that 404s / went private: complete (so it is not retried
 * every refresh) but permanently invalid. */
function deadRepoEntry(): import("./repo-cache").RepoCacheEntry {
  const emptySignals: RepoSignals = {
    stars: 0,
    forks: 0,
    watchers: 0,
    releases: 0,
    contributors: 0,
    commitsLastYear: 0,
    mergedPRCount: 0,
    closedIssueCount: 0,
    languageCount: 0,
    topics: [],
    licenseSpdxId: null,
    isFork: false,
    isArchived: true,
    ownerLogin: "",
    createdAt: new Date(0).toISOString(),
    pushedAt: new Date(0).toISOString(),
  };
  return {
    schemaVersion: REPO_SCHEMA_VERSION,
    stars: 0,
    forks: 0,
    valid: false,
    signals: emptySignals,
    // Stamped like any other write, so a repo that went private (or was
    // renamed) is reconsidered on the next re-check rather than being written
    // off for good.
    checkedAt: new Date().toISOString(),
  };
}

export async function validateNewRepos(
  prs: StudentPR[],
  repoCacheMap: import("./repo-cache").RepoCacheMap,
  token?: string,
): Promise<{ updated: boolean; map: import("./repo-cache").RepoCacheMap }> {
  let updated = false;
  await primeVouchedOrgs();
  await primePrValueWeighting();
  const gate = await buildGateContext();
  const priorFor = buildOrgPriors(repoCacheMap);

  // Collect repos needing a fetch: never seen, or written by an older schema.
  // The schema check is the #4 cache migration — without it, pre-overhaul
  // entries (only {stars, forks, valid}) would sit in the cache forever and
  // silently score through the legacy fallback.
  const uniqueRepos = new Set<string>();
  for (const pr of prs) {
    if (!pr.repository_url) continue;
    const repoFullName = pr.repository_url.replace(
      "https://api.github.com/repos/",
      "",
    );
    if (isEntryStale(repoCacheMap[repoFullName])) {
      uniqueRepos.add(repoFullName);
    }
  }

  if (uniqueRepos.size === 0) return { updated, map: repoCacheMap };

  const headers = await getGitHubHeaders(token);
  const hasAuth = Boolean((headers as Record<string, string>).Authorization);

  // GraphQL refuses unauthenticated requests entirely. Without a token, fall
  // back to the old REST lookup and write a legacy-shaped entry (no
  // schemaVersion), which the next authenticated refresh upgrades.
  if (!hasAuth) {
    for (const repoFullName of uniqueRepos) {
      // Anything already cached is left alone on this path. A REST lookup
      // returns only stars and forks, so re-writing an existing entry would
      // downgrade a full signal set to a legacy one — worse than the slightly
      // stale entry it replaces. Entries queued here because they aged out are
      // simply skipped until a run with a token can refresh them properly.
      if (repoCacheMap[repoFullName]) continue;
      try {
        const res = await fetch(
          `https://api.github.com/repos/${repoFullName}`,
          { headers },
        );
        if (res.ok) {
          const data = await res.json();
          // Deliberately unstamped: this writes a legacy-shaped entry with no
          // schemaVersion and no signals, which isEntryStale already treats as
          // stale on every pass. A checkedAt here would be dead weight.
          repoCacheMap[repoFullName] = {
            stars: data.stargazers_count || 0,
            forks: data.forks_count || 0,
            valid: (data.stargazers_count || 0) >= 5,
          };
          updated = true;
        } else if (res.status === 404 || res.status === 401) {
          repoCacheMap[repoFullName] = deadRepoEntry();
          updated = true;
        }
      } catch (err) {
        console.error(`Failed to check repo ${repoFullName}:`, err);
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    return { updated, map: repoCacheMap };
  }

  // Authenticated path: batches of 20 repos per GraphQL query via aliases.
  const repoList = [...uniqueRepos];
  // 10 per query, not more: history(since:) is expensive, and a chunk that
  // exceeds GitHub's GraphQL time budget fails as a whole.
  const CHUNK = 10;
  const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();

  let backoffRetries = 0;
  const MAX_BACKOFF_RETRIES = 3; // across the whole batch — then finish without
  for (let i = 0; i < repoList.length; i += CHUNK) {
    const chunk = repoList.slice(i, i + CHUNK);
    const aliases = chunk.map((full, idx) => {
      const [owner, ...rest] = full.split("/");
      const name = rest.join("/");
      return `r${idx}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ...RepoFields }`;
    });
    const query = `query RepoSignals($since: GitTimestamp!) {\n${aliases.join("\n")}\n}\nfragment RepoFields on Repository {${REPO_SIGNALS_QUERY_FIELDS}}`;

    try {
      const res = await fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables: { since } }),
      });

      if (res.status === 401) {
        console.warn(
          "GraphQL repo validation: token unauthorized. Stopping batch.",
        );
        break;
      }
      if (res.status === 403 || res.status === 429) {
        const remaining = res.headers.get("x-ratelimit-remaining");
        if (remaining === "0") {
          console.warn(
            "GraphQL rate limit exhausted validating repos. Stopping batch.",
          );
          break;
        }
        if (backoffRetries >= MAX_BACKOFF_RETRIES) {
          console.warn(
            "Secondary rate limit persisting during repo validation. Stopping batch; remaining repos retry next refresh.",
          );
          break;
        }
        backoffRetries++;
        console.warn(
          "Secondary rate limit during repo validation. Backing off and retrying chunk.",
        );
        await new Promise((r) => setTimeout(r, 3000));
        i -= CHUNK; // retry this chunk once backoff elapses
        continue;
      }
      if (!res.ok) {
        console.error(
          `GraphQL repo validation failed with ${res.status}; skipping chunk.`,
        );
        continue;
      }

      const body = await res.json();
      // Per-alias errors (NOT_FOUND for deleted/private repos) coexist with
      // partial data — a null alias with data present means that one repo is
      // gone, not that the query failed.
      const data: Record<string, GraphQLRepoNode | null> = body.data ?? {};
      if (!body.data && Array.isArray(body.errors)) {
        console.error(
          "GraphQL repo validation returned only errors; skipping chunk:",
          body.errors[0]?.message,
        );
        continue;
      }

      // Error type per alias: only NOT_FOUND / FORBIDDEN are permanent.
      // Anything else (RATE_LIMITED, timeouts) must NOT write a dead entry —
      // that entry would be schema-complete and never re-fetched, silently
      // excluding a live repo forever. Leaving it absent retries next refresh.
      const errorTypeByAlias = new Map<string, string>();
      if (Array.isArray(body.errors)) {
        for (const err of body.errors) {
          const alias = Array.isArray(err.path)
            ? String(err.path[0])
            : undefined;
          if (alias) errorTypeByAlias.set(alias, String(err.type ?? "UNKNOWN"));
        }
      }

      chunk.forEach((repoFullName, idx) => {
        const node = data[`r${idx}`];
        const previous = repoCacheMap[repoFullName];
        if (!node) {
          const errType = errorTypeByAlias.get(`r${idx}`);
          if (errType === "NOT_FOUND" || errType === "FORBIDDEN") {
            repoCacheMap[repoFullName] = {
              ...deadRepoEntry(),
              manualOverride: previous?.manualOverride,
            };
            updated = true;
          } else {
            console.warn(
              `Repo ${repoFullName} returned transient GraphQL error (${errType ?? "no error entry"}); will retry next refresh.`,
            );
          }
          return;
        }
        const signals = signalsFromNode(node);
        const decision = previous?.manualOverride
          ? { valid: previous.valid, reason: previous.reason, detail: previous.reasonDetail }
          : gateDecision(signals, priorFor(repoFullName), gate, repoFullName);
        repoCacheMap[repoFullName] = {
          schemaVersion: REPO_SCHEMA_VERSION,
          stars: signals.stars,
          forks: signals.forks,
          // A manual override pins the admin's validity decision across
          // refreshes; the signals still update underneath it.
          valid: decision.valid,
          ...(decision.reason ? { reason: decision.reason } : {}),
          ...(decision.detail ? { reasonDetail: decision.detail } : {}),
          manualOverride: previous?.manualOverride,
          signals,
          checkedAt: new Date().toISOString(),
        };
        updated = true;
      });
    } catch (err) {
      console.error("GraphQL repo validation chunk failed:", err);
    }

    // Pacing between chunks so a long backlog doesn't trip abuse detection.
    if (i + CHUNK < repoList.length)
      await new Promise((r) => setTimeout(r, 500));
  }

  return { updated, map: repoCacheMap };
}

export interface StudentIssue {
  id: number;
  number: number;
  title: string;
  state: "open" | "closed";
  html_url: string;
  repository_url: string;
  created_at: string;
  closed_at: string | null;
  comments: number;
  labels: Array<{ id: number; name: string; color: string }>;
  user: { login: string; avatar_url: string; html_url: string };
}

// PRs authored by username in repos NOT owned by username (excludes own repos & forks)
function searchPRs(
  username: string,
  extra = "",
  page = 1,
  perPage = 100,
  token?: string,
) {
  return githubSearch<StudentPR>(
    `is:pr author:${username} -user:${username}${extra ? " " + extra : ""}`,
    page,
    perPage,
    true,
    token,
  );
}

export async function getStudentIssues(
  username: string,
  token?: string,
): Promise<StudentIssue[] | null> {
  const all: StudentIssue[] = [];
  let page = 1;
  const maxPages = token || GITHUB_TOKEN ? 10 : 3;
  while (page <= maxPages) {
    const data = await githubSearch<StudentIssue>(
      `is:issue author:${username} -user:${username}`,
      page,
      100,
      true,
      token,
    );
    if (!data) return null;
    all.push(...data.items);
    if (all.length >= data.total_count || data.items.length < 100) break;
    page++;
  }
  return all;
}

export async function getStudentReviews(
  username: string,
): Promise<StudentPR[]> {
  const all: StudentPR[] = [];
  let page = 1;
  const maxPages = GITHUB_TOKEN ? 10 : 3;
  while (page <= maxPages) {
    const data = await githubSearch<StudentPR>(
      `is:pr reviewed-by:${username} -user:${username} -author:${username}`,
      page,
    );
    if (!data) break;
    all.push(...data.items);
    if (all.length >= data.total_count || data.items.length < 100) break;
    page++;
  }
  return all;
}

/** GitHub Search answers at most this many results for one query, however
 *  many pages are asked for. */
const SEARCH_RESULT_CAP = 1000;
/** How many capped queries to chain for one student (5,000 PRs). */
const MAX_SEARCH_WINDOWS = 5;

export async function getStudentPRs(
  username: string,
  token?: string,
): Promise<StudentPR[] | null> {
  const byId = new Map<number, StudentPR>();
  const maxPages = token || GITHUB_TOKEN ? 10 : 3;

  // Results come newest first, and a query stops at SEARCH_RESULT_CAP. Two
  // students have more PRs than that; the older ones (17 and 20 merges in
  // counted repos, found by a full crawl on 2026-11-20) never reached the
  // cache. When a window fills up, ask again for PRs created on or before
  // the oldest one seen; the boundary PR comes back twice and is deduped.
  let extra = "";
  for (let window = 0; window < MAX_SEARCH_WINDOWS; window++) {
    let page = 1;
    let fetched = 0;
    let totalCount = 0;
    let oldest: string | undefined;
    while (page <= maxPages) {
      const data = await searchPRs(username, extra, page, 100, token);
      if (!data) return null;
      totalCount = data.total_count;
      fetched += data.items.length;
      for (const pr of data.items) {
        byId.set(pr.id, pr);
        if (!oldest || pr.created_at < oldest) oldest = pr.created_at;
      }
      if (fetched >= totalCount || data.items.length < 100) break;
      page++;
    }
    if (fetched >= totalCount || fetched < SEARCH_RESULT_CAP || !oldest) break;
    extra = `created:<=${oldest}`;
  }
  const allPRs = [...byId.values()];

  // Admin-approved own-repo PRs (see lib/kv-own-repo-exceptions.ts) — merged
  // in here so every caller (leaderboard refresh, /check-work, achiever
  // profiles, manual refresh) gets them consistently, without each needing
  // to remember to ask for them separately.
  const exceptionRepos = await getExceptionRepoSetForUser(username);
  if (exceptionRepos.size > 0) {
    const ownRepoPRs = await getOwnRepoExceptionPRs(
      username,
      exceptionRepos,
      token,
    );
    allPRs.push(...ownRepoPRs);
  }

  // Closed PRs whose commits were cherry-picked or pushed onto the default
  // branch count as merged (lib/cherry-pick.ts). Done here so every caller
  // agrees, like the own-repo exceptions above. Never fatal: a failed
  // lookup just leaves the PR as GitHub reported it. CHERRY_PICK_DISABLED=1
  // skips the lookup altogether (see isCherryPickEnabled).
  if (!isCherryPickEnabled()) {
    if (!warnedCherryPickOff) {
      warnedCherryPickOff = true;
      console.log("[cherry-pick] disabled by CHERRY_PICK_DISABLED=1; closed PRs are left as GitHub reports them");
    }
    return allPRs;
  }
  try {
    const io = await cherryPickIOFor(username, await getGitHubHeaders(token));
    const n = await applyCherryPicks(allPRs, username, io);
    if (n > 0) console.log(`[cherry-pick] ${username}: ${n} closed PR${n === 1 ? '' : 's'} found on the default branch`);
  } catch (err) {
    console.warn(`[cherry-pick] ${username}: check skipped:`, err instanceof Error ? err.message : err);
  }

  return allPRs;
}

/**
 * PRs a student opened against their own repos, restricted to the specific
 * repos an admin has explicitly approved (see lib/kv-own-repo-exceptions.ts).
 * Only called when the student has at least one approved repo — zero extra
 * API cost for the vast majority of students who have none. Deliberately not
 * gated on star/fork counts: those are gameable by the repo's own owner in a
 * small, socially-connected student community, so admin review is the only
 * check used here.
 */
async function getOwnRepoExceptionPRs(
  username: string,
  allowedRepos: Set<string>,
  token?: string,
): Promise<StudentPR[]> {
  const allPRs: StudentPR[] = [];
  let page = 1;
  const maxPages = token || GITHUB_TOKEN ? 10 : 3;

  while (page <= maxPages) {
    const data = await githubSearch<StudentPR>(
      `is:pr author:${username} user:${username}`,
      page,
      100,
      true,
      token,
    );
    if (!data) break;
    allPRs.push(...data.items);
    if (allPRs.length >= data.total_count || data.items.length < 100) break;
    page++;
  }

  return allPRs.filter(
    (pr) =>
      pr.repository_url &&
      allowedRepos.has(repoFromUrl(pr.repository_url).toLowerCase()),
  );
}

/** Resolves a repo full name to its scoring multiplier for one student.
 * Shared by the cached and live scoring paths so they cannot drift.
 *
 * Three cases, in order:
 *  - current-schema entry: the full #4 multiplier. Self-owned repos (owner
 *    prefix matches the student) are crushed by g_self unless an admin has
 *    whitelisted that repo via the own-repo exceptions list.
 *  - legacy entry (pre-#4 cache): stars-only fallback until the next refresh
 *    upgrades it.
 *  - no entry at all: neutral 1.0.
 */
export function makeRepoMultiplierResolver(
  cacheMap: import("./repo-cache").RepoCacheMap,
  studentLogin: string,
  ownRepoExceptions: Set<string>,
  nowMs: number,
): (repoFullName: string) => number {
  const login = studentLogin.toLowerCase();
  const priorFor = buildOrgPriors(cacheMap, nowMs);
  return (repoFullName: string) => {
    const entry = cacheMap[repoFullName];
    if (!entry) return NEUTRAL_MULTIPLIER;
    if (entry.signals && entry.schemaVersion === REPO_SCHEMA_VERSION) {
      const selfOwned =
        repoFullName.split("/")[0]?.toLowerCase() === login &&
        !ownRepoExceptions.has(repoFullName.toLowerCase());
      return repoMultiplier(entry.signals, nowMs, { selfOwned, prior: priorFor(repoFullName) });
    }
    return legacyMultiplier(entry.stars);
  };
}

export function getSummaryFromCache(
  cached: ProfileCacheEntry,
  dateQuery: string,
  flaggedPRIds: Set<string>,
  repoCacheMap: import("./repo-cache").RepoCacheMap = {},
  ownRepoExceptions: Set<string> = new Set(),
): StudentSummary {
  let prs = cached.prs || [];
  let issues = cached.issues || [];

  // Strip out junk entirely — manually flagged PRs, or PRs merged into repos that
  // failed star validation — so it never counts toward anything displayed,
  // not just the ranking score. Admin-approved own-repo exceptions
  // (lib/kv-own-repo-exceptions.ts) bypass the star-validation exclusion
  // specifically — an admin already vetted that repo individually, so a low
  // star count shouldn't silently undo the approval.
  prs = prs.filter((pr) => {
    if (!pr.repository_url) return true;
    const repo = pr.repository_url.replace("https://api.github.com/repos/", "");
    const key = `${repo}#${pr.number}`;
    if (flaggedPRIds.has(key)) return false;
    if (ownRepoExceptions.has(repo.toLowerCase())) return true;
    const repoEntry = repoCacheMap[repo];
    if (prExcludedBy(repoEntry, pr.pull_request?.merged_at)) return false;
    return true;
  });

  if (dateQuery) {
    // A date (`2026-11-29`, from midnight UTC) or a full time (`...T14:00:00+00:00`).
    const gtMatch = dateQuery.match(/created:>(\S+)/);
    const rangeMatch = dateQuery.match(/created:([0-9-]{10})\.\.([0-9-]{10})/);

    if (gtMatch) {
      const minDate = new Date(gtMatch[1]);
      prs = prs.filter((pr) => new Date(pr.created_at) > minDate);
      issues = issues.filter((is) => new Date(is.created_at) > minDate);
    } else if (rangeMatch) {
      const minDate = new Date(rangeMatch[1]);
      const maxDate = new Date(rangeMatch[2]);
      minDate.setHours(0, 0, 0, 0);
      maxDate.setHours(23, 59, 59, 999);
      prs = prs.filter((pr) => {
        const d = new Date(pr.created_at);
        return d >= minDate && d <= maxDate;
      });
      issues = issues.filter((is) => {
        const d = new Date(is.created_at);
        return d >= minDate && d <= maxDate;
      });
    }
  }

  const totalPRs = prs.length;
  const mergedPRList = prs.filter((pr) => pr.pull_request?.merged_at);
  const mergedPRs = mergedPRList.length;

  // Derive organizations only from *merged* PRs — the filter requirement is
  // "contributed to this org's repo via a merged PR", not merely opened a PR.
  const organizations = [
    ...new Set(
      mergedPRList
        .map((pr) => {
          if (!pr.repository_url) return null;
          const repo = repoFromUrl(pr.repository_url);
          return repo.split("/")[0];
        })
        .filter((org): org is string => Boolean(org)),
    ),
  ];
  const openPRs = prs.filter((pr) => pr.state === "open").length;
  const closedPRs = prs.filter(
    (pr) => pr.state === "closed" && !pr.pull_request?.merged_at,
  ).length;

  // #4 scoring: each merged PR earns 10·M^0.75 where M is the repo's quality
  // multiplier, repeat PRs into the same repo decay by 1/(1+0.3(k−1)), and no
  // single repo may carry more than 40% of the total. Junk is already
  // stripped out of `prs` above; see lib/repo-score.ts for the whole model.
  const repoMultiplierFor = makeRepoMultiplierResolver(
    repoCacheMap,
    cached.profile.login,
    ownRepoExceptions,
    Date.now(),
  );
  const totalWeightedScore = aggregateMergedPRScore(
    mergedPRList,
    (pr) =>
      pr.repository_url
        ? pr.repository_url.replace("https://api.github.com/repos/", "")
        : null,
    repoMultiplierFor,
    (repo, count) =>
      repo && isConcentrated(count, repoCacheMap[repo]?.signals) ? CONCENTRATED_DECAY : PER_REPO_DECAY,
    valueOfPR,
  );

  // Secondary "project impact" signal — see StudentSummary.avgScore doc.
  // Deliberately the plain mean of each merged PR's own repo multiplier, NOT
  // totalWeightedScore / mergedPRs: that sum is already decayed and capped
  // for anti-farming purposes, and dividing it back down would let decay
  // (a volume control on the *ranking*) leak into what's supposed to be a
  // pure *quality* signal — crushing a genuine, sustained contributor's
  // impact number for the same reason their score growth slows down, which
  // is exactly the wrong answer for "how good are the projects they pick".
  const avgScore =
    mergedPRs >= MIN_PRS_FOR_AVG_SCORE
      ? mergedPRList.reduce((sum, pr) => {
          const repo = pr.repository_url
            ? pr.repository_url.replace("https://api.github.com/repos/", "")
            : null;
          return sum + (repo ? repoMultiplierFor(repo) : NEUTRAL_MULTIPLIER);
        }, 0) / mergedPRs
      : undefined;

  return {
    profile: cached.profile,
    totalPRs,
    mergedPRs,
    openPRs,
    closedPRs,
    scoreMergedPRs: totalWeightedScore,
    avgScore,
    issuesCount: issues.length,
    organizations,
    cachedAt: cached.cachedAt,
  };
}

export async function getAllStudentSummaries(
  dateQuery = "",
  flaggedPRIds: Set<string> = new Set(),
  forceLive = false,
): Promise<StudentSummary[]> {
  const students = await getStudentsKV();
  if (students.length === 0) return [];

  const repoCache = await getRepoCache();
  const summaries: StudentSummary[] = [];
  // Fetched once regardless of roster size — the exceptions list itself is
  // expected to stay small (a handful of admin-approved repos), so this is a
  // single cheap KV read shared across every student's summary computation
  // below, rather than one read per student.
  const ownRepoExceptionMap = buildOwnRepoExceptionMap(
    await getOwnRepoExceptions(),
  );

  // ── Phase 1: Resolve from individual profile caches (zero API calls) ──
  if (!forceLive) {
    // Firing one KV read per student all at once (1800+ simultaneous requests at
    // current roster size) causes a meaningful fraction to fail under that
    // connection burst — and a failed read here was previously indistinguishable
    // from "never cached", silently turning real, correctly-cached students into
    // zero-PR placeholders. Reading in small concurrent batches, with one retry
    // per failed read, keeps this reliable instead of load-dependent.
    const READ_BATCH_SIZE = 50;
    const cachedResults: Array<{
      student: Student;
      cached: ProfileCacheEntry | null;
    }> = [];

    for (let i = 0; i < students.length; i += READ_BATCH_SIZE) {
      const batch = students.slice(i, i + READ_BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (student) => {
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              const cached = await readProfileCache(student.github);
              return { student, cached };
            } catch (err) {
              if (attempt === 1) {
                console.error(
                  `Failed to read profile cache for ${student.github} after retry:`,
                  err,
                );
              }
            }
          }
          return { student, cached: null };
        }),
      );
      cachedResults.push(...batchResults);
    }

    for (const { student, cached } of cachedResults) {
      if (cached) {
        const ownRepoExceptions =
          ownRepoExceptionMap.get(student.github.toLowerCase()) ??
          EMPTY_REPO_SET;
        const summary = getSummaryFromCache(
          cached,
          dateQuery,
          flaggedPRIds,
          repoCache,
          ownRepoExceptions,
        );
        summary.year = student.year;
        summary.campus = student.campus;
        summaries.push(summary);
      } else {
        const placeholder: StudentSummary = {
          organizations: [],
          profile: {
            login: student.github,
            name: student.github,
            avatar_url: `https://avatars.githubusercontent.com/${student.github}?s=100`,
            html_url: `https://github.com/${student.github}`,
            bio: null,
            public_repos: 0,
            followers: 0,
            following: 0,
            company: null,
            location: null,
            blog: null,
            twitter_username: null,
            created_at: new Date().toISOString(),
          },
          totalPRs: 0,
          mergedPRs: 0,
          openPRs: 0,
          closedPRs: 0,
          scoreMergedPRs: 0,
          issuesCount: 0,
          year: student.year,
          campus: student.campus,
        };
        summaries.push(placeholder);
      }
    }

    return summaries.sort((a, b) => b.scoreMergedPRs - a.scoreMergedPRs);
  }

  // ── Phase 2: Fetch remaining (or all) students individually ────────
  // GitHub's Search API rejects multi-author OR queries outright (422
  // Validation Failed) even for the simplest two-term case — verified
  // empirically against well-known accounts, contradicting the documented
  // "up to 5 operators" limit. Batching multiple authors into one query via
  // OR is not usable, so each student gets its own single-author search.
  const studentsToFetch = students;
  const successfulFetches = new Map<string, boolean>();
  const studentPRMap = new Map<string, StudentPR[]>();
  const studentIssueMap = new Map<string, StudentIssue[]>();

  for (let i = 0; i < studentsToFetch.length; i++) {
    const username = studentsToFetch[i].github;
    const lowerName = username.toLowerCase();
    const prQuery = `is:pr author:${username} -user:${username}${dateQuery ? " " + dateQuery : ""}`;
    const issueQuery = `is:issue author:${username} -user:${username}${dateQuery ? " " + dateQuery : ""}`;

    const fetchOnce = () =>
      Promise.allSettled([
        githubSearchAll<StudentPR>(prQuery),
        githubSearchAll<StudentIssue>(issueQuery),
      ]);

    let results = await fetchOnce();
    let prFulfilled =
      results[0].status === "fulfilled" && results[0].value !== null;
    let issueFulfilled =
      results[1].status === "fulfilled" && results[1].value !== null;
    const wasRateLimited =
      (results[0].status === "rejected" &&
        results[0].reason instanceof GitHubRateLimitError) ||
      (results[1].status === "rejected" &&
        results[1].reason instanceof GitHubRateLimitError);

    if ((!prFulfilled || !issueFulfilled) && wasRateLimited) {
      console.log(
        `Rate limit fetching ${username}, waiting 65s and retrying...`,
      );
      await new Promise((r) => setTimeout(r, 65_000));
      results = await fetchOnce();
      prFulfilled =
        results[0].status === "fulfilled" && results[0].value !== null;
      issueFulfilled =
        results[1].status === "fulfilled" && results[1].value !== null;
    }

    const success = prFulfilled && issueFulfilled;
    successfulFetches.set(lowerName, success);
    if (success) {
      studentPRMap.set(
        lowerName,
        (results[0] as PromiseFulfilledResult<{ items: StudentPR[] }>).value
          .items,
      );
      studentIssueMap.set(
        lowerName,
        (results[1] as PromiseFulfilledResult<{ items: StudentIssue[] }>).value
          .items,
      );
    } else {
      if (results[0].status === "rejected")
        console.error(`PR fetch failed for ${username}:`, results[0].reason);
      if (results[1].status === "rejected")
        console.error(`Issue fetch failed for ${username}:`, results[1].reason);
    }

    if (i < studentsToFetch.length - 1) {
      await new Promise((r) => setTimeout(r, GITHUB_TOKEN ? 1500 : 6500));
    }
  }

  // ── Build summaries for fetched students ───────────────────────────
  for (const student of studentsToFetch) {
    const lowerName = student.github.toLowerCase();
    const isSuccess = successfulFetches.get(lowerName) ?? false;
    const cached = await readProfileCache(student.github);

    if (!isSuccess && cached) {
      // Fallback to stale cache if this student's fetch failed
      const ownRepoExceptions =
        ownRepoExceptionMap.get(lowerName) ?? EMPTY_REPO_SET;
      const summary = getSummaryFromCache(
        cached,
        dateQuery,
        flaggedPRIds,
        repoCache,
        ownRepoExceptions,
      );
      summary.year = student.year;
      summary.campus = student.campus;
      summaries.push(summary);
      continue;
    }

    const prs = studentPRMap.get(lowerName) || [];
    const issues = studentIssueMap.get(lowerName) || [];

    // Resolve profile (cache → live → placeholder)
    let profile: GitHubUser | null = null;
    if (cached) {
      profile = cached.profile;
    } else {
      try {
        profile = await getStudentProfile(student.github);
      } catch (err) {
        console.error(`Failed to load profile for ${student.github}:`, err);
      }
    }

    if (!profile) {
      profile = {
        login: student.github,
        avatar_url: `https://github.com/${student.github}.png`,
        html_url: `https://github.com/${student.github}`,
        name: student.github,
        bio: null,
        public_repos: 0,
        followers: 0,
        following: 0,
        company: null,
        location: null,
        blog: null,
        twitter_username: null,
        created_at: new Date().toISOString(),
      };
    }

    // Persist to profile cache when fetching ALL-TIME data (no date filter) AND batch fetch succeeded
    // so future custom date queries can compute locally from cache
    if (!dateQuery && isSuccess) {
      writeProfileCache(student.github, profile, prs, issues).catch((err) =>
        console.error(
          `Failed to write profile cache for ${student.github}:`,
          err,
        ),
      );
    }

    // Strip out junk (manually flagged, or repos that failed star validation)
    // before computing any displayed stat — the cache write above keeps the
    // full raw history, but nothing junk should count toward what's shown.
    const validPRs = prs.filter((pr) => {
      if (!pr.repository_url) return true;
      const repo = pr.repository_url.replace(
        "https://api.github.com/repos/",
        "",
      );
      const key = `${repo}#${pr.number}`;
      if (flaggedPRIds.has(key)) return false;
      const repoEntry = repoCache[repo];
      if (prExcludedBy(repoEntry, pr.pull_request?.merged_at)) return false;
      return true;
    });

    const totalPRs = validPRs.length;
    const mergedPRList = validPRs.filter((pr) => pr.pull_request?.merged_at);
    const mergedPRs = mergedPRList.length;
    const openPRs = validPRs.filter((pr) => pr.state === "open").length;
    const closedPRs = validPRs.filter(
      (pr) => pr.state === "closed" && !pr.pull_request?.merged_at,
    ).length;

    // Derive organizations only from *merged* PRs — the filter requirement is
    // "contributed to this org's repo via a merged PR", not merely opened a PR.
    const organizations = [
      ...new Set(
        mergedPRList
          .map((pr) => {
            if (!pr.repository_url) return null;
            const repo = repoFromUrl(pr.repository_url);
            return repo.split("/")[0];
          })
          .filter((org): org is string => Boolean(org)),
      ),
    ];

    // Same #4 scoring as getSummaryFromCache, through the same resolver.
    const liveOwnRepoExceptions =
      ownRepoExceptionMap.get(lowerName) ?? EMPTY_REPO_SET;
    const liveRepoMultiplierFor = makeRepoMultiplierResolver(
      repoCache,
      student.github,
      liveOwnRepoExceptions,
      Date.now(),
    );
    const liveWeightedScore = aggregateMergedPRScore(
      mergedPRList,
      (pr) =>
        pr.repository_url
          ? pr.repository_url.replace("https://api.github.com/repos/", "")
          : null,
      liveRepoMultiplierFor,
      (repo, count) =>
        repo && isConcentrated(count, repoCache[repo]?.signals) ? CONCENTRATED_DECAY : PER_REPO_DECAY,
      valueOfPR,
    );
    // Plain mean of each merged PR's own repo multiplier — see the doc
    // comment on the equivalent computation in getSummaryFromCache for why
    // this is deliberately not liveWeightedScore / mergedPRs.
    const liveAvgScore =
      mergedPRs >= MIN_PRS_FOR_AVG_SCORE
        ? mergedPRList.reduce((sum, pr) => {
            const repo = pr.repository_url
              ? pr.repository_url.replace("https://api.github.com/repos/", "")
              : null;
            return (
              sum + (repo ? liveRepoMultiplierFor(repo) : NEUTRAL_MULTIPLIER)
            );
          }, 0) / mergedPRs
        : undefined;

    summaries.push({
      profile,
      totalPRs,
      mergedPRs,
      openPRs,
      closedPRs,
      scoreMergedPRs: liveWeightedScore,
      avgScore: liveAvgScore,
      issuesCount: issues.length,
      organizations,
      year: student.year,
      campus: student.campus,
    });
  }

  // Rank by repo-quality-weighted merged PRs, not a plain count
  return summaries.sort((a, b) => b.scoreMergedPRs - a.scoreMergedPRs);
}

export function repoFromUrl(repoUrl: string): string {
  return repoUrl.replace("https://api.github.com/repos/", "");
}

export function buildDateQuery(
  period: string,
  from?: string,
  to?: string,
): string {
  const toISO = (d: Date) => d.toISOString().split("T")[0];
  const ago = (days: number) => toISO(new Date(Date.now() - days * 86_400_000));
  switch (period) {
    case "1day":
      // A rolling 24 hours, to the second: GitHub's `created:` qualifier takes
      // a time with a UTC offset, and the cache filters below parse the same
      // value, so "24 hours" means the last 24 hours and not "since midnight
      // UTC yesterday".
      return `created:>${new Date(Date.now() - 86_400_000).toISOString().replace(/\.\d{3}Z$/, "+00:00")}`;
    case "week":
      return `created:>${ago(7)}`;
    case "month":
      return `created:>${ago(30)}`;
    case "2months":
      return `created:>${ago(60)}`;
    case "3months":
      return `created:>${ago(90)}`;
    case "6months":
      return `created:>${ago(180)}`;
    case "year":
      return `created:>${ago(365)}`;
    case "custom":
      if (from && to) return `created:${from}..${to}`;
      if (from) return `created:>${from}`;
      return "";
    default:
      return "";
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export async function refreshStudentCache(
  username: string,
  token?: string,
): Promise<GitHubUser> {
  console.log(`Refreshing cache for user: ${username}`);
  const profile = await getStudentProfile(username, true, token);

  if (!profile) {
    // A rename or a deleted account; updateStaleProfiles resolves which.
    throw new NotFoundError(`Profile not found for user: ${username}`);
  }

  const prs = await getStudentPRs(username, token);
  const issues = await getStudentIssues(username, token);

  if (prs === null || issues === null) {
    throw new Error(`Failed to fetch contributions for user: ${username}`);
  }

  // Validate any new repos found in PRs. Note: admin-approved own-repo
  // exception PRs (merged into `prs` inside getStudentPRs) will also pass
  // through here — that's fine, since a repo the student owns and an admin
  // has already vetted individually doesn't need the automated star-count
  // check to also pass; validateNewRepos only ever excludes on a failed
  // check, it never un-approves an admin exception.
  const currentRepoCache = await getRepoCache();
  const { updated, map } = await validateNewRepos(prs, currentRepoCache, token);
  if (updated) {
    await saveRepoCache(map);
  }

  // Contribution values survive from the previous cache (a merged PR does
  // not change); only the still-unmeasured merged PRs are measured now, a
  // bounded batch per refresh so the first pass over the roster stays cheap.
  carryForwardContributions(prs, await readProfileCache(username).catch(() => null));
  await measurePRContributions(prs, map, token);

  await writeProfileCache(username, profile, prs, issues);
  return profile;
}

/** Merged PRs per refresh whose files are fetched; the rest wait for the next
 *  pass. Each costs one REST call for its diff on top of the shared GraphQL
 *  batch, so this is sized to the core rate limit, not to GraphQL. */
const PR_VALUE_BATCH_PER_REFRESH = 40;
const PR_VALUE_CHUNK = 20;

/** The per-file patches of one PR, keyed by path, from REST
 *  pulls/{n}/files (GraphQL does not expose patches). Files GitHub will not
 *  diff (very large or binary) come back without one and fall back to their
 *  line counts. null means the call failed and the PR should wait. */
async function fetchPRPatches(
  repoFullName: string,
  number: number,
  headers: Record<string, string>,
): Promise<Map<string, string> | null | "rate-limited"> {
  const out = new Map<string, string>();
  for (let page = 1; page <= 3; page++) {
    let res: Response;
    try {
      res = await fetch(`https://api.github.com/repos/${repoFullName}/pulls/${number}/files?per_page=100&page=${page}`, { headers, cache: "no-store" });
    } catch {
      return null;
    }
    if (res.status === 403 || res.status === 429) return "rate-limited";
    if (!res.ok) return null;
    const files = (await res.json()) as Array<{ filename: string; patch?: string }>;
    for (const f of files) if (typeof f.patch === "string") out.set(f.filename, f.patch);
    if (files.length < 100) break;
  }
  return out;
}

/**
 * Measures merged PRs that have no contribution value yet (lib/pr-value.ts)
 * from GraphQL: additions, deletions, the changed files and the review
 * count, 25 PRs per query. Only PRs into repositories the gate counts are
 * measured; a PR the gate excludes would never be scored. Failures leave
 * the PR unmeasured (neutral) for a later refresh. Needs a token.
 */
export async function measurePRContributions(
  prs: StudentPR[],
  repoCacheMap: import("./repo-cache").RepoCacheMap,
  token?: string,
  opts: { max?: number } = {},
): Promise<number> {
  const headers = (await getGitHubHeaders(token)) as Record<string, string>;
  if (!headers.Authorization) {
    console.warn("[pr-value] no GitHub token; merged PRs stay unmeasured");
    return 0;
  }
  const todo = prs
    .filter((pr) => pr.pull_request?.merged_at && !pr.contribution && pr.repository_url)
    .filter((pr) => repoCacheMap[repoFromUrl(pr.repository_url)]?.valid !== false)
    .slice(0, opts.max ?? PR_VALUE_BATCH_PER_REFRESH);
  let measured = 0;
  for (let i = 0; i < todo.length; i += PR_VALUE_CHUNK) {
    const chunk = todo.slice(i, i + PR_VALUE_CHUNK);
    const aliases = chunk.map((pr, idx) => {
      const [owner, ...rest] = repoFromUrl(pr.repository_url).split("/");
      return `p${idx}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(rest.join("/"))}) { pullRequest(number: ${pr.number}) { additions deletions changedFiles reviews { totalCount } files(first: 100) { nodes { path additions deletions changeType } } } }`;
    });
    let body: { data?: Record<string, { pullRequest: { additions: number; deletions: number; changedFiles: number; reviews: { totalCount: number }; files: { nodes: Array<{ path: string; additions: number; deletions: number; changeType: string }> } } | null } | null>; errors?: Array<{ message: string }> };
    try {
      const res = await fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ query: `query PRValues {\n${aliases.join("\n")}\n}` }),
        cache: "no-store",
      });
      if (res.status === 401) return measured;
      if (res.status === 403 || res.status === 429) {
        console.warn("[pr-value] rate limited while measuring PRs; the rest wait for the next refresh");
        return measured;
      }
      if (!res.ok) {
        console.warn(`[pr-value] GraphQL answered ${res.status}; chunk skipped`);
        continue;
      }
      body = await res.json();
      if (body.errors?.length && !body.data) {
        console.warn("[pr-value] GraphQL errors:", body.errors.slice(0, 2).map((e) => e.message).join(" | "));
        continue;
      }
    } catch (err) {
      console.warn("[pr-value] GraphQL call failed:", err instanceof Error ? err.message : err);
      continue;
    }
    for (const [idx, pr] of chunk.entries()) {
      const node = body.data?.[`p${idx}`]?.pullRequest;
      if (!node) continue;
      // The diff of each file, so comments, blank lines and reformatting are
      // not counted as change. A failed call leaves the PR for a later pass
      // rather than measuring it on counts alone.
      const patches = await fetchPRPatches(repoFromUrl(pr.repository_url), pr.number, headers);
      if (patches === "rate-limited") {
        console.warn("[pr-value] core rate limited while reading diffs; the rest wait for the next refresh");
        return measured;
      }
      if (patches === null) continue;
      const v = prValue({
        additions: node.additions,
        deletions: node.deletions,
        changedFiles: node.changedFiles,
        files: (node.files?.nodes ?? []).map((f) => ({ ...f, patch: patches.get(f.path) })),
        labels: (pr.labels ?? []).map((l) => l.name),
        title: pr.title,
        reviews: node.reviews?.totalCount ?? 0,
      });
      pr.contribution = { ...v, at: new Date().toISOString(), v: PR_VALUE_VERSION };
      measured++;
    }
  }
  if (todo.length) console.log(`[pr-value] measured ${measured} of ${todo.length} merged PRs`);
  return measured;
}

// Each student refresh costs 2 search-API calls (PRs + issues). Staying at
// 25/min (vs GitHub's real 30/min limit) per token leaves headroom for
// concurrent traffic — real visitors, manual refreshes, check-work previews —
// sharing the same tokens.
const SEARCH_CALLS_PER_STUDENT = 2;
const SAFE_SEARCH_PER_MIN = 25;
const PACING_MS_PER_STUDENT = Math.ceil(
  60_000 / (SAFE_SEARCH_PER_MIN / SEARCH_CALLS_PER_STUDENT),
);

// How many candidates to select per token — deliberately generous. The real
// safety mechanism is TICK_DEADLINE_MS below, not this number: actual
// per-student cost varies a lot (validateNewRepos can add anywhere from 0 to
// many extra core-API calls depending on how many repos a student's PRs
// touch that haven't been seen before), so picking a batch size by estimating
// time-per-student is fragile — this was tried and hit
// FUNCTION_INVOCATION_TIMEOUT in practice. Selecting more candidates than we
// can necessarily finish is fine: whatever isn't reached before the deadline
// simply stays stale and gets picked up next tick.
const PER_TOKEN_CANDIDATE_POOL = 50;
// Defensive ceiling in case the token pool ever grows very large — a single
// tick shouldn't try to select an unbounded number of candidates.
const MAX_TOTAL_BATCH = 400;
// Hard wall-clock cutoff for actually processing students, independent of how
// many were selected — kept well under the route's maxDuration (180s) so a
// slow student (or several) can never push the whole tick into a platform
// timeout. Each token's group checks this before starting its next student.
// Overridable via env var: Vercel's own infra has no shorter proxy timeout,
// so it just uses the 150s default, but a Cloudflare-Tunnel-fronted
// deployment (e.g. the NST SDC K8s cluster) sees Cloudflare kill the HTTP
// connection around ~100s — confirmed via a real 524 timeout even though the
// refresh had actually completed successfully server-side just after. That
// deployment sets TICK_DEADLINE_MS=80000 (or similar) so the response always
// returns before the tunnel's own timeout fires.
const TICK_DEADLINE_MS = Number(process.env.TICK_DEADLINE_MS) || 150_000;

export const FAIL_STATE_KEY = "refresh_fail_state";

/**
 * Which students a tick may refresh, and in what lane. Never cached and
 * never attempted is first priority. Anything attempted — a recorded
 * failure, or a login GitHub could not find (`unresolvedSince`) — waits
 * `staleMs` since that attempt and then rotates in with the stale profiles,
 * oldest first. Before this, a deleted account came back as "never cached"
 * on every tick and was retried first, eight times in three hours, while
 * students with real work waited.
 */
export function classifyRefreshCandidates(input: {
  students: ReadonlyArray<{ github: string; unresolvedSince?: string }>;
  /** login (lower) -> cachedAt ISO of the last successful cache. */
  cacheMap: ReadonlyMap<string, string>;
  /** login (lower) -> ISO of the last failed attempt. */
  failState: Readonly<Record<string, string>>;
  excluded: ReadonlySet<string>;
  now: number;
  staleMs: number;
}): { neverCached: string[]; staleCached: Array<{ username: string; cachedAtTime: number }> } {
  const neverCached: string[] = [];
  const staleCached: Array<{ username: string; cachedAtTime: number }> = [];
  for (const student of input.students) {
    const lower = student.github.toLowerCase();
    if (input.excluded.has(lower)) continue;
    const cachedAtStr = input.cacheMap.get(lower);
    if (cachedAtStr) {
      const cachedAtTime = new Date(cachedAtStr).getTime();
      if (input.now - cachedAtTime >= input.staleMs) staleCached.push({ username: student.github, cachedAtTime });
      continue;
    }
    const lastAttemptStr = input.failState[lower] ?? student.unresolvedSince;
    if (lastAttemptStr) {
      const lastAttemptTime = new Date(lastAttemptStr).getTime();
      if (Number.isFinite(lastAttemptTime) && input.now - lastAttemptTime >= input.staleMs) {
        staleCached.push({ username: student.github, cachedAtTime: lastAttemptTime });
      }
      // else: tried recently; its turn comes next cycle
    } else {
      neverCached.push(student.github);
    }
  }
  return { neverCached, staleCached };
}
// Tracks, per username, the last time a fetch was *attempted* for a student
// who has never once had a successful fetch (no real cachedAt yet). Without
// this, a student whose fetch keeps failing (private/restricted profile,
// transient GitHub error, etc.) never earns a cachedAt, so they'd stay
// classified as "never cached" — the highest-priority lane, selected in
// fixed list order — on every single tick, forever, crowding out every
// other never-cached student behind them in the list. This is not a
// cooldown or a strike count: one attempt, success or failure, is enough to
// rotate a student into the normal round-robin cycle. They keep getting
// retried like everyone else — nothing here ever removes a student. A 404
// (NotFoundError below) is resolved by GitHub id to the account's new login,
// or, failing that, the student is marked unresolved and stays on the roster.
export type FailState = Record<string, string>; // username (lower) -> lastAttempt ISO timestamp

/**
 * How many candidates to select for one incremental tick, given how many
 * distinct GitHub tokens are currently available. Scales automatically as
 * more users log in and contribute their OAuth token to the shared pool —
 * no code change needed to go faster as the pool grows. Actual throughput is
 * still bounded by TICK_DEADLINE_MS, not this number.
 */
function computeAutoBatchSize(tokenCount: number): number {
  return Math.max(
    1,
    Math.min(MAX_TOTAL_BATCH, tokenCount * PER_TOKEN_CANDIDATE_POOL),
  );
}

/**
 * A login 404ed. Work out what happened from the id we know for it, taken
 * from the roster or from the last successful profile fetch.
 */
async function resolveMissingLogin(
  username: string,
  student: Student | undefined,
  token?: string,
): Promise<RosterUpdate> {
  let id = student?.githubId;
  if (typeof id !== "number") {
    const cached = await readProfileCache(username).catch(() => null);
    if (typeof cached?.profile.id === "number") id = cached.profile.id;
  }
  if (typeof id !== "number") return { type: "unresolved", github: username };
  const user = await getGitHubUserById(id, token);
  if (!user) return { type: "unresolved", github: username };
  if (user.login.toLowerCase() === username.toLowerCase()) {
    // Same login after all; the 404 was GitHub being briefly inconsistent.
    return { type: "id", github: username, githubId: id };
  }
  return { type: "rename", github: username, newLogin: user.login, githubId: id };
}

export async function updateStaleProfiles(
  batchSize?: number,
): Promise<{ updated: string[]; attempted: string[] }> {
  const students = await getStudentsKV();
  if (students.length === 0) return { updated: [], attempted: [] };

  const { tokens, skipped, candidates } = await getAvailableTokens();
  for (const s of skipped) {
    console.log(
      `[Incremental Refresh] not using ${s.source} token of ${s.login ?? "unknown login"}: ${s.reason}`,
    );
  }
  if (tokens.length === 0 && candidates > 0) {
    // Every account is spent or nearly so. Running the tick anyway would use
    // the same accounts through the fallback chain and keep them at zero.
    console.log(
      "[Incremental Refresh] every GitHub account is below the quota floor; skipping this tick.",
    );
    return { updated: [], attempted: [] };
  }
  const effectiveBatchSize = batchSize ?? computeAutoBatchSize(tokens.length);
  console.log(
    `[Incremental Refresh] ${tokens.length} token(s) available, batch size ${effectiveBatchSize}`,
  );

  /** Minimum age before a profile is considered stale and eligible for background refresh */
  const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours
  const now = Date.now();

  // 1. Read refresh queue from KV (manually triggered high-priority refreshes)
  let queue: string[] = [];
  try {
    queue = (await kvGet<string[]>("refresh_queue")) || [];
  } catch {
    queue = [];
  }

  // Read per-student last-attempt times for students with no successful fetch yet
  let failState: FailState = {};
  try {
    failState = (await kvGet<FailState>(FAIL_STATE_KEY)) || {};
  } catch {
    failState = {};
  }
  let failStateChanged = false;

  const studentUsernamesSet = new Set(
    students.map((s) => s.github.toLowerCase()),
  );
  const validQueue = queue.filter((username) =>
    studentUsernamesSet.has(username.toLowerCase()),
  );

  // 2. Select targets
  const targetsUsernames: string[] = [];

  // High-priority queue items first (no staleness check needed)
  const queueTargets = validQueue.slice(0, effectiveBatchSize);
  targetsUsernames.push(...queueTargets);

  // 3. Fill remaining slots using cache age data from the main summaries cache (single KV read)
  if (targetsUsernames.length < effectiveBatchSize) {
    const remainingCount = effectiveBatchSize - targetsUsernames.length;
    const excludedSet = new Set(targetsUsernames.map((u) => u.toLowerCase()));

    // Try to load cached summaries to read cache timestamps without querying 1900+ keys
    const cacheMap = new Map<string, string>(); // username (lower) -> cachedAt ISO string
    try {
      const summaryCache = await kvGet<{ summaries: StudentSummary[] }>(
        "summary_cache:all",
      );
      if (summaryCache && Array.isArray(summaryCache.summaries)) {
        for (const s of summaryCache.summaries) {
          if (s.profile?.login && s.cachedAt) {
            cacheMap.set(s.profile.login.toLowerCase(), s.cachedAt);
          }
        }
      }
    } catch (err) {
      console.warn(
        "[Incremental Refresh] Could not load summary cache to determine age:",
        err,
      );
    }

    const { neverCached, staleCached } = classifyRefreshCandidates({
      students,
      cacheMap,
      failState,
      excluded: excludedSet,
      now,
      staleMs: STALE_THRESHOLD_MS,
    });

    // Prioritize never-cached targets first
    const neverCachedTargets = neverCached.slice(0, remainingCount);
    targetsUsernames.push(...neverCachedTargets);
    neverCachedTargets.forEach((u) => excludedSet.add(u.toLowerCase()));

    // Fill the remaining slots with stale profiles (oldest first)
    if (targetsUsernames.length < effectiveBatchSize) {
      const stillRemaining = effectiveBatchSize - targetsUsernames.length;
      staleCached.sort((a, b) => a.cachedAtTime - b.cachedAtTime);
      const staleTargets = staleCached
        .slice(0, stillRemaining)
        .map((s) => s.username);
      targetsUsernames.push(...staleTargets);
    }

    if (targetsUsernames.length === 0) {
      console.log(
        "[Incremental Refresh] All profiles are fresh (< 24hrs). Skipping batch refresh.",
      );
      return { updated: [], attempted: [] };
    }
  }

  // 4. Process targets — split across every available token and refresh each
  //    token's slice concurrently. Wall-clock time for the whole tick is
  //    bounded by one group's duration (they all run in parallel), while
  //    total throughput scales with however many tokens exist.
  const updatedUsernames: string[] = [];
  const attemptedUsernames: string[] = [];
  // Guard against the (unlikely) case of zero available tokens — fall back to
  // a single worker with no explicit token, which still works via
  // getGitHubHeaders()'s existing cookie/pool/system fallback chain.
  const workerTokens: Array<string | undefined> =
    tokens.length > 0 ? tokens : [undefined];
  const groups: string[][] = workerTokens.map(() => []);
  targetsUsernames.forEach((username, i) => {
    groups[i % workerTokens.length].push(username);
  });

  const tickStart = Date.now();
  // What this tick learned about the roster (ids, renames, vanished
  // accounts), applied in one write at the end so parallel workers do not
  // race each other on students_list.
  const rosterUpdates: RosterUpdate[] = [];
  const studentByLogin = new Map(
    students.map((st) => [st.github.toLowerCase(), st] as const),
  );

  await Promise.all(
    groups.map(async (group, groupIndex) => {
      const token = workerTokens[groupIndex];
      for (const username of group) {
        if (Date.now() - tickStart > TICK_DEADLINE_MS) {
          console.log(
            `Worker ${groupIndex} hit the tick deadline — stopping; remaining students stay stale for the next tick.`,
          );
          break;
        }
        const lower = username.toLowerCase();
        attemptedUsernames.push(username);
        try {
          const profile = await refreshStudentCache(username, token);
          updatedUsernames.push(username);
          const student = studentByLogin.get(lower);
          if (
            typeof profile.id === "number" &&
            (student?.githubId !== profile.id || student?.unresolvedSince)
          ) {
            rosterUpdates.push({ type: "id", github: username, githubId: profile.id });
          }
          if (failState[lower]) {
            delete failState[lower];
            failStateChanged = true;
          }
        } catch (err: unknown) {
          if (
            err instanceof NotFoundError ||
            (typeof err === "object" &&
              err !== null &&
              "name" in err &&
              (err as { name: unknown }).name === "NotFoundError")
          ) {
            // The login is gone from GitHub. Nobody leaves the roster for
            // that: find the account by id (a rename) or mark it unresolved.
            try {
              const update = await resolveMissingLogin(
                username,
                studentByLogin.get(lower),
                token,
              );
              rosterUpdates.push(update);
              if (update.type === "rename") {
                console.warn(
                  `${username} is now @${update.newLogin} on GitHub; roster updated.`,
                );
                // Fill the new login's cache now, so the student does not
                // show as a placeholder until the next tick reaches them.
                await refreshStudentCache(update.newLogin, token).catch(() => undefined);
              } else {
                console.warn(
                  `${username} cannot be found on GitHub (deleted or suspended); kept on the roster as unresolved.`,
                );
              }
              // Processed either way: drop from the refresh queue, and stamp
              // the attempt so the login waits a full cycle before the loop
              // looks at it again instead of leading every tick.
              updatedUsernames.push(username);
              failState[lower] = new Date().toISOString();
              failStateChanged = true;
            } catch (resolveErr) {
              // Rate limit or network trouble while resolving: decide nothing
              // this tick, retry like any other failure.
              console.error(`Could not resolve ${username} by id this tick:`, resolveErr);
              failState[lower] = new Date().toISOString();
              failStateChanged = true;
            }
          } else if (err instanceof InvalidTokenError) {
            // Only reachable when `token` was explicitly passed (see
            // githubSearch/getStudentProfile) — the system/cookie/pool
            // fallback path never throws this. Evict the token so it isn't
            // handed to a future tick, but keep processing this group's
            // remaining students — with only one token available, stopping
            // the worker here would mean stopping the entire tick over what
            // might be one transient rejection.
            if (token) {
              console.warn(
                `Token for worker ${groupIndex} was rejected on ${username} — evicting from the pool.`,
              );
              await removePoolToken(token);
            }
          } else {
            console.error(`Failed to refresh cache for ${username}:`, err);
            // Do NOT write a fallback cache on Rate Limit or network errors.
            // Record that an attempt happened so this student rotates into
            // the normal round-robin cycle instead of being retried first on
            // every tick — the student is never removed for this, or for
            // anything else the loop sees (NotFoundError above included).
            failState[lower] = new Date().toISOString();
            failStateChanged = true;
          }
        }
        // Pace requests within this token's own group — each group uses a
        // distinct token, so groups don't compete for the same rate-limit budget.
        await new Promise((r) => setTimeout(r, PACING_MS_PER_STUDENT));
      }
    }),
  );

  if (rosterUpdates.length > 0) {
    try {
      await applyRosterUpdates(rosterUpdates);
    } catch (err) {
      console.error("Failed to apply roster updates after stale processing:", err);
    }
  }

  // 5. Update the queue in KV by removing every login this tick attempted:
  //    a failure is stamped in the fail state and comes back next cycle,
  //    instead of sitting at the head of the queue and failing every tick.
  if (validQueue.length > 0) {
    const processedSet = new Set(attemptedUsernames.map((u) => u.toLowerCase()));
    const remainingQueue = validQueue.filter(
      (username) => !processedSet.has(username.toLowerCase()),
    );
    try {
      await kvSet("refresh_queue", remainingQueue);
    } catch (err) {
      console.error(
        "Failed to update refresh_queue KV after stale processing:",
        err,
      );
    }
  }

  if (failStateChanged) {
    try {
      await kvSet(FAIL_STATE_KEY, failState);
    } catch (err) {
      console.error(
        "Failed to update refresh_fail_state KV after stale processing:",
        err,
      );
    }
  }

  return { updated: updatedUsernames, attempted: targetsUsernames };
}
