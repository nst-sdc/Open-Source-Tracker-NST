/**
 * lib/roadmap.ts
 *
 * The step-by-step path for each mentorship programme, from finding an
 * organisation to starting as a mentee. The first fifteen steps are the same for
 * every programme (they are how you become a contributor at all); the rest
 * follow each programme's own process. Steps that happen on a fixed date name
 * the milestones in lib/deadlines.ts, so the roadmap and the postcards always
 * show the same dates.
 */

import { DEADLINES, type Deadline, type Milestone } from './deadlines';

export type Phase = 'explore' | 'join' | 'contribute' | 'regular' | 'apply' | 'mentee' | 'beyond';

export const PHASE_LABEL: Record<Phase, string> = {
  explore: 'Explore',
  join: 'Get inside',
  contribute: 'Contribute',
  regular: 'Become a regular',
  apply: 'Apply',
  mentee: 'Mentee',
  beyond: 'Beyond the programme',
};

/** The title a student holds while their current stop is in this phase. */
export const PHASE_RANK: Record<Phase, string> = {
  explore: 'Explorer',
  join: 'Newcomer',
  contribute: 'Contributor',
  regular: 'Regular',
  apply: 'Applicant',
  mentee: 'Mentee',
  beyond: 'Maintainer in the making',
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
  /** Habits that work at this step. */
  dos?: string[];
  /** Common mistakes for this step. */
  avoid?: string[];
  /** Kinds of work that count as a contribution (shown as a list). */
  counts?: string[];
  /** What this stage is really like: waits, rejections, how long it takes. */
  reality?: string[];
  /** One line: how you know this stop is cleared. */
  doneWhen?: string;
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

/**
 * The journey every programme shares: how someone goes from never having
 * contributed to being a regular that mentors already know. It follows how it
 * really happens (become a user, read the code, triage, a first small pull
 * request, surviving review, bigger work, then helping others and owning an
 * area), not just "open pull requests".
 */
function foundationSteps(program: string, orgsLabel: string): RoadmapStep[] {
  return [
    // ── Explore ──────────────────────────────────────────────────────────────
    {
      id: 'setup',
      phase: 'explore',
      title: 'Pack your basics',
      dos: ['Use one GitHub account for everything, under your real name.', 'Run git status before every commit and read what it lists.'],
      avoid: ['Working on main instead of a new branch.', 'git add . without looking: it commits editor files, build output and secrets by mistake.'],
      summary: 'Every programme assumes you can use Git and GitHub without help. An hour here saves days later.',
      actions: [
        'Make a GitHub account with your real name and a photo, so maintainers recognise you across projects.',
        'Practise the loop once on a practice repository: fork, clone, branch, commit, push, open a pull request.',
        'Learn three rescue moves: undo a commit, update your branch from upstream, and fix a merge conflict.',
        'Turn on two-factor authentication: GitHub requires it to contribute, and projects like Kubernetes ask for it.',
        'Join the tracker so your pull requests are counted and your progress is visible.',
      ],
      reality: ['Most first pull requests that go wrong do so because of Git, not code: a branch made from an old main, or unrelated files committed by mistake.'],
      doneWhen: 'You can open a clean pull request from a fresh branch without looking anything up.',
      tools: [
        { label: 'Get Started', href: '/get-started' },
        { label: 'Join the tracker', href: '/join' },
      ],
      links: [
        { label: 'Git explained: fork, origin, upstream', href: 'https://github.com/nst-sdc/open-source-dojo#2-how-the-pieces-fit' },
        { label: 'One-time Git setup', href: 'https://github.com/nst-sdc/open-source-dojo#3-one-time-setup' },
        { label: 'First Contributions (practice repo)', href: 'https://github.com/firstcontributions/first-contributions' },
      ],
      when: { text: 'Now' },
    },
    {
      id: 'dojo',
      phase: 'explore',
      title: 'Train in the Open Source Dojo',
      dos: ['Read the merged sample for a quest before starting it, then do your own version.', 'Read the bot\'s comment fully before pushing again.'],
      summary: 'Six practice pull requests to NST\'s own practice repository, from adding your name to reporting and fixing a bug. A bot checks each one and merges it when it is right, so you make your first mistakes where they cost nobody anything.',
      actions: [
        'Quest 1: fork the dojo and add your name. This is the whole fork → branch → commit → push → pull request loop.',
        'Quest 2: write a glossary entry and sign off your commits with git commit -s, as many real projects require.',
        'Quest 3: draw a small SVG avatar within the project\'s rules. Not every contribution is code.',
        'Quests 4 and 5: test existing code, then add a function with its own test. Lint, format and tests must all be green.',
        'Quest 6: pick one of the broken practice functions, report its bug in an issue, then fix your own copy and close the issue with "Closes #N".',
        'When the bot says no, read its comment, fix it on the same branch and push again. That is code review in miniature.',
      ],
      avoid: [
        'Opening a new pull request for every fix. Push to the same branch and the bot checks again.',
        'Editing files outside your quest. Real maintainers reject unrelated changes too.',
      ],
      reality: [
        'Most people get at least one quest bounced, usually for a missing sign-off or a file name that does not match their username. That is the point: here it costs a minute.',
        'Your quests tick themselves on this map once they are merged, usually within ten minutes.',
      ],
      doneWhen: 'All six quests are merged.',
      tools: [{ label: 'My Work', href: '/check-work' }],
      links: [
        { label: 'Open Source Dojo', href: 'https://github.com/nst-sdc/open-source-dojo' },
        { label: 'The quest loop, step by step', href: 'https://github.com/nst-sdc/open-source-dojo#5-the-quest-loop' },
        { label: 'Fixing common Git mistakes', href: 'https://github.com/nst-sdc/open-source-dojo#12-fixing-common-mistakes' },
        { label: 'Dojo contributing guide', href: 'https://github.com/nst-sdc/open-source-dojo/blob/main/CONTRIBUTING.md' },
        { label: 'Quest 1 sample: add your name', href: 'https://github.com/nst-sdc/open-source-dojo/pull/6' },
        { label: 'Quest 2 sample: a glossary entry', href: 'https://github.com/nst-sdc/open-source-dojo/pull/8' },
        { label: 'Quest 3 sample: an avatar', href: 'https://github.com/nst-sdc/open-source-dojo/pull/9' },
        { label: 'Quest 4 sample: tests for existing code', href: 'https://github.com/nst-sdc/open-source-dojo/pull/10' },
        { label: 'Quest 5 sample: a function with its test', href: 'https://github.com/nst-sdc/open-source-dojo/pull/11' },
        { label: 'Quest 6 sample: a bug fix that closes its issue', href: 'https://github.com/nst-sdc/open-source-dojo/pull/16' },
        { label: 'Signing off commits (DCO)', href: 'https://developercertificate.org/' },
      ],
      when: { text: 'Your first week' },
    },
    {
      id: 'find-orgs',
      phase: 'explore',
      title: 'Find organisations',
      dos: ['Choose by what you would enjoy using and working on for six months.', 'Ask an NST student who worked there what it is really like.'],
      summary: `Hundreds of organisations take part. Start from ${orgsLabel} on the tracker and narrow it to three.`,
      actions: [
        'Start with tools you already use: you understand their users, and you will notice what is broken.',
        'Filter by the languages you know and the most recent year, or browse by theme if you want something you would enjoy.',
        'Hover a card to see slots year by year. Steady numbers mean the organisation comes back.',
        'Check "From NST" to see who from here has worked with it, and ask them what it is like.',
        'Add three organisations to My organisations. More than three spreads you too thin.',
      ],
      avoid: ['Picking only by fame. The biggest names get the most applicants per slot.'],
      reality: [
        'People who start early pick one organisation and stay. People who start late jump between five and are known in none.',
        'Organisations get the most messages from December to March, before GSoC applications. Starting earlier means more attention from maintainers.',
      ],
      doneWhen: 'Three organisations are in My organisations.',
      tools: [{ label: orgsLabel, href: `/organizations?program=${program}` }],
      when: { text: 'Start 3 to 6 months before applications open' },
    },
    {
      id: 'judge',
      phase: 'explore',
      title: 'Judge each organisation',
      dos: ['Write one line per organisation: what it builds, its stack, and why you kept or dropped it.', 'Check that pull requests from outsiders were merged in the last three months.'],
      avoid: ['Judging by stars. Stars show popularity, not whether newcomers get reviewed.', 'Keeping an organisation whose last outside pull request was merged a year ago.'],
      summary: 'A good fit is active, uses a stack you know or want to learn, and has maintainers who reply.',
      actions: [
        'Read what it builds: the website, the README and the one or two repositories that matter.',
        'Check the stack against what you know ("Top languages" on its GitHub page).',
        'Open its main repository on Repo Activity: pull requests merged every month and maintainers replying are good signs.',
        'Check the basics: a LICENSE file (without one it is not open source), recent commits, and pull requests from outsiders actually being merged.',
        'Read a few long issue threads: are newcomers treated kindly, or do arguments take over?',
        'Drop any organisation that fails two of these. Keep the one you would use even without a programme.',
      ],
      reality: ['About 30 minutes per organisation is enough to rule most out. It is far cheaper than finding out after a month of work.'],
      doneWhen: 'You can say in one sentence what each organisation builds and why you kept it.',
      tools: [{ label: 'Repo Activity', href: '/repo-activity' }],
      links: [{ label: 'Guide: explore and judge', href: `${GUIDE}#step-3-explore-and-judge-each-organisation` }, { label: 'Open Source Guide: how to contribute', href: 'https://opensource.guide/how-to-contribute/' }],
      when: { text: 'About 30 minutes per organisation' },
    },

    // ── Get inside ───────────────────────────────────────────────────────────
    {
      id: 'get-inside',
      phase: 'join',
      title: 'Join the community',
      dos: ['Ask in the public channel, so the answer helps the next person too.', 'Thank people who help, and report back what worked.'],
      summary: 'Maintainers pick people they have already seen being useful. Your first job is to be seen, the right way.',
      actions: [
        'Read the contributing guide and code of conduct, including CLA or DCO sign-off rules.',
        'Join the chat and the developer mailing list, and read for a few days before posting. Read the archives and recent meeting notes too.',
        'Look up the project\'s governance or team page and its past programme projects, so you know who decides and what has been done.',
        'Search the channel history and closed issues before you ask anything.',
        'Introduce yourself with what you have already tried and one specific question.',
        'Find out who reviews and who merges: the maintainers you will be working with.',
      ],
      avoid: [
        '"Hi, I am new, please guide me." It gives nobody anything to reply to.',
        'Messaging maintainers privately about things that belong in the public channel.',
      ],
      reality: [
        'Google\'s GSoC guide advises staying humble and learning for "at least a few months" before expecting to lead anything.',
        'Many questions get no reply for a day or two. Maintainers are volunteers in other time zones; it is not personal.',
        'A good introduction often gets a maintainer suggesting where to start. A bare one gets a thumbs-up emoji.',
      ],
      doneWhen: 'A maintainer has replied to something you posted.',
      links: [
        { label: 'Guide: introduce yourself the useful way', href: `${GUIDE}#step-4-get-inside-the-organisation` },
        { label: 'GSoC guide: making first contact', href: 'https://google.github.io/gsocguides/student/making-first-contact' },
      ],
      when: { text: 'Week 1 with each organisation' },
    },
    {
      id: 'run-it',
      phase: 'join',
      title: 'Become a user',
      dos: ['Keep your notes as you go: exact command, exact error, your system and version.', 'Try the latest release and the main branch; bugs are often already fixed on one of them.'],
      summary: 'Before you change a project, use it. Users notice what is broken; that is where first contributions come from.',
      actions: [
        'Follow the setup guide exactly, on a clean machine or environment, and run the tests.',
        'Write down every step that confused you or failed, with the exact error.',
        'Use the tool for a small real task of your own, and try its edge cases.',
        'Read the user docs as you go and note anything wrong or missing.',
      ],
      avoid: ['Skipping the docs and asking in chat why the build fails.'],
      reality: ['Setup often takes a full day on large projects. Your list of setup problems is often your first merged pull request.'],
      doneWhen: 'It builds and its tests run on your machine, and you have a list of things that confused you.',
      when: { text: 'Week 1 to 2' },
    },
    {
      id: 'read-code',
      phase: 'join',
      title: 'Map the codebase',
      dos: ['Start from one feature you used and follow only that thread.', 'Ask about the exact place you got stuck, with the file and line.'],
      avoid: ['Trying to understand everything before touching anything.', '"Can someone explain the codebase?" Nobody can answer that; ask about the one thing you traced.'],
      summary: 'Nobody reads a large codebase end to end. Learn its shape, then follow one thread through it.',
      actions: [
        'Sketch the layout: where the entry point, the core modules, the tests and the docs live.',
        'Pick one feature you used and trace it from the user\'s action to the code that does it, with a debugger or print statements.',
        'Learn how the tests and CI run, and how to run a single test on its own.',
        'Read the architecture or design docs, if there are any, and recent design discussions.',
      ],
      reality: ['It feels slow and confusing for a week or two. Then one day you know where to look; that is the point of this stop.'],
      doneWhen: 'Given a bug report, you can guess which file or module to open first.',
      when: { text: 'Week 2 to 3, alongside the next stops' },
    },

    // ── Contribute ───────────────────────────────────────────────────────────
    {
      id: 'fit-role',
      phase: 'contribute',
      title: 'Take the role the project needs',
      summary: 'Every project is short of something different. Find where its queue is stuck and work there, instead of adding to the pile.',
      actions: [
        'Scan the main repository on Repo Activity and note three things: pull requests waiting for review, open issues, and how many people review and merge.',
        'Many pull requests waiting and few maintainers: act like a maintainer. Check out open pull requests, test them, review them, confirm bug reports and point out duplicates. Do not add to the queue yet.',
        'Maintainers who review quickly but few outside contributors: be a contributor. Pick open issues and send small pull requests.',
        'Issues arriving faster than anyone answers them: be a user. Reproduce reports, say which versions are affected, test proposed fixes and report back, and fix the docs that caused the questions.',
        'Look again every month. The gap moves, and you should move with it.',
      ],
      counts: [
        'Reproducing a bug and narrowing it down to the smallest example.',
        'Reviewing and testing someone else\'s pull request.',
        'Tests for code that has none.',
        'Docs, tutorials, examples and translations.',
        'Bug fixes and features.',
        'Benchmarks and performance measurements.',
        'Security problems, reported privately the way the project\'s security policy says.',
        'Build, packaging and CI fixes.',
        'Design work, accessibility checks and user feedback.',
        'Answering questions in chat, forums and issues.',
      ],
      dos: [
        'Say what you tested and how in every review: your system, the steps, what happened.',
        'Ask the maintainers "what would help most right now?" once you have done some homework.',
      ],
      avoid: [
        'Sending more pull requests to a project where forty are already waiting for review.',
        'Counting only code as contribution. Selection is about who made the project better.',
        'Acting as a gatekeeper: you can test and recommend, but only maintainers approve, close and merge.',
        'Trivial pull requests to raise your count: one-word typo fixes, whitespace, or a rename nobody asked for.',
      ],
      reality: [
        'You cannot approve or merge yet, but "I ran this on Ubuntu 24.04, the fix works, one edge case still fails" does most of a maintainer\'s review for them.',
        'Maintainers remember who made their week lighter far longer than who opened the most pull requests.',
      ],
      doneWhen: 'You can say which of the three your organisation is short of, and your last week of work there matches it.',
      tools: [{ label: 'Repo Activity', href: '/repo-activity' }],
      links: [{ label: 'Open Source Guide: what it means to contribute', href: 'https://opensource.guide/how-to-contribute/#what-it-means-to-contribute' }],
      when: { text: 'Before your first pull request, then every month' },
    },
    {
      id: 'triage',
      phase: 'contribute',
      title: 'Triage issues',
      dos: ['Search for duplicates before filing, and link the ones you find.', 'State the version, system and exact steps every time.'],
      summary: 'Issues are where you learn the codebase and where maintainers first learn your name.',
      actions: [
        'Read open issues, and recently closed ones to see how fixes are done.',
        'Reproduce a reported bug on your machine and comment with exactly what you saw, version included.',
        'File issues from your notes: short title, steps, expected, actual, your version and system.',
        'When something looks odd, ask "is this intended, or a bug?". The answer teaches you the design.',
      ],
      avoid: [
        'Commenting "can I work on this?" on an issue you have not read or reproduced.',
        '"X is broken! Please fix it." Say instead: "X doesn\'t happen when I do Y", with the steps.',
      ],
      reality: ['A clear reproduction is valued as much as a fix. Some maintainers remember the person who narrowed a bug down better than the one who fixed it.'],
      doneWhen: 'You have filed an issue or added a reproduction that a maintainer responded to.',
      links: [{ label: 'CLOTributor (CNCF issue finder)', href: 'https://clotributor.dev' }],
      when: { text: 'Week 2 onwards' },
    },
    {
      id: 'first-pr',
      phase: 'contribute',
      title: 'Your first pull request',
      dos: ['Make one change per pull request, and read your own diff before asking anyone else to.', 'Run the project\'s tests and lint locally before pushing.'],
      summary: 'Small and correct beats big and impressive. The goal is to learn the process, not to show off.',
      actions: [
        'Read a few recently merged pull requests to see what gets accepted, and a few closed unmerged ones to see why others were turned down.',
        'Pick something small: a docs fix from your setup notes, a typo in an error message, a small labelled bug.',
        'Say on the issue that you are working on it, and take one at a time.',
        'For anything more than a small fix, open an issue and agree the approach before writing code.',
        'Follow the guide: branch name, commit style, sign-off, tests, and a description that says how you tested it and links the issue ("Closes #37").',
        'Unsure of the direction? Open a draft pull request early and ask for feedback.',
      ],
      avoid: [
        'Reformatting whole files or mixing unrelated changes.',
        'Submitting AI-generated code you cannot explain line by line. You are responsible for every line, and many projects reject it outright.',
      ],
      reality: ['First pull requests often wait one to two weeks for a review. That is normal; use the time on your next issue.'],
      doneWhen: 'Your first pull request is open, with green checks and a clear description.',
      tools: [{ label: 'My Work', href: '/check-work' }],
      links: [
        { label: 'Writing a pull request people want to merge', href: 'https://github.com/nst-sdc/open-source-dojo#7-writing-a-pull-request-people-want-to-merge' },
        { label: 'Open Source Guide: how to contribute', href: 'https://opensource.guide/how-to-contribute/' },
      ],
      when: { text: 'Week 3 to 4' },
    },
    {
      id: 'review-loop',
      phase: 'contribute',
      title: 'Survive code review',
      dos: ['Push fixes to the same branch and say what changed in a short comment.', 'Ask when a comment is unclear, instead of guessing.'],
      summary: 'Review is where you actually learn. Almost no first pull request is merged unchanged.',
      actions: [
        'Fix failing CI checks yourself: read the logs, run the same check locally.',
        'Reply to every review comment: make the change, or explain politely why not.',
        'Update your branch when main moves on (rebase or merge, whichever the project prefers).',
        'If nobody reviews for a week, ask once, politely, in the same pull request thread, not in private messages.',
        'If it is turned down, ask what would have made it acceptable. Do not argue.',
        'If you cannot finish, say so on the pull request so someone else can pick it up. Walking away silently is remembered.',
      ],
      avoid: [
        'Arguing with review comments or taking them personally.',
        'Tagging maintainers every day.',
        'Opening a new pull request instead of updating the old one.',
      ],
      reality: [
        'Review is not personal: CNCF\'s getting-started guide says the same to every new contributor, and reviewers are judging the change, not you.',
        'Three or four rounds of review on a small change is common, especially at first.',
        'Some pull requests are closed without merging: the approach was wrong, someone else fixed it first, or the project changed direction. Read why, and take that into the next one.',
      ],
      doneWhen: 'A pull request of yours has been merged.',
      when: { text: 'Weeks 3 to 8' },
    },
    {
      id: 'level-up',
      phase: 'contribute',
      title: 'Take on bigger work',
      dos: ['Agree the approach in the issue before writing code.', 'Add a test that fails without your change and passes with it.'],
      avoid: ['Claiming several issues at once and finishing none.', 'One huge pull request that nobody has time to review.', 'Building a feature nobody agreed to.'],
      summary: 'After a few small merges, move to changes that need real understanding: bugs across files, features with tests.',
      actions: [
        'Pick bugs that need you to understand more than one file, and add a test that fails before your fix.',
        'For anything that changes behaviour, write a short plan in the issue and wait for a yes before coding.',
        'Keep pull requests focused: split a big change into a series that can be reviewed one by one.',
        'Finish what you claim. If you cannot, say so on the issue and unassign yourself.',
      ],
      reality: ['This is where most people stall: bigger changes take weeks, not days. The ones who push through are the ones mentors remember.'],
      doneWhen: 'Three or more merged pull requests, at least one of them with tests.',
      when: { text: 'Months 2 to 3' },
    },

    // ── Become a regular ─────────────────────────────────────────────────────
    {
      id: 'help-beyond-prs',
      phase: 'regular',
      title: 'Help others',
      dos: ['Check out the pull request and run it before commenting on it.', 'Say what you tested and on which system.'],
      avoid: ['"LGTM" on a pull request you have not run. It helps nobody and maintainers notice.', 'Answering with a guess. Say when you are not sure.'],
      summary: 'Mentors pick people who make the project better and their own work lighter. Pull requests are only one way.',
      actions: [
        'Review other people\'s pull requests: check them out, test them, and comment on what worked and what did not.',
        'Answer newcomers\' questions you have already solved.',
        'Improve the docs you struggled with.',
        'Show up every week. A few hours a week for three months beats one burst before the deadline.',
      ],
      reality: ['Maintainers notice reviewers fast; there are always more pull requests than reviewers.'],
      doneWhen: 'You have reviewed others\' work and been active there in three or more different months.',
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      when: { text: 'Every week from here on' },
    },
    {
      id: 'calls',
      phase: 'regular',
      title: 'Show up at community calls',
      dos: ['Add your item to the agenda beforehand if the project keeps one.', 'Do what you said you would before the next call.'],
      avoid: ['Using the call to push for a review of your own pull request.', 'Promising work in front of everyone and then going silent.'],
      summary: 'Open meetings are the fastest way for mentors to put a face to your name.',
      actions: [
        'Find the schedule: the community page, the contributing guide, or a pinned message in chat.',
        'Read the agenda or last meeting\'s notes first, and prepare a two-line update.',
        'Join on time, listen first, and give your update in under a minute when there is space.',
        'Afterwards, post a short follow-up and do what you said you would before the next call.',
      ],
      reality: ['Your first call can feel awkward; nobody expects you to speak. By the third, people know your name.'],
      doneWhen: 'You have attended calls more than once and followed up on something.',
      links: [{ label: 'Guide: community calls and huddles', href: `${GUIDE}#community-calls-and-huddles` }],
      when: { text: 'Weekly or monthly, whatever the project holds' },
    },
    {
      id: 'own-area',
      phase: 'regular',
      title: 'Own an area',
      dos: ['Propose changes as an issue first; maintainers decide.', 'Help anyone who touches your area, including people competing for the same slot.'],
      avoid: ['Acting as if the area is yours to rule. You propose, maintainers decide.', 'Spreading across every module to look busy.'],
      summary: 'Regulars become the go-to person for some part of the project. That is what a mentor wants to see before saying yes.',
      actions: [
        'Pick an area you have touched several times: a module, the docs, the tests, a platform.',
        'Propose an improvement there as an issue first: the user problem, your idea, and the trade-offs.',
        'Take part in design discussions and RFCs, even just with careful questions.',
        'Keep a simple log of everything you have done; it becomes your proposal\'s evidence.',
      ],
      reality: ['When maintainers start tagging you on issues in your area, you are there. Most selected contributors reach this before applying.'],
      doneWhen: 'Maintainers ask you about your area, or you have led a discussion on a change there.',
      tools: [{ label: 'My Work', href: '/check-work' }],
      when: { text: 'Before the application window' },
    },
  ];
}

/** After the programme: where the journey actually leads. */
const BEYOND: RoadmapStep = {
  id: 'beyond',
  phase: 'beyond',
  title: 'Stay, review, maintain, mentor',
  dos: ['Review newcomers\' first pull requests the way you wished yours had been reviewed.'],
  avoid: ['Leaving the day the stipend ends. It is remembered, and it closes the door to maintainer roles.'],
  summary: 'The programme is a few months; the community is for years. The people who stay become reviewers, maintainers and the next mentors.',
  actions: [
    'Keep contributing after the programme ends, even a few hours a week.',
    'Review pull requests in your area and help the next batch of newcomers.',
    'Ask how to become a reviewer or maintainer; most projects have a written path.',
    'Kubernetes, for example: member (merged work and two reviewers to sponsor you), then reviewer (3+ months and about 20 reviewed or merged pull requests), then approver.',
    'Apache works the same way by merit: contributor, then committer once the project votes you in, then the project management committee.',
    'Come back as a mentor, and tell NST students how you did it.',
    'Not selected? Keep going. Several NST students were turned down once and selected later, or became maintainers of the project that said no.',
  ],
  reality: [
    'Most projects also drop inactive members: Kubernetes removes members after 12 months with no contributions.',
    'Rejection is usually about the number of slots, not your worth. The people who keep showing up are the ones who get the next yes.',
  ],
  links: [
    { label: 'Kubernetes contributor ladder', href: 'https://github.com/kubernetes/community/blob/master/community-membership.md' },
    { label: 'How Apache works', href: 'https://www.apache.org/foundation/how-it-works/' },
  ],
  doneWhen: 'You are reviewing or mentoring others in the project.',
  tools: [{ label: 'Wall of Fame', href: '/achievers' }],
  when: { text: 'For as long as you like' },
};

const GSOC: Roadmap = {
  id: 'gsoc',
  name: 'Google Summer of Code',
  short: 'GSoC',
  deadline: 'gsoc-2027',
  intro: 'Google pays contributors to spend 12 weeks or more on a project with a mentoring organisation. Organisations publish ideas; you pick one, contribute, and send a proposal.',
  rules: [
    'Open to people 18 and over who are new or beginner open source contributors.',
    'You can submit at most two proposals (down from three).',
    'Applications are judged by mentors on your proposal and your contributions; there are no deadline extensions, ever.',
    'Selection is by the organisation\'s mentors, not Google.',
  ],
  steps: [
    ...foundationSteps('gsoc', 'GSoC organisations'),
    {
      id: 'info-session',
      phase: 'apply',
      title: 'Attend a contributor info session',
      dos: ['Read the official FAQ first, so your questions are the ones it does not answer.'],
      avoid: ['Asking what the session or the FAQ already covers.'],
      summary: 'Google walks you through the programme and the application. All sessions cover the same content; one is enough.',
      actions: ['Pick the session that suits your time zone and note your questions in advance.'],
      when: { deadline: 'gsoc-2027', labels: ['contributor info session'] },
      links: [{ label: 'GSoC timeline', href: 'https://developers.google.com/open-source/gsoc/timeline' }],
    },
    {
      id: 'ideas',
      phase: 'apply',
      title: 'Read the ideas lists',
      dos: ['Compare this year\'s ideas with the organisation\'s past projects: what is new, what came back, what is gone.', 'Pick an idea in the part of the code you have already worked on.'],
      avoid: ['Picking an idea because it looks easy or short.', 'Asking mentors "which project should I take?" before reading the list.'],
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
      dos: ['Bring a draft and specific questions, in the channel the organisation names for it.'],
      summary: 'The best proposals are shaped with the mentors before they are submitted.',
      actions: [
        'Research the idea first: read the related code and issues.',
        'Ask publicly, in the organisation\'s channel, what the mentors see as the priority.',
        'Share a short outline of your approach and ask for feedback.',
        'Tell mentors up front about exams, travel or anything else that takes your time during the programme.',
      ],
      avoid: [
        'Messaging mentors privately with "please assign me this project".',
        'Picking a project nobody will mentor, or one that has been done many times before.',
      ],
      when: { text: 'Between the org announcement and the application window' },
    },
    {
      id: 'proposal',
      phase: 'apply',
      title: 'Write your proposal',
      dos: ['Link your merged pull requests; they are the strongest part of the proposal.'],
      summary: 'This is the single most important document. Mentors look for a realistic plan from someone who already contributes.',
      actions: [
        'Use the organisation\'s template if it has one.',
        'Include: a title, a short synopsis, the benefit to the community, related work, and a work breakdown with milestones and dates.',
        'Mark each deliverable as required or optional, and plan for investigation, tests and documentation, not just code.',
        'Keep your background short and relevant: links to your merged pull requests and reviews say more than a list of skills.',
        'Share a draft with mentors early. Organisations can take a week or more to reply.',
      ],
      avoid: [
        'Ignoring the organisation\'s template or format: many throw out proposals that do not follow it.',
        'AI-written proposals. Google\'s guide calls them "an automatic reject for most orgs".',
        'A project too big for the time. "Under-scoping is an annoyance. Incomplete is a disaster."',
      ],
      tools: [{ label: 'My Work (your PR links)', href: '/check-work' }],
      links: [
        { label: 'GSoC guide: writing a proposal', href: 'https://google.github.io/gsocguides/student/writing-a-proposal' },
        { label: 'GSoC contributor guide', href: 'https://google.github.io/gsocguides/student/' },
      ],
      when: { text: 'Start before the window opens' },
    },
    {
      id: 'submit',
      phase: 'apply',
      title: 'Submit on the GSoC site',
      dos: ['Submit a full draft early, then replace it with improved versions before the deadline.'],
      avoid: ['Leaving it to the last hour. The deadline is fixed and late proposals are not accepted.'],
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
      dos: ['Keep the same weekly pace you had before submitting.'],
      avoid: ['Going silent after you submit.', 'Asking mentors whether you are selected. They cannot say before the announcement.'],
      summary: 'Mentors are still watching. People who disappear after submitting lose ground.',
      actions: ['Keep fixing issues and reviewing in your organisation until results come out.'],
      when: { deadline: 'gsoc-2027', labels: ['accepted contributors announced'] },
    },
    {
      id: 'bonding',
      phase: 'mentee',
      title: 'Community bonding',
      dos: ['Agree with your mentors how and when you will report, and set up your environment fully.'],
      avoid: ['Treating it as a holiday and appearing on the first coding day.'],
      summary: 'Selected: about three weeks to meet your mentors, settle the plan and get ready, before coding starts.',
      actions: [
        'Agree the plan, the weekly call time and how you will report progress with your mentors.',
        'Set up everything you will need, and land a small fix in the area you will work on.',
        'Introduce your project to the community where everyone can see it.',
      ],
      reality: ['Plans change here, and that is fine: mentors often adjust scope once they see the details.'],
      doneWhen: 'Your plan is agreed and your first weekly call has happened.',
      when: { deadline: 'gsoc-2027', labels: ['accepted contributors announced', 'coding begins'] },
    },
    {
      id: 'coding',
      phase: 'mentee',
      title: 'Code, report and pass the midterm',
      dos: ['Say you are stuck within a day, with what you tried.', 'Open small pull requests every week.'],
      avoid: ['Going quiet when stuck or behind.', 'Saving everything for one large pull request at the end.'],
      summary: 'Weekly work in the open, with a midterm evaluation by your mentor.',
      actions: [
        'Push work in small pull requests, not one huge one at the end.',
        'Post a short update every week: done, next, blocked.',
        'Say early when something is taking longer; mentors adjust plans, they do not forgive silence.',
      ],
      reality: ['Something always takes twice as long as planned. That is what the buffer weeks in your proposal are for.'],
      doneWhen: 'Your midterm evaluation has passed.',
      when: { deadline: 'gsoc-2027', labels: ['coding begins', 'midterm evaluations close'] },
    },
    {
      id: 'final',
      phase: 'mentee',
      title: 'Finish and write it up',
      dos: ['List what was merged, what is still open, and what is left for the next person.'],
      avoid: ['Leaving unmerged work with no note on its state.'],
      summary: 'Wrap up, merge what you can, and publish a final report of what you built.',
      actions: [
        'Get your remaining work merged or clearly documented for whoever continues it.',
        'Write a final report or blog post with links to every pull request.',
        'Submit your final evaluation before the deadline.',
      ],
      doneWhen: 'Your final evaluation is submitted and your work is written up.',
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      when: { deadline: 'gsoc-2027', labels: ['final work due'] },
    },
    BEYOND,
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
      dos: ['Read the prerequisites of each project before deciding; they differ a lot.'],
      avoid: ['Choosing by the project name without reading the description and required skills.'],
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
          dos: ['Note what mentors say they look for, and check your application against it.'],
          avoid: ['Asking what the session or the programme FAQ already covers.'],
          summary: 'The foundation explains the term, the selection and what mentors look for.',
          actions: ['Join live if you can, or watch the recording, and bring your questions.'],
          when: { deadline: o.deadline, labels: o.info },
        }]
      : []),
    {
      id: 'shortlist',
      phase: 'apply',
      title: 'Pick up to three projects and talk to mentors',
      dos: ['Ask your questions on the project\'s issue or public channel.'],
      avoid: ['Applying to three unrelated projects just to fill the limit.', 'Messaging mentors privately when the project asks for questions in public.'],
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
      dos: ['Write each cover letter for that one project, with links to your work in it.'],
      avoid: ['The same cover letter pasted into every application.', 'Applying on the last day.'],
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
      dos: ['Reply quickly to any interview or task request.'],
      avoid: ['Asking mentors repeatedly for a decision.'],
      summary: 'Mentors review applications and may set an interview or a task.',
      actions: ['Keep contributing and keep an eye on your email and the LFX portal.'],
      when: { deadline: o.deadline, labels: o.results },
    },
    {
      id: 'mentee',
      phase: 'mentee',
      title: 'Start as an LFX mentee',
      dos: ['Tell your mentors early when something slips.'],
      avoid: ['Disappearing for a week without a word.'],
      summary: 'A paid term working with your mentors, with evaluations along the way.',
      actions: [
        'Agree goals and a weekly call with your mentors in the first week.',
        'Share progress in the open and write up what you built at the end.',
      ],
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      when: { deadline: o.deadline, labels: o.begins },
    },
    BEYOND,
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
    'Eligibility depends on Outreachy\'s criteria; check them on the site before starting. Past Outreachy and GSoC participants are not eligible.',
    'Interns are paid USD 7,000 for three months at about 30 hours a week; students need 42 consecutive days free of classes and exams.',
    'The initial application window is short, about one week, and the form cannot be saved: write your essays first.',
    'At least one recorded contribution is required, and you should apply to no more than two projects.',
  ],
  steps: [
    ...foundationSteps('outreachy', 'Outreachy organisations'),
    {
      id: 'initial-application',
      phase: 'apply',
      title: 'Send the initial application',
      dos: ['Give real, specific examples from your own life.'],
      avoid: ['Copying essays, or letting an AI write them.'],
      summary: 'Eligibility questions and short essays. Only approved applicants can see the projects and contribute.',
      actions: [
        'Write the five to seven essays (about 200 words each) in a document first; the form cannot be saved.',
        'Answer honestly and specifically, in your own words. Reviewers do not judge grammar, and AI-written essays are discouraged.',
        'Check your availability for the full internship.',
      ],
      when: { deadline: 'outreachy-may-2027', labels: ['May 2027 applications expected to open', 'May 2027 applications expected to close'] },
      links: [{ label: 'Outreachy: apply', href: 'https://www.outreachy.org/apply/' }, { label: 'Outreachy applicant guide', href: 'https://www.outreachy.org/docs/applicant/' }],
    },
    {
      id: 'contribution-period',
      phase: 'apply',
      title: 'Contribute during the contribution period',
      dos: ['Record each contribution on the Outreachy site the day you make it.'],
      avoid: ['Chasing the number of contributions over their quality.', 'Spreading across many projects; one or two is the advice.'],
      summary: 'Once approved, pick one or two projects and contribute for about a month, with mentors watching.',
      actions: [
        'Start small, then take on harder tasks. Most people take 5 to 10 days to land their first contribution.',
        'Record every contribution on the Outreachy site as you make it.',
        'Ask mentors which tasks matter most, and contribute at a steady pace; quality beats count.',
      ],
      reality: ['Mentors are not assigned to you: you have to reach out to the community yourself.'],
      when: { text: 'About a month after initial applications close' },
    },
    {
      id: 'final-application',
      phase: 'apply',
      title: 'Submit the final application',
      dos: ['Have your mentor read the timeline before you submit it.'],
      summary: 'A project plan and timeline for the internship, alongside your recorded contributions.',
      actions: [
        'Write a week-by-week plan with your mentor\'s input, with milestones where you share work at least every two weeks.',
        'Submit a day early, before the end of the contribution period.',
      ],
      avoid: ['A timeline with no milestones, or AI-generated code you cannot explain.'],
      when: { text: 'At the end of the contribution period' },
    },
    {
      id: 'mentee',
      phase: 'mentee',
      title: 'Start as an Outreachy intern',
      dos: ['Write your blog posts on time; they are part of the internship.'],
      avoid: ['Staying stuck in silence for days.'],
      summary: 'Three months of paid, mentored work, with regular check-ins and blog posts.',
      actions: [
        'Set up weekly calls with your mentor and blog about your progress as Outreachy asks.',
        'Stuck for more than a couple of hours? Ask for help rather than staying stuck.',
      ],
      tools: [{ label: 'Wall of Fame', href: '/achievers' }],
      when: { text: 'May round: interns start around late May' },
    },
    BEYOND,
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
