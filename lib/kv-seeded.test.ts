import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ data: new Map<string, unknown>(), down: false, sets: 0 }));
vi.mock('./kv', () => ({
  StoreUnavailableError: class StoreUnavailableError extends Error {},
  kvRead: vi.fn(async (k: string) => (store.down ? { ok: false, value: null } : { ok: true, value: store.data.get(k) ?? null })),
  kvSet: vi.fn(async (k: string, v: unknown) => { store.sets++; store.data.set(k, v); return true; }),
}));

const { readSeeded, readSeededForWrite, _resetSeededMemory } = await import('./kv-seeded');
const { StoreUnavailableError } = await import('./kv');
const FILE = () => ['from-file'];

beforeEach(() => { store.data.clear(); store.down = false; store.sets = 0; _resetSeededMemory(); });

describe('readSeeded', () => {
  it('seeds from the file only when the store confirms the key is not there', async () => {
    expect(await readSeeded('k', FILE)).toEqual({ value: ['from-file'], writable: true });
    expect(store.data.get('k')).toEqual(['from-file']);
  });

  it('never writes the file over the live list when a read fails', async () => {
    store.data.set('k', ['curated', 'by', 'admins']);
    store.down = true;
    const r = await readSeeded('k', FILE);
    expect(r.writable).toBe(false);
    expect(store.sets).toBe(0);
    expect(store.data.get('k')).toEqual(['curated', 'by', 'admins']);
  });

  it('serves the last list it saw while the store is down', async () => {
    store.data.set('k', ['curated']);
    await readSeeded('k', FILE);
    store.down = true;
    expect((await readSeeded('k', FILE)).value).toEqual(['curated']);
  });

  it('refuses a read-modify-write while the store is down', async () => {
    store.data.set('k', ['curated']);
    store.down = true;
    await expect(readSeededForWrite('k', FILE, 'The list')).rejects.toBeInstanceOf(StoreUnavailableError);
  });
});
