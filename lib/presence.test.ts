import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('./kv', () => {
  let mem: Record<string, unknown> = {};
  return {
    kvConfigured: () => false,
    kvPipeline: vi.fn(),
    kvGet: vi.fn(async (k: string) => mem[k] ?? null),
    kvSet: vi.fn(async (k: string, v: unknown) => { mem[k] = JSON.parse(JSON.stringify(v)); return true; }),
    __reset: () => { mem = {}; },
  };
});
const kv = await import('./kv');
const { touchPresence, readPresence, WINDOW_MINUTES } = await import('./presence');
const { recordPageview } = await import('./usage');

const T0 = Date.UTC(2026, 11, 28, 10, 0, 0);
const MIN = 60_000;

beforeEach(() => (kv as unknown as { __reset: () => void }).__reset());

describe('presence', () => {
  it('counts each browser once, however often it reports', async () => {
    expect(await touchPresence('a', T0)).toMatchObject({ online: 1 });
    expect(await touchPresence('a', T0 + 20_000)).toMatchObject({ online: 1 });
    expect(await touchPresence('b', T0 + 30_000)).toMatchObject({ online: 2 });
    expect(await touchPresence('a', T0 + MIN)).toMatchObject({ online: 2 });
  });

  it('drops a browser once its last heartbeat is older than the window', async () => {
    await touchPresence('gone', T0);
    await touchPresence('here', T0);
    expect(await touchPresence('here', T0 + (WINDOW_MINUTES - 1) * MIN)).toMatchObject({ online: 2 });
    expect(await touchPresence('here', T0 + WINDOW_MINUTES * MIN)).toMatchObject({ online: 1 });
  });

  it('reads the count without adding the reader', async () => {
    expect(await readPresence(T0)).toBe(0);
    await touchPresence('a', T0);
    expect(await readPresence(T0 + MIN)).toBe(1);
  });

  it('reports today\'s real visitor count next to it, never an invented one', async () => {
    for (const v of ['v1', 'v2', 'v3', 'v4']) await recordPageview({ path: '/', visitor: v, userId: null, referrer: null, firstVisit: false, now: new Date(T0) });
    expect(await touchPresence('v1', T0 + MIN)).toEqual({ online: 1, today: 4 });
    expect(await touchPresence('nobody-counted-yet', T0 + 20 * MIN)).toEqual({ online: 1, today: 4 });
  });
});
