/**
 * lib/roadmap-checks.ts
 *
 * The checkpoints inside each roadmap step, and what a student's own GitHub
 * activity already proves about them. Pure: no store access, safe to import
 * from the page, the API and the admin view.
 *
 * Two kinds of checkpoint:
 * - personal ones (a GitHub account, joining the tracker, a shortlist), and
 * - organisation ones, asked once per organisation the student targets:
 *   have you read what it builds, its contributing guide, joined its channel,
 *   read its closed pull requests, found its maintainers, built it locally.
 *
 * Some checkpoints are proved by GitHub (a pull request opened or merged in
 * that organisation, an issue filed, activity over several months). Those
 * tick themselves. The rest are questions only the student can answer, so a
 * student whose pull requests put them further along still sees the earlier
 * questions as "cross-check" rather than having them skipped.
 */
import type { Roadmap, RoadmapStep } from './roadmap';

export type PersonalAuto = 'signed-in' | 'roster' | 'any-pr' | 'chose-org' | `dojo-${number}`;
export type OrgAuto = 'issue' | 'pr' | 'merged' | 'merged3' | 'steady';

export interface PersonalCheck {
  id: string;
  question: string;
  auto?: PersonalAuto;
  /** Offer the stop's step-by-step walkthrough (lib/roadmap-walkthroughs.ts) for people who have not done it. */
  guide?: boolean;
  /** Only GitHub can tick it (a merged dojo quest); the student cannot. */
  proofOnly?: boolean;
}

export interface CheckLink {
  label: string;
  /** May contain {org}, replaced with the organisation's GitHub login. */
  href: string;
}

export interface OrgCheck {
  id: string;
  /** The roadmap step this checkpoint belongs to. */
  step: string;
  question: string;
  hint?: string;
  link?: CheckLink;
  auto?: OrgAuto;
  /** Only GitHub can tick it (a pull request opened or merged); the student cannot. */
  proofOnly?: boolean;
  /** Offer the stop's step-by-step walkthrough for people who have not done it. */
  guide?: boolean;
}

const SEARCH = 'https://github.com/search?q=org%3A{org}+';

export const PERSONAL_CHECKS: Readonly<Record<string, ReadonlyArray<PersonalCheck>>> = {
  setup: [
    { id: 'github', question: 'Do you have a GitHub account with your real name and a photo?', auto: 'signed-in' },
    { id: 'tracker', question: 'Have you joined the tracker?', auto: 'roster' },
    { id: 'git-loop', question: 'Have you done fork → branch → commit → push → pull request at least once?', auto: 'any-pr', guide: true },
  ],
  dojo: [
    { id: 'q1', question: 'Quest 1: has your "add my name" pull request been merged?', auto: 'dojo-1', proofOnly: true, guide: true },
    { id: 'q2', question: 'Quest 2: has your glossary entry been merged (with signed-off commits)?', auto: 'dojo-2', proofOnly: true },
    { id: 'q3', question: 'Quest 3: has your avatar drawing been merged?', auto: 'dojo-3', proofOnly: true },
    { id: 'q4', question: 'Quest 4: have your tests for existing code been merged?', auto: 'dojo-4', proofOnly: true },
    { id: 'q5', question: 'Quest 5: has your function with its test been merged?', auto: 'dojo-5', proofOnly: true },
    { id: 'q6', question: 'Quest 6: has the fix for your planted bug been merged?', auto: 'dojo-6', proofOnly: true },
  ],
  'find-orgs': [
    { id: 'shortlist', question: 'Have you added your organisations (three is enough) to My organisations?', auto: 'chose-org', guide: true },
  ],
};

export const ORG_CHECKS: ReadonlyArray<OrgCheck> = [
  // Judge the organisation
  { id: 'builds', step: 'judge', question: 'Do you know what it builds and who uses it?', hint: 'Its website, its README and its main repositories.', link: { label: 'GitHub', href: 'https://github.com/{org}' } },
  { id: 'stack', step: 'judge', question: 'Does its tech stack match what you know, or want to learn?', hint: '"Top languages" on its GitHub page, and the stack on its card.', link: { label: 'Its card', href: '/organizations?q={org}' } },
  { id: 'active', step: 'judge', question: 'Is it active: pull requests merged every month and maintainers replying?', hint: 'Scan its main repository on Repo Activity.', link: { label: 'Repo Activity', href: '/repo-activity' } },
  { id: 'history', step: 'judge', question: 'Have you seen how many slots it had in past years?', hint: 'Steady numbers mean it comes back; hover its card.', link: { label: 'Its card', href: '/organizations?q={org}' } },
  { id: 'ideas', step: 'judge', question: 'Have you read its past projects and its ideas list, and are you still sure projects like these will come again?', hint: 'Past projects show the kind of work it funds; an idea that was already built will not return.', link: { label: 'Its card', href: '/organizations?q={org}' } },
  // Join the community
  { id: 'guide', step: 'get-inside', question: 'Have you read its contributing guide and code of conduct?', hint: 'Some projects close pull requests that ignore them (CLA, DCO sign-off, no docs-only changes).', link: { label: 'CONTRIBUTING files', href: `${SEARCH}path%3ACONTRIBUTING&type=code` } },
  { id: 'channel', step: 'get-inside', question: 'Have you joined its chat channel or mailing list?', hint: 'Slack, Discord, Zulip, Matrix or a list; usually linked from the README or website.' },
  { id: 'history-search', step: 'get-inside', question: 'Before asking, do you search the channel history and closed issues?', hint: 'Most first questions have been answered before.' },
  { id: 'intro', step: 'get-inside', question: 'Have you introduced yourself with what you tried and one specific question?', hint: 'Not "please guide me": say what you built or read and ask one thing.' },
  { id: 'maintainers', step: 'get-inside', question: 'Do you know who the maintainers are: who reviews and who merges?', hint: 'Repo Activity lists them under "Maintainers & bots".', link: { label: 'Repo Activity', href: '/repo-activity' } },
  // Become a user
  { id: 'local', step: 'run-it', question: 'Have you built it locally and run its tests?', hint: 'Follow the setup guide exactly; note the exact error when something fails.' },
  { id: 'use', step: 'run-it', question: 'Have you used it for a small real task of your own?', hint: 'Use it the way a real user would, and try its edge cases.' },
  { id: 'notes', step: 'run-it', question: 'Have you written down what confused you or broke?', hint: 'That list is often your first issue or docs fix.' },
  // Map the codebase
  { id: 'layout', step: 'read-code', question: 'Can you say where its entry point, core modules, tests and docs live?', link: { label: 'GitHub', href: 'https://github.com/{org}' } },
  { id: 'trace', step: 'read-code', question: 'Have you traced one feature from the user\'s action to the code that does it?', hint: 'A debugger or a few print statements is enough.' },
  { id: 'tests-ci', step: 'read-code', question: 'Do you know how its CI runs, and how to run one test on its own?', hint: 'Look at the workflow files under .github/workflows and the test docs.' },
  // Triage issues
  { id: 'gap', step: 'fit-role', question: 'Do you know what it is short of right now: reviewers, contributors, or people testing and reproducing issues?', hint: 'Compare pull requests waiting, open issues and the number of maintainers.', link: { label: 'Repo Activity', href: '/repo-activity' } },
  { id: 'role', step: 'fit-role', question: 'Does your last week of work there fill that gap?', hint: 'Reviews and tests where pull requests wait; pull requests where contributors are few; reproductions where issues pile up.' },
  { id: 'reproduce', step: 'triage', question: 'Have you reproduced a reported bug and commented with what you saw?', link: { label: 'Open bugs', href: `${SEARCH}is%3Aissue+is%3Aopen+label%3Abug&type=issues` } },
  { id: 'intended', step: 'triage', question: 'Have you asked "is this intended, or a bug?" about something odd?', hint: 'In the channel or on an issue. The answer teaches you the design.' },
  { id: 'issue', step: 'triage', question: 'Have you filed or commented on an issue?', hint: 'Reproducing a bug and adding what you found counts.', link: { label: 'Good first issues', href: `${SEARCH}is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22&type=issues` }, auto: 'issue' },
  // First pull request
  { id: 'read-merged', step: 'first-pr', question: 'Have you read a few recently merged pull requests to see what gets accepted?', link: { label: 'Merged PRs', href: `${SEARCH}is%3Apr+is%3Amerged&type=pullrequests&s=updated` } },
  { id: 'read-closed', step: 'first-pr', question: 'Have you read a few closed, unmerged pull requests to learn why they were turned down?', link: { label: 'Closed unmerged PRs', href: `${SEARCH}is%3Apr+is%3Aclosed+is%3Aunmerged&type=pullrequests&s=updated` } },
  { id: 'claim', step: 'first-pr', question: 'Did you say on the issue that you were working on it, and take only one at a time?' },
  { id: 'describe', step: 'first-pr', question: 'Does your pull request say what it changes, why, and how you tested it, and link the issue?', hint: 'The reviewer was not there when you wrote it. "Closes #37" links the issue and closes it on merge.', link: { label: 'A good description', href: 'https://github.com/nst-sdc/open-source-dojo#71-why-the-description-matters' } },
  { id: 'focused', step: 'first-pr', question: 'Is it one change only: no reformatted files, no unrelated fixes, and commits with clear messages?', hint: 'Check git diff before committing. Small, focused pull requests get reviewed first.', link: { label: 'Why small PRs', href: 'https://github.com/nst-sdc/open-source-dojo#74-small-and-independent' } },
  { id: 'pr', step: 'first-pr', question: 'Have you opened a pull request?', link: { label: 'My Work', href: '/check-work' }, auto: 'pr', proofOnly: true, guide: true },
  // Survive code review
  { id: 'ci', step: 'review-loop', question: 'Have you fixed a failing CI check on your own pull request?', hint: 'Read the logs and run the same check locally.' },
  { id: 'feedback', step: 'review-loop', question: 'Have you acted on review comments and replied to each one?' },
  { id: 'rebase', step: 'review-loop', question: 'Have you updated your branch after main moved on?', hint: 'Rebase or merge, whichever the project prefers.' },
  { id: 'merged', step: 'review-loop', question: 'Has a pull request of yours been merged?', link: { label: 'My Work', href: '/check-work' }, auto: 'merged', proofOnly: true },
  // Bigger work
  { id: 'tests', step: 'level-up', question: 'Has one of your pull requests added a test that failed before your fix?' },
  { id: 'plan-first', step: 'level-up', question: 'For a behaviour change, did you agree a plan on the issue before coding?' },
  { id: 'merged3', step: 'level-up', question: 'Have three or more of your pull requests been merged there?', link: { label: 'My Work', href: '/check-work' }, auto: 'merged3', proofOnly: true },
  // Help others
  { id: 'review', step: 'help-beyond-prs', question: 'Have you reviewed or tested someone else\'s pull request?', link: { label: 'Open PRs', href: `${SEARCH}is%3Apr+is%3Aopen&type=pullrequests&s=updated` } },
  { id: 'answer', step: 'help-beyond-prs', question: 'Have you helped answer a newcomer\'s question?' },
  { id: 'steady', step: 'help-beyond-prs', question: 'Have you been active there in three or more different months?', hint: 'Steady activity beats one burst before the deadline.', auto: 'steady' },
  // Community calls
  { id: 'call', step: 'calls', question: 'Have you joined a community call or meeting?', hint: 'The schedule is usually on the community page or pinned in chat.' },
  { id: 'update', step: 'calls', question: 'Have you given a short update in a call or the channel?', hint: 'Two lines: what you did, what is next.' },
  { id: 'follow-up', step: 'calls', question: 'Did you follow up afterwards on something you said you would do?' },
  // Own an area
  { id: 'propose', step: 'own-area', question: 'Have you proposed an improvement as an issue first: the user problem, your idea, the trade-offs?' },
  { id: 'design', step: 'own-area', question: 'Have you taken part in a design discussion or RFC?' },
  { id: 'go-to', step: 'own-area', question: 'Do maintainers tag you or ask you about some part of the project?' },
];

export const MAX_TRACKED_ORGS = 8;

export function orgChecksFor(stepId: string): OrgCheck[] {
  return ORG_CHECKS.filter((c) => c.step === stepId);
}

export function personalChecksFor(stepId: string): ReadonlyArray<PersonalCheck> {
  return PERSONAL_CHECKS[stepId] ?? [];
}

export function checkHref(link: CheckLink, org: string): string {
  return link.href.replaceAll('{org}', encodeURIComponent(org));
}

// ─── Evidence from GitHub ─────────────────────────────────────────────────────

export interface ActivityItem {
  /** Repository owner (the organisation's GitHub login). */
  owner: string;
  createdAt: string;
  merged?: boolean;
}

export interface OrgEvidence {
  login: string;
  name: string;
  /** In the student's My organisations. */
  chosen: boolean;
  prs: number;
  merged: number;
  issues: number;
  /** Different calendar months with a pull request or issue there. */
  months: number;
  /** Org checkpoint ids GitHub proves. */
  proved: string[];
}

export interface Evidence {
  /** Personal checkpoints GitHub or the tracker proves, as "step:check". */
  proved: string[];
  orgs: OrgEvidence[];
  prs: number;
  merged: number;
  issues: number;
  /** Open Source Dojo quests merged (lib/dojo.ts). */
  dojo: number[];
}

export const EMPTY_EVIDENCE: Evidence = { proved: [], orgs: [], prs: 0, merged: 0, issues: 0, dojo: [] };

/** Owners whose pull requests say nothing about an outside organisation. */
const IGNORED_OWNERS = new Set(['nst-sdc']);

/** Owner of a GitHub API repository URL, lowercased; null when it is not one. */
export function ownerOf(repositoryUrl: string | undefined): string | null {
  const m = /\/repos\/([^/]+)\/[^/]+\/?$/.exec(repositoryUrl ?? '');
  return m ? m[1].toLowerCase() : null;
}

/**
 * What a student's own activity proves. `chosen` is their My organisations
 * list; organisations they have worked in but not chosen are added after it,
 * most active first, up to MAX_TRACKED_ORGS in all.
 */
export function buildEvidence(input: {
  login: string;
  signedIn: boolean;
  onRoster: boolean;
  chosen: ReadonlyArray<{ login: string; name: string }>;
  prs: ReadonlyArray<ActivityItem>;
  issues: ReadonlyArray<ActivityItem>;
  /** Open Source Dojo quests merged. */
  dojo?: ReadonlyArray<number>;
}): Evidence {
  const self = input.login.toLowerCase();
  const keep = (o: string) => o !== self && !IGNORED_OWNERS.has(o);
  const prs = input.prs.filter((p) => keep(p.owner.toLowerCase()));
  const issues = input.issues.filter((i) => keep(i.owner.toLowerCase()));

  type Tally = { prs: number; merged: number; issues: number; months: Set<string> };
  const by = new Map<string, Tally>();
  const tally = (o: string) => {
    let t = by.get(o);
    if (!t) { t = { prs: 0, merged: 0, issues: 0, months: new Set() }; by.set(o, t); }
    return t;
  };
  for (const p of prs) {
    const t = tally(p.owner.toLowerCase());
    t.prs++;
    if (p.merged) t.merged++;
    t.months.add(p.createdAt.slice(0, 7));
  }
  for (const i of issues) {
    const t = tally(i.owner.toLowerCase());
    t.issues++;
    t.months.add(i.createdAt.slice(0, 7));
  }

  const toEvidence = (login: string, name: string, chosen: boolean): OrgEvidence => {
    const t = by.get(login.toLowerCase());
    const e = { prs: t?.prs ?? 0, merged: t?.merged ?? 0, issues: t?.issues ?? 0, months: t?.months.size ?? 0 };
    const proved: string[] = [];
    if (e.issues > 0) proved.push('issue');
    if (e.prs > 0) proved.push('pr');
    if (e.merged > 0) proved.push('merged');
    if (e.merged >= 3) proved.push('merged3');
    if (e.months >= 3) proved.push('steady');
    return { login, name, chosen, ...e, proved };
  };

  const orgs: OrgEvidence[] = [];
  const seen = new Set<string>();
  for (const c of input.chosen) {
    const k = c.login.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    orgs.push(toEvidence(c.login, c.name, true));
  }
  const others = [...by.entries()]
    .filter(([o]) => !seen.has(o))
    .sort((a, b) => b[1].merged - a[1].merged || b[1].prs - a[1].prs || b[1].issues - a[1].issues || a[0].localeCompare(b[0]));
  for (const [o] of others) {
    if (orgs.length >= MAX_TRACKED_ORGS) break;
    orgs.push(toEvidence(o, o, false));
  }

  const proved: string[] = [];
  if (input.signedIn) proved.push('setup:github');
  if (input.onRoster) proved.push('setup:tracker');
  const dojo = [...new Set(input.dojo ?? [])].sort((a, b) => a - b);
  // A merged dojo quest is a full fork → pull request loop, even though nst-sdc pull requests are not counted as an organisation.
  if (prs.length > 0 || dojo.length > 0) proved.push('setup:git-loop');
  if (input.chosen.length > 0) proved.push('find-orgs:shortlist');
  for (const c of PERSONAL_CHECKS.dojo) {
    if (c.auto && dojo.includes(Number(c.auto.slice('dojo-'.length)))) proved.push(`dojo:${c.id}`);
  }

  return { proved, orgs, prs: prs.length, merged: prs.filter((p) => p.merged).length, issues: issues.length, dojo };
}

/** A one-line, plain description of what GitHub shows for one organisation. */
export function describeOrg(e: Pick<OrgEvidence, 'prs' | 'merged' | 'issues'>): string {
  const parts: string[] = [];
  if (e.prs) parts.push(`${e.prs} PR${e.prs === 1 ? '' : 's'}${e.merged ? ` (${e.merged} merged)` : ''}`);
  if (e.issues) parts.push(`${e.issues} issue${e.issues === 1 ? '' : 's'}`);
  return parts.join(', ');
}

// ─── Step state ───────────────────────────────────────────────────────────────

export interface Ticks {
  /** Steps the student marked done by hand, for this roadmap. */
  done: ReadonlyArray<string>;
  /** Personal checkpoints ticked by hand, as "step:check". */
  checks: ReadonlyArray<string>;
  /** Organisation checkpoints ticked by hand, per organisation login (lowercase). */
  orgChecks: Readonly<Record<string, ReadonlyArray<string>>>;
}

export const NO_TICKS: Ticks = { done: [], checks: [], orgChecks: {} };

export interface StepState {
  done: boolean;
  /** Checkpoints answered, counting the best organisation. */
  answered: number;
  total: number;
  /** GitHub proves at least one checkpoint here. */
  evidenced: boolean;
}

/** Checkpoint ids confirmed for one organisation: proved by GitHub or ticked by hand. */
export function confirmedFor(org: string, ev: Evidence, ticks: Ticks): Set<string> {
  const k = org.toLowerCase();
  const proved = ev.orgs.find((o) => o.login.toLowerCase() === k)?.proved ?? [];
  return new Set([...proved, ...(ticks.orgChecks[k] ?? [])]);
}

export function stepState(step: RoadmapStep, ev: Evidence, ticks: Ticks): StepState {
  const personal = personalChecksFor(step.id);
  const org = orgChecksFor(step.id);
  const manual = ticks.done.includes(step.id);
  const proved = new Set(ev.proved);
  const ticked = new Set(ticks.checks);
  const personalOk = personal.filter((c) => proved.has(`${step.id}:${c.id}`) || ticked.has(`${step.id}:${c.id}`)).length;

  let bestOrg = 0;
  let orgEvidenced = false;
  for (const o of ev.orgs) {
    const conf = confirmedFor(o.login, ev, ticks);
    bestOrg = Math.max(bestOrg, org.filter((c) => conf.has(c.id)).length);
    if (org.some((c) => o.proved.includes(c.id))) orgEvidenced = true;
  }
  const total = personal.length + org.length;
  const answered = personalOk + bestOrg;
  const auto = personal.some((c) => c.auto && proved.has(`${step.id}:${c.id}`));
  const complete = total > 0 && personalOk === personal.length && (org.length === 0 || bestOrg === org.length);
  return { done: manual || complete, answered, total, evidenced: auto || orgEvidenced };
}

export interface Placement {
  states: StepState[];
  doneCount: number;
  total: number;
  /** The step to work on now. */
  current: RoadmapStep | null;
  /** 1-based number of the current step (total + 1 when finished). */
  number: number;
  /** The furthest step GitHub shows activity for, beyond setting up; null when none. */
  detected: RoadmapStep | null;
  /** Steps behind the current one that are not done: answer their questions to be sure nothing was skipped. */
  crossCheck: string[];
}

/** Where a student really is: the first step not done, or further when their own activity shows they are past it. */
export function placementOf(roadmap: Roadmap, ev: Evidence, ticks: Ticks): Placement {
  const steps = roadmap.steps;
  const states = steps.map((s) => stepState(s, ev, ticks));
  // Setting up proves nothing about level; only later evidence moves someone along.
  let detectedIdx = -1;
  states.forEach((st, i) => { if (st.evidenced && steps[i].id !== 'setup') detectedIdx = i; });
  const firstOpen = states.findIndex((st) => !st.done);
  let currentIdx = firstOpen;
  if (detectedIdx > firstOpen && firstOpen !== -1) {
    const after = states.findIndex((st, i) => i >= detectedIdx && !st.done);
    currentIdx = after;
  }
  const crossCheck = currentIdx === -1
    ? []
    : steps.filter((s, i) => i < currentIdx && !states[i].done).map((s) => s.id);
  return {
    states,
    doneCount: states.filter((s) => s.done).length,
    total: steps.length,
    current: currentIdx === -1 ? null : steps[currentIdx],
    number: currentIdx === -1 ? steps.length + 1 : currentIdx + 1,
    detected: detectedIdx === -1 ? null : steps[detectedIdx],
    crossCheck,
  };
}

// ─── Cleaning what the browser sends ──────────────────────────────────────────

const PERSONAL_IDS = new Set(
  Object.entries(PERSONAL_CHECKS).flatMap(([s, cs]) => cs.filter((c) => !c.proofOnly).map((c) => `${s}:${c.id}`)),
);
const ORG_TICKABLE = new Set(ORG_CHECKS.filter((c) => !c.proofOnly).map((c) => c.id));
const ORG_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,59})$/;

/** Personal checkpoint ids, known and tickable ones only, once each. Null when not a list. */
export function cleanChecks(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return [...new Set(raw.filter((x): x is string => typeof x === 'string' && PERSONAL_IDS.has(x)))];
}

/** One organisation's ticked checkpoints; proof-only ones are dropped. Null when malformed. */
export function cleanOrgChecks(org: unknown, raw: unknown): { org: string; checks: string[] } | null {
  if (typeof org !== 'string' || !ORG_RE.test(org) || !Array.isArray(raw)) return null;
  const checks = ORG_CHECKS.filter((c) => ORG_TICKABLE.has(c.id) && raw.includes(c.id)).map((c) => c.id);
  return { org: org.toLowerCase(), checks };
}
