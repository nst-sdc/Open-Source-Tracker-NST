/**
 * lib/kv-board.ts — storage for the issue board.
 *
 *   board_issues    the list itself, uploaded by an admin (never in the repo:
 *                   it is public, and the board stays sealed until the workshop)
 *   board_claims    hash: issue id -> Claim (one holder per issue)
 *   board_removed   hash: issue id -> reason (issues an admin took off the board)
 *
 * The list is a few MB, so like the summary cache it is held in process
 * memory for a minute: one store read per pod per minute, however many
 * students are browsing. Claiming is a check-then-write across the whole
 * claims hash (one holder per issue, three open claims per student), so it
 * runs under a store lock.
 */
import { kvGet, kvSet } from './kv';
import { hashEntries, runCommands, withLock } from './kv-commands';
import { canClaim, normalisePrUrl, type BoardIssue, type BoardProject, type Claim } from './board';

export const ISSUES_KEY = 'board_issues';
export const CLAIMS_KEY = 'board_claims';
/** The project list (GSoC projects to continue), uploaded like the issue list. */
export const PROJECTS_KEY = 'board_projects';
export const REMOVED_KEY = 'board_removed';
const LOCK = 'board';
const ISSUES_MEMORY_TTL_MS = 60_000;

interface IssueList { uploadedAt: string; issues: BoardIssue[] }
let memory: { list: IssueList; byId: Map<string, BoardIssue>; expiresAt: number } | null = null;

async function loadIssues(): Promise<{ list: IssueList; byId: Map<string, BoardIssue> }> {
  if (memory && Date.now() < memory.expiresAt) return memory;
  const stored = await kvGet<IssueList>(ISSUES_KEY);
  const list: IssueList = stored && Array.isArray(stored.issues) ? stored : { uploadedAt: '', issues: [] };
  memory = { list, byId: new Map(list.issues.map((i) => [i.id, i])), expiresAt: Date.now() + ISSUES_MEMORY_TTL_MS };
  return memory;
}

/** Every issue on the list, removed ones included (callers filter). */
export const getIssues = async (): Promise<BoardIssue[]> => (await loadIssues()).list.issues;
export const getIssue = async (id: string): Promise<BoardIssue | undefined> => (await loadIssues()).byId.get(id);
export const issuesUploadedAt = async (): Promise<string> => (await loadIssues()).list.uploadedAt;

/** Replaces the list. Claims and removals are keyed by issue id and survive
 *  an upload that keeps the ids (scripts/board_build.py derives them from
 *  the finding, so a re-run keeps them). */
export async function putIssues(issues: BoardIssue[], now = new Date().toISOString()): Promise<boolean> {
  const ok = await kvSet(ISSUES_KEY, { uploadedAt: now, issues } satisfies IssueList);
  if (ok) memory = null;
  return ok;
}

/** Drops the in-process copy (tests). */
export function forgetIssuesMemory(): void {
  memory = null;
  projectMemory = null;
}

interface ProjectList { uploadedAt: string; projects: BoardProject[] }
let projectMemory: { list: ProjectList; expiresAt: number } | null = null;

async function loadProjects(): Promise<ProjectList> {
  if (projectMemory && Date.now() < projectMemory.expiresAt) return projectMemory.list;
  const stored = await kvGet<ProjectList>(PROJECTS_KEY);
  const list: ProjectList = stored && Array.isArray(stored.projects) ? stored : { uploadedAt: '', projects: [] };
  projectMemory = { list, expiresAt: Date.now() + ISSUES_MEMORY_TTL_MS };
  return list;
}

export const getProjects = async (): Promise<BoardProject[]> => (await loadProjects()).projects;
export const projectsUploadedAt = async (): Promise<string> => (await loadProjects()).uploadedAt;

/** Replaces the project list. */
export async function putProjects(projects: BoardProject[], now = new Date().toISOString()): Promise<boolean> {
  const ok = await kvSet(PROJECTS_KEY, { uploadedAt: now, projects } satisfies ProjectList);
  if (ok) projectMemory = null;
  return ok;
}

export async function getClaims(): Promise<{ ok: boolean; claims: Claim[]; removed: Record<string, string> }> {
  const { ok, results } = await runCommands([['HGETALL', CLAIMS_KEY], ['HGETALL', REMOVED_KEY]]);
  const claims: Claim[] = [];
  if (!ok) return { ok, claims, removed: {} };
  for (const v of Object.values(hashEntries(results[0]))) {
    try { claims.push(JSON.parse(v) as Claim); } catch { /* skip a damaged row */ }
  }
  return { ok, claims, removed: hashEntries(results[1]) };
}

async function getClaim(id: string): Promise<Claim | null> {
  const { ok, results } = await runCommands([['HGET', CLAIMS_KEY, id]]);
  if (!ok || typeof results[0] !== 'string') return null;
  try { return JSON.parse(results[0]) as Claim; } catch { return null; }
}

const put = async (c: Claim) => (await runCommands([['HSET', CLAIMS_KEY, c.issueId, JSON.stringify(c)]])).ok;

export type BoardResult = { ok: true; claim: Claim | null } | { ok: false; status: number; error: string };
const BUSY: BoardResult = { ok: false, status: 503, error: 'The board is busy. Try again in a moment.' };

export async function claimIssue(id: string, viewer: { id: number; login: string; avatarUrl?: string }, now = new Date().toISOString()): Promise<BoardResult> {
  const done = await withLock<BoardResult>(LOCK, 5000, async () => {
    const { ok, claims, removed } = await getClaims();
    if (!ok) return BUSY;
    const check = canClaim(await getIssue(id), id in removed, claims, viewer.id);
    if (!check.ok) return check;
    const claim: Claim = { issueId: id, githubId: viewer.id, login: viewer.login, avatarUrl: viewer.avatarUrl, status: 'claimed', claimedAt: now };
    return (await put(claim)) ? { ok: true, claim } : BUSY;
  });
  return done ?? BUSY;
}

/** The holder gives an issue back. A solved issue stays solved. */
export async function releaseIssue(id: string, githubId: number): Promise<BoardResult> {
  const claim = await getClaim(id);
  if (!claim || claim.githubId !== githubId) return { ok: false, status: 404, error: 'You do not hold this issue.' };
  if (claim.status === 'solved') return { ok: false, status: 409, error: 'This issue is already closed.' };
  const { ok } = await runCommands([['HDEL', CLAIMS_KEY, id]]);
  return ok ? { ok: true, claim: null } : BUSY;
}

export async function submitPr(id: string, githubId: number, prUrl: unknown, now = new Date().toISOString()): Promise<BoardResult> {
  const issue = await getIssue(id);
  const claim = await getClaim(id);
  if (!issue || !claim || claim.githubId !== githubId) return { ok: false, status: 404, error: 'You do not hold this issue.' };
  if (claim.status === 'solved') return { ok: false, status: 409, error: 'This issue is already closed.' };
  const url = normalisePrUrl(prUrl, issue.repo);
  if (!url) return { ok: false, status: 400, error: `Paste the link of your pull request on ${issue.repo} (https://github.com/${issue.repo}/pull/…).` };
  const next: Claim = { ...claim, status: 'submitted', prUrl: url, submittedAt: now };
  return (await put(next)) ? { ok: true, claim: next } : BUSY;
}

export type AdminAction = 'close' | 'reopen' | 'release' | 'remove' | 'restore';

export async function adminAct(action: AdminAction, id: string, reason = '', now = new Date().toISOString()): Promise<BoardResult> {
  if (!(await getIssue(id))) return { ok: false, status: 404, error: 'No such issue.' };
  if (action === 'remove') {
    const { ok } = await runCommands([['HSET', REMOVED_KEY, id, reason.slice(0, 300) || 'removed'], ['HDEL', CLAIMS_KEY, id]]);
    return ok ? { ok: true, claim: null } : BUSY;
  }
  if (action === 'restore') {
    const { ok } = await runCommands([['HDEL', REMOVED_KEY, id]]);
    return ok ? { ok: true, claim: null } : BUSY;
  }
  const claim = await getClaim(id);
  if (!claim) return { ok: false, status: 404, error: 'Nobody holds this issue.' };
  if (action === 'release') {
    const { ok } = await runCommands([['HDEL', CLAIMS_KEY, id]]);
    return ok ? { ok: true, claim: null } : BUSY;
  }
  const next: Claim = action === 'close'
    ? { ...claim, status: 'solved', solvedAt: now }
    : { ...claim, status: claim.prUrl ? 'submitted' : 'claimed', solvedAt: undefined };
  return (await put(next)) ? { ok: true, claim: next } : BUSY;
}
