import { describe, it, expect } from 'vitest';
import { appendSnapshot, movementFor, pickBaseline, ranksOf, snapshotDue, SNAPSHOTS_KEPT, type RankHistory } from './rank-history';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse('2026-12-04T10:00:00Z');
const at = (msAgo: number, ranks: Record<string, number>) => ({ takenAt: new Date(now - msAgo).toISOString(), ranks });

describe('ranksOf and movementFor', () => {
  it('numbers from 1 and ignores login case', () => {
    expect(ranksOf(['Alice', 'bob'])).toEqual({ alice: 1, bob: 2 });
  });
  it('reports places gained, lost, unchanged and newcomers', () => {
    const baseline = at(DAY, ranksOf(['alice', 'bob', 'carol']));
    expect(movementFor(baseline, 'carol', 1)).toEqual({ delta: 2, isNew: false });
    expect(movementFor(baseline, 'ALICE', 3)).toEqual({ delta: -2, isNew: false });
    expect(movementFor(baseline, 'bob', 2)).toEqual({ delta: 0, isNew: false });
    expect(movementFor(baseline, 'dave', 4)).toEqual({ delta: 0, isNew: true });
    expect(movementFor(null, 'alice', 1)).toBeNull();
  });
});

describe('pickBaseline', () => {
  it('prefers the newest snapshot that is at least a day old', () => {
    const history: RankHistory = { snapshots: [at(3 * DAY, { a: 1 }), at(1.5 * DAY, { a: 2 }), at(2 * 60 * 60 * 1000, { a: 3 })] };
    expect(pickBaseline(history, now)?.ranks).toEqual({ a: 2 });
  });
  it('falls back to the oldest when nothing is a day old yet, and to null with no history', () => {
    expect(pickBaseline({ snapshots: [at(60_000, { a: 1 }), at(5_000, { a: 2 })] }, now)?.ranks).toEqual({ a: 1 });
    expect(pickBaseline(null, now)).toBeNull();
    expect(pickBaseline({ snapshots: [] }, now)).toBeNull();
  });
});

describe('snapshotDue and appendSnapshot', () => {
  it('is due with no history or once the newest is a day old', () => {
    expect(snapshotDue(null, now)).toBe(true);
    expect(snapshotDue({ snapshots: [at(2 * 60 * 60 * 1000, {})] }, now)).toBe(false);
    expect(snapshotDue({ snapshots: [at(DAY, {})] }, now)).toBe(true);
  });
  it('keeps only the most recent snapshots in time order', () => {
    let history: RankHistory | null = null;
    for (let d = SNAPSHOTS_KEPT + 2; d >= 0; d--) history = appendSnapshot(history, at(d * DAY, { day: d }));
    expect(history!.snapshots).toHaveLength(SNAPSHOTS_KEPT);
    expect(history!.snapshots.map((s) => s.ranks.day)).toEqual([3, 2, 1, 0]);
  });
});
