import { describe, expect, it } from 'vitest';
import { MAX_ACTIVE, activeClaimsOf, boardStats, canClaim, evidenceUrl, normalisePrUrl, parseIssues, toRow, type BoardIssue, type Claim, parseProjects } from './board';

const issue = (id: string, repo = 'org/repo'): BoardIssue => ({ id, org: 'org', orgName: 'Org', repo, sha: 'abc', kind: 'typos', title: 't', difficulty: 'easy', labels: ['docs'], why: '', fix: '', evidence: [], count: 0 });
const claim = (issueId: string, githubId: number, status: Claim['status'] = 'claimed'): Claim => ({ issueId, githubId, login: `u${githubId}`, status, claimedAt: '2026-12-01T00:00:00Z' });

describe('canClaim', () => {
  it('lets a student take an open issue', () => {
    expect(canClaim(issue('a'), false, [], 1)).toEqual({ ok: true });
  });
  it('refuses an issue someone else holds, naming them', () => {
    const r = canClaim(issue('a'), false, [claim('a', 2)], 1);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain('@u2');
  });
  it('refuses a solved issue and a removed or unknown one', () => {
    expect(canClaim(issue('a'), false, [claim('a', 2, 'solved')], 1).ok).toBe(false);
    expect(canClaim(issue('a'), true, [], 1)).toMatchObject({ ok: false, status: 404 });
    expect(canClaim(undefined, false, [], 1)).toMatchObject({ ok: false, status: 404 });
  });
  it(`stops at ${MAX_ACTIVE} open claims, counting submitted ones`, () => {
    const held = [claim('a', 1), claim('b', 1, 'submitted'), claim('c', 1)];
    expect(canClaim(issue('d'), false, held, 1)).toMatchObject({ ok: false, status: 409 });
    expect(canClaim(issue('d'), false, held, 2)).toEqual({ ok: true });
  });
  it('frees a slot when an admin closes one', () => {
    const held = [claim('a', 1, 'solved'), claim('b', 1, 'submitted'), claim('c', 1)];
    expect(activeClaimsOf(held, 1)).toHaveLength(2);
    expect(canClaim(issue('d'), false, held, 1)).toEqual({ ok: true });
  });
});

describe('normalisePrUrl', () => {
  it('accepts a pull request on the issue repository, in any case, and trims extras', () => {
    expect(normalisePrUrl(' https://github.com/Org/Repo/pull/12/files?x=1 ', 'org/repo')).toBe('https://github.com/Org/Repo/pull/12');
  });
  it('rejects other repositories, issues and other hosts', () => {
    expect(normalisePrUrl('https://github.com/me/repo/pull/12', 'org/repo')).toBeNull();
    expect(normalisePrUrl('https://github.com/org/repo/issues/12', 'org/repo')).toBeNull();
    expect(normalisePrUrl('https://evil.example/github.com/org/repo/pull/1', 'org/repo')).toBeNull();
    expect(normalisePrUrl(undefined, 'org/repo')).toBeNull();
  });
});

describe('rows and stats', () => {
  it('marks the viewer’s own claims and never leaks ids', () => {
    const row = toRow(issue('a'), { ...claim('a', 7, 'submitted'), prUrl: 'https://github.com/org/repo/pull/1' }, 7);
    expect(row).toMatchObject({ state: 'submitted', by: 'u7', mine: true, prUrl: 'https://github.com/org/repo/pull/1' });
    expect(JSON.stringify(row)).not.toContain('githubId');
    expect(toRow(issue('a'), claim('a', 7), 8).mine).toBeUndefined();
    expect(toRow(issue('a'), undefined, 8).state).toBe('open');
  });
  it('counts the board', () => {
    expect(boardStats(10, [claim('a', 1), claim('b', 1, 'submitted'), claim('c', 2, 'solved')])).toEqual({ total: 10, open: 7, claimed: 1, submitted: 1, solved: 1, students: 2 });
  });
  it('links evidence to the line at the scanned commit', () => {
    expect(evidenceUrl({ repo: 'org/repo', sha: 'abc' }, { path: 'docs/a b.md', line: 4, text: '' })).toBe('https://github.com/org/repo/blob/abc/docs/a%20b.md#L4');
    expect(evidenceUrl({ repo: 'org/repo', sha: 'abc' }, { path: 'example.org', line: 0, text: '', url: 'https://example.org/' })).toBe('https://example.org/');
    expect(evidenceUrl({ repo: 'org/repo', sha: 'abc' }, { path: 'x', line: 1, text: '', url: 'javascript:alert(1)' })).toContain('https://github.com/org/repo/blob/');
  });
});

describe('parseIssues', () => {
  const good = { id: 'x1', org: 'org', orgName: 'Org', repo: 'org/repo', sha: 'abc', kind: 'typos', title: 'T', difficulty: 'easy', labels: ['docs'], why: 'w', fix: 'f', evidence: [{ path: 'README.md', line: 3, text: 'teh' }] };
  it('accepts the build script output and fills count from the evidence', () => {
    const r = parseIssues([good, { ...good, id: 'x2', proof: 'live', liveUrl: 'https://example.org', count: 9 }]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.issues.map((i) => i.count)).toEqual([1, 9]);
      expect(r.issues[1]).toMatchObject({ proof: 'live', liveUrl: 'https://example.org' });
      expect(r.issues[0]).not.toHaveProperty('proof');
    }
  });
  it('names the first problem', () => {
    expect(parseIssues({})).toMatchObject({ ok: false, error: 'Expected a JSON array of issues.' });
    expect(parseIssues([{ ...good, title: '' }])).toMatchObject({ ok: false, error: 'Issue 1 (x1) is missing "title".' });
    expect(parseIssues([{ ...good, repo: 'nope' }])).toMatchObject({ ok: false, error: 'Issue 1 (x1): repo must be owner/name.' });
    expect(parseIssues([{ ...good, difficulty: 'brutal' }])).toMatchObject({ ok: false, error: 'Issue 1 (x1): difficulty must be easy, medium or hard.' });
    expect(parseIssues([good, good])).toMatchObject({ ok: false, error: 'Issue 2 (x1): duplicate id.' });
    expect(parseIssues([{ ...good, evidence: [{ path: 'a' }] }])).toMatchObject({ ok: false, error: 'Issue 1 (x1): each evidence entry needs path, line and text.' });
  });
});

describe('parseProjects', () => {
  const base = { id: 'p1', org: 'acme', orgName: 'Acme', title: 'A plugin' };

  it('keeps a full project and fills the optional parts with empty values', () => {
    const r = parseProjects([{ ...base, repo: 'acme/tool', reportUrl: 'https://example.org/report', pending: ['run it in the GUI'], checked: true, prs: { merged: 33, closed: 104, open: 12 }, rules: ['Needs a CLA.'] }, { ...base, id: 'p2' }]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.projects[0]).toMatchObject({ repo: 'acme/tool', pending: ['run it in the GUI'], checked: true, prs: { merged: 33, closed: 104, open: 12 }, rules: ['Needs a CLA.'] });
    expect(r.projects[1]).toMatchObject({ repo: '', pending: [], done: [], howTo: [], closedWhy: [], checked: false });
    expect(r.projects[1].prs).toBeUndefined();
  });

  it('refuses a list that is not an array, a duplicate id, a bad repo and a non-web report link', () => {
    expect(parseProjects({}).ok).toBe(false);
    expect(parseProjects([base, base]).ok).toBe(false);
    expect(parseProjects([{ ...base, repo: 'not a repo' }]).ok).toBe(false);
    expect(parseProjects([{ ...base, reportUrl: 'javascript:alert(1)' }]).ok).toBe(false);
    expect(parseProjects([{ ...base, title: '' }]).ok).toBe(false);
  });
});
