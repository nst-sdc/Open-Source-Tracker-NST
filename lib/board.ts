/**
 * lib/board.ts — the workshop issue board: pure model and rules.
 *
 * The board lists problems found in GSoC organisations' repositories and
 * sites (found by scripts/board_*.py and uploaded by an admin). They are not
 * issues filed upstream; they are a work list for the cohort. A student
 * claims an issue so nobody else sends the same fix to the same project,
 * opens a pull request upstream, pastes its link, and an admin closes it.
 *
 * The one rule: a student holds at most MAX_ACTIVE claims that are not yet
 * closed. Closing one frees a slot.
 */
export const MAX_ACTIVE = 3;

export type Difficulty = 'easy' | 'medium' | 'hard';
/** A place the problem shows: a file line, or (with `url`, line 0) a live page. */
export interface BoardEvidence { path: string; line: number; text: string; url?: string }
export interface BoardIssue {
  id: string;
  org: string;
  orgName: string;
  /** owner/name on GitHub */
  repo: string;
  sha: string;
  kind: string;
  title: string;
  difficulty: Difficulty;
  labels: string[];
  why: string;
  fix: string;
  evidence: BoardEvidence[];
  /** how many places the problem was found in; evidence holds the first few */
  count: number;
  /**
   * How the problem was checked: `live` = seen in a browser on the live site,
   * `source` = the quoted line exists at the pinned commit, `report` = a GSoC
   * contributor listed it as pending and nobody has checked it since.
   */
  proof?: Proof;
  /** the live page the problem shows on */
  liveUrl?: string;
  /** steps anyone can follow to see the problem for themselves */
  repro?: string;
  /** the repository's own contribution rules that decide whether a pull request is looked at */
  rules?: string[];
  /** where those rules are written */
  rulesUrl?: string;
  /** the GSoC project (BoardProject.id) this continues, for report items */
  project?: string;
}
export type Proof = 'live' | 'source' | 'report';
export const proofOf = (issue: Pick<BoardIssue, 'proof' | 'kind'>): Proof => issue.proof ?? (issue.kind === 'gsoc-pending' ? 'report' : 'source');

export type ClaimStatus = 'claimed' | 'submitted' | 'solved';
export interface Claim {
  issueId: string;
  githubId: number;
  login: string;
  avatarUrl?: string;
  status: ClaimStatus;
  claimedAt: string;
  prUrl?: string;
  submittedAt?: string;
  solvedAt?: string;
}

export type IssueState = 'open' | ClaimStatus;
/** What the list shows for one issue; details are fetched on demand. */
export interface BoardRow {
  id: string; org: string; orgName: string; repo: string; kind: string; title: string;
  difficulty: Difficulty; labels: string[]; proof: Proof; liveUrl?: string; project?: string; state: IssueState; by?: string; mine?: boolean; prUrl?: string;
}

export const isActive = (c: Claim) => c.status !== 'solved';
export const activeClaimsOf = (claims: Claim[], githubId: number) => claims.filter((c) => c.githubId === githubId && isActive(c));

export type ClaimCheck = { ok: true } | { ok: false; status: number; error: string };

export function canClaim(issue: BoardIssue | undefined, removed: boolean, claims: Claim[], githubId: number): ClaimCheck {
  if (!issue || removed) return { ok: false, status: 404, error: 'That issue is not on the board.' };
  const existing = claims.find((c) => c.issueId === issue.id);
  if (existing) {
    if (existing.githubId === githubId) return { ok: false, status: 409, error: 'You already hold this issue.' };
    return { ok: false, status: 409, error: existing.status === 'solved' ? 'This issue is already solved.' : `@${existing.login} claimed this one just before you. Pick another.` };
  }
  const active = activeClaimsOf(claims, githubId).length;
  if (active >= MAX_ACTIVE) {
    return { ok: false, status: 409, error: `You already hold ${MAX_ACTIVE} issues. Finish one (an admin closes it once your pull request is in) or release one to claim another.` };
  }
  return { ok: true };
}

/** A pull request URL on the issue's own repository, normalised; null when it is anything else. */
export function normalisePrUrl(raw: unknown, repo: string): string | null {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(/^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i);
  if (!m) return null;
  if (`${m[1]}/${m[2]}`.toLowerCase() !== repo.toLowerCase()) return null;
  return `https://github.com/${m[1]}/${m[2]}/pull/${m[3]}`;
}

export function toRow(issue: BoardIssue, claim: Claim | undefined, viewerId: number | null): BoardRow {
  const { id, org, orgName, repo, kind, title, difficulty, labels } = issue;
  const row: BoardRow = { id, org, orgName, repo, kind, title, difficulty, labels, proof: proofOf(issue), state: claim ? claim.status : 'open' };
  if (issue.liveUrl) row.liveUrl = issue.liveUrl;
  if (issue.project) row.project = issue.project;
  if (claim) {
    row.by = claim.login;
    if (claim.prUrl) row.prUrl = claim.prUrl;
    if (viewerId !== null && claim.githubId === viewerId) row.mine = true;
  }
  return row;
}

/** A link to the exact line at the commit the problem was found on. */
export const evidenceUrl = (issue: Pick<BoardIssue, 'repo' | 'sha'>, e: BoardEvidence) =>
  e.url && /^https?:\/\//.test(e.url) ? e.url : `https://github.com/${issue.repo}/blob/${issue.sha}/${e.path.split('/').map(encodeURIComponent).join('/')}#L${e.line}`;

export interface BoardStats { total: number; open: number; claimed: number; submitted: number; solved: number; students: number }
export function boardStats(total: number, claims: Claim[]): BoardStats {
  const n = (s: ClaimStatus) => claims.filter((c) => c.status === s).length;
  return { total, open: total - claims.length, claimed: n('claimed'), submitted: n('submitted'), solved: n('solved'), students: new Set(claims.map((c) => c.githubId)).size };
}

// ─── Loading the list ─────────────────────────────────────────────────────────

const DIFFICULTIES: ReadonlySet<string> = new Set(['easy', 'medium', 'hard']);
const PROOFS: ReadonlySet<string> = new Set(['live', 'source', 'report']);
const str = (v: unknown): v is string => typeof v === 'string';
const optStr = (v: unknown) => v === undefined || str(v);

/**
 * Checks a list of issues as uploaded by an admin (the output of
 * scripts/board_build.py). The list never ships with the build: the
 * repository is public and the board must stay sealed until the workshop
 * opens, so it lives in the store. Returns the cleaned list or the first
 * thing wrong with it. Pure.
 */
export function parseIssues(raw: unknown): { ok: true; issues: BoardIssue[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: 'Expected a JSON array of issues.' };
  const seen = new Set<string>();
  const issues: BoardIssue[] = [];
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i] as Record<string, unknown>;
    const where = `Issue ${i + 1}${str(v?.id) ? ` (${v.id})` : ''}`;
    if (!v || typeof v !== 'object') return { ok: false, error: `${where} is not an object.` };
    for (const k of ['id', 'org', 'orgName', 'repo', 'sha', 'kind', 'title', 'why', 'fix'] as const) {
      if (!str(v[k]) || !v[k].trim()) return { ok: false, error: `${where} is missing "${k}".` };
    }
    if (!/^[\w.-]+\/[\w.-]+$/.test(v.repo as string)) return { ok: false, error: `${where}: repo must be owner/name.` };
    if (!DIFFICULTIES.has(v.difficulty as string)) return { ok: false, error: `${where}: difficulty must be easy, medium or hard.` };
    if (!Array.isArray(v.labels) || !v.labels.every(str)) return { ok: false, error: `${where}: labels must be a list of strings.` };
    if (!Array.isArray(v.evidence)) return { ok: false, error: `${where}: evidence must be a list.` };
    for (const e of v.evidence as Array<Record<string, unknown>>) {
      if (!e || !str(e.path) || typeof e.line !== 'number' || !str(e.text) || !optStr(e.url)) return { ok: false, error: `${where}: each evidence entry needs path, line and text.` };
    }
    if (v.proof !== undefined && !PROOFS.has(v.proof as string)) return { ok: false, error: `${where}: proof must be live, source or report.` };
    if (!optStr(v.liveUrl) || !optStr(v.repro)) return { ok: false, error: `${where}: liveUrl and repro must be text.` };
    const id = (v.id as string).trim();
    if (seen.has(id)) return { ok: false, error: `${where}: duplicate id.` };
    seen.add(id);
    const issue: BoardIssue = {
      id, org: v.org as string, orgName: v.orgName as string, repo: v.repo as string, sha: v.sha as string, kind: v.kind as string,
      title: v.title as string, difficulty: v.difficulty as Difficulty, labels: v.labels as string[], why: v.why as string, fix: v.fix as string,
      evidence: (v.evidence as BoardEvidence[]).map((e) => ({ path: e.path, line: e.line, text: e.text, ...(e.url ? { url: e.url } : {}) })),
      count: typeof v.count === 'number' ? v.count : (v.evidence as unknown[]).length,
    };
    if (v.proof !== undefined) issue.proof = v.proof as Proof;
    if (str(v.liveUrl) && v.liveUrl) issue.liveUrl = v.liveUrl;
    if (str(v.repro) && v.repro) issue.repro = v.repro;
    if (Array.isArray(v.rules) && v.rules.every(str) && v.rules.length) issue.rules = (v.rules as string[]).slice(0, 8);
    if (str(v.rulesUrl) && /^https:\/\//.test(v.rulesUrl)) issue.rulesUrl = v.rulesUrl;
    if (str(v.project) && v.project) issue.project = v.project;
    issues.push(issue);
  }
  return { ok: true, issues };
}

// ─── Projects ─────────────────────────────────────────────────────────────────

/**
 * A finished GSoC project offered as a place to start: what its contributor
 * built, what they said is still left, and how the repository treats
 * outside pull requests. Built by scripts/board_projects.py and uploaded by
 * an admin, like the issue list.
 */
export interface BoardProject {
  id: string;
  org: string;
  orgName: string;
  title: string;
  contributor: string;
  mentors: string[];
  summary: string;
  tech: string[];
  /** the contributor's final report */
  reportUrl: string;
  /** owner/name, or '' when the report names no repository */
  repo: string;
  done: string[];
  pending: string[];
  /** why pull requests to this repository get closed (hand-checked projects only) */
  closedWhy: string[];
  /** how to work in this repository (hand-checked projects only) */
  howTo: string[];
  rules: string[];
  /** true when a person read the report and the repository, not just a script */
  checked: boolean;
  prs?: { merged: number; closed: number; open: number };
  archived?: boolean;
}

const strList = (v: unknown, max: number, each: number): string[] =>
  Array.isArray(v) ? v.filter(str).map((x) => x.slice(0, each)).slice(0, max) : [];
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Checks an uploaded project list; returns the cleaned list or the first thing wrong with it. Pure. */
export function parseProjects(raw: unknown): { ok: true; projects: BoardProject[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: 'Expected a JSON array of projects.' };
  const seen = new Set<string>();
  const projects: BoardProject[] = [];
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i] as Record<string, unknown>;
    const where = `Project ${i + 1}${str(v?.id) ? ` (${v.id})` : ''}`;
    if (!v || typeof v !== 'object') return { ok: false, error: `${where} is not an object.` };
    for (const k of ['id', 'org', 'orgName', 'title'] as const) {
      if (!str(v[k]) || !v[k].trim()) return { ok: false, error: `${where} is missing "${k}".` };
    }
    if (str(v.repo) && v.repo && !/^[\w.-]+\/[\w.-]+$/.test(v.repo)) return { ok: false, error: `${where}: repo must be owner/name or empty.` };
    if (str(v.reportUrl) && v.reportUrl && !/^https?:\/\//.test(v.reportUrl)) return { ok: false, error: `${where}: reportUrl must be a web address.` };
    const id = (v.id as string).trim();
    if (seen.has(id)) return { ok: false, error: `${where}: duplicate id.` };
    seen.add(id);
    const prs = v.prs as Record<string, unknown> | undefined;
    projects.push({
      id, org: v.org as string, orgName: v.orgName as string, title: (v.title as string).slice(0, 300),
      contributor: str(v.contributor) ? v.contributor.slice(0, 120) : '', mentors: strList(v.mentors, 8, 120),
      summary: str(v.summary) ? v.summary.slice(0, 800) : '', tech: strList(v.tech, 10, 40),
      reportUrl: str(v.reportUrl) ? v.reportUrl : '', repo: str(v.repo) ? v.repo : '',
      done: strList(v.done, 12, 600), pending: strList(v.pending, 12, 600), closedWhy: strList(v.closedWhy, 10, 800), howTo: strList(v.howTo, 10, 800),
      rules: strList(v.rules, 8, 300), checked: v.checked === true,
      ...(prs && typeof prs === 'object' ? { prs: { merged: count(prs.merged), closed: count(prs.closed), open: count(prs.open) } } : {}),
      ...(v.archived === true ? { archived: true } : {}),
    });
  }
  return { ok: true, projects };
}
