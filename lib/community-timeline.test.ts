import { describe, it, expect, vi } from 'vitest';
vi.mock('./kv', () => ({ kvGet: vi.fn(async () => null), kvSet: vi.fn(async () => true) }));
vi.mock('./profile-cache', () => ({ readProfileCache: vi.fn(async () => null) }));
import { foldStudent, lastMonths, lastDays, lastWeeks, lastHours, weekOf, hourOf, finerGrains, seriesFor, segmentKey, buildCommunityTimeline, timelineIsStale, yearsAvailable, seriesForYear, chartRanges, orgFilters, averagesFor, averagesOf, periodWindow, seriesForRange, grainFor, type CommunityTimeline } from './community-timeline';

const NOW = Date.UTC(2026, 10, 18); // 2026-11-18
const pr = (repo: string, n: number, created: string, merged?: string, closed?: string) =>
  ({ number: n, repository_url: `https://api.github.com/repos/${repo}`, created_at: created, state: merged || closed ? 'closed' : 'open', closed_at: merged ?? closed ?? null, pull_request: { merged_at: merged ?? null } }) as never;

describe('lastMonths', () => {
  it('ends at the current month and crosses a year boundary', () => {
    expect(lastMonths(3, NOW)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(lastMonths(14, NOW)[0]).toBe('2025-10');
  });
});

describe('foldStudent', () => {
  it('counts opened by creation month, merged by merge month, contributors once per month, and applies exclusions', () => {
    const months: CommunityTimeline['months'] = {};
    const keep = new Set(lastMonths(12, NOW));
    const alice = { github: 'alice', campus: 'ADYPU' as const, year: '2nd year' as const };
    foldStudent(
      months,
      alice,
      {
        prs: [
          pr('apache/kafka', 1, '2026-09-10T00:00:00Z', '2026-10-02T00:00:00Z'),
          pr('apache/kafka', 2, '2026-10-05T00:00:00Z', '2026-10-20T00:00:00Z'),
          pr('tiny/repo', 3, '2026-10-06T00:00:00Z', '2026-10-07T00:00:00Z'),
          pr('apache/spark', 4, '2026-10-08T00:00:00Z'),
          pr('old/one', 5, '2024-01-01T00:00:00Z', '2024-01-02T00:00:00Z'),
          pr('apache/beam', 6, '2026-09-20T00:00:00Z', undefined, '2026-10-03T00:00:00Z'),
        ],
        issues: [{ created_at: '2026-10-01T00:00:00Z' } as never],
      },
      { flaggedPRIds: new Set(['apache/spark#4']), excludesPR: (repo) => repo === 'tiny/repo' },
      keep,
    );
    const seg = segmentKey(alice);
    expect(months['2026-09'][seg]).toEqual({ opened: 2, merged: 0, closed: 0, issues: 0, contributors: 0, active: 1, openedMerged: 1, openedClosed: 1, openedStillOpen: 0, impactSum: 0, effortSum: 0, effortMeasured: 0 });
    expect(months['2026-10'][seg]).toEqual({ opened: 1, merged: 2, closed: 1, issues: 1, contributors: 1, active: 1, openedMerged: 1, openedClosed: 0, openedStillOpen: 0, impactSum: 0, effortSum: 0, effortMeasured: 0 });
    expect(months['2024-01']).toBeUndefined();
  });

  it('sums project impact for every merged PR when given a resolver, and effort only for measured ones', () => {
    const months: CommunityTimeline['months'] = {};
    const keep = new Set(lastMonths(12, NOW));
    const cara = { github: 'cara', campus: 'Rishihood' as const, year: '1st year' as const };
    const measured = (p: object, value: number) => ({ ...p, contribution: { value } }) as never;
    foldStudent(
      months,
      cara,
      {
        prs: [
          measured(pr('apache/kafka', 1, '2026-09-10T00:00:00Z', '2026-10-02T00:00:00Z'), 1.6),
          pr('small/repo', 2, '2026-10-05T00:00:00Z', '2026-10-20T00:00:00Z'), // merged, never measured
          measured(pr('apache/spark', 3, '2026-10-08T00:00:00Z'), 2.0), // still open: nothing summed
          measured(pr('apache/beam', 4, '2026-09-20T00:00:00Z', undefined, '2026-10-03T00:00:00Z'), 0.5), // closed: nothing summed
        ],
        issues: [],
      },
      { multiplierFor: (repo) => (repo.startsWith('apache/') ? 3 : 0.5) },
      keep,
    );
    const seg = segmentKey(cara);
    expect(months['2026-10'][seg]).toMatchObject({ merged: 2, impactSum: 3.5, effortSum: 1.6, effortMeasured: 1 });
    // No resolver: impact stays 0 (unknown), effort is still summed.
    const bare: CommunityTimeline['months'] = {};
    foldStudent(bare, cara, { prs: [measured(pr('apache/kafka', 1, '2026-09-10T00:00:00Z', '2026-10-02T00:00:00Z'), 1.2)], issues: [] }, {}, keep);
    expect(bare['2026-10'][seg]).toMatchObject({ merged: 1, impactSum: 0, effortSum: 1.2, effortMeasured: 1 });
  });

  it('counts a student as active in a month with only an issue, or only a closed PR, but as a contributor only with a merge', () => {
    const months: CommunityTimeline['months'] = {};
    const keep = new Set(lastMonths(12, NOW));
    const bob = { github: 'bob', campus: 'ADYPU' as const, year: '2nd year' as const };
    foldStudent(
      months,
      bob,
      {
        prs: [pr('apache/beam', 1, '2026-08-20T00:00:00Z', undefined, '2026-09-03T00:00:00Z'), pr('apache/beam', 2, '2026-10-20T00:00:00Z')],
        issues: [{ created_at: '2026-10-01T00:00:00Z' } as never, { created_at: '2026-10-09T00:00:00Z' } as never],
      },
      {},
      keep,
    );
    const seg = segmentKey(bob);
    expect(months['2026-08'][seg]).toMatchObject({ opened: 1, active: 1, contributors: 0, openedClosed: 1, openedMerged: 0, openedStillOpen: 0 });
    expect(months['2026-09'][seg]).toMatchObject({ closed: 1, active: 1, contributors: 0 });
    expect(months['2026-10'][seg]).toMatchObject({ issues: 2, opened: 1, active: 1, contributors: 0, openedStillOpen: 1 });
  });
});

describe('seriesFor', () => {
  it('zero-fills, sums matching segments only, and marks the running month partial', () => {
    const t: CommunityTimeline = {
      builtAt: new Date(NOW).toISOString(),
      studentsCounted: 3,
      months: {
        '2026-10': { 'ADYPU|2nd year': { opened: 3, merged: 2, closed: 1, issues: 1, contributors: 2, active: 2 }, 'Rishihood|3rd year': { opened: 5, merged: 4, closed: 0, issues: 0, contributors: 3, active: 3 } },
        '2026-11': { 'ADYPU|2nd year': { opened: 1, merged: 1, closed: 0, issues: 0, contributors: 1, active: 1 } },
      },
    };
    const all = seriesFor(t, {}, 3, NOW);
    expect(all.map((b) => [b.month, b.merged, b.contributors, b.partial])).toEqual([
      ['2026-09', 0, 0, false],
      ['2026-10', 6, 5, false],
      ['2026-11', 1, 1, true],
    ]);
    expect(seriesFor(t, { campus: 'ADYPU' }, 2, NOW).map((b) => b.merged)).toEqual([2, 1]);
    expect(seriesFor(t, { campus: 'ADYPU', year: '3rd year' }, 2, NOW).map((b) => b.merged)).toEqual([0, 0]);
    expect(seriesFor(null, {}, 2, NOW).every((b) => b.opened === 0)).toBe(true);
    // Records built before the quality sums existed carry no averages.
    expect(all.map((b) => [b.avgImpact, b.avgEffort])).toEqual([[null, null], [null, null], [null, null]]);
  });
});

describe('impact and effort averages', () => {
  const t: CommunityTimeline = {
    builtAt: new Date(NOW).toISOString(),
    studentsCounted: 2,
    months: {
      '2026-10': {
        'ADYPU|2nd year': { opened: 3, merged: 2, closed: 0, issues: 0, contributors: 1, active: 1, impactSum: 2.0, effortSum: 1.5, effortMeasured: 1 },
        'Rishihood|3rd year': { opened: 1, merged: 2, closed: 0, issues: 0, contributors: 1, active: 1, impactSum: 6.0, effortSum: 3.0, effortMeasured: 2 },
      },
      '2026-11': { 'ADYPU|2nd year': { opened: 1, merged: 1, closed: 0, issues: 0, contributors: 1, active: 1, impactSum: 1.0 } },
    },
  };
  it('divides sums by counts per month, not a mean of means, and leaves unmeasured months null', () => {
    const s = seriesFor(t, {}, 2, NOW);
    expect(s[0].avgImpact).toBeCloseTo(8 / 4);
    expect(s[0].avgEffort).toBeCloseTo(4.5 / 3);
    expect(s[1].avgImpact).toBeCloseTo(1);
    expect(s[1].avgEffort).toBeNull();
  });
  it('averages a whole timeline, honouring the campus/year filter', () => {
    expect(averagesFor(t)).toMatchObject({ merged: 5, measured: 3 });
    expect(averagesFor(t).impact).toBeCloseTo(9 / 5);
    expect(averagesFor(t, { campus: 'Rishihood' }).impact).toBeCloseTo(3);
    expect(averagesFor(t, { campus: 'SVYASA' })).toEqual({ impact: null, effort: null, merged: 0, measured: 0 });
    expect(averagesOf(seriesFor(t, {}, 2, NOW)).impact).toBeCloseTo(9 / 5);
  });
});

describe('buildCommunityTimeline and staleness', () => {
  it('reads every profile (retrying once) and stamps the build', async () => {
    let flaky = 0;
    const t = await buildCommunityTimeline(
      [{ github: 'a', campus: 'ADYPU', year: '2nd year' }, { github: 'b' }, { github: 'c' }],
      () => ({}),
      async (login) => {
        if (login === 'b' && flaky++ === 0) throw new Error('burst');
        if (login === 'c') return null;
        return { prs: [pr('x/y', 1, '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z')], issues: [] };
      },
      NOW,
    );
    expect(t.studentsCounted).toBe(2);
    expect(seriesFor(t, {}, 1, NOW)[0]).toMatchObject({ merged: 2, contributors: 2 });
    expect(timelineIsStale(t, NOW)).toBe(false);
    expect(timelineIsStale(t, NOW + 7 * 60 * 60 * 1000)).toBe(true);
    expect(timelineIsStale(null)).toBe(true);
  });
});

describe('year ranges', () => {
  const t: CommunityTimeline = {
    builtAt: new Date(NOW).toISOString(),
    studentsCounted: 1,
    months: {
      '2025-03': { 'ADYPU|2nd year': { opened: 2, merged: 1, closed: 0, issues: 0, contributors: 1, active: 1 } },
      '2026-11': { 'ADYPU|2nd year': { opened: 1, merged: 1, closed: 0, issues: 0, contributors: 1, active: 1 } },
      '2024-07': { '-|-': { opened: 0, merged: 0, closed: 0, issues: 0, contributors: 0, active: 0 } },
    },
  };
  it('lists years with activity newest first and ignores empty months', () => {
    expect(yearsAvailable(t)).toEqual([2026, 2025]);
  });
  it('gives January..now for the current year and a full year otherwise', () => {
    const cur = seriesForYear(t, 2026, {}, NOW);
    expect(cur).toHaveLength(11);
    expect(cur[10]).toMatchObject({ month: '2026-11', merged: 1, partial: true });
    const past = seriesForYear(t, 2025, {}, NOW);
    expect(past).toHaveLength(12);
    expect(past[2]).toMatchObject({ month: '2025-03', opened: 2 });
    expect(past.every((b) => !b.partial)).toBe(true);
    expect(seriesForYear(t, 2025, { campus: 'Rishihood' }, NOW).every((b) => b.opened === 0)).toBe(true);
  });
  it('bundles the ranges a chart needs', () => {
    const r = chartRanges(t, {}, NOW);
    expect(r.recent).toHaveLength(12);
    expect(r.years.map((y) => y.year)).toEqual([2026, 2025]);
  });
});

describe('orgFilters', () => {
  it('keeps one organisation\'s repositories and still applies the base exclusions', () => {
    const months: CommunityTimeline['months'] = {};
    const keep = new Set(lastMonths(12, NOW));
    const f = orgFilters('Apache', { excludesPR: (repo) => repo === 'apache/spam' });
    foldStudent(months, { github: 'asha', campus: 'ADYPU', year: '2nd year' }, {
      prs: [
        pr('apache/kafka', 1, '2026-10-05T00:00:00Z', '2026-10-20T00:00:00Z'),
        pr('apache/spam', 2, '2026-10-06T00:00:00Z', '2026-10-07T00:00:00Z'),
        pr('numpy/numpy', 3, '2026-10-08T00:00:00Z', '2026-10-09T00:00:00Z'),
      ],
      issues: [],
    }, f, keep);
    expect(months['2026-10']['ADYPU|2nd year']).toMatchObject({ opened: 1, merged: 1, contributors: 1, active: 1 });
  });
});

describe('days and weeks', () => {
  it('keys days and Monday-start weeks in UTC', () => {
    expect(lastDays(3, NOW)).toEqual(['2026-11-16', '2026-11-17', '2026-11-18']);
    expect(weekOf('2026-11-18T10:00:00Z')).toBe('2026-11-16'); // Wednesday
    expect(weekOf('2026-11-16')).toBe('2026-11-16'); // the Monday itself
    expect(weekOf('2026-11-15')).toBe('2026-11-09'); // Sunday closes the week before
    expect(lastWeeks(2, NOW)).toEqual(['2026-11-09', '2026-11-16']);
  });

  it('keys hours on the IST clock, stored as their UTC start', () => {
    // 09:00 UTC is 14:30 IST, inside the IST hour that began at 14:00 IST = 08:30 UTC.
    expect(hourOf('2026-11-18T09:00:00Z')).toBe('2026-11-18T08:30');
    expect(hourOf('2026-11-18T08:30:00Z')).toBe('2026-11-18T08:30');
    expect(hourOf('2026-11-18T08:29:59Z')).toBe('2026-11-18T07:30');
    expect(lastHours(3, Date.UTC(2026, 10, 18, 9))).toEqual(['2026-11-18T06:30', '2026-11-18T07:30', '2026-11-18T08:30']);
  });

  it('folds the finer grains alongside the months, counting a student once per bucket', () => {
    const months: CommunityTimeline['months'] = {};
    const finer = finerGrains(NOW);
    const alice = { github: 'alice', campus: 'ADYPU' as const, year: '2nd year' as const };
    foldStudent(months, alice, {
      prs: [
        pr('apache/kafka', 1, '2026-11-01T00:00:00Z', '2026-11-10T09:00:00Z'),
        pr('apache/kafka', 2, '2026-11-02T00:00:00Z', '2026-11-12T09:00:00Z'),
        pr('old/one', 3, '2024-01-01T00:00:00Z', '2024-01-02T00:00:00Z'),
      ],
      issues: [],
    }, {}, new Set(lastMonths(12, NOW)), finer);
    const seg = segmentKey(alice);
    expect(months['2026-11'][seg]).toMatchObject({ opened: 2, merged: 2, contributors: 1, active: 1 });
    expect(finer.days['2026-11-10'][seg]).toMatchObject({ merged: 1, contributors: 1, active: 1 });
    expect(finer.days['2026-11-12'][seg]).toMatchObject({ merged: 1, contributors: 1 });
    expect(finer.days['2026-11-01'][seg]).toMatchObject({ opened: 1, merged: 0, active: 1 });
    // Both merges fall in the week of Monday 9 Nov: two merges, one student.
    expect(finer.weeks['2026-11-09'][seg]).toMatchObject({ merged: 2, contributors: 1, active: 1 });
    expect(finer.days['2024-01-02']).toBeUndefined();
    // Hours are only kept for the last few days: 10 and 12 Nov are gone.
    expect(finer.hours['2026-11-12T08:30']).toBeUndefined();
  });

  it('keeps hours for the last few days', () => {
    const months: CommunityTimeline['months'] = {};
    const finer = finerGrains(NOW);
    const bo = { github: 'bo' };
    foldStudent(months, bo, {
      prs: [
        pr('x/y', 1, '2026-11-17T09:10:00Z', '2026-11-17T09:25:00Z'),
        pr('x/y', 2, '2026-11-17T09:20:00Z'),
        pr('x/y', 3, '2026-11-17T10:40:00Z'),
      ],
      issues: [],
    }, {}, new Set(lastMonths(12, NOW)), finer);
    // 09:10–09:25 UTC are 14:40–14:55 IST, the hour from 14:00 IST (08:30 UTC); 10:40 UTC is 16:10 IST, the one from 10:30 UTC.
    expect(finer.hours['2026-11-17T08:30']['-|-']).toMatchObject({ opened: 2, merged: 1, contributors: 1, active: 1 });
    expect(finer.hours['2026-11-17T10:30']['-|-']).toMatchObject({ opened: 1, merged: 0, active: 1 });
  });

  it('builds the record with days and weeks', async () => {
    const t = await buildCommunityTimeline([{ github: 'a' }], () => ({}), async () => ({ prs: [pr('x/y', 1, '2026-11-17T00:00:00Z', '2026-11-18T00:00:00Z')], issues: [] }), NOW);
    expect(t.days?.['2026-11-18']['-|-']).toMatchObject({ merged: 1 });
    expect(t.weeks?.['2026-11-16']['-|-']).toMatchObject({ opened: 1, merged: 1 });
    expect(t.hours?.['2026-11-17T23:30']['-|-']).toMatchObject({ merged: 1 }); // 00:00 UTC on the 18th is 05:30 IST, in the hour from 05:00 IST (23:30 UTC)
  });

  describe('periodWindow', () => {
    const LATER = NOW + 15 * 3_600_000; // 15:00 UTC on 18 Nov
    it('runs from midnight UTC of the leaderboard\'s `created:>` date to now, and a rolling day for 24 hours', () => {
      expect(periodWindow('week', undefined, undefined, LATER)).toEqual({ min: Date.UTC(2026, 10, 11), max: LATER });
      expect(periodWindow('1day', undefined, undefined, LATER)).toEqual({ min: LATER - 86_400_000, max: LATER });
      expect(periodWindow('year', undefined, undefined, LATER)?.min).toBe(Date.UTC(2025, 10, 18));
    });
    it('runs a custom range through the end of its last day, never past now', () => {
      expect(periodWindow('custom', '2026-10-01', '2026-10-15', LATER)).toEqual({ min: Date.UTC(2026, 9, 1), max: Date.UTC(2026, 9, 16) - 1 });
      expect(periodWindow('custom', '2026-11-01', '2026-12-31', LATER)).toEqual({ min: Date.UTC(2026, 10, 1), max: LATER });
      expect(periodWindow('custom', '2026-11-01', undefined, LATER)?.max).toBe(LATER);
    });
    it('is null with no filter, an unknown period, or a custom range with no start', () => {
      expect(periodWindow('all')).toBeNull();
      expect(periodWindow(undefined)).toBeNull();
      expect(periodWindow('fortnight')).toBeNull();
      expect(periodWindow('custom', undefined, '2026-10-15')).toBeNull();
      expect(periodWindow('custom', 'someday')).toBeNull();
    });
  });

  describe('seriesForRange', () => {
    const LATER = NOW + 15 * 3_600_000;
    const seg = 'ADYPU|2nd year';
    const c = (merged: number) => ({ opened: merged, merged, closed: 0, issues: 0, contributors: 1, active: 1 });
    const t: CommunityTimeline = {
      builtAt: new Date(LATER).toISOString(),
      studentsCounted: 1,
      months: { '2026-10': { [seg]: c(7) }, '2026-11': { [seg]: c(9) } },
      days: { '2026-11-17': { [seg]: c(3) }, '2026-11-18': { [seg]: c(1) } },
      weeks: { '2026-11-09': { [seg]: c(4) }, '2026-11-16': { [seg]: c(4) } },
      hours: { '2026-11-17T18:30': { [seg]: c(2) }, '2026-11-18T14:30': { [seg]: c(1) } },
    };
    it('picks the grain from the span', () => {
      expect(grainFor(1)).toBe('hour');
      expect(grainFor(7)).toBe('day');
      expect(grainFor(60)).toBe('day');
      expect(grainFor(90)).toBe('week');
      expect(grainFor(365)).toBe('month');
    });
    it('draws the 24-hour filter by IST hour, dated where a day starts', () => {
      const r = seriesForRange(t, periodWindow('1day', undefined, undefined, LATER)!, {}, LATER);
      expect(r.unit).toBe('hour');
      // 15:00 UTC yesterday is 20:30 IST, in the hour from 20:00 IST (14:30 UTC); 25 hours to the running one.
      expect(r.series[0].month).toBe('2026-11-17T14:30');
      expect(r.series).toHaveLength(25);
      expect(r.series[0].label).toBe('Nov 17, 8 pm');
      expect(r.series[1].label).toBe('9 pm');
      expect(r.series[4]).toMatchObject({ month: '2026-11-17T18:30', label: 'Nov 18, 12 am', full: 'Nov 18, 12 am IST', merged: 2 });
      expect(r.series[24]).toMatchObject({ month: '2026-11-18T14:30', label: '8 pm', merged: 1, partial: true });
      expect(r.series[23].partial).toBe(false);
    });
    it('draws a week filter by day, labelled, with today still running', () => {
      const r = seriesForRange(t, periodWindow('week', undefined, undefined, LATER)!, {}, LATER);
      expect(r.unit).toBe('day');
      expect(r.series.map((b) => b.month)).toEqual(['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18']);
      expect(r.series.map((b) => b.merged)).toEqual([0, 0, 0, 0, 0, 0, 3, 1]);
      expect(r.series.map((b) => b.label)).toEqual(['Nov 11', '12', '13', '14', '15', '16', '17', '18']);
      expect(r.series[7]).toMatchObject({ full: 'Nov 18, 2026', partial: true });
      expect(r.series[6].partial).toBe(false);
      expect(seriesForRange(t, periodWindow('week', undefined, undefined, LATER)!, { campus: 'Rishihood' }, LATER).series.every((b) => b.merged === 0)).toBe(true);
    });
    it('draws three months by Monday-start weeks', () => {
      const r = seriesForRange(t, periodWindow('3months', undefined, undefined, LATER)!, {}, LATER);
      expect(r.unit).toBe('week');
      expect(r.series[0].month).toBe('2026-08-17'); // the Monday on or before 20 Aug
      expect(r.series[r.series.length - 1]).toMatchObject({ month: '2026-11-16', merged: 4, label: 'Nov 16', full: 'Week of Nov 16, 2026', partial: true });
      expect(r.series).toHaveLength(14);
    });
    it('draws a year by month and names the month where it starts a day axis', () => {
      const r = seriesForRange(t, periodWindow('year', undefined, undefined, LATER)!, {}, LATER);
      expect(r.unit).toBe('month');
      expect(r.series.map((b) => b.month)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
      expect(r.series[12]).toMatchObject({ merged: 9, partial: true });
      expect(r.series[12].label).toBeUndefined();
      const d = seriesForRange(t, { min: Date.UTC(2026, 9, 28), max: LATER }, {}, LATER);
      expect(d.series.map((b) => b.label)).toEqual(['Oct 28', '29', '30', '31', 'Nov 1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18']);
    });
    it('falls back to months for a record built before days and weeks were kept, and to days before hours', () => {
      const old: CommunityTimeline = { builtAt: t.builtAt, studentsCounted: 1, months: t.months };
      const r = seriesForRange(old, periodWindow('week', undefined, undefined, LATER)!, {}, LATER);
      expect(r.unit).toBe('month');
      expect(r.series.map((b) => b.month)).toEqual(['2026-11']);
      const noHours: CommunityTimeline = { ...t, hours: undefined };
      expect(seriesForRange(noHours, periodWindow('1day', undefined, undefined, LATER)!, {}, LATER).unit).toBe('day');
      expect(seriesForRange(null, periodWindow('3months', undefined, undefined, LATER)!, {}, LATER).unit).toBe('month');
    });
    it('rides along in chartRanges only when a window is given', () => {
      expect(chartRanges(t, {}, LATER).period).toBeUndefined();
      expect(chartRanges(t, {}, LATER, periodWindow('week', undefined, undefined, LATER)).period?.unit).toBe('day');
      expect(chartRanges(t, {}, LATER, periodWindow('1day', undefined, undefined, LATER)).period?.unit).toBe('hour');
    });
  });
});
