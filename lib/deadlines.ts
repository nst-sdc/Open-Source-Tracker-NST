/**
 * lib/deadlines.ts
 *
 * Upcoming programme dates for the postcard pinned to every page: what is
 * published, what is only expected from past years, and the words that
 * explain each programme when the postcard is hovered. Dates are UTC; a date
 * without a time counts until the end of that day.
 */

export type DeadlineKind = 'published' | 'expected';

export interface Milestone {
  /** What happens, e.g. "applications close". */
  label: string;
  /** ISO date or date-time, UTC. */
  at: string;
  /** Milestones that are an estimate from last year's pattern. */
  estimated?: boolean;
  /** A link for the milestone itself, such as a session's meeting room. */
  url?: string;
  /** A short note shown beside it, such as the time in IST or the room. */
  note?: string;
  /** Shown in the popup and can turn the chip red, but never what the chip counts down to (info sessions, org-only steps). */
  info?: boolean;
  /** Marks the start or end of the window when applications (or the event) are open. */
  window?: 'open' | 'close';
}

export interface Deadline {
  id: string;
  program: string;
  /** Short name for the postcard. */
  short: string;
  /** Even shorter, for the stamp that peeks out at rest (defaults to "left"). */
  stamp?: string;
  kind: DeadlineKind;
  milestones: Milestone[];
  /** Plain-language explanation shown on hover. */
  about: string;
  /** Facts worth knowing before applying. */
  facts: string[];
  /** Where the dates come from and how sure they are. */
  source: string;
  url: string;
  /** The tracker's own page for the programme, when it has one. */
  more?: string;
  /** Kept in the file but off the postcard for now. */
  hidden?: boolean;
}

export const DEADLINES: ReadonlyArray<Deadline> = [
  {
    id: 'mlh-spring-2027',
    program: 'MLH Fellowship, Spring 2027',
    short: 'MLH Fellowship',
    kind: 'published',
    hidden: true,
    milestones: [
      { label: 'applications close', at: '2027-01-04' },
      { label: 'batch starts', at: '2027-01-25' },
      { label: 'batch ends', at: '2027-04-16' },
    ],
    about: 'A 12-week remote programme where fellows work in small pods on open source projects with a mentor, part time, alongside studies.',
    facts: ['Runs 25 January to 16 April 2027.', 'Monday, Wednesday and Friday, about 20 hours a week.', 'Only the Software Engineering track is listed for Spring 2027.'],
    source: 'Dates quoted from MLH’s application form by a third-party site. Confirm on fellowship.mlh.io before planning around them.',
    url: 'https://fellowship.mlh.io/',
    more: '/programs',
  },
  {
    id: 'nst-workshop-2026',
    program: 'NST Open Source Workshop',
    short: 'NST workshop',
    stamp: 'Workshop',
    kind: 'published',
    hidden: true,
    milestones: [
      { label: 'workshop begins', at: '2026-12-25T09:30:00Z', window: 'open', note: '3:00 PM IST, A-506' },
      { label: 'last day', at: '2027-01-04T12:30:00Z', window: 'close', note: 'ends 6:00 PM IST' },
    ],
    about: 'A hands-on workshop at NST on how open source communities work, finding your way around large codebases, and making your first real contributions. Open to complete beginners.',
    facts: [
      'Daily from 25 December to 4 January, 3:00 to 6:00 PM, in room A-506, NST.',
      'Register your interest on the form first, then join the community chat for updates.',
      'A good start before GSoC 2027 and the LFX terms open.',
    ],
    source: 'Announced by the NST Open Source Community.',
    url: 'https://os.nstsdc.org/forms/open-source-workshop-interest-form',
    more: '/forms/open-source-workshop-interest-form',
  },
  {
    id: 'lfx-openssf-winter-2027',
    program: 'LFX Mentorship: OpenSSF, Winter 2027',
    short: 'LFX',
    stamp: 'OpenSSF',
    kind: 'published',
    milestones: [
      { label: 'applications opened', at: '2026-12-04', window: 'open' },
      { label: 'applications close', at: '2026-12-17', window: 'close' },
      { label: 'application review', at: '2027-01-07', info: true, note: '18 Dec to 7 Jan' },
      { label: 'accept and decline emails', at: '2027-01-08' },
      { label: 'onboarding on LFX', at: '2027-01-18', info: true, note: '8 to 18 Jan' },
      { label: 'mentorship starts', at: '2027-01-18' },
      { label: 'first evaluation due', at: '2027-02-26', info: true },
      { label: 'mentorship ends', at: '2027-04-09' },
      { label: 'final evaluation due', at: '2027-04-16', info: true },
    ],
    about: 'The Open Source Security Foundation’s winter–spring mentorships on LFX. Each pairs a mentee with an OpenSSF maintainer on a supply-chain or security project for 12 weeks, with final presentations to the community in late April.',
    facts: [
      '9 mentorships are open: BEAR, Darnit, gittuf, Minder, Zarf, Gemara, Privateer, BOMHort and OSS-CRS.',
      'Apply to each mentorship you want on its LFX page; each asks for a cover letter, and some set a task.',
      'Python, Go and supply-chain security (SBOMs, provenance, policy) are the common skills.',
    ],
    source: 'OpenSSF’s announcement, Winter–Spring 2027 timeline (updated 10 December 2026). The LFX listings still show an older 1 Jan to 30 Apr term.',
    url: 'https://mentorship.lfx.linuxfoundation.org/',
    more: '/organizations?program=lfx',
  },
  {
    id: 'lfx-riscv-spring-2027',
    program: 'LFX Mentorship: RISC-V, Spring 2027',
    short: 'LFX',
    stamp: 'RISC-V',
    kind: 'published',
    milestones: [
      { label: 'programmes notified', at: '2026-12-04', info: true },
      { label: 'mentorships listed on LFX', at: '2027-01-07' },
      { label: 'applications open', at: '2027-01-08', window: 'open' },
      { label: 'applications close', at: '2027-02-08T11:59:00Z', note: '7 Feb, anywhere on Earth', window: 'close' },
      { label: 'review and selection', at: '2027-02-28', info: true, note: '8 to 28 Feb' },
      { label: 'spring term starts', at: '2027-03-01' },
      { label: 'decline emails sent', at: '2027-03-16', info: true },
      { label: 'spring term ends', at: '2027-05-31' },
    ],
    about: 'RISC-V International’s mentorships on LFX: compilers, simulators, Linux and Android ports, and spec tooling for the open RISC-V instruction set.',
    facts: [
      'The selected Spring 2027 mentorships go up on LFX on 7 January; apply from 8 January to 7 February (anywhere on Earth).',
      'The first selected mentee on each project gets a stipend from the sponsor; extra mentees may join for experience without one.',
      'Questions go to #risc-v-mentorship-questions on the RISC-V Slack.',
    ],
    source: 'RISC-V International’s mentorship page, Spring 2027 timeline (updated 4 December 2026).',
    url: 'https://riscv.org/community/mentorship/',
    more: '/organizations?program=lfx',
  },
  {
    id: 'lfx-cncf-2027-term1',
    program: 'LFX Mentorship: CNCF, Term 1 2027',
    short: 'LFX',
    stamp: 'CNCF',
    kind: 'published',
    milestones: [
      { label: 'project proposals open', at: '2027-01-06' },
      { label: 'mentor and maintainer info sessions', info: true, at: '2027-01-12', note: 'times to be announced' },
      { label: 'project proposals close', at: '2027-01-27T18:00:00Z' },
      { label: 'mentee info sessions', info: true, at: '2027-01-28', note: 'times to be announced' },
      { label: 'mentee applications open', at: '2027-02-03T00:00:00Z', window: 'open' },
      { label: 'mentee applications close', at: '2027-02-16T23:59:00Z', window: 'close' },
      { label: 'selections announced', at: '2027-03-05' },
      { label: 'mentorship begins', at: '2027-03-08' },
      { label: 'last day of term', at: '2027-05-28' },
    ],
    about: 'Cloud Native Computing Foundation projects (Kubernetes tools, Jaeger, WasmEdge, Meshery, KubeStellar and more) post full-time, three-month mentorships with a stipend paid in two parts.',
    facts: [
      'Maintainers propose projects 6 to 27 January; the full list appears before mentee applications open on 3 February.',
      'Apply on LFX between 3 and 16 February with a cover letter; mentors may also set a task or interview you.',
      'Mentee info sessions run on 28 January in several time zones; selections are sent 3 to 5 March.',
      'Most mentorship ideas over the last five terms (Mar 2025 – Aug 2026): KubeStellar 17, OpenKruise 15, WasmEdge 12, KubeEdge 10, Volcano 10, Harbor 9, Jaeger 9, Kyverno 9, Prometheus 8. More ideas usually means more slots, so these are good places to start now (count by Om Lahorey).',
    ],
    source: 'CNCF’s published Term 1 2027 timeline (cncf/mentoring, status: planning).',
    url: 'https://github.com/cncf/mentoring/tree/main/programs/lfx-mentorship/2027/01-Mar-May',
    more: '/organizations?program=lfx',
  },
  {
    id: 'gsoc-2027',
    program: 'Google Summer of Code 2027',
    short: 'GSoC 2027',
    stamp: 'GSoC',
    kind: 'published',
    milestones: [
      { label: 'contributor info session', info: true, at: '2026-12-21T16:00:00Z', note: '9:30 PM IST', url: 'https://meet.google.com/bgb-grry-zcr' },
      { label: 'contributor info session', info: true, at: '2027-01-07T14:00:00Z', note: '7:30 PM IST', url: 'https://meet.google.com/byx-swtb-nmr' },
      { label: 'contributor info session', info: true, at: '2027-01-13T17:00:00Z', note: '10:30 PM IST', url: 'https://meet.google.com/yov-ffqc-tnq' },
      { label: 'organisation applications open', at: '2027-01-18T18:00:00Z', info: true },
      { label: 'contributor info session', info: true, at: '2027-01-21T02:00:00Z', note: '7:30 AM IST', url: 'https://meet.google.com/cuj-gysq-ooy' },
      { label: 'organisation applications close', at: '2027-02-02T18:00:00Z', info: true },
      { label: 'accepted organisations announced', at: '2027-02-18T18:00:00Z' },
      { label: 'contributor applications open', at: '2027-03-15T18:00:00Z', window: 'open' },
      { label: 'contributor applications close', at: '2027-03-30T18:00:00Z', window: 'close' },
      { label: 'accepted contributors announced', at: '2027-04-29T18:00:00Z' },
      { label: 'coding begins', at: '2027-05-24' },
      { label: 'midterm evaluations close', at: '2027-07-09T18:00:00Z' },
      { label: 'final work due', at: '2027-08-23T18:00:00Z' },
    ],
    about: 'Google’s paid programme pairing new contributors with open source organisations for a summer project (8 to 22 weeks, most are 12). The best-known entry point into open source.',
    facts: [
      'Google runs four online contributor info sessions with the same content; attend any one (links in the dates above).',
      'Between 18 February and 14 March, talk to the accepted organisations and contribute before you write a proposal.',
      'Google is putting more weight on steady community participation, and wants more organisations in AI/ML and security.',
      'Google expects about 20 new organisations; every organisation must have an AI tool usage policy.',
      'Use the 2026 organisation list on this tracker to shortlist now; most organisations return each year.',
    ],
    source: 'Google’s official GSoC 2027 timeline and announcement (9 December 2026); info sessions as announced by the GSoC team.',
    url: 'https://developers.google.com/open-source/gsoc/timeline',
    more: '/organizations?program=gsoc',
  },
  {
    id: 'outreachy-may-2027',
    program: 'Outreachy, May 2027 round',
    short: 'Outreachy',
    kind: 'expected',
    hidden: true,
    milestones: [
      { label: 'December 2026 interns announced', at: '2026-11-30' },
      { label: 'December 2026 internship starts', at: '2026-12-07' },
      { label: 'May 2027 applications expected to open', at: '2027-02-06', estimated: true, window: 'open' },
      { label: 'May 2027 applications expected to close', at: '2027-02-13', estimated: true, window: 'close' },
    ],
    about: 'Paid, remote three-month internships in open source for people underrepresented in tech, with two rounds a year and a contribution period before selection.',
    facts: ['The December 2026 round is closed; it runs 7 December 2026 to 8 March 2027.', 'In 2026 the May-round initial application window was 6 to 13 February, one week only.', 'Stipend US$7,000 for the internship.'],
    source: 'December round dates published by Outreachy; May 2027 window estimated from 2026.',
    url: 'https://www.outreachy.org/apply/',
    more: '/organizations?program=outreachy',
  },
  {
    id: 'esoc-2027',
    program: 'European Summer of Code 2027',
    short: 'ESoC',
    kind: 'expected',
    hidden: true,
    milestones: [
      { label: 'information event expected', at: '2027-01-30', estimated: true, info: true },
      { label: 'batch 1 applications expected to open', at: '2027-02-18T18:00:00Z', estimated: true, window: 'open' },
      { label: 'batch 1 applications expected to close', at: '2027-03-19T18:00:00Z', estimated: true, window: 'close' },
      { label: 'batch 2 applications expected to open', at: '2027-04-01T18:00:00Z', estimated: true, window: 'open' },
      { label: 'batch 1 projects expected to start', at: '2027-04-15', estimated: true },
      { label: 'batch 2 applications expected to close', at: '2027-04-30T18:00:00Z', estimated: true, window: 'close' },
      { label: 'batch 2 projects expected to start', at: '2027-05-25', estimated: true },
    ],
    about: 'Funds stipends for people new to open source to work on open source and applied AI projects across Europe, run by hubs in France (probabl), Germany (German Center for Open Source AI) and Italy (Fondazione Bruno Kessler).',
    facts: [
      'In 2026 there were two batches: applications 18 February to 19 March and 1 to 30 April (18:00 UTC), with projects starting 15 April and 25 May.',
      'Register on the ESoC form and also complete each project’s own steps (some ask for a pull request) by the deadline.',
      'No limit on how many projects you apply to; ESoC suggests focusing on three at most. Results within six weeks of the deadline.',
    ],
    source: 'ESoC’s 2026 timeline (esoc.dev and its GitHub applicant guide); 2027 dates are not announced, so these are estimates.',
    url: 'https://esoc.dev',
    more: '/organizations?program=esoc',
  },
  {
    id: 'sob-2027',
    program: 'Summer of Bitcoin 2027',
    short: 'SoB',
    kind: 'expected',
    hidden: true,
    milestones: [
      { label: 'applications expected to open', at: '2027-02-01', estimated: true, window: 'open' },
      { label: 'applications expected to close', at: '2027-02-15', estimated: true, window: 'close' },
      { label: 'project proposals expected due', at: '2027-04-20', estimated: true },
      { label: 'internship expected to start', at: '2027-06-01', estimated: true },
      { label: 'internship expected to end', at: '2027-08-31', estimated: true },
    ],
    about: 'A paid summer internship that brings university students into Bitcoin and Lightning open source: Bitcoin Core, LDK, rust-bitcoin and related tools, plus a design track.',
    facts: [
      'In 2026 applications ran 1 to 15 February and project proposals were due 20 April.',
      'Selected students first go through a bootcamp and a proposal stage before the 12-week internship.',
      'Stipend paid in bitcoin, set by location.',
    ],
    source: 'Summer of Bitcoin’s 2026 timeline; 2027 dates are not announced, so these are estimates.',
    url: 'https://www.summerofbitcoin.org',
  },
  {
    id: 'lfdt-2027',
    program: 'LF Decentralized Trust Mentorship 2027',
    short: 'LFDT',
    kind: 'expected',
    hidden: true,
    milestones: [
      { label: 'mentee applications expected to open', at: '2027-03-31', estimated: true, window: 'open' },
      { label: 'mentee applications expected to close', at: '2027-05-08', estimated: true, window: 'close' },
      { label: 'mentorship expected to start', at: '2027-06-15', estimated: true },
      { label: 'mentorship expected to end', at: '2027-11-30', estimated: true },
    ],
    about: 'The former Hyperledger mentorship: part-time projects on Besu, Fabric, Indy, Web3j and the other LF Decentralized Trust codebases, applied for through LFX.',
    facts: [
      'In 2026 mentee applications ran 31 March to 8 May; the work ran 15 June to 30 November at about 12–15 hours a week.',
      'Apply on LFX Mentorship to up to three projects.',
      'You must not have done another Linux Foundation mentorship (such as a CNCF or RISC-V one) before.',
    ],
    source: 'LF Decentralized Trust’s 2026 cycle; 2027 dates are not announced, so these are estimates.',
    url: 'https://lf-decentralized-trust-mentorships.github.io/mentorship-program/main/',
  },
  {
    id: 'ospp-2027',
    program: 'Open Source Promotion Plan 2027',
    short: 'OSPP',
    kind: 'expected',
    hidden: true,
    milestones: [
      { label: 'student registration expected to open', at: '2027-04-29', estimated: true, window: 'open' },
      { label: 'project applications expected to close', at: '2027-06-16', estimated: true, window: 'close' },
      { label: 'coding expected to start', at: '2027-07-01', estimated: true },
      { label: 'coding expected to end', at: '2027-09-30', estimated: true },
    ],
    about: 'A summer programme run by the Institute of Software, Chinese Academy of Sciences: students worldwide take on funded projects from open source communities in China and beyond.',
    facts: [
      'In 2026 registration ran 29 April to 4 June, with project applications until 16 June; coding ran 1 July to 30 September.',
      'Open to students worldwide aged 18 or over; projects are listed in English and Chinese.',
    ],
    source: 'OSPP’s 2026 timeline; 2027 dates are not announced, so these are estimates.',
    url: 'https://summer-ospp.ac.cn',
  },
];

/** End of the day for a bare date, the instant itself for a date-time. */
export function milestoneTime(at: string): number {
  return /T/.test(at) ? Date.parse(at) : Date.parse(`${at}T23:59:59Z`);
}

/** The first milestone still ahead of `now`, or the last one when all have passed. */
/** The next date the chip counts down to; info-only milestones are skipped. */
export function nextMilestone(d: Deadline, now: number): Milestone | null {
  const ahead = d.milestones.filter((m) => !m.info && milestoneTime(m.at) > now).sort((a, b) => milestoneTime(a.at) - milestoneTime(b.at));
  return ahead[0] ?? null;
}

/** Where a programme stands, which sets the chip's colour:
 *  soon (red): any date, info sessions included, within seven days;
 *  open (green): applications, or the event, are open now;
 *  closed (grey): its application window has passed;
 *  upcoming (blue): nothing open yet. */
export type DeadlineStatus = 'soon' | 'open' | 'closed' | 'upcoming';

export function deadlineStatus(d: Deadline, now: number): DeadlineStatus {
  if (urgentMilestone(d, now)) return 'soon';
  const windows = d.milestones.filter((m) => m.window).sort((a, b) => milestoneTime(a.at) - milestoneTime(b.at));
  const passed = windows.filter((m) => milestoneTime(m.at) <= now);
  const last = passed[passed.length - 1];
  if (last?.window === 'open') return 'open';
  if (last?.window === 'close' && passed.length === windows.length) return 'closed';
  return 'upcoming';
}

/** Words for where a programme stands, phrased by what is coming:
 *  "Apply before the deadline" when applications are about to close, "Info session this week",
 *  "Opens this week", "Starts this week"; otherwise "Applications open", "Applications closed" or "Coming up". */
export function statusLabel(d: Deadline, now: number): string {
  const status = deadlineStatus(d, now);
  if (status === 'soon') {
    const m = urgentMilestone(d, now)!;
    const l = m.label.toLowerCase();
    if (m.window === 'close' || /\bclose/.test(l)) return 'Apply before the deadline';
    if (l.includes('session')) return 'Info session this week';
    if (/start|begin/.test(l)) return 'Starts this week';
    if (m.window === 'open' || /\bopen|listed/.test(l)) return 'Opens this week';
    if (/last day|ends?\b/.test(l)) return 'Final week';
    return 'This week';
  }
  if (status === 'open') return d.milestones.some((m) => m.window === 'open' && /workshop|event/.test(m.label)) ? 'Happening now' : 'Applications open';
  if (status === 'closed') return 'Applications closed';
  return 'Coming up';
}

/** How long before a date the chip turns red. */
export const URGENT_MS = 7 * 86_400_000;

/** The soonest date of any kind (info sessions included) within the next seven days, or null.
 *  The chip is red while this is set and green otherwise. */
export function urgentMilestone(d: Deadline, now: number): Milestone | null {
  const soon = d.milestones
    .filter((m) => { const t = milestoneTime(m.at); return t > now && t - now <= URGENT_MS; })
    .sort((a, b) => milestoneTime(a.at) - milestoneTime(b.at));
  return soon[0] ?? null;
}

export interface Countdown { days: number; hours: number; minutes: number; totalMs: number }

export function countdown(target: number, now: number): Countdown {
  const totalMs = Math.max(0, target - now);
  const days = Math.floor(totalMs / 86_400_000);
  const hours = Math.floor((totalMs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  return { days, hours, minutes, totalMs };
}

/** "41d 06h", "3h 12m", "12m", "now". */
export function formatCountdown(c: Countdown): string {
  if (c.totalMs <= 0) return 'now';
  if (c.days > 0) return `${c.days}d ${String(c.hours).padStart(2, '0')}h`;
  if (c.hours > 0) return `${c.hours}h ${String(c.minutes).padStart(2, '0')}m`;
  return `${Math.max(1, c.minutes)}m`;
}

/** "4 Jan 2027" in UTC. */
export function formatDate(at: string): string {
  return new Date(milestoneTime(at)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Deadlines on the postcard with something still ahead, soonest next milestone first. */
export function upcoming(list: ReadonlyArray<Deadline>, now: number): Array<{ deadline: Deadline; next: Milestone }> {
  return list
    .filter((d) => !d.hidden)
    .map((deadline) => ({ deadline, next: nextMilestone(deadline, now) }))
    .filter((x): x is { deadline: Deadline; next: Milestone } => x.next !== null)
    .sort((a, b) => milestoneTime(a.next.at) - milestoneTime(b.next.at));
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
const ID = /^[a-z0-9][a-z0-9-]{1,62}$/;
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);
const optStr = (v: unknown, max: number): string | undefined | false => {
  if (v === undefined || v === null || v === '') return undefined;
  return typeof v === 'string' && v.trim().length <= max ? (v.trim() || undefined) : false;
};
const isLink = (v: string) => v.startsWith('/') || /^https:\/\/[^\s]+$/.test(v);

/** A chip from the admin editor, checked before it is stored: every field the
 *  postcard reads is present and sane, dates are real UTC dates, links are
 *  https or same-site. Anything unknown is dropped. */
export function validateDeadline(input: unknown): { ok: true; deadline: Deadline } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Expected a chip.' };
  const o = input as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  if (!ID.test(id)) return { ok: false, error: 'The id must be 2–63 lowercase letters, digits or dashes, e.g. lfx-openssf-winter-2027.' };
  const program = str(o.program, 120);
  if (!program) return { ok: false, error: 'Give the programme name (up to 120 characters).' };
  const short = str(o.short, 24);
  if (!short) return { ok: false, error: 'Give the chip title (up to 24 characters), e.g. LFX.' };
  const stamp = optStr(o.stamp, 16);
  if (stamp === false) return { ok: false, error: 'The stamp is at most 16 characters.' };
  if (o.kind !== 'published' && o.kind !== 'expected') return { ok: false, error: 'Kind must be published or expected.' };
  const about = str(o.about, 1000);
  if (!about) return { ok: false, error: 'Write the description shown on hover.' };
  const source = str(o.source, 400);
  if (!source) return { ok: false, error: 'Say where the dates come from.' };
  const url = str(o.url, 500);
  if (!url || !/^https:\/\//.test(url)) return { ok: false, error: 'The official link must start with https://.' };
  const more = optStr(o.more, 300);
  if (more === false || (more && !isLink(more))) return { ok: false, error: 'The tracker link must start with / or https://.' };
  const facts = Array.isArray(o.facts) ? o.facts.map((f) => (typeof f === 'string' ? f.trim() : '')).filter(Boolean) : [];
  if (facts.length > 12 || facts.some((f) => f.length > 400)) return { ok: false, error: 'At most 12 facts, each up to 400 characters.' };
  if (!Array.isArray(o.milestones) || o.milestones.length === 0) return { ok: false, error: 'Add at least one date.' };
  if (o.milestones.length > 30) return { ok: false, error: 'At most 30 dates per chip.' };

  const milestones: Milestone[] = [];
  for (const [i, raw] of o.milestones.entries()) {
    const m = (raw ?? {}) as Record<string, unknown>;
    const n = `Date ${i + 1}`;
    const label = str(m.label, 80);
    if (!label) return { ok: false, error: `${n}: give it a label, e.g. "applications close".` };
    const at = typeof m.at === 'string' ? m.at.trim() : '';
    if (!(ISO_DATE.test(at) || ISO_DATE_TIME.test(at)) || Number.isNaN(Date.parse(ISO_DATE.test(at) ? `${at}T00:00:00Z` : at))) {
      return { ok: false, error: `${n} (${label}): use YYYY-MM-DD, or YYYY-MM-DDTHH:MMZ for a time in UTC.` };
    }
    if (ISO_DATE.test(at) && new Date(`${at}T00:00:00Z`).toISOString().slice(0, 10) !== at) return { ok: false, error: `${n} (${label}): ${at} is not a real date.` };
    const note = optStr(m.note, 120);
    if (note === false) return { ok: false, error: `${n}: the note is at most 120 characters.` };
    const link = optStr(m.url, 500);
    if (link === false || (link && !isLink(link))) return { ok: false, error: `${n}: the link must start with https:// or /.` };
    if (m.window !== undefined && m.window !== null && m.window !== '' && m.window !== 'open' && m.window !== 'close') return { ok: false, error: `${n}: window must be open, close or empty.` };
    milestones.push({
      label, at,
      ...(m.estimated === true ? { estimated: true } : {}),
      ...(link ? { url: link } : {}),
      ...(note ? { note } : {}),
      ...(m.info === true ? { info: true } : {}),
      ...(m.window === 'open' || m.window === 'close' ? { window: m.window } : {}),
    });
  }
  milestones.sort((a, b) => milestoneTime(a.at) - milestoneTime(b.at));

  return {
    ok: true,
    deadline: {
      id, program, short, ...(stamp ? { stamp } : {}), kind: o.kind, milestones, about, facts, source, url,
      ...(more ? { more } : {}), ...(o.hidden === true ? { hidden: true } : {}),
    },
  };
}
