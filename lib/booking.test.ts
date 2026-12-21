import { describe, it, expect } from 'vitest';
import { nextBookingWindow } from './booking';

// IST is UTC+5:30, so 3:00 PM IST is 09:30 UTC and 6:00 PM IST is 12:30 UTC.
describe('1:1 booking window', () => {
  it('is today before 6 PM IST on a weekday, and live during the afternoon', () => {
    const w = nextBookingWindow(Date.parse('2026-12-14T05:00:00Z')); // Mon 10:30 AM IST
    expect(w.day).toBe('today');
    expect(w.live).toBe(false);
    expect(w.start).toBe(Date.parse('2026-12-14T09:30:00Z'));
    expect(nextBookingWindow(Date.parse('2026-12-14T10:00:00Z')).live).toBe(true); // 3:30 PM IST
  });

  it('moves to tomorrow after 6 PM IST, and skips the weekend', () => {
    expect(nextBookingWindow(Date.parse('2026-12-14T13:00:00Z')).day).toBe('tomorrow'); // Mon 6:30 PM IST
    const fri = nextBookingWindow(Date.parse('2026-12-18T13:00:00Z')); // Fri 6:30 PM IST
    expect(fri.day).toBe('Mon');
    expect(fri.start).toBe(Date.parse('2026-12-21T09:30:00Z'));
    expect(nextBookingWindow(Date.parse('2026-12-19T05:00:00Z')).day).toBe('Mon'); // Sat 10:30 AM IST
    expect(nextBookingWindow(Date.parse('2026-12-19T20:00:00Z')).day).toBe('tomorrow'); // Sun 1:30 AM IST, Monday is next
  });
});
