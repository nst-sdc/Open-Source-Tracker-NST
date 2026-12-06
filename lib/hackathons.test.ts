import { describe, it, expect } from 'vitest';
import { parseHackathonIndex, parseProjectsPage, parseProfilePage, campusFromCollege, buildSubmissions, publicSubmissions, manualSubmission, parseWinners, hasAllProjectsPage, parseListingTitle, awardFor, mappedMember, memberKey, slugify, type HackerProfile, blurbText, personName, PROFILE_VERSION } from './hackathons';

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
  it('reads solo-challenge cards: author, track, @handle, and the winners section', () => {
    const all = `<nav><a href="/wispr/projects">Winners</a><a href="/wispr/projects/all">All Projects</a></nav>` +
      `<li><h3 class="t">DeckAgent: Decks From Your Repo</h3><p class="n">Arya P D<span class="s"> · <!-- -->Builders</span></p><div><p class="h"><span><a class="x" href="/arya_pd">@<!-- -->arya_pd</a></span></p></div>` +
      `<p class="b">DeckAgent turns a repository into a pitch deck and lets you edit every slide by voice, so a hackathon team ships the deck in minutes.</p>` +
      `<a href="https://deckagent.vercel.app/" aria-label="DeckAgent: Decks From Your Repo: Live">Live</a><a href="https://github.com/Aryapd021/Deck_Agent" aria-label="DeckAgent: Decks From Your Repo: Code">Code</a></li>` +
      `<h3>Developers</h3><h3>Company</h3>`;
    expect(hasAllProjectsPage(all)).toBe(true);
    const p = parseProjectsPage(all);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ title: 'DeckAgent: Decks From Your Repo', track: 'Builders', members: [{ slug: 'arya_pd', name: 'Arya P D' }] });
    expect(p[0].blurb.startsWith('DeckAgent turns a repository')).toBe(true);
    expect(p[0].links.map((l) => l.label)).toEqual(['Live', 'Code']);
    const winners = `<section id="winners"><ol><li><p>No-Code Track</p><p>₹1,00,000</p><h3>Hot Seat</h3><p>Anvitha PR</p></li><li><p>Builders Track</p><h3>nohandspilot</h3></li></ol></section>`;
    expect(parseWinners(winners)).toEqual([{ title: 'Hot Seat', track: 'No-Code Track' }, { title: 'nohandspilot', track: 'Builders Track' }]);
    expect(hasAllProjectsPage(winners)).toBe(false);
    const h = { winners: parseWinners(winners) };
    expect(awardFor(h, { key: 'w/hot-seat', title: 'Hot Seat' }, { awards: {} })).toBe('No-Code Track winner');
    expect(awardFor(h, { key: 'w/hot-seat', title: 'Hot Seat' }, { awards: { 'w/hot-seat': '1st, No-Code' } })).toBe('1st, No-Code');
    expect(awardFor(h, { key: 'w/x', title: 'Other' }, { awards: {} })).toBeUndefined();
  });
  it('prefers the embedded JSON list when the page carries one', () => {
    const entry = (id: string, title: string, team: string, slug: string, code: string | null) =>
      `{\\"id\\":\\"${id}\\",\\"title\\":\\"${title}\\",\\"team\\":\\"${team}\\",\\"members\\":[\\"${slug}\\"],\\"tracks\\":[\\"Builders\\"],\\"video\\":{\\"youtubeId\\":\\"abc\\"},\\"demo\\":null,\\"code\\":${code ? `\\"${code}\\"` : 'null'},\\"live\\":\\"https://x.app/\\",\\"blogs\\":[]}`;
    const html = `<h3 class="t">Cast</h3><p class="x">Aryan Kumar<span> · Builders</span></p><p class="b">Cast is an open source Raycast, with sixty characters of blurb here.</p>` +
      `<script>self.__next_f.push([1,"[${entry('11111111-1111-4111-8111-111111111111', 'Cast', 'Aryan Kumar', 'aryan_kr', 'https://github.com/Ario2006/cast-desktop.git')},${entry('22222222-2222-4222-8222-222222222222', 'Said \\u0026 Done', 'Syed Darain Qamar', 'darain24', null)}]"])</script>`;
    const p = parseProjectsPage(html);
    expect(p.map((x) => x.title)).toEqual(['Cast', 'Said & Done']);
    expect(p[0]).toMatchObject({ team: 'Aryan Kumar', members: [{ slug: 'aryan_kr', name: 'aryan_kr' }], track: 'Builders' });
    expect(p[0].links).toEqual([{ label: 'Demo', url: 'https://youtu.be/abc' }, { label: 'Live', url: 'https://x.app/' }, { label: 'Code', url: 'https://github.com/Ario2006/cast-desktop.git' }]);
    expect(p[0].blurb.startsWith('Cast is an open source')).toBe(true);
    expect(p[1].links.map((l) => l.label)).toEqual(['Demo', 'Live']);
  });
  it('names a hackathon from its listing page title', () => {
    expect(parseListingTitle('<title>Winners | No Hands: The Wispr Challenge | WeMakeDevs x Wispr Flow</title>')).toBe('No Hands: The Wispr Challenge');
    expect(parseListingTitle('<title>Projects | Toggle Wars | WeMakeDevs</title>')).toBe('Toggle Wars');
    expect(parseListingTitle('<title>WeMakeDevs</title>')).toBeNull();
    expect(parseListingTitle('<html></html>')).toBeNull();
  });
  it('reads a profile: role line, github and linkedin', () => {
    const p = parseProfilePage(profileHtml('Student at Rishihood University', 'somraj112', 'somraj-nandi-1'), 'somraj', 'Somraj Nandi', '2026-12-01T00:00:00Z');
    expect(p).toEqual({ slug: 'somraj', name: 'Somraj Nandi', role: 'Student at Rishihood University', github: ['somraj112'], linkedin: ['https://www.linkedin.com/in/somraj-nandi-1'], fetchedAt: '2026-12-01T00:00:00Z', v: PROFILE_VERSION });
    expect(parseProfilePage('', 'gone', 'Gone').role).toBe('');
    // the page's own heading wins over the listing's spelling of the name
    expect(parseProfilePage('<h1 class="x">Abhigya Sachdeva</h1> Joined Oct 2026 Student at Rishihood University India', 'spid3y', 'spid3y').name).toBe('Abhigya Sachdeva');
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
  it('takes a member\'s name from their profile when the listing only has the handle', () => {
    const roster = [{ github: 'ABHIGYA0205', name: 'Abhigya Sachdeva', campus: 'Rishihood' as const, year: '3rd year' as const }];
    const projects = [{ title: 'BizOwl', blurb: '', team: 'Room_Mates', members: [{ slug: 'spid3y', name: 'spid3y' }], links: [] }];
    const profiles = new Map([['spid3y', prof('spid3y', 'Abhigya Sachdeva', 'Student at Rishihood University')]]);
    const subs = buildSubmissions('switch', projects, profiles, roster);
    expect(subs[0].members[0]).toMatchObject({ name: 'Abhigya Sachdeva', github: 'ABHIGYA0205', onRoster: true });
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
  it('merges hand-added submissions and resolves their members on the roster', () => {
    const roster = [{ github: 'yats0x7', name: 'Yatharth Katta', campus: 'Rishihood' as const, year: '3rd year' as const }];
    const sub = manualSubmission('mergetober', { title: 'Cognee integrations', githubs: ['@yats0x7', 'someone-else', ''], links: [{ label: 'Code', url: 'https://github.com/x/y' }, { label: 'Demo', url: '' }] }, roster);
    expect(sub.key).toBe('mergetober/cognee-integrations');
    expect(sub.members).toEqual([
      { name: 'Yatharth Katta', slug: 'github:yats0x7', role: '', campus: 'Rishihood', year: '3rd year', github: 'yats0x7', onRoster: true },
      { name: 'someone-else', slug: 'github:someone-else', role: '', campus: null, year: undefined, github: 'someone-else', onRoster: false },
    ]);
    expect(sub.links).toEqual([{ label: 'Code', url: 'https://github.com/x/y' }]);
    const h = { slug: 'mergetober', name: 'Mergetober', url: '', submissions: [] };
    const out = publicSubmissions(h, { hidden: [], awards: { [sub.key]: 'Winner' }, manual: { mergetober: [sub] } });
    expect(out.map((s) => [s.key, s.award])).toEqual([['mergetober/cognee-integrations', 'Winner']]);
  });
  it('applies an admin member mapping on the public page', () => {
    const member = { name: 'Shresth', slug: 'shresth', role: 'Student at Rishihood University', campus: 'Rishihood' as const, onRoster: false };
    const sub = { key: 'wispr/mailmind', hackathon: 'wispr', title: 'MailMind', blurb: '', team: '', members: [member], links: [], why: '' };
    const mapped = mappedMember(member, { github: 'Shresth-14', name: 'Shresth Juyal', campus: 'Rishihood', year: '2nd year' });
    expect(mapped).toMatchObject({ name: 'Shresth Juyal', github: 'Shresth-14', year: '2nd year', onRoster: true, slug: 'shresth' });
    const out = publicSubmissions({ slug: 'wispr', name: 'W', url: '', submissions: [sub] }, { hidden: [], awards: {}, members: { [memberKey(sub.key, 'shresth')]: mapped } });
    expect(out[0].members[0].github).toBe('Shresth-14');
  });
  it('slugifies titles safely', () => {
    expect(slugify('FlagGuard — Zero-Redeploy Release Safety for Flagsmith')).toBe('flagguard-zero-redeploy-release-safety-for-flagsmith');
    expect(slugify('!!!')).toBe('project');
  });
});

describe('blurbText / personName', () => {
  it('drops the pasted heading and the form question', () => {
    expect(blurbText('### 1. What did you build, and what problem does it solve? I built **SKYVERSE**, a platform.')).toBe('I built SKYVERSE, a platform.');
    expect(blurbText('What did you build, and what problem does it solve? I built CohortCart.')).toBe('I built CohortCart.');
    expect(blurbText('Plain blurb.')).toBe('Plain blurb.');
  });
  it('trims a trailing dot from a name', () => {
    expect(personName('Krishna .')).toBe('Krishna');
    expect(personName('Md Sajjan')).toBe('Md Sajjan');
  });
});
