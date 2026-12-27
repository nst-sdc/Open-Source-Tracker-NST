/**
 * lib/roadmap-walkthroughs.ts
 *
 * Step-by-step walkthroughs for the roadmap stops a complete beginner gets
 * stuck on: making a first pull request at all, finding organisations on the
 * tracker, and a first pull request to a real project. A checkpoint marked
 * `guide` shows a "Show me how" button that opens the walkthrough for its stop.
 *
 * The first one follows the First Contributions project
 * (github.com/firstcontributions/first-contributions), the standard practice
 * repository for a first pull request.
 */

export interface WalkStep {
  title: string;
  /** Plain words: what to do and why. */
  body: string;
  /** Commands to run, one per line. */
  code?: string;
  link?: { label: string; href: string };
}

export interface Walkthrough {
  title: string;
  intro: string;
  /** About how long it takes. */
  time: string;
  steps: WalkStep[];
  /** What to do when it goes wrong. */
  stuck?: string[];
  links?: { label: string; href: string }[];
}

const FIRST_CONTRIB = 'https://github.com/firstcontributions/first-contributions';

export const WALKTHROUGHS: Readonly<Record<string, Walkthrough>> = {
  setup: {
    title: 'Your first pull request, step by step',
    intro: 'Never opened a pull request? Do it once on the First Contributions practice repository, where mistakes are fine and thousands of people have done it before you. You will add your name to a list.',
    time: 'About 30 minutes',
    steps: [
      {
        title: 'Install Git and tell it who you are',
        body: 'Download Git, then set the name and email that will appear on your commits. Use the same email as your GitHub account so the commits count as yours.',
        code: 'git --version\ngit config --global user.name "Your Name"\ngit config --global user.email "you@example.com"',
        link: { label: 'Download Git', href: 'https://git-scm.com/downloads' },
      },
      {
        title: 'Let Git sign in to GitHub',
        body: 'The simplest way is the GitHub CLI: it sets up sign-in for you. Turn on two-factor authentication on GitHub first; it is required to contribute.',
        code: 'gh auth login',
        link: { label: 'GitHub CLI', href: 'https://cli.github.com' },
      },
      {
        title: 'Fork the practice repository',
        body: 'Open First Contributions and click Fork (top right). This makes your own copy under your account that you are allowed to change.',
        link: { label: 'First Contributions', href: FIRST_CONTRIB },
      },
      {
        title: 'Clone your fork',
        body: 'On your fork, click Code and copy the URL. Then download it to your computer. Make sure the URL has your username in it, not firstcontributions.',
        code: 'git clone https://github.com/YOUR-USERNAME/first-contributions.git\ncd first-contributions',
      },
      {
        title: 'Make a branch',
        body: 'Never work on main. A branch keeps your change separate, so you can have several pull requests open and keep main clean.',
        code: 'git switch -c add-your-name',
      },
      {
        title: 'Make the change',
        body: 'Open Contributors.md in any editor and add your name anywhere in the list (not at the very top or bottom). Save the file.',
      },
      {
        title: 'Commit it',
        body: 'Check what changed, stage the file, and commit with a short message saying what you did.',
        code: 'git status\ngit add Contributors.md\ngit commit -m "Add Your Name to Contributors list"',
      },
      {
        title: 'Push the branch to your fork',
        body: 'This uploads your branch to your copy on GitHub.',
        code: 'git push -u origin add-your-name',
      },
      {
        title: 'Open the pull request',
        body: 'Go to your fork on GitHub. A yellow banner offers "Compare & pull request": click it, check the title and description, and click Create pull request. That is it: you have opened a pull request.',
      },
      {
        title: 'Watch it get merged',
        body: 'A bot or maintainer merges it, usually within a day. You will get an email. Now do the same loop for real on your organisation\'s project.',
      },
    ],
    stuck: [
      '"Permission denied" when pushing: you cloned the original, not your fork. Check with git remote -v; the URL must have your username.',
      '"Author identity unknown": run the two git config commands from step 1.',
      'Committed to main by mistake: run git switch -c add-your-name, then push that branch.',
      'Still stuck? Ask in the NST open source group with the exact error message.',
    ],
    links: [
      { label: 'First Contributions guide', href: FIRST_CONTRIB },
      { label: 'GitHub Skills: Introduction to GitHub', href: 'https://github.com/skills/introduction-to-github' },
      { label: 'Learn Git Branching (interactive)', href: 'https://learngitbranching.js.org' },
    ],
  },

  dojo: {
    title: 'Dojo Quest 1, step by step',
    intro: 'The Open Source Dojo is NST\'s practice repository. A bot checks every pull request within a minute and merges it when it is right. Quest 1 adds your name.',
    time: 'About 20 minutes',
    steps: [
      {
        title: 'Fork the dojo',
        body: 'Open the dojo on GitHub and click Fork (top right). This makes your own copy under your account.',
        link: { label: 'Open Source Dojo', href: 'https://github.com/nst-sdc/open-source-dojo' },
      },
      {
        title: 'Clone your fork, and remember where it came from',
        body: 'Replace <username> with your GitHub username. The upstream remote lets you sync with the original later, which Quest 6 needs.',
        code: 'git clone https://github.com/<username>/open-source-dojo.git\ncd open-source-dojo\ngit remote add upstream https://github.com/nst-sdc/open-source-dojo.git',
      },
      { title: 'Make a branch', body: 'Never work on main.', code: 'git switch -c quest-1' },
      {
        title: 'Add your file',
        body: 'Create contributors/<username>.md, with your username in lowercase. Start with a heading and write one line about yourself.',
        code: '# Your Name\n\nFirst-year student at NST. I like Python and football.',
      },
      {
        title: 'Commit and push',
        body: 'From Quest 2 on, add -s to every commit for the sign-off line. It does no harm to start now.',
        code: 'git add contributors\ngit commit -s -m "Add <username> to contributors"\ngit push -u origin quest-1',
      },
      {
        title: 'Open the pull request',
        body: 'GitHub shows a "Compare & pull request" button. Title it exactly "Quest 1: add my name" and create it.',
      },
      {
        title: 'Read the bot\'s reply',
        body: 'Within a minute the bot comments. Green means it merges by itself once the tests pass. If it lists something to fix, fix it on the same branch and push again; don\'t open a new pull request.',
      },
    ],
    stuck: [
      'The bot says the file name must match your username: rename it to your exact GitHub username in lowercase with git mv contributors/old.md contributors/<username>.md, then commit and push.',
      'The pull request has files you didn\'t mean to change: restore each one with git restore --source=upstream/main <file>, then commit and push.',
      '"Every commit needs a sign-off line": run git commit --amend -s --no-edit, then git push --force-with-lease.',
    ],
    links: [{ label: 'Dojo README (all six quests)', href: 'https://github.com/nst-sdc/open-source-dojo#readme' }],
  },
  'find-orgs': {
    title: 'Find your three organisations on the tracker',
    intro: 'The tracker lists every organisation in each programme with its slots, languages and who from NST has worked there. Use it instead of scrolling the official lists.',
    time: 'About an hour',
    steps: [
      {
        title: 'Open the organisations page for your programme',
        body: 'Pick GSoC, LFX or another programme at the top. Each card is one organisation.',
        link: { label: 'Organisations', href: '/organizations' },
      },
      {
        title: 'Filter by what you know',
        body: 'In the left panel, tick the languages you can already write and pick the latest year. Organisations that took part recently are likely to come back.',
      },
      {
        title: 'Or browse by theme',
        body: 'Switch to Themes to see organisations grouped by what they build: music, science, security, robotics and more. Pick something you would enjoy using.',
        link: { label: 'Themes', href: '/organizations?view=themes' },
      },
      {
        title: 'Read the cards',
        body: 'Hover or tap a card to flip it: slots year by year, languages in the code and past projects. Steady slots every year is a good sign; one slot once is a gamble.',
      },
      {
        title: 'Check who from NST has been there',
        body: 'Cards show "From NST" contributors. Message one of them and ask what the community is like; it saves you weeks.',
      },
      {
        title: 'Open the detail sheet',
        body: 'Click a card for its links: website, GitHub, chat, ideas list. Keep the tab open for the next stop, where you judge each one.',
      },
      {
        title: 'Add three to My organisations',
        body: 'In the detail sheet, click "Add to my organisations". The roadmap then asks its checkpoints for each of them.',
      },
    ],
    stuck: [
      'Too many choices: filter by one language and the latest year, then sort by slots.',
      'Nothing matches your languages: pick a theme you like and learn the stack. Many first contributions are docs and tests anyway.',
    ],
  },

  'first-pr': {
    title: 'A first pull request to a real project',
    intro: 'The same loop as the practice repository, plus what real projects expect: staying in sync with the original, following their rules, and testing before you push.',
    time: 'An evening for a small fix',
    steps: [
      {
        title: 'Pick a small issue and say you are on it',
        body: 'Choose a labelled good first issue, or a problem from your setup notes. Reproduce it, then comment that you would like to work on it and how.',
      },
      {
        title: 'Fork, clone and connect the original',
        body: 'Fork the repository, clone your fork, and add the original as "upstream" so you can pull in other people\'s changes.',
        code: 'git clone https://github.com/YOUR-USERNAME/PROJECT.git\ncd PROJECT\ngit remote add upstream https://github.com/ORG/PROJECT.git',
      },
      {
        title: 'Start from the latest main',
        body: 'Always branch from an up-to-date main, so your pull request has no unrelated changes.',
        code: 'git switch main\ngit fetch upstream\ngit merge --ff-only upstream/main\ngit switch -c fix-short-description',
      },
      {
        title: 'Make the change, and only that change',
        body: 'Fix the one thing. Do not reformat files or tidy unrelated code; it makes review harder and gets pull requests closed.',
      },
      {
        title: 'Run the tests and linters',
        body: 'Use the commands from the contributing guide. If you fixed a bug, add a test that fails without your fix.',
      },
      {
        title: 'Commit the way the project asks',
        body: 'Read the contributing guide for message style. Many projects need a DCO sign-off (-s) or a signed CLA before they can accept your change.',
        code: 'git add -p\ngit commit -s -m "Fix crash when the config file is empty"',
      },
      {
        title: 'Push and open the pull request',
        body: 'Fill in the template. Say what changed, why, and how you tested it, and link the issue with "Closes #123" so it closes when merged. Keep it to one change: small pull requests get reviewed first.',
        code: 'git push -u origin fix-short-description',
      },
      {
        title: 'Keep it up to date during review',
        body: 'If main moves on or a reviewer asks for changes, update the same branch; the pull request updates itself. Never open a second one.',
        code: 'git fetch upstream\ngit rebase upstream/main\ngit push --force-with-lease',
      },
    ],
    stuck: [
      'CI fails: open the failing check, read the log from the bottom, and run the same command locally.',
      'Merge conflict while rebasing: open the files Git lists, keep the right lines, then git add them and git rebase --continue.',
      'No review after a week: one polite comment on the pull request asking if anything else is needed.',
    ],
    links: [
      { label: 'Open Source Guide: opening a pull request', href: 'https://opensource.guide/how-to-contribute/#opening-a-pull-request' },
      { label: 'Dojo guide: descriptions, commits and small PRs', href: 'https://github.com/nst-sdc/open-source-dojo#7-writing-a-pull-request-people-want-to-merge' },
      { label: 'GitHub Docs: creating a pull request from a fork', href: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request-from-a-fork' },
    ],
  },
};
