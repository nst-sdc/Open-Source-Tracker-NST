import type { PersonEntry } from './data';

/**
 * What the Wall of Fame says about one programme: how many NST students
 * were selected, how many selections that adds up to (a student who did
 * two GSoC terms is one student, two selections), and the organisations.
 * Matched by any of the programme's names, case-insensitively.
 */
export function programRecord(achievers: PersonEntry[], names: string[]) {
  const want = names.map((n) => n.trim().toLowerCase());
  const students = new Set<string>();
  const orgs: string[] = [];
  let selections = 0;
  for (const a of achievers) {
    for (const p of a.programs ?? []) {
      if (!want.includes(p.name.trim().toLowerCase())) continue;
      selections += 1;
      students.add(a.github.toLowerCase());
      // "KubeStellar (CNCF) — mentor" is the same organisation as "KubeStellar (CNCF)".
      const org = p.org?.split(' — ')[0].trim();
      if (org && !orgs.includes(org)) orgs.push(org);
    }
  }
  return { students: students.size, selections, orgs };
}

/** "10 NST students · 11 selections — NumFOCUS · OSIPI." or the no-one-yet line. */
export function programRecordLabel(achievers: PersonEntry[], names: string[]): string {
  const { students, selections, orgs } = programRecord(achievers, names);
  if (students === 0) return 'No NST selection in the Wall of Fame yet.';
  let s = `${students} NST ${students === 1 ? 'student' : 'students'}`;
  if (selections > students) s += ` · ${selections} selections`;
  if (orgs.length) s += ' — ' + orgs.join(' · ');
  return s + '.';
}
