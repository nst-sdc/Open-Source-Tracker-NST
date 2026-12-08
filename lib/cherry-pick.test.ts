import { describe, it, expect, vi } from 'vitest';
vi.mock('./kv', () => ({ kvGet: vi.fn(async () => null), kvSet: vi.fn(async () => true) }));
import { matchLanded, candidates, carryForwardLanded, applyCherryPicks, LOOKBACK_DAYS, RECHECK_DAYS } from './cherry-pick';
import type { StudentPR } from './github';

const NOW = Date.UTC(2026, 10, 30);
const pr = (id: number, repo: string, created: string, closed?: string, merged?: string): StudentPR =>
  ({ id, number: id, repository_url: `https://api.github.com/repos/${repo}`, created_at: created, closed_at: closed ?? null, state: closed || merged ? 'closed' : 'open', pull_request: { merged_at: merged ?? null, html_url: '' } }) as never;
const bc = (sha: string, message: string, date: string) => ({ sha, message, html_url: `https://github.com/x/y/commit/${sha}`, date });
const FULL = 'abcdef0123456789abcdef0123456789abcdef01';

describe('matchLanded', () => {
  it('matches a cherry-pick trailer naming a PR commit, full or abbreviated', () => {
    const branch = [bc('b1', `fix: thing\n\n(cherry picked from commit ${FULL})`, '2026-11-20T00:00:00Z')];
    expect(matchLanded([{ sha: FULL, message: 'fix: thing' }], branch, '2026-11-19T00:00:00Z')).toMatchObject({ via: 'cherry-pick', sha: 'b1' });
    expect(matchLanded([{ sha: FULL.slice(0, 7), message: 'x' }], branch, '2026-11-19T00:00:00Z')?.via).toBe('cherry-pick');
  });
  it('matches the same SHA pushed as-is, then a same first line only after the PR was opened', () => {
    const branch = [bc('s1', 'perf(cluster): avoid copy', '2026-11-10T00:00:00Z'), bc('s2', 'perf(cluster): avoid copy', '2026-11-21T00:00:00Z')];
    expect(matchLanded([{ sha: 's1', message: 'anything' }], branch, '2026-11-19T00:00:00Z')).toMatchObject({ via: 'push', sha: 's1' });
    expect(matchLanded([{ sha: 'p9', message: 'perf(cluster): avoid copy\n\nbody' }], branch, '2026-11-19T00:00:00Z')).toMatchObject({ via: 'same-title', sha: 's2' });
    expect(matchLanded([{ sha: 'p9', message: 'perf(cluster): avoid copy' }], [branch[0]], '2026-11-19T00:00:00Z')).toBeNull();
  });
  it('ignores short titles that would match by accident', () => {
    expect(matchLanded([{ sha: 'p1', message: 'fix typo' }], [bc('b', 'fix typo', '2026-11-20T00:00:00Z')], '2026-11-19T00:00:00Z')).toBeNull();
  });
});

describe('candidates and carry-forward', () => {
  it('keeps recent closed-unmerged PRs with a repo, newest first', () => {
    const old = new Date(NOW - (LOOKBACK_DAYS + 1) * 86_400_000).toISOString();
    const list = [pr(1, 'a/b', '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z'), pr(2, 'a/b', '2026-11-01T00:00:00Z', '2026-11-20T00:00:00Z'), pr(3, 'a/b', '2026-11-01T00:00:00Z', undefined, '2026-11-03T00:00:00Z'), pr(4, 'a/b', '2026-11-01T00:00:00Z'), pr(5, 'a/b', '2025-01-01T00:00:00Z', old)];
    expect(candidates(list, NOW).map((p) => p.id)).toEqual([2, 1]);
  });
  it('copies an earlier verdict by PR id and sets merged_at from it', () => {
    const fresh = [pr(7, 'a/b', '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z')];
    const prev = { prs: [{ ...pr(7, 'a/b', '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z'), landed: { via: 'cherry-pick', sha: 'c', html_url: '', at: '2026-11-02T05:00:00Z' }, pull_request: { merged_at: '2026-11-02T05:00:00Z', html_url: '' } }] } as never;
    expect(carryForwardLanded(fresh, prev)).toBe(1);
    expect(fresh[0].pull_request.merged_at).toBe('2026-11-02T05:00:00Z');
    expect(candidates(fresh, NOW)).toEqual([]);
  });
});

describe('applyCherryPicks', () => {
  it('reads the branch once per repo, the PR commits per candidate, and marks the ones found', async () => {
    const calls: string[] = [];
    const getJson = async (path: string) => {
      calls.push(path);
      if (path.startsWith('/repos/g/r/commits')) return [{ sha: 'L1', html_url: 'u1', commit: { message: `fix(export): coerce ids\n\n(cherry picked from commit ${FULL})`, committer: { date: '2026-11-28T20:00:00Z' } } }];
      if (path.startsWith('/repos/g/r/pulls/10/commits')) return [{ sha: FULL, commit: { message: 'fix(export): coerce ids' } }];
      if (path.startsWith('/repos/g/r/pulls/11/commits')) return [{ sha: 'zzz', commit: { message: 'docs: unrelated change here' } }];
      if (path.startsWith('/repos/q/none/commits')) return [];
      return null;
    };
    const prs = [pr(10, 'g/r', '2026-11-27T00:00:00Z', '2026-11-28T20:40:00Z'), pr(11, 'g/r', '2026-11-27T00:00:00Z', '2026-11-28T20:41:00Z'), pr(12, 'q/none', '2026-11-27T00:00:00Z', '2026-11-28T00:00:00Z')];
    const n = await applyCherryPicks(prs, 'gaurav', { getJson, nowMs: NOW });
    expect(n).toBe(1);
    expect(prs[0].landed).toMatchObject({ via: 'cherry-pick', sha: 'L1' });
    expect(prs[0].pull_request.merged_at).toBe('2026-11-28T20:00:00Z');
    expect(prs[0].state).toBe('closed');
    expect(prs[1].landed).toBeUndefined();
    expect(calls.filter((c) => c.includes('/commits?author=gaurav')).length).toBe(2); // one per repo
    expect(calls.some((c) => c.includes('/pulls/12/'))).toBe(false); // no commits in that repo, no lookup
  });
});

describe('checked-not-landed PRs are not re-read every refresh', () => {
  it('marks a checked PR and skips it next time, so the second refresh makes no calls', async () => {
    const calls: string[] = [];
    const getJson = async (path: string) => {
      calls.push(path);
      if (path.startsWith('/repos/g/r/commits')) return [{ sha: 'L1', html_url: 'u1', commit: { message: 'docs: something else', committer: { date: '2026-11-28T20:00:00Z' } } }];
      if (path.startsWith('/repos/g/r/pulls/')) return [{ sha: 'zzz', commit: { message: 'fix(export): coerce ids' } }];
      if (path.startsWith('/repos/q/none/commits')) return [];
      return null;
    };
    const prs = [pr(10, 'g/r', '2026-11-27T00:00:00Z', '2026-11-28T20:40:00Z'), pr(12, 'q/none', '2026-11-27T00:00:00Z', '2026-11-28T00:00:00Z')];
    expect(await applyCherryPicks(prs, 'gaurav', { getJson, nowMs: NOW })).toBe(0);
    expect(prs[0].landedCheckedAt).toBe(new Date(NOW).toISOString());
    expect(prs[1].landedCheckedAt).toBe(new Date(NOW).toISOString()); // no commits in that repo counts as checked
    const first = calls.length;
    expect(first).toBeGreaterThan(0);

    // Next refresh: fresh search results, verdicts carried from the cache.
    const again = [pr(10, 'g/r', '2026-11-27T00:00:00Z', '2026-11-28T20:40:00Z'), pr(12, 'q/none', '2026-11-27T00:00:00Z', '2026-11-28T00:00:00Z')];
    expect(await applyCherryPicks(again, 'gaurav', { getJson, nowMs: NOW + 3_600_000, previous: { prs } })).toBe(0);
    expect(calls.length).toBe(first);
    expect(again[0].landedCheckedAt).toBe(prs[0].landedCheckedAt);
  });

  it('looks again after RECHECK_DAYS, and never remembers a read that failed', async () => {
    const stale = pr(10, 'g/r', '2026-11-27T00:00:00Z', '2026-11-28T20:40:00Z');
    stale.landedCheckedAt = new Date(NOW - (RECHECK_DAYS + 1) * 86_400_000).toISOString();
    const fresh = pr(11, 'g/r', '2026-11-27T00:00:00Z', '2026-11-28T20:40:00Z');
    fresh.landedCheckedAt = new Date(NOW - 86_400_000).toISOString();
    expect(candidates([stale, fresh], NOW).map((p) => p.number)).toEqual([10]);

    const failing = [pr(10, 'g/r', '2026-11-27T00:00:00Z', '2026-11-28T20:40:00Z')];
    expect(await applyCherryPicks(failing, 'gaurav', { getJson: async () => null, nowMs: NOW })).toBe(0);
    expect(failing[0].landedCheckedAt).toBeUndefined();
  });
});

describe('isCherryPickEnabled', () => {
  it('is on by default and off only when CHERRY_PICK_DISABLED is exactly "1"', async () => {
    const { isCherryPickEnabled } = await import('./cherry-pick');
    const prev = process.env.CHERRY_PICK_DISABLED;
    try {
      delete process.env.CHERRY_PICK_DISABLED;
      expect(isCherryPickEnabled()).toBe(true);
      process.env.CHERRY_PICK_DISABLED = '';
      expect(isCherryPickEnabled()).toBe(true);
      process.env.CHERRY_PICK_DISABLED = '1';
      expect(isCherryPickEnabled()).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.CHERRY_PICK_DISABLED;
      else process.env.CHERRY_PICK_DISABLED = prev;
    }
  });
});
