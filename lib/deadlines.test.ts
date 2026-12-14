import { describe, it, expect } from 'vitest';
import { DEADLINES, countdown, formatCountdown, formatDate, milestoneTime, nextMilestone, upcoming } from './deadlines';

describe('programme deadlines', () => {
  const now = Date.parse('2026-11-24T10:00:00Z');

  it('counts a bare date to the end of that day, UTC', () => {
    expect(milestoneTime('2027-01-04')).toBe(Date.parse('2027-01-04T23:59:59Z'));
    expect(formatDate('2027-01-04')).toBe('4 Jan 2027');
  });

  it('picks the next milestone and formats the countdown', () => {
    const mlh = DEADLINES.find((d) => d.id === 'mlh-spring-2027')!;
    expect(nextMilestone(mlh, now)?.label).toBe('applications close');
    const c = countdown(milestoneTime('2027-01-04'), now);
    expect(c.days).toBe(41);
    expect(formatCountdown(c)).toBe('41d 13h');
    expect(formatCountdown(countdown(now + 2 * 3_600_000 + 5 * 60_000, now))).toBe('2h 05m');
    expect(formatCountdown(countdown(now + 30_000, now))).toBe('1m');
    expect(formatCountdown(countdown(now - 1, now))).toBe('now');
    expect(nextMilestone(mlh, Date.parse('2028-01-01T00:00:00Z'))).toBeNull();
  });

  it('orders upcoming deadlines by their next milestone and drops finished ones', () => {
    const ids = (at: string) => upcoming(DEADLINES, Date.parse(at)).map((x) => x.deadline.id);
    // On 13 December: OpenSSF closes 17 Dec, GSoC's first info session 21 Dec, the NST workshop 25 Dec, CNCF 6 Jan (mentor sessions on 12 Jan come later), RISC-V 7 Jan.
    expect(ids('2026-12-13T10:00:00Z')).toEqual(['lfx-openssf-winter-2027', 'gsoc-2027', 'nst-workshop-2026', 'lfx-cncf-2027-term1', 'lfx-riscv-spring-2027']);
    const first = upcoming(DEADLINES, Date.parse('2026-12-13T10:00:00Z'))[0];
    expect(first.next.label).toBe('applications close');
    // Once OpenSSF applications close, GSoC's info session leads and OpenSSF waits for its term start.
    const dec18 = upcoming(DEADLINES, Date.parse('2026-12-18T00:00:00Z'));
    expect(dec18[0].deadline.id).toBe('gsoc-2027');
    expect(dec18.find((x) => x.deadline.id === 'lfx-openssf-winter-2027')?.next.label).toBe('term starts');
    expect(ids('2027-02-20T00:00:00Z')).toEqual(['lfx-riscv-spring-2027', 'lfx-cncf-2027-term1', 'gsoc-2027', 'lfx-openssf-winter-2027']);
    expect(ids('2027-01-05T00:00:00Z')).not.toContain('nst-workshop-2026');
    expect(upcoming(DEADLINES, Date.parse('2030-01-01T00:00:00Z'))).toEqual([]);
  });

  it('every entry has a source and at least one milestone', () => {
    for (const d of DEADLINES) {
      expect(d.milestones.length).toBeGreaterThan(0);
      expect(d.source.length).toBeGreaterThan(10);
      expect(d.url).toMatch(/^https:\/\//);
      for (const m of d.milestones) expect(Number.isFinite(milestoneTime(m.at))).toBe(true);
    }
  });
});
