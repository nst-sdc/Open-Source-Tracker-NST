import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const store = new Map<string, unknown>();
vi.mock('./kv', () => ({
  kvGet: vi.fn(async (k: string) => store.get(k) ?? null),
  kvSet: vi.fn(async (k: string, v: unknown) => { store.set(k, v); }),
}));
vi.mock('./github', () => ({ getGitHubToken: () => 'test-token' }));

import { EMPTY_DOJO, dojoQuestsOf, fetchNewPulls, foldPulls, questsOf, readDojo, type DojoPull } from './dojo';

const pr = (login: string, labels: string[], merged = true, updated = '2026-12-20T10:00:00Z'): DojoPull => ({
  user: { login }, merged_at: merged ? updated : null, updated_at: updated, labels: labels.map((name) => ({ name })),
});

describe('questsOf', () => {
  it('reads quest labels from merged pull requests only', () => {
    expect(questsOf(pr('ada', ['quest-2', 'docs']))).toEqual([2]);
    expect(questsOf(pr('ada', ['quest-2'], false))).toEqual([]);
    expect(questsOf(pr('ada', ['quest-0', 'quest-7', 'quest-x']))).toEqual([]);
  });
});

describe('foldPulls', () => {
  it('collects quests per lowercased login, once each, and tracks the newest update', () => {
    const c = foldPulls(EMPTY_DOJO, [
      pr('Ada-Dev', ['quest-2'], true, '2026-12-20T10:00:00Z'),
      pr('ada-dev', ['quest-1'], true, '2026-12-19T10:00:00Z'),
      pr('ada-dev', ['quest-1'], true, '2026-12-18T10:00:00Z'),
      pr('bob', ['quest-1'], false, '2026-12-21T10:00:00Z'),
    ]);
    expect(c.byLogin).toEqual({ 'ada-dev': [1, 2] });
    expect(c.newest).toBe('2026-12-21T10:00:00Z');
    expect(dojoQuestsOf(c, 'ADA-DEV')).toEqual([1, 2]);
    expect(dojoQuestsOf(c, 'nobody')).toEqual([]);
  });
});

describe('fetchNewPulls and readDojo', () => {
  const realFetch = globalThis.fetch;
  let calls: string[];
  beforeEach(() => { store.clear(); calls = []; });
  afterEach(() => { globalThis.fetch = realFetch; });

  const serve = (pages: DojoPull[][], status = 200) => {
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      calls.push(u);
      const page = Number(new URL(u).searchParams.get('page'));
      return new Response(JSON.stringify(pages[page - 1] ?? []), { status });
    }) as typeof fetch;
  };

  it('stops at pull requests it has already seen', async () => {
    const full = Array.from({ length: 100 }, (_, i) => pr(`u${i}`, ['quest-1'], true, `2026-12-20T10:${String(99 - i).padStart(2, '0')}:00Z`));
    serve([full, full]);
    const out = await fetchNewPulls({ ...EMPTY_DOJO, newest: '2026-12-20T10:50:00Z' }, 't');
    expect(calls).toHaveLength(1);
    expect(out).toHaveLength(100);
  });

  it('returns null when GitHub cannot be read', async () => {
    serve([], 503);
    expect(await fetchNewPulls(EMPTY_DOJO, 't')).toBeNull();
  });

  it('refreshes at most every ten minutes and keeps the last good copy on failure', async () => {
    serve([[pr('ada', ['quest-1'])]]);
    const t0 = 1_000_000_000_000;
    expect((await readDojo(t0)).byLogin).toEqual({ ada: [1] });
    await readDojo(t0 + 60_000);
    expect(calls).toHaveLength(1);
    serve([], 503);
    const later = await readDojo(t0 + 11 * 60_000);
    expect(later.byLogin).toEqual({ ada: [1] });
    expect(later.checkedAt).toBe(t0 + 11 * 60_000);
  });
});
