/**
 * lib/booking.ts
 *
 * Sai's 1:1 slots: 30 minutes, weekdays, 3:00 to 6:00 PM IST, booked through a
 * Google Calendar appointment schedule. The postcard chip uses this to say when
 * the next bookable afternoon is.
 */

export const BOOKING_URL = 'https://calendar.app.google/Ytbkhib3f979oGZE6';

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const START_HOUR = 15;
const END_HOUR = 18;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface BookingWindow {
  /** Start and end of the afternoon, as UTC milliseconds. */
  start: number;
  end: number;
  /** "today", "tomorrow", or a weekday such as "Mon". */
  day: string;
  /** True while the afternoon is under way. */
  live: boolean;
}

/** The current or next weekday afternoon (3 to 6 PM IST). Google's own page decides which slots are free. */
export function nextBookingWindow(now: number): BookingWindow {
  const istNow = now + IST_OFFSET_MS;
  const istMidnight = Math.floor(istNow / DAY_MS) * DAY_MS;
  for (let i = 0; i < 8; i++) {
    const dayStart = istMidnight + i * DAY_MS;
    const weekday = new Date(dayStart).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const start = dayStart + START_HOUR * 3_600_000 - IST_OFFSET_MS;
    const end = dayStart + END_HOUR * 3_600_000 - IST_OFFSET_MS;
    if (end <= now) continue;
    const day = i === 0 ? 'today' : i === 1 ? 'tomorrow' : WEEKDAYS[weekday];
    return { start, end, day, live: start <= now };
  }
  throw new Error('unreachable: a weekday always falls within 8 days');
}
