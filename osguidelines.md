# Starting with open source and GSoC

A step-by-step guide for NST students. Screenshots below use Sugar Labs as an example organisation. Getting into GSoC is decided months before you apply, by how well an organisation's mentors already know you. This guide walks the path in the order that works: find the right organisation, use the tool, help the community, then write a proposal people already expect from you.

## Contents

- [Why open source, and what GSoC is](#why-open-source-and-what-gsoc-is)
- [Step 1: Finding organisations the slow way](#step-1-finding-organisations-the-slow-way)
- [Step 2: Narrow down on the tracker](#step-2-narrow-down-on-the-tracker)
- [Step 3: Judge each organisation in 30 minutes](#step-3-judge-each-organisation-in-30-minutes)
- [Step 4: Get inside the organisation](#step-4-get-inside-the-organisation)
- [Step 5: Work with issues](#step-5-work-with-issues)
- [Step 6: Help the community, not just your PR count](#step-6-help-the-community-not-just-your-pr-count)
- [Step 7: From contributor to proposal](#step-7-from-contributor-to-proposal)
- [Checklist and weekly routine](#checklist-and-weekly-routine)

## Why open source, and what GSoC is

Open source is software anyone can read, use and improve. Contributing to it gives you real code review from experienced engineers, work you can link to, and people who will vouch for you.

[Google Summer of Code](https://summerofcode.withgoogle.com/) (GSoC) is a yearly program where open-source organisations mentor contributors on a paid, roughly three-month project. Each organisation gets a limited number of slots and picks contributors from the proposals it receives.

- **Who picks you:** the organisation's mentors, not Google.
- **What they look for:** someone who already understands the project, communicates well and has a track record in it.
- **When it happens:** organisations are announced early in the year, proposals are due in spring and coding runs through the summer. Check the [official timeline](https://developers.google.com/open-source/gsoc/timeline) for exact dates each year.

The same habits work for LFX Mentorship, Outreachy and simply becoming a regular contributor.

## Step 1: Finding organisations the slow way

Most students start by scrolling lists, and it eats weeks. There are two usual places.

- **The official GSoC site.** The [organisations page](https://summerofcode.withgoogle.com/programs) lists every organisation of a year, with a short description and its ideas list. You must open each one to learn anything.
- **Community sites such as [GSoC Organizations](https://www.gsocorganizations.dev/).** They let you filter by year and technology, which is faster, but still leaves you with hundreds of names.

Both approaches share the same problems:

- You cannot see how many contributors an organisation takes each year, so you cannot judge your odds.
- You cannot see whether anyone you know already contributes there.
- You still have to open GitHub separately to see what the code is written in.


![The official GSoC 2026 organisations page](docs/osguidelines/01-gsoc-official-list.png)
*The official list: 183 organisations in 2026, 50 per page, and you open each one to learn anything.*

![gsocorganizations.dev with Python ticked](docs/osguidelines/02-gsoc-community-site.png)
*A community site with Python ticked: still 278 organisations.*

Use these lists to get a feel for what is out there, then move to the tracker to narrow down.

## Step 2: Narrow down on the tracker

The [Organizations page](https://os.nstsdc.org/organizations) puts every GSoC, LFX, Summer of Bitcoin and ESoC organisation in one place, with the numbers the official lists leave out.

![The tracker Organizations page](docs/osguidelines/03-tracker-organizations.png)
*Pick a programme from the tabs. Every card shows its average GSoC slots a year.*

1. **Pick the program and the year.** Start with GSoC and the latest year. Cards marked with the current year are taking contributors now.
2. **Read the slots first.** Each card shows the organisation's average slots a year. Hover over a card to see its slots for every year since 2016. Steady slots every year mean a real chance; gaps and single slots mean heavy competition.

![Slots by year for Sugar Labs and Meshery](docs/osguidelines/04-slots-by-year.png)
*Hover over a card. Sugar Labs has taken 8 to 11 every year since 2017; Meshery has no slots in most years.*
3. **Filter by what you know.** Use the Language and Year filters to keep only organisations whose code you can read today.

![Filtered by Python and 2026](docs/osguidelines/05-filter-language-year.png)
*Click Python under Language and 2026 under Year: 1,863 cards become 46.*
4. **Look for NST names.** "From NST" shows students from our campuses already contributing there. They are the fastest people to ask.

![From NST counts on organisation cards](docs/osguidelines/06-from-nst.png)
*"From NST" counts students from our campuses with merged work there. Click "See who" for names.*
5. **Open the card.** The panel shows the GSoC and LFX history, past project titles, slots by repository, the languages in the code, the website, the ideas list and good first issues.

![An organisation panel on the tracker](docs/osguidelines/07-org-panel.png)
*Click a card to open its panel: links to the website, GitHub, good first issues and the ideas list, then slots by repository.*
6. **Save your shortlist.** Sign in with GitHub and use "Add to my organisations" so you can come back to three to five choices.

![Add to my organisations sign-in prompt](docs/osguidelines/08-add-to-my-organisations.png)
*"Add to my organisations" asks you to sign in with GitHub the first time.*

Aim for a shortlist of three. More than that splits your time too thin to be noticed anywhere.

## Step 3: Judge each organisation in 30 minutes

For each organisation on your shortlist, answer these questions before committing weeks to it.

| Question | Where to look | Good sign |
| --- | --- | --- |
| What does it build, and who uses it? | Its website and README | You can explain it in one sentence |
| Which repositories matter? | Its GitHub organisation page, sorted by recent activity | One or two main repos with commits this week |
| Does the tech stack match yours? | The tracker's "Languages in the code" and each repo's language bar | Most of the code is in a language you already write |
| Is it active? | Recent commits, issues answered, pull requests merged | Maintainers reply within a few days |
| Is it friendly to newcomers? | A CONTRIBUTING guide, a chat channel, labelled issues | Clear setup steps and people answering questions |
| How many slots does it take? | Tracker card, slots by year | Two or more a year |

![A GitHub organisation page](docs/osguidelines/09-github-top-languages.png)
*On the organisation's GitHub page, "Top languages" shows the stack at a glance.*

Drop any organisation that fails two of these. Keep the one you would happily use even without GSoC.

## Step 4: Get inside the organisation

Before touching code, become a user of the project and a face in its community.

1. **Read the website end to end.** Find the project list or GSoC ideas page, the roadmap, and the contributor guide.
2. **Join where people talk.** Most organisations use Slack, Discord, Zulip, Matrix or a mailing list; the link is usually in the README or on the website. Don't just introduce yourself: ask questions and share anything you notice or want to say.
3. **Install it and use it.** Follow the setup guide exactly. Write down every step that confused you or failed; that list is your first contribution.
4. **Play around with it.** Use the tool the way a real user would, try its edge cases and read its docs as you go.
5. **Read before you ask.** Search the channel history and closed issues first. When you do ask, say what you tried and what you saw.

![A GSoC ideas repository](docs/osguidelines/11-ideas-list.png)
*Most organisations keep their ideas list and proposal template in a GSoC repository or wiki.*

By the end of the first week you should be able to run the project locally and explain what it does to a friend.

## Step 5: Work with issues

Issues are where you learn the codebase and where maintainers first learn your name.

- **Explore.** Read open issues, and recent closed ones to see how fixes are done.
- **Reproduce before you claim.** Run the steps in an issue and confirm the bug on your machine. Comment with what you saw, then ask to take it.
- **File issues from what you found while playing.** A good issue has a short title, steps to reproduce, what you expected, what happened, and your version and system.
- **Ask whether it is intended.** When something looks odd, ask in the channel: "Is this intentional, or a bug?" The answer teaches you the design, and often turns into an issue you can own.
- **One at a time.** Finish one issue before claiming the next. Abandoned claims are remembered.

![A GitHub issues list](docs/osguidelines/10-issues-open-closed.png)
*The issues tab: switch between Open and Closed to see what is wanted and how past fixes were done.*

Start with documentation, setup steps and small bugs. Size up as reviews come back.

## Step 6: Help the community, not just your PR count

Mentors pick people who make the project better and their own work lighter. Pull requests are one way to do that, and rarely the most visible one.

- **Review pull requests.** Test someone's PR locally and leave a comment on what worked and what did not. Maintainers notice reviewers fast.
- **Answer newcomers.** When someone asks a setup question you have already solved, answer it.
- **Propose features with care.** Share an idea as an issue or a channel message first, explain the user problem, and ask whether it fits before building it.
- **Improve the docs.** Fix the setup steps that failed for you in Step 4 or any other docs.
- **Don't chase merges.** Good work gets merged eventually, so focus on iterating until your PR is the best it can be.
- **Follow up, politely.** If your PR gets no response, wait a week before asking, not every day. When another of your PRs is merged, ask that same maintainer to look at your open one.
- **Join community meetings.** Many organisations run open calls. Listen first, then give a short update on what you are working on.
- **Stay steady.** A few hours every week for three months beats one big burst. Several of our Wall of Fame students were rejected once and selected later because they kept showing up.

Ask yourself each week: what did I make easier for someone else here?

## Step 7: From contributor to proposal

When the organisation list is announced, you should already be known in one of them. The proposal then confirms what the mentors have seen.

1. **Pick an idea from the ideas list** that builds on the area you have been working in. Tell the mentor early that you plan to apply for it.
2. **Ask which projects are top priority.** Do some research first: pick an idea or project you liked and explore it. Then ask the maintainers publicly whether it is a priority for them.
3. **Write the proposal in a shared doc and ask for feedback** well before the deadline. Mentors often comment if you ask politely and early.
4. **Show, do not claim.** Link your merged pull requests, reviews and issues. A small prototype of the hardest part beats a long description.
5. **Plan week by week.** Break the project into weekly deliverables with tests and docs, and leave buffer time.
6. **Keep contributing after you submit.** The review period is when mentors watch most closely.

## Checklist and weekly routine

Tick these off in order. Each one should take about a week.

- [ ] Shortlist three organisations on the tracker, using slots, language and NST contributors
- [ ] Judge each with the Step 3 table and keep one or two
- [ ] Join the community channel and introduce yourself
- [ ] Install the project and note every setup problem
- [ ] File your first issue or docs fix from those notes
- [ ] Reproduce and fix a small issue
- [ ] Review someone else's pull request
- [ ] Attend one community meeting
- [ ] Tell a mentor which idea you plan to propose

A steady week looks like this:

| Day | Time | What to do |
| --- | --- | --- |
| Monday | 30 min | Read new issues, PRs and channel messages |
| Tuesday to Thursday | 1 to 2 hours a day | Work on your current issue or PR |
| Friday | 30 min | Review one pull request or answer one question |
| Weekend | 1 hour | Use the tool, note what feels broken, and post a short update |
