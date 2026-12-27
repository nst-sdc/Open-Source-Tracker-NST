import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROADMAPS, findRoadmap } from './roadmap';
import {
  ORG_CHECKS, PERSONAL_CHECKS, buildEvidence, checkHref, cleanChecks, cleanOrgChecks, describeOrg,
  ownerOf, placementOf, stepState, NO_TICKS, EMPTY_EVIDENCE, MAX_TRACKED_ORGS, type ActivityItem,
} from './roadmap-checks';
import { withChecks, withDone, withOrgChecks, MAX_CHECKLIST_ORGS } from './roadmap-progress-shared';

const gsoc = findRoadmap('gsoc');
const pr = (owner: string, createdAt: string, merged = false): ActivityItem => ({ owner, createdAt, merged });
const base = { login: 'asha', signedIn: true, onRoster: true, chosen: [] as { login: string; name: string }[], prs: [] as ActivityItem[], issues: [] as ActivityItem[] };

describe('checkpoint definitions', () => {
  it('belong to steps every roadmap has, with unique ids', () => {
    const ids = ORG_CHECKS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of ROADMAPS) {
      const steps = new Set(r.steps.map((s) => s.id));
      for (const c of ORG_CHECKS) expect(steps.has(c.step), `${r.id}: ${c.step}`).toBe(true);
      for (const s of Object.keys(PERSONAL_CHECKS)) expect(steps.has(s), `${r.id}: ${s}`).toBe(true);
    }
  });

  it('ask about everything a contributor should know about an organisation', () => {
    const ids = new Set(ORG_CHECKS.map((c) => c.id));
    for (const want of ['builds', 'stack', 'guide', 'local', 'channel', 'maintainers', 'read-closed', 'read-merged', 'pr', 'merged']) expect(ids.has(want), want).toBe(true);
  });

  it('link only to tracker pages that exist', () => {
    for (const c of ORG_CHECKS) {
      if (!c.link?.href.startsWith('/')) continue;
      const page = c.link.href.split(/[?#]/)[0].replace(/^\//, '');
      expect(existsSync(path.join(process.cwd(), 'app', page, 'page.tsx')), c.id).toBe(true);
    }
  });

  it('fills the organisation into links', () => {
    const closed = ORG_CHECKS.find((c) => c.id === 'read-closed')!;
    expect(checkHref(closed.link!, 'sympy')).toContain('org%3Asympy+is%3Apr+is%3Aclosed+is%3Aunmerged');
  });
});

describe('evidence', () => {
  it('reads the owner of an API repository URL', () => {
    expect(ownerOf('https://api.github.com/repos/SymPy/sympy')).toBe('sympy');
    expect(ownerOf('nonsense')).toBeNull();
  });

  it('proves personal checkpoints from sign-in, the roster, pull requests and choices', () => {
    expect(buildEvidence({ ...base, onRoster: false }).proved).toEqual(['setup:github']);
    const ev = buildEvidence({ ...base, prs: [pr('sympy', '2026-11-01')], chosen: [{ login: 'sympy', name: 'SymPy' }] });
    expect(ev.proved).toEqual(['setup:github', 'setup:tracker', 'setup:git-loop', 'find-orgs:shortlist']);
  });

  it('ignores the student\'s own repositories and the tracker\'s organisation', () => {
    const ev = buildEvidence({ ...base, prs: [pr('asha', '2026-11-01', true), pr('nst-sdc', '2026-11-01', true)] });
    expect(ev.prs).toBe(0);
    expect(ev.orgs).toEqual([]);
    expect(ev.proved).not.toContain('setup:git-loop');
  });

  it('proves organisation checkpoints per organisation', () => {
    const ev = buildEvidence({
      ...base,
      chosen: [{ login: 'MDAnalysis', name: 'MDAnalysis' }],
      prs: [pr('sympy', '2026-09-03', true), pr('sympy', '2026-10-03', true), pr('sympy', '2026-11-03')],
      issues: [pr('sympy', '2026-11-20')],
    });
    // Chosen first (even with no activity), then organisations from activity.
    expect(ev.orgs.map((o) => [o.login, o.chosen])).toEqual([['MDAnalysis', true], ['sympy', false]]);
    expect(ev.orgs[0].proved).toEqual([]);
    expect(ev.orgs[1]).toMatchObject({ prs: 3, merged: 2, issues: 1, months: 3, proved: ['issue', 'pr', 'merged', 'steady'] });
    expect(describeOrg(ev.orgs[1])).toBe('3 PRs (2 merged), 1 issue');
  });

  it('keeps at most a handful of organisations', () => {
    const prs = Array.from({ length: 20 }, (_, i) => pr(`org${i}`, '2026-11-01'));
    expect(buildEvidence({ ...base, prs }).orgs).toHaveLength(MAX_TRACKED_ORGS);
  });
});

describe('placement', () => {
  it('starts a newcomer on the first step', () => {
    const p = placementOf(gsoc, EMPTY_EVIDENCE, NO_TICKS);
    expect(p.current?.id).toBe('setup');
    expect(p.detected).toBeNull();
    expect(p.crossCheck).toEqual([]);
  });

  it('finishes a step once every checkpoint is answered for one organisation', () => {
    const ev = buildEvidence({ ...base, chosen: [{ login: 'sympy', name: 'SymPy' }] });
    const judge = gsoc.steps.find((s) => s.id === 'judge')!;
    expect(stepState(judge, ev, NO_TICKS).done).toBe(false);
    const ticks = { ...NO_TICKS, orgChecks: { sympy: ['builds', 'stack', 'active'] } };
    expect(stepState(judge, ev, ticks)).toMatchObject({ done: false, answered: 3, total: 5 });
    expect(stepState(judge, ev, { ...NO_TICKS, orgChecks: { sympy: ['builds', 'stack', 'active', 'history', 'ideas'] } }).done).toBe(true);
  });

  it('places a contributor at the level their pull requests show, and asks them to cross-check what they skipped', () => {
    const ev = buildEvidence({ ...base, prs: [pr('sympy', '2026-10-01', true), pr('sympy', '2026-11-01', true)] });
    const p = placementOf(gsoc, ev, NO_TICKS);
    expect(p.detected?.id).toBe('review-loop');
    expect(p.current?.id).toBe('review-loop');
    // setup is complete from evidence; everything between it and the merge is still unanswered.
    expect(p.crossCheck).toEqual(['dojo', 'find-orgs', 'judge', 'get-inside', 'run-it', 'read-code', 'fit-role', 'triage', 'first-pr']);
  });

  it('moves someone with three merges to bigger work', () => {
    const ev = buildEvidence({ ...base, prs: ['2026-09-01', '2026-10-01', '2026-11-01'].map((d) => pr('sympy', d, true)) });
    expect(ev.orgs[0].proved).toEqual(expect.arrayContaining(['pr', 'merged', 'merged3', 'steady']));
    const p = placementOf(gsoc, ev, NO_TICKS);
    // Steady activity is proof for the help-others stop, the furthest one with evidence.
    expect(p.detected?.id).toBe('help-beyond-prs');
    expect(p.crossCheck).toContain('level-up');
  });

  it('gives every step a reality check and a cleared-when line in the shared journey', () => {
    for (const s of gsoc.steps.slice(0, 12)) {
      expect(s.reality?.length, s.id).toBeGreaterThan(0);
      expect(s.doneWhen, s.id).toBeTruthy();
    }
  });

  it('never lets setting up alone move anyone along', () => {
    const ev = buildEvidence({ ...base });
    expect(placementOf(gsoc, ev, NO_TICKS).detected).toBeNull();
  });

  it('still honours steps marked done by hand', () => {
    const p = placementOf(gsoc, EMPTY_EVIDENCE, { ...NO_TICKS, done: ['setup', 'dojo', 'find-orgs'] });
    expect(p.current?.id).toBe('judge');
    expect(p.doneCount).toBe(3);
  });
});

describe('cleaning and storing ticks', () => {
  it('keeps only known personal checkpoints', () => {
    expect(cleanChecks(['setup:github', 'setup:github', 'made:up', 3])).toEqual(['setup:github']);
    expect(cleanChecks('setup:github')).toBeNull();
  });

  it('keeps only tickable organisation checkpoints; GitHub alone proves a pull request', () => {
    expect(cleanOrgChecks('SymPy', ['builds', 'pr', 'merged', 'nope'])).toEqual({ org: 'sympy', checks: ['builds'] });
    expect(cleanOrgChecks('../etc', ['builds'])).toBeNull();
    expect(cleanOrgChecks('sympy', 'builds')).toBeNull();
  });

  it('stores checkpoints next to steps without losing either', () => {
    const who = { github: 'asha' };
    const t = new Date('2026-12-20T00:00:00Z');
    let p = withDone(null, who, 'gsoc', ['setup'], t);
    p = withChecks(p, who, ['setup:github'], t);
    p = withOrgChecks(p, who, 'sympy', ['builds'], t);
    expect(p).toMatchObject({ program: 'gsoc', done: { gsoc: ['setup'] }, checks: ['setup:github'], orgChecks: { sympy: ['builds'] } });
    p = withOrgChecks(p, who, 'sympy', [], t);
    expect(p.orgChecks).toEqual({});
    expect(withOrgChecks(null, who, 'x', ['builds'], t).program).toBe(ROADMAPS[0].id);
  });

  it('caps how many organisations keep a checklist', () => {
    const who = { github: 'asha' };
    const t = new Date();
    let p = withChecks(null, who, [], t);
    for (let i = 0; i < MAX_CHECKLIST_ORGS + 3; i++) p = withOrgChecks(p, who, `org${i}`, ['builds'], t);
    expect(Object.keys(p.orgChecks ?? {})).toHaveLength(MAX_CHECKLIST_ORGS);
    expect(p.orgChecks).toHaveProperty(`org${MAX_CHECKLIST_ORGS + 2}`);
  });
});

describe('walkthroughs', () => {
  it('exist for every checkpoint that offers one', async () => {
    const { WALKTHROUGHS } = await import('./roadmap-walkthroughs');
    const { PERSONAL_CHECKS, ORG_CHECKS } = await import('./roadmap-checks');
    const guided = [
      ...Object.entries(PERSONAL_CHECKS).flatMap(([step, cs]) => cs.filter((c) => c.guide).map(() => step)),
      ...ORG_CHECKS.filter((c) => c.guide).map((c) => c.step),
    ];
    expect(guided.length).toBeGreaterThan(0);
    for (const step of guided) expect(WALKTHROUGHS[step], step).toBeDefined();
    for (const w of Object.values(WALKTHROUGHS)) expect(w.steps.length).toBeGreaterThan(3);
  });

describe('Open Source Dojo evidence', () => {
  const base = { login: 'ada', signedIn: true, onRoster: true, chosen: [], prs: [], issues: [] };

  it('ticks merged quests, and quest 1 proves the git loop', () => {
    const ev = buildEvidence({ ...base, dojo: [2, 1, 1] });
    expect(ev.dojo).toEqual([1, 2]);
    expect(ev.proved).toEqual(expect.arrayContaining(['setup:git-loop', 'dojo:q1', 'dojo:q2']));
    expect(ev.proved).not.toContain('dojo:q3');
    expect(buildEvidence(base).dojo).toEqual([]);
  });

  it('never accepts dojo quests ticked by hand', () => {
    expect(cleanChecks(['dojo:q1', 'setup:github'])).toEqual(['setup:github']);
  });
});
});
