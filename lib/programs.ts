/**
 * lib/programs.ts
 *
 * The paid open source programmes on /programs: what each one is, what it
 * pays, who can apply and how selection works. Dates are not kept here: each
 * programme's timeline and countdown come from its chips (lib/deadlines.ts,
 * edited under Admin → Chips), matched by id prefix, so the page and the
 * postcard always agree.
 */
import type { Deadline } from './deadlines';

export interface ProgramInfo {
  id: string;
  name: string;
  short: string;
  org: string;
  /** Chips whose id starts with one of these belong to this programme. */
  chipPrefixes: string[];
  stipend: string;
  duration: string;
  eligibility: string;
  commitment: string;
  link: string;
  /** The tracker's own page for the programme's organisations. */
  orgs?: string;
  desc: string;
  /** How a contributor gets selected, in order. */
  steps: string[];
  tips: string[];
  /** Wall of Fame programme names that count as this programme. */
  hofNames: string[];
  color: string;
  accent: string;
  bg: string;
  dot: string;
}

export const PROGRAMS: ProgramInfo[] = [
  {
    id: 'gsoc',
    name: 'Google Summer of Code',
    short: 'GSoC',
    org: 'Google',
    chipPrefixes: ['gsoc-'],
    stipend: 'US$1,500 -- $6,600, by project size and country',
    duration: '12 weeks standard, extendable to 22 (late May -- August)',
    eligibility: '18 or older, new or beginner open source contributors; students and non-students',
    commitment: '90, 175 or 350 hours',
    link: 'https://summerofcode.withgoogle.com',
    orgs: '/organizations?program=gsoc',
    desc: "Google's programme, running since 2005: a contributor spends the summer on a project for an open source organisation, with mentors from that organisation and a stipend from Google. About 180 organisations take part each year, from Python and the Linux kernel to CERN and Wikimedia.",
    steps: [
      'Google announces the accepted organisations in February; each publishes an ideas list.',
      'Pick one or two organisations, join their chat, set the project up and start contributing.',
      'Discuss your idea with the mentors and write a proposal: the plan, a timeline and your prior contributions.',
      'Submit up to 2 proposals (down from 3 in 2027) in the contributor window.',
      'Organisations rank proposals and Google announces accepted contributors at the end of April.',
    ],
    tips: [
      'Start contributing 3--6 months before applications open: consistent community involvement now weighs more.',
      'Get a few PRs merged in the organisation before you submit.',
      "Talk to mentors on the organisation's channels before writing the proposal, not after.",
      'Read accepted proposals from previous years; many organisations publish them.',
      '2027 puts extra weight on AI / machine learning and security projects.',
    ],
    hofNames: ['gsoc', 'google summer of code'],
    color: 'text-brand-600', accent: 'border-brand-100', bg: 'bg-brand-500/5', dot: 'bg-brand-400',
  },
  {
    id: 'lfx',
    name: 'LFX Mentorship',
    short: 'LFX',
    org: 'Linux Foundation',
    chipPrefixes: ['lfx-'],
    stipend: 'US$3,000 -- $6,600, by region',
    duration: '12 weeks per term; terms and tracks run on their own dates',
    eligibility: '18 or older and allowed to work in your country',
    commitment: 'Full-time or part-time, set by each project',
    link: 'https://mentorship.lfx.linuxfoundation.org',
    orgs: '/organizations?program=lfx',
    desc: "The Linux Foundation's mentorship platform. CNCF, OpenSSF, RISC-V, the Linux kernel and most other LF projects run their mentorships through it, each on its own calendar, so one portal covers many programmes. Strong for infrastructure, cloud-native, security and hardware work.",
    steps: [
      'Each foundation lists its projects on LFX Mentorship for its term.',
      'Create an LFX profile with your résumé and skills.',
      'Apply to up to three projects; each asks for a cover letter and some set a task.',
      "Mentors review applications and may interview; you hear back on the track's announcement date.",
    ],
    tips: [
      "Watch each track's dates separately: OpenSSF, RISC-V and CNCF each run their own calendar.",
      'Contribute to a shortlisted project before applying; competition is high, especially for CNCF.',
      'Tailor each cover letter to the project: why you, what you have already done there, your plan.',
      "Do the project's task carefully when one is set; it often decides the selection.",
    ],
    hofNames: ['lfx', 'lfx mentorship', 'cncf', 'linux foundation'],
    color: 'text-violet-600', accent: 'border-violet-500/30', bg: 'bg-violet-500/5', dot: 'bg-violet-500',
  },
  {
    id: 'outreachy',
    name: 'Outreachy',
    short: 'Outreachy',
    org: 'Software Freedom Conservancy',
    chipPrefixes: ['outreachy-'],
    stipend: 'US$7,000',
    duration: '3 months: May -- August or December -- March',
    eligibility: 'People subject to systemic bias and underrepresentation in tech; detailed rules on the site',
    commitment: 'Full-time, 30+ hours a week',
    link: 'https://www.outreachy.org',
    orgs: '/organizations?program=outreachy',
    desc: 'Paid, remote internships in open source and open science for people underrepresented in tech. Two rounds a year, one of the highest stipends of any programme, with communities such as Wikimedia, GNOME, Mozilla and the Linux kernel.',
    steps: [
      'Submit the initial application in its one-week window; Outreachy checks eligibility.',
      'If approved, pick projects and contribute to them during the contribution period.',
      'Record your contributions and send a final application to one or two projects.',
      'Mentors choose interns from those who contributed; results come out before the round starts.',
    ],
    tips: [
      'Read the eligibility rules closely before the window opens; the window is only a week.',
      'The contribution period decides selection: contribute steadily and early.',
      'Keep talking to the mentors while you contribute.',
      'Past Outreachy interns are usually glad to help; ask them.',
    ],
    hofNames: ['outreachy'],
    color: 'text-success-600', accent: 'border-success-100', bg: 'bg-success-0', dot: 'bg-success-400',
  },
  {
    id: 'esoc',
    name: 'European Summer of Code',
    short: 'ESoC',
    org: 'ESoC hubs: probabl, German Center for Open Source AI, FBK',
    chipPrefixes: ['esoc-'],
    stipend: '€4,800 for 3 months full-time, pro-rated',
    duration: '12 weeks, in two batches (from mid April or late May)',
    eligibility: 'People new to open source; no other rules published',
    commitment: 'Full-time, remote (GitHub and Discord)',
    link: 'https://esoc.dev',
    orgs: '/organizations?program=esoc',
    desc: "A young European programme that pays stipends to newcomers to open source to work on open source and applied AI projects, from scikit-learn's company probabl to research institutes. It runs through regional hubs in France, Germany and Italy, with projects released in two batches.",
    steps: [
      'Projects are released in batches on esoc.dev, each with its own application steps.',
      "Register on the ESoC applicant form and complete each project's steps (often a pull request) by the batch deadline.",
      'Hubs and mentors evaluate, review and interview applicants.',
      'A letter with acceptance, waitlist or rejection arrives within six weeks; accept within a week.',
    ],
    tips: [
      'Apply in batch 1 if you can; batch 2 has a second chance with new projects.',
      'Open a pull request on a good first issue before the deadline when the project asks for one.',
      'Focus on at most three projects; quality beats count.',
      'Python and machine learning are common across the projects.',
    ],
    hofNames: ['esoc', 'european summer of code'],
    color: 'text-error-600', accent: 'border-error-100', bg: 'bg-error-500/5', dot: 'bg-error-400',
  },
  {
    id: 'summer-of-bitcoin',
    name: 'Summer of Bitcoin',
    short: 'SoB',
    org: 'Summer of Bitcoin',
    chipPrefixes: ['sob-'],
    stipend: 'Up to US$6,600, paid in bitcoin, by location',
    duration: '12 weeks (June -- August)',
    eligibility: 'University students',
    commitment: 'Full-time over the summer',
    link: 'https://www.summerofbitcoin.org',
    orgs: '/organizations?program=sob',
    desc: 'A global online internship that introduces university students to Bitcoin open source development and design: Bitcoin Core, Lightning (LDK), rust-bitcoin and related tooling. One of the few programmes focused on one ecosystem.',
    steps: [
      'Apply to a track (development or design) in the February window.',
      'Selected applicants join a bootcamp and solve Bitcoin coding challenges.',
      'Pass the challenges, then write a project proposal with an organisation.',
      'Organisations pick interns from the proposals; the internship runs over the summer.',
    ],
    tips: [
      'Learn Bitcoin and Lightning basics before the window: transactions, scripts, UTXOs.',
      'Contribute to a Bitcoin project on GitHub ahead of time.',
      'Cryptography or distributed-systems background helps.',
      'The bootcamp challenges filter hard; practise with past ones.',
    ],
    hofNames: ['summer of bitcoin', 'sob'],
    color: 'text-warning-600', accent: 'border-warning-200', bg: 'bg-warning-0', dot: 'bg-warning-400',
  },
  {
    id: 'lfdt',
    name: 'LF Decentralized Trust Mentorship',
    short: 'LFDT',
    org: 'LF Decentralized Trust',
    chipPrefixes: ['lfdt-'],
    stipend: 'Tiered by country of residence',
    duration: 'About 5½ months (mid June -- November)',
    eligibility: 'Anyone at any career stage who has not done another LF mentorship',
    commitment: 'Part-time, about 12--15 hours a week',
    link: 'https://lf-decentralized-trust-mentorships.github.io/mentorship-program/main/',
    orgs: '/organizations?program=lfdt',
    desc: 'The former Hyperledger Mentorship: Besu, Fabric, Indy, Web3j and the other LF Decentralized Trust ledgers and tools. Part-time and longer than the others, so it fits alongside a semester. Applications go through LFX.',
    steps: [
      'Projects are listed on the programme site and on LFX Mentorship.',
      'Apply on LFX to up to three projects with a cover letter.',
      'Mentors review, sometimes interview, and choose mentees before the work period.',
    ],
    tips: [
      'Learn the ledger basics: consensus, smart contracts, permissioned networks.',
      'Go, Java and Node.js cover most of the projects.',
      'Docker and container setups come up in nearly every project.',
      "Ask project leads questions on LF Decentralized Trust's Discord before applying.",
    ],
    hofNames: ['lfdt', 'hyperledger', 'lf decentralized trust'],
    color: 'text-brand-600', accent: 'border-brand-100', bg: 'bg-brand-0', dot: 'bg-brand-400',
  },
  {
    id: 'ospp',
    name: 'Open Source Promotion Plan',
    short: 'OSPP',
    org: 'ISCAS, Chinese Academy of Sciences',
    chipPrefixes: ['ospp-'],
    stipend: '¥8,000 -- ¥12,000 (about US$1,100 -- $1,700), by difficulty',
    duration: '3 months (July -- September)',
    eligibility: 'Students worldwide, 18 or older',
    commitment: 'Full-time over the summer',
    link: 'https://summer-ospp.ac.cn',
    orgs: '/organizations?program=ospp',
    desc: 'A summer programme run by the Institute of Software, Chinese Academy of Sciences. Students take on funded projects from open source communities such as openEuler, KDE and many Chinese-led projects; systems, compilers and operating systems are common.',
    steps: [
      'Register on the OSPP site in the registration window.',
      "Pick a project and discuss it with the community's mentors.",
      'Submit a project application with a plan before the deadline.',
      'Communities select students; coding runs July to September with a mid-term and a final review.',
    ],
    tips: [
      'Systems, compilers and OS work are well represented; read the project specs carefully.',
      "Contact mentors on the project's issue tracker or chat early.",
      "Write a technical, concrete application that answers the project's requirements.",
    ],
    hofNames: ['ospp', 'open source promotion plan'],
    color: 'text-violet-600', accent: 'border-violet-100', bg: 'bg-violet-0', dot: 'bg-violet-500',
  },
  {
    id: 'lkmp',
    name: 'Linux Kernel Mentorship Program',
    short: 'LKMP',
    org: 'Linux Foundation',
    chipPrefixes: ['lkmp-'],
    stipend: 'US$3,000 -- $6,600, via LFX (tiered by country)',
    duration: '12 weeks (Spring, Summer, Fall cohorts)',
    eligibility: 'Students and early-career developers worldwide',
    commitment: 'Part-time, about 20 hours a week',
    link: 'https://mentorship.linuxfoundation.org/',
    desc: 'The Linux Kernel Mentorship Program places mentees with experienced kernel developers to work on subsystems such as networking, storage, security and device drivers. It runs three times a year on LFX and is one of the best-known paths into kernel contribution.',
    steps: [
      'Projects are listed on LFX Mentorship under the Linux Foundation umbrella.',
      'Apply with a statement of interest; some projects ask for a small code sample.',
      'Mentor reviews and selects; work starts with a structured ramp-up plan.',
      'Complete mid-term and final evaluations to receive the stipend.',
    ],
    tips: [
      'Set up a local kernel build and run the kernel self-tests before applying.',
      'Fix a few kernel staging-tree bugs first; it shows you can read and patch C.',
      'Use the kernel mailing list conventions from day one: no HTML mail, inline replies.',
      'The Outreachy kernel track and the LFX kernel track share some mentors; experience in one helps with the other.',
    ],
    hofNames: ['lkmp', 'linux kernel mentorship'],
    color: 'text-orange-600', accent: 'border-orange-200', bg: 'bg-orange-50/40', dot: 'bg-orange-400',
  },
];

/** The chips that belong to a programme, in the order they are stored. */
export function chipsFor(p: ProgramInfo, chips: ReadonlyArray<Deadline>): Deadline[] {
  return chips.filter((c) => p.chipPrefixes.some((pre) => c.id.startsWith(pre)));
}
