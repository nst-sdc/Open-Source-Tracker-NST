import { describe, expect, it } from 'vitest';
import { readProfileCachesStrict, type ProfileCacheEntry } from './profile-cache';
import { StoreUnavailableError } from './kv';

const entry = (login: string) => ({ cachedAt: '2026-12-10T00:00:00.000Z', profile: { login }, prs: [], issues: [] }) as unknown as ProfileCacheEntry;
const noPause = async () => {};

describe('readProfileCachesStrict', () => {
  it('returns each stored profile, and null only for a student the store confirms it does not have', async () => {
    const read = async (key: string) => ({ ok: true, value: key.endsWith(':asha') ? entry('asha') : null });
    const out = await readProfileCachesStrict(['Asha', 'newcomer'], { read, pause: noPause });
    expect(out[0]?.profile.login).toBe('asha');
    expect(out[1]).toBeNull();
  });

  it('retries a read that failed instead of treating the student as having no work', async () => {
    const seen = new Map<string, number>();
    const read = async (key: string) => {
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      // Every third student fails twice before the store answers.
      const flaky = Number(key.split('s')[1]) % 3 === 0;
      return flaky && n < 3 ? { ok: false, value: null } : { ok: true, value: entry(key) };
    };
    const names = Array.from({ length: 120 }, (_, i) => `s${i}`);
    const out = await readProfileCachesStrict(names, { read, pause: noPause });
    expect(out.every((p) => p !== null)).toBe(true);
  });

  it('refuses the whole read when a profile still cannot be read, so no zero row is ever saved', async () => {
    const read = async (key: string) => (key.endsWith(':ravi') ? { ok: false, value: null } : { ok: true, value: entry(key) });
    await expect(readProfileCachesStrict(['asha', 'ravi'], { read, pause: noPause })).rejects.toBeInstanceOf(StoreUnavailableError);
  });

  it('counts a read that throws as a failed read', async () => {
    const read = async () => { throw new Error('socket closed'); };
    await expect(readProfileCachesStrict(['asha'], { read, pause: noPause })).rejects.toBeInstanceOf(StoreUnavailableError);
  });
});
