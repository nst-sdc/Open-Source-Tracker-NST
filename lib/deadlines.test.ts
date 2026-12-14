import { describe, it, expect } from 'vitest';
import { DEADLINES, countdown, formatCountdown, formatDate, milestoneTime, nextMilestone, upcoming, urgentMilestone, deadlineStatus, statusLabel } from './deadlines';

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
    // 13 Dec: OpenSSF closes 17 Dec, the NST workshop starts 25 Dec, CNCF proposals 6 Jan, RISC-V 7 Jan,
    // and GSoC counts down to the accepted organisations on 18 Feb (info sessions don't drive the counter).
    expect(ids('2026-12-13T10:00:00Z')).toEqual(['lfx-openssf-winter-2027', 'nst-workshop-2026', 'lfx-cncf-2027-term1', 'lfx-riscv-spring-2027', 'gsoc-2027']);
    expect(upcoming(DEADLINES, Date.parse('2026-12-13T10:00:00Z'))[0].next.label).toBe('applications close');
    expect(ids('2027-01-05T00:00:00Z')).not.toContain('nst-workshop-2026');
    expect(upcoming(DEADLINES, Date.parse('2030-01-01T00:00:00Z'))).toEqual([]);
  });

  it('GSoC counts down to the organisation list, not to info sessions', () => {
    const gsoc = DEADLINES.find((d) => d.id === 'gsoc-2027')!;
    expect(nextMilestone(gsoc, Date.parse('2026-12-13T10:00:00Z'))?.label).toBe('accepted organisations announced');
    expect(nextMilestone(gsoc, Date.parse('2027-02-19T00:00:00Z'))?.label).toBe('contributor applications open');
  });

  it('turns red within seven days of any date, info sessions included, and green otherwise', () => {
    const gsoc = DEADLINES.find((d) => d.id === 'gsoc-2027')!;
    const openssf = DEADLINES.find((d) => d.id === 'lfx-openssf-winter-2027')!;
    expect(urgentMilestone(openssf, Date.parse('2026-12-13T10:00:00Z'))?.label).toBe('applications close');
    // The 21 Dec session is 8 days away on 13 Dec, then within 7 days from 14 Dec 16:00 UTC.
    expect(urgentMilestone(gsoc, Date.parse('2026-12-13T10:00:00Z'))).toBeNull();
    expect(urgentMilestone(gsoc, Date.parse('2026-12-15T00:00:00Z'))?.label).toBe('contributor info session');
    // Green again between sessions: 22 Dec is more than 7 days before 7 Jan.
    expect(urgentMilestone(gsoc, Date.parse('2026-12-22T00:00:00Z'))).toBeNull();
    expect(urgentMilestone(gsoc, Date.parse('2027-01-01T00:00:00Z'))?.label).toBe('contributor info session');
  });

  it('gives each programme a status: soon, open, closed or upcoming', () => {
    const d = (id: string) => DEADLINES.find((x) => x.id === id)!;
    const at = (iso: string) => Date.parse(iso);
    expect(deadlineStatus(d('lfx-openssf-winter-2027'), at('2026-12-14T10:00:00Z'))).toBe('soon');
    expect(deadlineStatus(d('lfx-openssf-winter-2027'), at('2026-12-05T00:00:00Z'))).toBe('open');
    expect(deadlineStatus(d('lfx-openssf-winter-2027'), at('2027-02-01T00:00:00Z'))).toBe('closed');
    expect(deadlineStatus(d('lfx-cncf-2027-term1'), at('2026-12-14T10:00:00Z'))).toBe('upcoming');
    expect(deadlineStatus(d('lfx-cncf-2027-term1'), at('2027-02-05T00:00:00Z'))).toBe('open');
    expect(deadlineStatus(d('lfx-cncf-2027-term1'), at('2027-02-12T00:00:00Z'))).toBe('soon');
    expect(deadlineStatus(d('gsoc-2027'), at('2027-03-16T00:00:00Z'))).toBe('open');
    expect(deadlineStatus(d('nst-workshop-2026'), at('2026-12-26T00:00:00Z'))).toBe('open');
    expect(deadlineStatus(d('nst-workshop-2026'), at('2027-01-01T00:00:00Z'))).toBe('soon');
  });

  it('words the status by what is coming', () => {
    const d = (id: string) => DEADLINES.find((x) => x.id === id)!;
    const at = (iso: string) => Date.parse(iso);
    expect(statusLabel(d('lfx-openssf-winter-2027'), at('2026-12-14T10:00:00Z'))).toBe('Apply before the deadline');
    expect(statusLabel(d('gsoc-2027'), at('2026-12-15T00:00:00Z'))).toBe('Info session this week');
    expect(statusLabel(d('lfx-riscv-spring-2027'), at('2027-01-02T00:00:00Z'))).toBe('Opens this week');
    expect(statusLabel(d('lfx-riscv-spring-2027'), at('2027-01-20T00:00:00Z'))).toBe('Applications open');
    expect(statusLabel(d('lfx-riscv-spring-2027'), at('2027-02-03T00:00:00Z'))).toBe('Apply before the deadline');
    expect(statusLabel(d('lfx-riscv-spring-2027'), at('2027-02-10T00:00:00Z'))).toBe('Applications closed');
    expect(statusLabel(d('nst-workshop-2026'), at('2026-12-20T00:00:00Z'))).toBe('Starts this week');
    expect(statusLabel(d('nst-workshop-2026'), at('2026-12-26T00:00:00Z'))).toBe('Happening now');
    expect(statusLabel(d('lfx-cncf-2027-term1'), at('2027-02-05T00:00:00Z'))).toBe('Applications open');
    expect(statusLabel(d('lfx-openssf-winter-2027'), at('2027-02-01T00:00:00Z'))).toBe('Applications closed');
    expect(statusLabel(d('lfx-cncf-2027-term1'), at('2026-12-14T10:00:00Z'))).toBe('Coming up');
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
