/**
 * lib/roadmap.ts
 *
 * The step-by-step path for each mentorship programme, from finding an
 * organisation to starting as a mentee. The first six steps are the same for
 * every programme (they are how you become a contributor at all); the rest
 * follow each programme's own process. Steps that happen on a fixed date name
 * the milestones in lib/deadlines.ts, so the roadmap and the postcards always
 * show the same dates.
 */

import { DEADLINES, type Deadline, type Milestone } from './deadlines';

export type Phase = 'explore' | 'contribute' | 'apply' | 'mentee';

export const PHASE_LABEL: Record<Phase, string> = {
  explore: 'Explore',
  contribute: 'Contribute',
  apply: 'Apply',
  mentee: 'Become a mentee',
};

export interface RoadmapLink {
  label: string;
  href: string;
}

export interface RoadmapStep {
  id: string;
  phase: Phase;
  title: string;
  /** One or two sentences: why this step matters. */
  summary: string;
  /** What to actually do, in order. */
  actions: string[];
  /** Common mistakes for this step. */
  avoid?: string[];
  /** Tracker pages that do this step for you. */
  tools?: RoadmapLink[];
  /** Official pages outside the tracker. */
  links?: RoadmapLink[];
  /** When to do it: plain words, or milestones from lib/deadlines.ts by label. */
  when?: { text?: string; deadline?: string; labels?: string[] };
}

export interface Roadmap {
  id: string;
  name: string;
  short: string;
  /** The foundation, for LFX tracks. */
  track?: string;
  /** The lib/deadlines.ts entry with this cycle's dates. */
  deadline: string;
  intro: string;
  /** Rules worth knowing before starting. */
  rules: string[];
  steps: RoadmapStep[];
}

const GUIDE = 'https://github.com/nst-sdc/Open-Source-Tracker-NST/blob/main/osguidelines.md';

/** Steps 1 to 6: how anyone becomes a real contributor, whatever the programme. */
function foundationSteps(program: string, orgsLabel: string): RoadmapStep[] {
  return [
    {
      id: 'setup',
      phase: 'explore',
      title: 'Get your basics ready',
      summary: 'Every programme assumes you can use Git and GitHub. An hour here saves days later.',
      actions: [
        'Make a GitHub account with your real name and a photo, so maintainers recognise you.',
        'Learn the basic loop: fork, clone, branch, commit, push, open a pull request.',
        'Join the tracker so your pull requests are counted and your progress is visible.',
      ],
      tools: [
        { label: 'Get Started', href: '/get-started' },
        { label: 'Join the tracker', href: '/join' },
      ],
      when: { text: 'Now' },
    },
    {
      id: 'find-orgs',
      phase: 'explore',
      title: 'Find organisations',
      summary: `Hundreds of organisations take part. Searching the official lists by hand is slow, so start from ${orgsLabel} on the tracker and narrow it down.`,
      actions: [
        'Filter by the languages you know and by the most recent year.',
        'Hover a card to see its slots or projects year by year. Steady numbers mean the organisation comes back.',
        'Check "From NST" to see who from here has worked with it, and ask them.',
        'Add three organisations to My organisations. Three is enough; more spreads you thin.',
      ],
      avoid: ['Picking only by fame. Big names get the most applicants per slot.'],
      tools: [{ label: orgsLabel, href: `/organizations?program=${program}` }],
      when: { text: 'Start 3 to 6 months before applications open' },
    },
    {
      id: 'judge',
      phase: 'explore',
      title: 'Judge each organisation',
      summary: 'A good fit is active, matches your stack, and has maintainers who reply.',
      actions: [
        'Read what it builds: the website, the README and the main repositories.',
        'Check the stack against what you know on its GitHub page ("Top languages").',
        'Scan its main repository on Repo Activity: pull requests merged every month and maintainers active recently are good signs.',
        'Drop any organisation where nothing has been merged for months.',
      ],
      tools: [{ label: 'Repo Activity', href: '/repo-activity' }],
      when: { text: 'About 30 minutes per organisation' },
    },
    {
      id: 'get-inside',
      phase: 'contribute',
      title: 'Get inside the community',
      summary: 'Maintainers pick people they already know. Be someone they have seen being useful.',
      actions: [
        'Join the chat channel (Slack, Discord, Zulip, Matrix or the mailing list) and read for a few days.',
        'Install and run the project. Write down every setup problem you hit; that list is your first contribution.',
        'Join a community call. Listen first; afterwards, follow up on something that was said.',
      ],
      avoid: [
        'Posting "Hi, I am new, please guide me". Introduce yourself with what you already tried and one specific question.',
        'Asking "can I work on this?" without having read the issue.',
      ],
      when: { text: 'Week 1 with each organisation' },
    },
    {
      id: 'first-contributions',
      phase: 'contribute',
      title: 'Make your first contributions',
      summary: 'Small, correct changes build trust faster than one big one.',
      actions: [
        'Read open and recently closed issues to learn what the maintainers accept.',
        'Reproduce bugs and add what you found to the issue, even before you fix anything.',
        'File clear issues for problems you hit. If unsure, ask "is this intended or a bug?".',
        'Open small pull requests, follow the contribution guide, and respond to review quickly.',
      ],
      avoid: [
        'Chasing merges. Iterate until the pull request is the best it can be.',
        'Following up every day. Wait a week before a polite nudge.',
      ],
      tools: [{ label: 'My Work', href: '/check-work' }],
      when: { text: 'Weeks 2 to 8, and keep going' },
    },
    {
      id: 'help-beyond-prs',
      phase: 'contribute',
      title: 'Help beyond pull requests',
      summary: 'Mentors notice who makes the project better, not who opens the most pull requests.',
      actions: [
        'Review other people\'s pull requests: test them and leave useful comments.',
        'Answer newcomers\' questions you now know the answer to.',
        'Suggest features or improvements, with a short write-up, in the right channel.',
        'Show up every week. Steady activity beats one burst before the deadline.',
      ],
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      links: [{ label: 'NST open source guide', href: GUIDE }],
      when: { text: 'Every week until results' },
    },
  ];
}

const GSOC: Roadmap = {
  id: 'gsoc',
  name: 'Google Summer of Code',
  short: 'GSoC',
  deadline: 'gsoc-2027',
  intro: 'Google pays contributors to spend 12 weeks or more on a project with a mentoring organisation. Organisations publish ideas; you pick one, contribute, and send a proposal.',
  rules: [
    'Open to people 18 and over who are new or beginner open source contributors.',
    'Google\'s FAQ allows up to three proposals per contributor; check the current rules before applying.',
    'Selection is by the organisation\'s mentors, not Google.',
  ],
  steps: [
    ...foundationSteps('gsoc', 'GSoC organisations'),
    {
      id: 'info-session',
      phase: 'apply',
      title: 'Attend a contributor info session',
      summary: 'Google walks you through the programme and the application. All sessions cover the same content; one is enough.',
      actions: ['Pick the session that suits your time zone and note your questions in advance.'],
      when: { deadline: 'gsoc-2027', labels: ['contributor info session'] },
      links: [{ label: 'GSoC timeline', href: 'https://developers.google.com/open-source/gsoc/timeline' }],
    },
    {
      id: 'ideas',
      phase: 'apply',
      title: 'Read the ideas lists',
      summary: 'Once Google announces the accepted organisations, each one publishes the projects it wants help with.',
      actions: [
        'Check your three organisations are on the accepted list. If one is missing, move your effort to the others.',
        'Read every idea, then pick one or two that match what you have already worked on.',
        'Many organisations post ideas earlier on their own site or wiki: watch for them.',
      ],
      when: { deadline: 'gsoc-2027', labels: ['accepted organisations announced'] },
      links: [{ label: 'GSoC organisations', href: 'https://summerofcode.withgoogle.com/programs' }],
    },
    {
      id: 'mentors',
      phase: 'apply',
      title: 'Talk to the mentors about your idea',
      summary: 'The best proposals are shaped with the mentors before they are submitted.',
      actions: [
        'Research the idea first: read the related code and issues.',
        'Ask publicly, in the organisation\'s channel, what the mentors see as the priority.',
        'Share a short outline of your approach and ask for feedback.',
      ],
      avoid: ['Messaging mentors privately with "please assign me this project".'],
      when: { text: 'Between the org announcement and the application window' },
    },
    {
      id: 'proposal',
      phase: 'apply',
      title: 'Write your proposal',
      summary: 'This is the single most important document. Mentors look for a realistic plan from someone who already contributes.',
      actions: [
        'Use the organisation\'s template if it has one.',
        'Include: the problem, your approach, a week-by-week timeline, deliverables, your background and links to your merged pull requests.',
        'Share a draft with mentors early, at least a week before the deadline.',
      ],
      tools: [{ label: 'My Work (your PR links)', href: '/check-work' }],
      links: [{ label: 'GSoC contributor guide', href: 'https://google.github.io/gsocguides/student/' }],
      when: { text: 'Start before the window opens' },
    },
    {
      id: 'submit',
      phase: 'apply',
      title: 'Submit on the GSoC site',
      summary: 'Applications go through summerofcode.withgoogle.com only, as a final PDF.',
      actions: [
        'Register, upload your final proposal and check the preview.',
        'Submit days before the deadline. Late submissions are never accepted.',
      ],
      when: { deadline: 'gsoc-2027', labels: ['contributor applications open', 'contributor applications close'] },
      links: [{ label: 'GSoC site', href: 'https://summerofcode.withgoogle.com' }],
    },
    {
      id: 'keep-going',
      phase: 'apply',
      title: 'Keep contributing while they decide',
      summary: 'Mentors are still watching. People who disappear after submitting lose ground.',
      actions: ['Keep fixing issues and reviewing in your organisation until results come out.'],
      when: { deadline: 'gsoc-2027', labels: ['accepted contributors announced'] },
    },
    {
      id: 'mentee',
      phase: 'mentee',
      title: 'Start as a GSoC contributor',
      summary: 'Community bonding, then coding with your mentor, with a midterm and a final evaluation.',
      actions: [
        'Use community bonding to agree the plan and set up regular calls with your mentor.',
        'Post progress every week where the community can see it.',
        'Not selected? Keep going. Several NST students were turned down once and selected later.',
      ],
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      when: { deadline: 'gsoc-2027', labels: ['coding begins', 'midterm evaluations close', 'final work due'] },
    },
  ],
};

const LFX_RULES = [
  'You can have up to three LFX applications open at a time, across all foundations.',
  'You can complete only one LFX mentorship in your career, so choose carefully.',
  'You cannot apply again after graduating from, dropping out of or being removed from a mentorship.',
];

function lfxApplySteps(o: {
  deadline: string;
  listed: string[];
  info?: string[];
  open: string[];
  results: string[];
  begins: string[];
  where: RoadmapLink;
}): RoadmapStep[] {
  return [
    {
      id: 'projects',
      phase: 'apply',
      title: 'Find this term\'s mentorships',
      summary: 'Each term has its own list of projects, each with named mentors, a description and prerequisites.',
      actions: [
        'Open the term\'s listings on LFX and read every project in your organisations.',
        'Note each project\'s prerequisites and any task the mentors ask applicants to do.',
      ],
      links: [o.where, { label: 'LFX Mentorship', href: 'https://mentorship.lfx.linuxfoundation.org/' }],
      when: { deadline: o.deadline, labels: o.listed },
    },
    ...(o.info
      ? [{
          id: 'info-session',
          phase: 'apply' as const,
          title: 'Attend the mentee info session',
          summary: 'The foundation explains the term, the selection and what mentors look for.',
          actions: ['Join live if you can, or watch the recording, and bring your questions.'],
          when: { deadline: o.deadline, labels: o.info },
        }]
      : []),
    {
      id: 'shortlist',
      phase: 'apply',
      title: 'Pick up to three projects and talk to mentors',
      summary: 'Three open applications is the LFX limit. Fewer, stronger applications beat three rushed ones.',
      actions: [
        'Choose projects where you already have contributions, or can make some quickly.',
        'Ask questions on the project\'s issue or channel; complete any test task.',
      ],
      when: { text: 'As soon as projects are listed' },
    },
    {
      id: 'apply',
      phase: 'apply',
      title: 'Apply on LFX',
      summary: 'Each application needs your profile, a resume and a cover letter for that project.',
      actions: [
        'Fill in your LFX profile completely.',
        'Write a cover letter per project: why this project, what you have done in it, and how you will approach the work.',
        'Upload the resume and any task the mentors asked for. Apply well before the close.',
      ],
      when: { deadline: o.deadline, labels: o.open },
    },
    {
      id: 'selection',
      phase: 'apply',
      title: 'Selection',
      summary: 'Mentors review applications and may set an interview or a task.',
      actions: ['Keep contributing and keep an eye on your email and the LFX portal.'],
      when: { deadline: o.deadline, labels: o.results },
    },
    {
      id: 'mentee',
      phase: 'mentee',
      title: 'Start as an LFX mentee',
      summary: 'A paid term working with your mentors, with evaluations along the way.',
      actions: [
        'Agree goals and a weekly call with your mentors in the first week.',
        'Share progress in the open and write up what you built at the end.',
        'Not selected? Keep contributing; the next term lists new projects.',
      ],
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      when: { deadline: o.deadline, labels: o.begins },
    },
  ];
}

const LFX_CNCF: Roadmap = {
  id: 'lfx-cncf',
  name: 'LFX Mentorship: CNCF',
  short: 'LFX',
  track: 'CNCF',
  deadline: 'lfx-cncf-2027-term1',
  intro: 'Cloud native projects such as Kubernetes tooling, observability and security run paid 12-week mentorships through LFX, three terms a year.',
  rules: LFX_RULES,
  steps: [
    ...foundationSteps('lfx', 'LFX organisations'),
    ...lfxApplySteps({
      deadline: 'lfx-cncf-2027-term1',
      listed: ['project proposals open', 'project proposals close'],
      info: ['mentee info sessions'],
      open: ['mentee applications open', 'mentee applications close'],
      results: ['selections announced'],
      begins: ['mentorship begins', 'last day of term'],
      where: { label: 'CNCF mentoring repo', href: 'https://github.com/cncf/mentoring/tree/main/programs/lfx-mentorship' },
    }),
  ],
};

const LFX_OPENSSF: Roadmap = {
  id: 'lfx-openssf',
  name: 'LFX Mentorship: OpenSSF',
  short: 'LFX',
  track: 'OpenSSF',
  deadline: 'lfx-openssf-winter-2027',
  intro: 'The Open Source Security Foundation runs mentorships on supply-chain and security tooling through LFX.',
  rules: LFX_RULES,
  steps: [
    ...foundationSteps('lfx', 'LFX organisations'),
    ...lfxApplySteps({
      deadline: 'lfx-openssf-winter-2027',
      listed: ['applications opened'],
      open: ['applications opened', 'applications close'],
      results: ['accept and decline emails'],
      begins: ['mentorship starts', 'mentorship ends'],
      where: { label: 'OpenSSF mentorships on LFX', href: 'https://mentorship.lfx.linuxfoundation.org/' },
    }),
  ],
};

const LFX_RISCV: Roadmap = {
  id: 'lfx-riscv',
  name: 'LFX Mentorship: RISC-V',
  short: 'LFX',
  track: 'RISC-V',
  deadline: 'lfx-riscv-spring-2027',
  intro: 'RISC-V International mentors people on processors, compilers, simulators and Linux support for the RISC-V architecture, through LFX.',
  rules: [...LFX_RULES, 'Only the first selected mentee on each RISC-V project receives a stipend.'],
  steps: [
    ...foundationSteps('lfx', 'LFX organisations'),
    ...lfxApplySteps({
      deadline: 'lfx-riscv-spring-2027',
      listed: ['mentorships listed on LFX'],
      open: ['applications open', 'applications close'],
      results: ['review and selection'],
      begins: ['spring term starts', 'spring term ends'],
      where: { label: 'RISC-V mentorship', href: 'https://riscv.org/community/mentorship/' },
    }),
  ],
};

const OUTREACHY: Roadmap = {
  id: 'outreachy',
  name: 'Outreachy',
  short: 'Outreachy',
  deadline: 'outreachy-may-2027',
  intro: 'Paid three-month internships for people underrepresented in tech. You apply first, then contribute to a project for about a month before the final application.',
  rules: [
    'Eligibility depends on Outreachy\'s criteria; check them on the site before starting.',
    'The initial application window is short, about one week.',
    'Contributions during the contribution period decide who is selected.',
  ],
  steps: [
    ...foundationSteps('outreachy', 'Outreachy organisations'),
    {
      id: 'initial-application',
      phase: 'apply',
      title: 'Send the initial application',
      summary: 'Eligibility questions and short essays. Only approved applicants can see the projects and contribute.',
      actions: ['Answer the essays honestly and specifically; they are read by people.', 'Check your availability for the full internship.'],
      when: { deadline: 'outreachy-may-2027', labels: ['May 2027 applications expected to open', 'May 2027 applications expected to close'] },
      links: [{ label: 'Outreachy: apply', href: 'https://www.outreachy.org/apply/' }],
    },
    {
      id: 'contribution-period',
      phase: 'apply',
      title: 'Contribute during the contribution period',
      summary: 'Once approved, pick one or two projects and contribute for about a month, with mentors watching.',
      actions: ['Record every contribution on the Outreachy site as you make it.', 'Ask mentors which tasks matter most; quality beats count.'],
      when: { text: 'About a month after initial applications close' },
    },
    {
      id: 'final-application',
      phase: 'apply',
      title: 'Submit the final application',
      summary: 'A project plan and timeline for the internship, alongside your recorded contributions.',
      actions: ['Write a week-by-week plan with your mentor\'s input.', 'Submit before the end of the contribution period.'],
      when: { text: 'At the end of the contribution period' },
    },
    {
      id: 'mentee',
      phase: 'mentee',
      title: 'Start as an Outreachy intern',
      summary: 'Three months of paid, mentored work, with regular check-ins and blog posts.',
      actions: ['Set up weekly calls with your mentor and blog about your progress as Outreachy asks.'],
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      when: { text: 'May round: interns start around late May' },
    },
  ],
};

export const ROADMAPS: ReadonlyArray<Roadmap> = [GSOC, LFX_CNCF, LFX_OPENSSF, LFX_RISCV, OUTREACHY];

export function findRoadmap(id: string | null | undefined): Roadmap {
  return ROADMAPS.find((r) => r.id === id) ?? ROADMAPS[0];
}

/** The milestones a step is tied to, in date order; empty when it has none. */
export function stepMilestones(step: RoadmapStep, list: ReadonlyArray<Deadline> = DEADLINES): Milestone[] {
  if (!step.when?.deadline || !step.when.labels) return [];
  const d = list.find((x) => x.id === step.when!.deadline);
  if (!d) return [];
  return d.milestones.filter((m) => step.when!.labels!.includes(m.label));
}
