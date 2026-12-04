import { describe, it, expect } from 'vitest';
import { WORKSHOP_OPENS_AT, formatOpensAt, isWorkshopOpen, timeLeft, workshopOpensAt } from './workshop';

const OPEN = Date.parse(WORKSHOP_OPENS_AT);

describe('workshop opening time', () => {
  it('is 25 December 2026 at 11:00 IST', () => {
    expect(formatOpensAt(WORKSHOP_OPENS_AT)).toBe('25 Dec 2026, 11:00 IST');
  });
  it('can be moved for a rehearsal, ignoring nonsense', () => {
    expect(workshopOpensAt({ WORKSHOP_OPENS_AT: '2026-12-05T04:00:00Z' })).toBe('2026-12-05T04:00:00.000Z');
    expect(workshopOpensAt({ WORKSHOP_OPENS_AT: 'tomorrowish' })).toBe(WORKSHOP_OPENS_AT);
    expect(workshopOpensAt({})).toBe(WORKSHOP_OPENS_AT);
  });
  it('opens at the moment, not a second before', () => {
    expect(isWorkshopOpen(WORKSHOP_OPENS_AT, OPEN - 1)).toBe(false);
    expect(isWorkshopOpen(WORKSHOP_OPENS_AT, OPEN)).toBe(true);
  });
});

describe('timeLeft', () => {
  it('splits the remaining time into days, hours, minutes and seconds', () => {
    const now = OPEN - ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000;
    expect(timeLeft(WORKSHOP_OPENS_AT, now)).toMatchObject({ days: 2, hours: 3, minutes: 4, seconds: 5 });
  });
  it('is all zeros once open', () => {
    expect(timeLeft(WORKSHOP_OPENS_AT, OPEN + 5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 });
  });
});
