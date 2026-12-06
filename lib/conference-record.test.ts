import { describe, expect, it } from 'vitest';
import { conferenceRecord, conferenceRecordLabel } from './conference-record';
import type { PersonEntry } from './data';

const people: PersonEntry[] = [
  { github: 'a', programs: [{ name: 'openSUSE.Asia Summit', org: 'Yogyakarta', year: 2026, kind: 'conference' }] },
  { github: 'b', programs: [{ name: 'opensuse.asia summit ', year: 2026, kind: 'conference' }, { name: 'GSoC', org: 'OWASP', year: 2026 }] },
  { github: 'c', programs: [{ name: 'openSUSE.Asia Summit', year: 2025, kind: 'conference' }] },
  { github: 'd', programs: [{ name: 'FOSDEM', kind: 'conference' }] },
];

describe('conferenceRecord', () => {
  it('counts by name, ignoring case and stray spaces, and lists years in order', () => {
    expect(conferenceRecord(people, 'openSUSE.Asia Summit')).toEqual({ count: 3, years: [2025, 2026] });
  });
  it('does not count other programs or other conferences', () => {
    expect(conferenceRecord(people, 'PyCon India')).toEqual({ count: 0, years: [] });
    expect(conferenceRecord(people, 'GSoC').count).toBe(1);
  });
});

describe('conferenceRecordLabel', () => {
  it('is empty when nobody went', () => {
    expect(conferenceRecordLabel(people, 'Akademy')).toBe('');
  });
  it('reads as a sentence fragment', () => {
    expect(conferenceRecordLabel(people, 'openSUSE.Asia Summit')).toBe('3 NST students in 2025 and 2026');
    expect(conferenceRecordLabel(people, 'FOSDEM')).toBe('1 NST student');
    expect(conferenceRecordLabel([people[0]], 'openSUSE.Asia Summit')).toBe('1 NST student in 2026');
  });
});
