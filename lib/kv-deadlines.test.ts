import { describe, it, expect, vi } from 'vitest';
vi.mock('./kv', () => {
  let mem: Record<string, unknown> = {};
  let down = false;
  return {
    kvGet: vi.fn(async (k: string) => (down ? null : mem[k] ?? null)),
    kvRead: vi.fn(async (k: string) => (down ? { ok: false, value: null } : { ok: true, value: mem[k] ?? null })),
    kvSet: vi.fn(async (k: string, v: unknown) => { if (down) return false; mem[k] = JSON.parse(JSON.stringify(v)); return true; }),
    StoreUnavailableError: class StoreUnavailableError extends Error {},
    __reset: () => { mem = {}; down = false; },
    __down: (d: boolean) => { down = d; },
  };
});
import { getDeadlineChips, saveDeadlineChip, deleteDeadlineChip, undoLastChipSave, getChipHistory } from './kv-deadlines';
import { _resetSeededMemory } from './kv-seeded';
import { DEADLINES, validateDeadline, type Deadline } from './deadlines';
const kv = (await import('./kv')) as unknown as { __reset: () => void; __down: (d: boolean) => void };
const fresh = () => { kv.__reset(); _resetSeededMemory(); };

const chip = (over: Partial<Deadline> = {}): Deadline => ({
  id: 'test-chip', program: 'Test programme', short: 'TEST', kind: 'published', about: 'About it.', facts: [], source: 'A page.', url: 'https://example.org',
  milestones: [{ label: 'applications close', at: '2027-01-08', window: 'close' }], ...over,
});

describe('chip store', () => {
  it('seeds from the list in code, then edits, deletes and undoes', async () => {
    fresh();
    expect((await getDeadlineChips()).map((d) => d.id)).toEqual(DEADLINES.map((d) => d.id));
    await saveDeadlineChip(chip());
    expect((await getDeadlineChips()).at(-1)!.id).toBe('test-chip');
    const openssf = (await getDeadlineChips()).find((d) => d.id === 'lfx-openssf-winter-2027')!;
    await saveDeadlineChip({ ...openssf, short: 'LFX!' });
    const after = await getDeadlineChips();
    expect(after.findIndex((d) => d.id === openssf.id)).toBe(DEADLINES.findIndex((d) => d.id === openssf.id));
    expect(after.find((d) => d.id === openssf.id)!.short).toBe('LFX!');
    expect(await deleteDeadlineChip('test-chip')).toEqual({ ok: true });
    expect(await deleteDeadlineChip('nope')).toMatchObject({ ok: false });
    expect((await getChipHistory()).length).toBe(3);
    await undoLastChipSave(); // brings the deleted chip back
    expect((await getDeadlineChips()).some((d) => d.id === 'test-chip')).toBe(true);
    await undoLastChipSave(); // and the old title
    expect((await getDeadlineChips()).find((d) => d.id === openssf.id)!.short).toBe('LFX');
  });
  it('serves the code list read-only when the store is down and refuses to save over it', async () => {
    fresh();
    kv.__down(true);
    expect((await getDeadlineChips()).length).toBe(DEADLINES.length);
    await expect(saveDeadlineChip(chip())).rejects.toThrow();
  });
});

describe('validateDeadline', () => {
  it('accepts a good chip, sorts its dates and drops unknown fields', () => {
    const r = validateDeadline({ ...chip({ milestones: [{ label: 'b', at: '2027-02-01' }, { label: 'a', at: '2027-01-18T03:30:00Z', info: true }] }), junk: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.deadline.milestones.map((m) => m.label)).toEqual(['a', 'b']);
      expect('junk' in r.deadline).toBe(false);
    }
  });
  it('rejects bad ids, dates, links and empty date lists', () => {
    expect(validateDeadline(chip({ id: 'Bad Id' })).ok).toBe(false);
    expect(validateDeadline(chip({ milestones: [] })).ok).toBe(false);
    expect(validateDeadline(chip({ milestones: [{ label: 'x', at: '8 Jan 2027' }] })).ok).toBe(false);
    expect(validateDeadline(chip({ milestones: [{ label: 'x', at: '2027-02-30' }] })).ok).toBe(false);
    expect(validateDeadline(chip({ url: 'http://insecure.org' })).ok).toBe(false);
    expect(validateDeadline(chip({ more: 'javascript:alert(1)' })).ok).toBe(false);
    expect(validateDeadline(chip({ milestones: [{ label: 'x', at: '2027-01-08', url: 'javascript:alert(1)' }] })).ok).toBe(false);
  });
  it('accepts every chip already in code', () => {
    for (const d of DEADLINES) expect(validateDeadline(d)).toMatchObject({ ok: true });
  });
});
