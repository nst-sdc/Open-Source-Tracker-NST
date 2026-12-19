import { describe, expect, it } from 'vitest';
import { programRecord, programRecordLabel } from './program-record';
import type { PersonEntry } from './data';

const people: PersonEntry[] = [
  { github: 'Jitmisra', programs: [{ name: 'GSoC', org: 'ASF', year: 2025 }, { name: 'GSoC', org: 'OSIPI', year: 2026 }] },
  { github: 'mehak', programs: [{ name: 'gsoc ', org: 'NumFOCUS', year: 2024 }] },
  { github: 'saumya', programs: [{ name: 'LFX', org: 'KubeStellar', year: 2025 }, { name: 'LFX', org: 'KubeStellar — mentor', year: 2026 }] },
  { github: 'rishi', programs: [{ name: 'LFX', org: 'Meshery', year: 2026 }] },
  { github: 'kartikey', programs: [{ name: 'GSoC', org: 'C2SI', year: 2026 }, { name: 'Internship', org: 'Open Food Facts' }] },
];

describe('programRecord', () => {
  it('lists an organisation once when a later entry is a mentor role there', () => {
    expect(programRecord(people, ['LFX']).orgs).toEqual(['KubeStellar', 'Meshery']);
  });
  it('counts a student once however many terms they did', () => {
    expect(programRecord(people, ['GSoC'])).toEqual({ students: 3, selections: 4, orgs: ['ASF', 'OSIPI', 'NumFOCUS', 'C2SI'] });
  });
  it('matches any of the given names, ignoring case', () => {
    expect(programRecord(people, ['Summer of Bitcoin', 'SoB']).students).toBe(0);
    expect(programRecord(people, ['lfx']).students).toBe(2);
  });
  it('does not count an internship at a programme org as the programme', () => {
    expect(programRecord(people, ['LFX']).selections).toBe(3);
  });
});

describe('programRecordLabel', () => {
  it('shows selections only when they exceed students', () => {
    expect(programRecordLabel(people, ['GSoC'])).toBe('3 NST students · 4 selections — ASF · OSIPI · NumFOCUS · C2SI.');
    expect(programRecordLabel([people[3]], ['LFX'])).toBe('1 NST student — Meshery.');
    expect(programRecordLabel(people, ['Outreachy'])).toBe('No NST selection in the Wall of Fame yet.');
  });
});
