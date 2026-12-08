import { describe, it, expect } from 'vitest';
import { selectWorkerTokens, WORKER_MIN_CORE_REMAINING, type TokenBudget } from './worker-tokens';

const plenty: TokenBudget = { core: 4900, search: 30 };
const budgets = (map: Record<string, TokenBudget>) => (t: string) => (t in map ? map[t] : plenty);

describe('selectWorkerTokens', () => {
  it('keeps the system token and every pooled token from a different account', () => {
    const out = selectWorkerTokens(
      [
        { token: 'sys', login: 'bot', source: 'system' },
        { token: 'a', login: 'alice', source: 'pool' },
        { token: 'b', login: 'Bob', source: 'pool' },
      ],
      budgets({}),
    );
    expect(out.tokens).toEqual(['sys', 'a', 'b']);
    expect(out.skipped).toEqual([]);
  });

  it('drops a pooled token that belongs to the same account as the system token', () => {
    const out = selectWorkerTokens(
      [
        { token: 'oauth-of-sai', login: 'SaiUdayagiri', source: 'pool' },
        { token: 'pat-of-sai', login: 'saiudayagiri', source: 'system' },
        { token: 'a', login: 'alice', source: 'pool' },
      ],
      budgets({}),
    );
    expect(out.tokens).toEqual(['pat-of-sai', 'a']);
    expect(out.skipped).toEqual([
      { login: 'SaiUdayagiri', source: 'pool', reason: 'same account as another token' },
    ]);
  });

  it('drops the same token value listed twice without reporting it', () => {
    const out = selectWorkerTokens(
      [
        { token: 'same', login: 'bot', source: 'system' },
        { token: 'same', login: null, source: 'pool' },
      ],
      budgets({}),
    );
    expect(out.tokens).toEqual(['same']);
    expect(out.skipped).toEqual([]);
  });

  it('leaves out an account whose core quota is below the floor or whose search quota is spent', () => {
    const out = selectWorkerTokens(
      [
        { token: 'sys', login: 'bot', source: 'system' },
        { token: 'low', login: 'alice', source: 'pool' },
        { token: 'nosearch', login: 'carol', source: 'pool' },
        { token: 'edge', login: 'dan', source: 'pool' },
      ],
      budgets({
        low: { core: WORKER_MIN_CORE_REMAINING - 1, search: 30 },
        nosearch: { core: 4000, search: 0 },
        edge: { core: WORKER_MIN_CORE_REMAINING, search: 1 },
      }),
    );
    expect(out.tokens).toEqual(['sys', 'edge']);
    expect(out.skipped.map((s) => s.login)).toEqual(['alice', 'carol']);
    expect(out.skipped[0].reason).toBe('quota low (core 499, search 30)');
  });

  it('keeps a token whose budget could not be read, as before', () => {
    const out = selectWorkerTokens([{ token: 'x', login: 'erin', source: 'pool' }], () => null);
    expect(out.tokens).toEqual(['x']);
  });

  it('returns no tokens when every account is spent, so the tick can be skipped', () => {
    const out = selectWorkerTokens(
      [
        { token: 'sys', login: 'bot', source: 'system' },
        { token: 'a', login: 'alice', source: 'pool' },
      ],
      () => ({ core: 0, search: 0 }),
    );
    expect(out.tokens).toEqual([]);
    expect(out.skipped).toHaveLength(2);
  });

  it('does not treat two tokens with unknown logins as one account', () => {
    const out = selectWorkerTokens(
      [
        { token: 'p', login: null, source: 'pool' },
        { token: 'q', login: null, source: 'pool' },
      ],
      budgets({}),
    );
    expect(out.tokens).toEqual(['p', 'q']);
  });
});
