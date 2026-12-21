import { describe, it, expect, vi } from 'vitest';
vi.mock('./kv', () => {
  let mem: Record<string, unknown> = {};
  return {
    kvConfigured: () => false,
    kvPipeline: vi.fn(),
    kvGet: vi.fn(async (k: string) => mem[k] ?? null),
    kvSet: vi.fn(async (k: string, v: unknown) => { mem[k] = JSON.parse(JSON.stringify(v)); return true; }),
    kvDel: vi.fn(async (k: string) => { delete mem[k]; return true; }),
    __reset: () => { mem = {}; },
  };
});
import { adminAct, claimIssue, forgetIssuesMemory, getClaims, getIssue, getIssues, putIssues, releaseIssue, submitPr } from './kv-board';
const kv = await import('./kv');
const ISSUES = ['a', 'b', 'c', 'd'].map((id) => ({ id, org: 'org', orgName: 'Org', repo: 'org/repo', sha: 'abc', kind: 'typos', title: id, difficulty: 'easy' as const, labels: ['docs'], why: '', fix: '', evidence: [], count: 0 }));
const reset = async () => {
  (kv as unknown as { __reset: () => void }).__reset();
  forgetIssuesMemory();
  await putIssues(ISSUES);
};
const asha = { id: 1, login: 'asha' };
const ravi = { id: 2, login: 'ravi' };

describe('issue board store', () => {
  it('gives an issue to one student only, even when two ask at once', async () => {
    await reset();
    const [x, y] = await Promise.all([claimIssue('a', asha), claimIssue('a', ravi)]);
    expect([x.ok, y.ok].filter(Boolean)).toHaveLength(1);
    expect((await getClaims()).claims).toHaveLength(1);
  });

  it('holds a student to three until an admin closes one', async () => {
    await reset();
    for (const id of ['a', 'b', 'c']) expect((await claimIssue(id, asha)).ok).toBe(true);
    expect(await claimIssue('d', asha)).toMatchObject({ ok: false, status: 409 });

    expect(await submitPr('a', asha.id, 'https://github.com/someone/else/pull/3')).toMatchObject({ ok: false, status: 400 });
    expect(await submitPr('a', ravi.id, 'https://github.com/org/repo/pull/3')).toMatchObject({ ok: false, status: 404 });
    expect(await submitPr('a', asha.id, 'https://github.com/org/repo/pull/3')).toMatchObject({ ok: true, claim: { status: 'submitted', prUrl: 'https://github.com/org/repo/pull/3' } });
    // a submitted pull request still occupies the slot
    expect((await claimIssue('d', asha)).ok).toBe(false);

    expect(await adminAct('close', 'a')).toMatchObject({ ok: true, claim: { status: 'solved' } });
    expect((await claimIssue('d', asha)).ok).toBe(true);
    // solved issues stay with their solver
    expect((await releaseIssue('a', asha.id)).ok).toBe(false);
    expect((await claimIssue('a', ravi)).ok).toBe(false);
  });

  it('lets the holder release, and nobody else', async () => {
    await reset();
    await claimIssue('a', asha);
    expect((await releaseIssue('a', ravi.id)).ok).toBe(false);
    expect((await releaseIssue('a', asha.id)).ok).toBe(true);
    expect((await claimIssue('a', ravi)).ok).toBe(true);
  });

  it('admin can reopen, take an issue back, and remove an invalid one', async () => {
    await reset();
    await claimIssue('a', asha);
    await submitPr('a', asha.id, 'https://github.com/org/repo/pull/9');
    await adminAct('close', 'a');
    expect(await adminAct('reopen', 'a')).toMatchObject({ ok: true, claim: { status: 'submitted' } });
    expect((await adminAct('release', 'a')).ok).toBe(true);
    expect((await getClaims()).claims).toHaveLength(0);

    await claimIssue('b', asha);
    expect((await adminAct('remove', 'b', 'already fixed upstream')).ok).toBe(true);
    const state = await getClaims();
    expect(state.claims).toHaveLength(0);
    expect(state.removed).toEqual({ b: 'already fixed upstream' });
    expect(await claimIssue('b', ravi)).toMatchObject({ ok: false, status: 404 });
    await adminAct('restore', 'b');
    expect((await claimIssue('b', ravi)).ok).toBe(true);
    expect(await adminAct('close', 'zzz')).toMatchObject({ ok: false, status: 404 });
  });
});

describe('issue list', () => {
  it('is replaced by an upload and read back from the store, not the build', async () => {
    await reset();
    expect((await getIssues()).map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
    expect((await getIssue('b'))?.title).toBe('b');
    expect(await putIssues([{ ...ISSUES[0], id: 'z', title: 'new' }])).toBe(true);
    expect((await getIssues()).map((i) => i.id)).toEqual(['z']);
    expect(await getIssue('a')).toBeUndefined();
    // a claim on an issue that left the list cannot be made
    expect(await claimIssue('a', asha)).toMatchObject({ ok: false, status: 404 });
  });
});
