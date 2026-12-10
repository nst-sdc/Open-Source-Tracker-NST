import { describe, expect, it } from 'vitest';
import type { OrgSlots } from './gsoc-slots';
import { rankSlotRows, recentConsistency, slotStats, slotStatus, unaccounted } from './gsoc-slots';
import { orgSlots } from './gsoc-slots-data';
import slotsJson from '@/data/gsoc-slots.json';

const CAL = [2020, 2021, 2022, 2023, 2024, 2025, 2026];

describe('slotStats', () => {
  it('averages over the years with slots, not the length of the period', () => {
    expect(slotStats([0, 0, 0, 7, 7, 9, 9], CAL)).toEqual({ total: 32, active: 4, avg: 8, first: 2023, last: 2026 });
    expect(slotStats([2, 0, 0, 0, 0, 0, 2], CAL).avg).toBe(2);
  });
  it('is zero for a row that never had a slot', () => {
    expect(slotStats([0, 0, 0, 0, 0, 0, 0], CAL)).toEqual({ total: 0, active: 0, avg: 0, first: null, last: null });
  });
});

describe('rankSlotRows', () => {
  it('weighs recent years more than early ones', () => {
    expect(recentConsistency([1, 1, 1, 1, 1, 1, 1])).toBe(100);
    expect(recentConsistency([0, 0, 0, 0, 2, 9, 1])).toBe(64);
    expect(recentConsistency([4, 4, 4, 0, 0, 0, 0])).toBe(21);
    expect(recentConsistency([0, 0, 0, 0, 0, 0, 0])).toBe(0);
  });

  it('orders by steadiness in recent years, then average, then slots', () => {
    const rows = [
      { name: 'early-big', years: [9, 9, 9, 9, 0, 0, 0] },
      { name: 'steady', years: [1, 1, 1, 1, 1, 1, 1] },
      { name: 'recent', years: [0, 0, 0, 0, 2, 2, 2] },
      { name: 'recent-bigger', years: [0, 0, 0, 0, 5, 5, 5] },
      { name: 'gap', years: [1, 1, 0, 1, 1, 0, 1] },
    ];
    // steady 100, gap 68, recent and recent-bigger 64 (the bigger average first), early-big 36
    expect(rankSlotRows(rows, CAL).map((r) => r.name)).toEqual(['steady', 'gap', 'recent-bigger', 'recent', 'early-big']);
  });
});

describe('slotStatus', () => {
  it('reads the two most recent years', () => {
    expect(slotStatus([0, 0, 0, 0, 0, 2, 2], CAL)).toEqual({ tone: 'steady', label: '2025 and 2026' });
    expect(slotStatus([0, 0, 0, 0, 0, 0, 2], CAL)).toEqual({ tone: 'new', label: 'first slots in 2026' });
    expect(slotStatus([0, 1, 0, 0, 3, 0, 1], CAL)).toEqual({ tone: 'new', label: 'back in 2026' });
    expect(slotStatus([1, 3, 3, 2, 0, 2, 0], CAL)).toEqual({ tone: 'dropped', label: 'none in 2026' });
    expect(slotStatus([0, 0, 2, 2, 0, 0, 0], CAL)).toEqual({ tone: 'gone', label: 'last slots in 2023' });
    expect(slotStatus([0, 0, 0, 0, 3, 0, 0], CAL)).toEqual({ tone: 'gone', label: '2024 only' });
  });
});

describe('unaccounted', () => {
  it('is what the rows leave of the organisation total', () => {
    expect(unaccounted([3, 2, 0], [{ name: 'a', years: [1, 2, 0] }, { name: 'b', years: [1, 0, 0] }])).toEqual([1, 0, 0]);
  });
});

describe('data/gsoc-slots.json', () => {
  it('accounts for every slot of an umbrella: sub-organisations plus unplaced equal the organisation', () => {
    const nf = orgSlots('numfocus')!;
    expect(nf.calendar).toEqual(CAL);
    const placed = nf.calendar.map((_, i) => nf.subs!.rows.reduce((a, r) => a + r.years[i], 0) + nf.subs!.unplaced[i]);
    expect(placed).toEqual(nf.years);
  });
  it('never gives a repository more slots than its organisation in a year', () => {
    const z = orgSlots('zulip')!;
    expect(z.subs).toBeUndefined();
    z.calendar.forEach((_, i) => expect(z.repos.reduce((a, r) => a + r.years[i], 0)).toBeLessThanOrEqual(z.years[i]));
  });
  it('has nothing for a slug it does not know', () => {
    expect(orgSlots('constructor')).toBeNull();
  });

  it('never gives an organisation more projects in its repositories or sub-organisations than it ran', async () => {
    const data = (await import('@/data/gsoc-slots.json')).default as unknown as { orgs: Record<string, OrgSlots> };
    for (const [slug, o] of Object.entries(data.orgs)) {
      o.years.forEach((n, i) => {
        expect([slug, i, o.repos.reduce((a, r) => a + r.years[i], 0) <= n]).toEqual([slug, i, true]);
        // sub-organisations plus the unplaced are exactly the organisation's projects
        if (o.subs) expect([slug, i, o.subs.rows.reduce((a, r) => a + r.years[i], 0) + o.subs.unplaced[i]]).toEqual([slug, i, n]);
      });
    }
  });

  it('gives languages per repository, and a sub-organisation only the one repository its projects ran in', () => {
    let withLangs = 0, repoLangs = 0;
    for (const slug of Object.keys(slotsJson.orgs)) {
      const d = orgSlots(slug)!;
      for (const r of d.subs?.rows ?? []) {
        // No repository, no languages; a repository always comes with its measured shares.
        expect(Boolean(r.repo)).toBe(Boolean(r.languages?.length));
        if (!r.languages) continue;
        withLangs += 1;
        const total = r.languages.reduce((n, [, p]) => n + p, 0);
        // Languages under 1% and beyond the first eight are left out, so the shares need not reach 100.
        expect(total).toBeGreaterThan(60);
        expect(total).toBeLessThan(100.6);
      }
      // A repository row's languages are that repository's own; GitHub may answer with its present name after a rename.
      for (const r of d.repos) {
        if (!r.languages) continue;
        repoLangs += 1;
        expect(r.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
      }
    }
    expect(repoLangs).toBeGreaterThan(1500);
    expect(withLangs).toBeGreaterThan(150);
    const beam = orgSlots('apache-software-foundation')!.subs!.rows.find((r) => r.name === 'Beam')!;
    expect(beam.repo).toBe('apache/beam');
    expect(beam.languages![0][0]).toBe('Java');
  });
});
