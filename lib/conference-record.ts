import type { PersonEntry } from './data';

/**
 * How many NST students the Wall of Fame records at a conference, and in
 * which years. Matched by program name, case-insensitively, so an entry
 * typed as "opensuse.asia summit" still counts. One student at the same
 * conference in two years counts twice: they went twice.
 */
export function conferenceRecord(achievers: PersonEntry[], conference: string): { count: number; years: number[] } {
  const want = conference.trim().toLowerCase();
  const hits = achievers.flatMap((a) => (a.programs ?? []).filter((p) => p.name.trim().toLowerCase() === want));
  const years = [...new Set(hits.map((p) => p.year).filter((y): y is number => typeof y === 'number'))].sort((a, b) => a - b);
  return { count: hits.length, years };
}

/** "4 NST students in 2026", "1 NST student in 2025 and 2026", or '' when none. */
export function conferenceRecordLabel(achievers: PersonEntry[], conference: string): string {
  const { count, years } = conferenceRecord(achievers, conference);
  if (count === 0) return '';
  const who = `${count} NST ${count === 1 ? 'student' : 'students'}`;
  if (years.length === 0) return who;
  if (years.length === 1) return `${who} in ${years[0]}`;
  return `${who} in ${years.slice(0, -1).join(', ')} and ${years[years.length - 1]}`;
}
