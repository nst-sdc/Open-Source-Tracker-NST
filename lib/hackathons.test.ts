import { describe, it, expect } from 'vitest';
import { parseHackathonIndex, parseProjectsPage, parseProfilePage, campusFromCollege, buildSubmissions, publicSubmissions, slugify, type HackerProfile } from './hackathons';

const card = (title: string, team: string, members: Array<[string, string]>, repo: string, blurb = 'Desc &#x27;here&#x27;') =>
  `<h3 class="t">${title}</h3><p class="mt-2 line-clamp-3 text-sm">${blurb}</p><div><p><span class="font-medium text-foreground">${team}</span>` +
  members.map(([s, n]) => `<span class="text-muted-foreground"><a class="transition-colors hover:x" href="/${s}">${n}</a></span>`).join('') +
  `</p><div><a href="https://github.com/${repo}" target="_blank" aria-label="${title}: Code" class="x">Code</a><a href="https://demo.example/v" aria-label="${title}: Demo">Demo</a></div></div>`;

const profileHtml = (role: string, gh?: string, li?: string) =>
  `<html><body>Hacker Jane @ jane Joined Nov 2026 ${role} India Projects ${gh ? `<a href="https://github.com/${gh}">GitHub</a>` : ''} ${li ? `<a href="https://www.linkedin.com/in/${li}">in</a>` : ''}</body></html>`;

describe('parsers', () => {
  it('reads the hackathon index without duplicates', () => {
    const pad = '<div class="absolute"></div>'.repeat(120); // the real card carries ~3 KB of image and chrome markup
    const html = `<a class="block" href="/hackathons/flagsmith">${pad}<img alt="Toggle Wars" src="x"/><span class="translate-y-[1px]">Remote</span><span class="translate-y-[1px]">Nov 26–29</span><h3 class="t">Toggle Wars</h3></a>` +
      `<a href="/hackathons/flagsmith">again</a><a href="/hackathons/cnh"><img alt="Cloud Native Hack" src="y"/></a>`;
    expect(parseHackathonIndex(html)).toEqual([{ slug: 'flagsmith', name: 'Toggle Wars', when: 'Nov 26–29' }, { slug: 'cnh', name: 'Cloud Native Hack' }]);
  });
  it('reads project cards: title, blurb, team, members, links; skips the Company directory', () => {
    const html = card('FlagLens', 'Maverick', [['pranav_singh', 'Pranav Singh']], 'Pranav-Singh-Devloper/flaglens') + card('Company', '', [], 'x/y');
    const p = parseProjectsPage(html);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ title: 'FlagLens', blurb: "Desc 'here'", team: 'Maverick', members: [{ slug: 'pranav_singh', name: 'Pranav Singh' }] });
    expect(p[0].links).toEqual([{ url: 'https://github.com/Pranav-Singh-Devloper/flaglens', label: 'Code' }, { url: 'https://demo.example/v', label: 'Demo' }]);
    // a title with its own colon still yields plain button labels
    const q = parseProjectsPage(card('flag-janitor: flags that clean up', 'K', [['injora', 'Injora']], 'Injora/flag-janitor'));
    expect(q[0].links.map((l) => l.label)).toEqual(['Code', 'Demo']);
  });
  it('reads a profile: role line, github and linkedin', () => {
    const p = parseProfilePage(profileHtml('Student at Rishihood University', 'somraj112', 'somraj-nandi-1'), 'somraj', 'Somraj Nandi', '2026-12-01T00:00:00Z');
    expect(p).toEqual({ slug: 'somraj', name: 'Somraj Nandi', role: 'Student at Rishihood University', github: ['somraj112'], linkedin: ['https://www.linkedin.com/in/somraj-nandi-1'], fetchedAt: '2026-12-01T00:00:00Z' });
    expect(parseProfilePage('', 'gone', 'Gone').role).toBe('');
  });
});

describe('campusFromCollege', () => {
  it('maps the ways students write the four campuses', () => {
    expect(campusFromCollege('Student at Rishihood University')).toBe('Rishihood');
    expect(campusFromCollege('Student at Newton school od technology,pune')).toBe('ADYPU');
    expect(campusFromCollege('Student at D.Y. Patil')).toBe('ADYPU');
    expect(campusFromCollege('Student at S-Vyasa Deemed To Be University')).toBe('SVYASA');
    expect(campusFromCollege("STUDENT at ST MARY'S GROUP OF INSTITUIONS")).toBe('SMRU');
    expect(campusFromCollege('STUDENT(1ST YEAR) at NEWTON SCHOOL OF TECHNOLOGY')).toBe('NST');
    expect(campusFromCollege("Student at St marry's group of institution")).toBe('SMRU');
    expect(campusFromCollege('Student at Newton School of Technology, Rishihood University')).toBe('Rishihood');
    expect(campusFromCollege('Student at Dy Patil Vidyapeeth online pune')).toBeNull();
    expect(campusFromCollege('Student at Vivekananda institute of professional studies')).toBeNull();
    expect(campusFromCollege('Software Engineer at Nokia')).toBeNull();
    expect(campusFromCollege('')).toBeNull();
  });
});

describe('buildSubmissions', () => {
  const roster = [
    { github: 'somraj112', name: 'Somraj Nandi', campus: 'Rishihood' as const, year: '3rd year' as const },
    { github: 'AyushCodes160', name: 'Ayush Kumar', campus: 'ADYPU' as const, year: '3rd year' as const },
    { github: 'Ayush-840', name: 'Ayush Kumar', campus: 'ADYPU' as const, year: '2nd year' as const },
    { github: 'WizardCarp85', name: 'Yashkumar Nimje', campus: 'Rishihood' as const, year: '3rd year' as const },
  ];
  const prof = (slug: string, name: string, role: string, github: string[] = []): HackerProfile => ({ slug, name, role, github, linkedin: [], fetchedAt: 'x' });
  it('keeps projects with a roster login, a stated campus, or a unique name on that campus; drops the rest', () => {
    const projects = parseProjectsPage(
      card('CohortCart', 'S', [['somraj', 'Somraj Nandi']], 'somraj112/CohortCart') +
      card('Rootnote', 'R', [['cm', 'Krishna .'], ['wizard', 'Yashkumar Nimje']], 'CosmicMagnetar/rootnote') +
      card('Notary', 'N', [['ayyush', 'Ayush Kumar']], 'ayush00git/notary') +
      card('Other', 'O', [['x', 'Someone Else']], 'x/y'),
    );
    const profiles = new Map([
      ['somraj', prof('somraj', 'Somraj Nandi', 'Student at Rishihood University')],
      ['cm', prof('cm', 'Krishna .', 'Student at Rishihood University')],
      ['wizard', prof('wizard', 'Yashkumar Nimje', 'Student at Newton School of Technology')], // NST, campus unsaid: the unique roster name settles it
      ['ayyush', prof('ayyush', 'Ayush Kumar', 'Student at NIT Hamirpur')],
      ['x', prof('x', 'Someone Else', 'SWE at Oracle', ['someone'])],
    ]);
    const subs = buildSubmissions('flagsmith', projects, profiles, roster);
    expect(subs.map((s) => s.key)).toEqual(['flagsmith/cohortcart', 'flagsmith/rootnote']);
    // single-member project: the repo owner on the roster is that member
    expect(subs[0].members[0]).toMatchObject({ github: 'somraj112', onRoster: true, campus: 'Rishihood', year: '3rd year' });
    // Krishna: campus from the stated college only; Yashkumar: unique roster name on that campus -> his login
    expect(subs[1].members[0]).toMatchObject({ name: 'Krishna .', campus: 'Rishihood', onRoster: false });
    expect(subs[1].members[1]).toMatchObject({ github: 'WizardCarp85', onRoster: true, year: '3rd year' });
    expect(subs[1].why).toContain('@WizardCarp85');
  });
  it('never matches on a shared name alone', () => {
    const projects = parseProjectsPage(card('Flagtrail', 'A', [['e4', 'Ayush Kumar']], 'Ayush-e4/flagtrail'));
    const profiles = new Map([['e4', prof('e4', 'Ayush Kumar', 'Student at Newton School of Technology, Pune')]]);
    const subs = buildSubmissions('flagsmith', projects, profiles, roster);
    expect(subs).toHaveLength(1); // the college counts…
    expect(subs[0].members[0]).toMatchObject({ campus: 'ADYPU', onRoster: false }); // …but two Ayush Kumars means no login is claimed
  });
  it('gives duplicate titles distinct keys', () => {
    const projects = parseProjectsPage(card('FlagPilot', 'A', [['a', 'A']], 'a/p') + card('FlagPilot', 'B', [['b', 'B']], 'b/p'));
    const profiles = new Map([['a', prof('a', 'A', 'Student at Rishihood University')], ['b', prof('b', 'B', 'Student at S-VYASA')]]);
    expect(buildSubmissions('h', projects, profiles, []).map((s) => s.key)).toEqual(['h/flagpilot', 'h/flagpilot-2']);
  });
});

describe('publicSubmissions and slugify', () => {
  it('hides, attaches awards, and puts awarded first', () => {
    const h = { slug: 'h', name: 'H', url: '', submissions: [
      { key: 'h/b', hackathon: 'h', title: 'B', blurb: '', team: '', members: [], links: [], why: '' },
      { key: 'h/a', hackathon: 'h', title: 'A', blurb: '', team: '', members: [], links: [], why: '' },
      { key: 'h/c', hackathon: 'h', title: 'C', blurb: '', team: '', members: [], links: [], why: '' },
    ] };
    const out = publicSubmissions(h, { hidden: ['h/a'], awards: { 'h/c': '1st place' } });
    expect(out.map((s) => [s.key, s.award ?? null])).toEqual([['h/c', '1st place'], ['h/b', null]]);
  });
  it('slugifies titles safely', () => {
    expect(slugify('FlagGuard — Zero-Redeploy Release Safety for Flagsmith')).toBe('flagguard-zero-redeploy-release-safety-for-flagsmith');
    expect(slugify('!!!')).toBe('project');
  });
});
