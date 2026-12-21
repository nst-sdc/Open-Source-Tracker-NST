/**
 * lib/kv-seeded.ts
 *
 * Reading a list that is seeded from a bundled file the first time.
 *
 * "The store has no such key" and "the store did not answer" must never be
 * handled the same way. Treating a failed read as first boot wrote the
 * bundled file over the live list: the Wall of Fame went from 23 curated
 * people to the 13 in data/achievers.json, and the forms list lost its
 * edited text (11 Dec 2026, while about a fifth of store reads were failing).
 * The roster had the same accident earlier (lib/kv-students.ts).
 *
 * Here only a confirmed miss seeds. A failed read serves the last list this
 * process saw (or the bundled file) read-only, and a caller that means to
 * write gets StoreUnavailableError instead of a list it must not save.
 */
import { StoreUnavailableError, kvRead, kvSet } from './kv';

const lastGood = new Map<string, unknown>();

/** Test hook. */
export function _resetSeededMemory(): void { lastGood.clear(); }

export async function readSeeded<T>(key: string, fromFile: () => T): Promise<{ value: T; writable: boolean }> {
  const { ok, value } = await kvRead<T>(key);
  if (ok && value !== null) {
    lastGood.set(key, value);
    return { value, writable: true };
  }
  if (ok) {
    // Confirmed miss: first boot. Seed once.
    const seed = fromFile();
    await kvSet(key, seed);
    lastGood.set(key, seed);
    return { value: seed, writable: true };
  }
  console.error(`[kv-seeded] ${key}: the store did not answer; serving a read-only copy and seeding nothing`);
  return { value: lastGood.has(key) ? (lastGood.get(key) as T) : fromFile(), writable: false };
}

/** For read-modify-write: the live value, or a refusal. Never a fallback copy. */
export async function readSeededForWrite<T>(key: string, fromFile: () => T, what: string): Promise<T> {
  const { value, writable } = await readSeeded(key, fromFile);
  if (!writable) throw new StoreUnavailableError(what);
  return value;
}
