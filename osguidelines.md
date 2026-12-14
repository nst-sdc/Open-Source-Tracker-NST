# 🗺️ The Open-Source Expedition: from curious explorer to GSoC contributor

Hey there, adventurer! 👋

If the phrase **"open source"** gives you a spark of curiosity, or a little intimidation, take a deep breath. You are exactly where you need to be. No jargon, no gatekeeping. Just a map, a compass, and a community ready to welcome you.

This guide is written for NST students. It has four parts:

1. **What open source is**, and why the world runs on it.
2. **How GSoC and similar programs work**, and why they exist.
3. **Your backpack**: the tools, videos and first mission to get started.
4. **The path to GSoC**, step by step, with screenshots and short clips from the tracker.



## Contents

- [Part 1: Open source in five minutes](#part-1-open-source-in-five-minutes)
  - [What on earth is open source?](#what-on-earth-is-open-source)
  - [Why rival companies build software together](#why-rival-companies-build-software-together)
  - [Open source is bigger than the tech industry](#open-source-is-bigger-than-the-tech-industry)
  - [You belong here](#you-belong-here)
  - [Why open source is low-key addictive](#why-open-source-is-low-key-addictive)
- [Part 2: How GSoC and similar programs work](#part-2-how-gsoc-and-similar-programs-work)
  - [Why these programs exist](#why-these-programs-exist)
  - [How GSoC works, step by step](#how-gsoc-works-step-by-step)
  - [What a good proposal has](#what-a-good-proposal-has)
  - [Other programs that work the same way](#other-programs-that-work-the-same-way)
- [Part 3: Your backpack](#part-3-your-backpack)
- [Part 4: The path to GSoC](#part-4-the-path-to-gsoc)
  - [Step 1: Finding organisations the slow way](#step-1-finding-organisations-the-slow-way)
  - [Step 2: Narrow down on the tracker](#step-2-narrow-down-on-the-tracker)
  - [Step 3: Explore and judge each organisation](#step-3-explore-and-judge-each-organisation)
    - [Check the pulse on Repo Activity](#check-the-pulse-on-repo-activity)
  - [Step 4: Get inside the organisation](#step-4-get-inside-the-organisation)
  - [Step 5: Work with issues](#step-5-work-with-issues)
  - [Step 6: Help the community, not just your PR count](#step-6-help-the-community-not-just-your-pr-count)
  - [Step 7: From contributor to proposal](#step-7-from-contributor-to-proposal)
- [Our achievers: NST students who did it](#our-achievers-nst-students-who-did-it)
- [Dos and don'ts](#dos-and-donts)
- [Checklist and weekly routine](#checklist-and-weekly-routine)

---

# Part 1: Open source in five minutes

## What on earth is open source?

Imagine you find the most incredible recipe for a chocolate cake. 🍫

In a **closed-source** world, a secret bakery locks that recipe in a vault. You can buy the cake, but you can never see the ingredients, and you certainly can't change them.

In the **open-source** world, the baker writes the recipe on a giant chalkboard in the town square.

- Anyone can taste it.
- Anyone can take a copy of the recipe home.
- Better yet, someone might say, *"What if we added a pinch of sea salt?"* or *"Let's make a vegan version!"*

They write their ideas on the board, the cake gets better, and soon the whole town is baking the best cake in history, together.

> **The golden rule:** open-source software is code that anyone can see, use, change, learn from and share. It is built on the idea that collaboration beats isolation.

## Why rival companies build software together

Big companies compete hard on their products. But underneath, they all face the same hard, unglamorous problems: tracking code changes, running servers, storing data, securing systems. Solving those alone, a hundred times over, is a waste. So they solve them **together, in the open**, and compete on what they build on top.

**🌱 The Git story.** In 2005 the Linux kernel, one of the biggest software projects on earth, lost free access to the tool its developers used to track code changes. Linus Torvalds, who created Linux, did not wait for a company to sell him a replacement. Within a few weeks he wrote his own and released it as open source. That tool is **Git**. Today almost every software team in the world uses it, for free, and you will too.

**☸️ The Kubernetes story.** Google spent years building an internal system, called Borg, to run its services across huge fleets of machines. In 2014 it released a new system built on those ideas as open source: **Kubernetes**. In 2015 Google handed it to a neutral home, the Cloud Native Computing Foundation under the Linux Foundation. Now Google's direct rivals, including Microsoft, Amazon, Red Hat and IBM, contribute to it and run it for their own customers. Competitors maintain one shared tool because everyone needs it.

The pattern is the same every time: **a common problem, solved once, kept open, so everyone benefits and everyone can help.**

## Open source is bigger than the tech industry

Open source is not only for software companies. It runs quietly under almost everything:

- **🚀 Space:** NASA's Ingenuity helicopter flew on Mars running Linux and JPL's open-source F´ (F Prime) flight software.
- **🌐 The web itself:** CERN released the World Wide Web's software free for everyone in 1993. That is why nobody owns the web.
- **📱 Your phone:** Android is built on the Linux kernel. Linux also runs most of the world's servers and every one of the 500 fastest supercomputers.
- **🔭 Science:** astronomers, climate researchers and biologists share their analysis code openly, so others can check and build on their results.
- **🗺️ Maps and knowledge:** OpenStreetMap is used by disaster-response teams, and Wikipedia is written by volunteers in hundreds of languages.

When you contribute, you are adding to the shared foundations of the modern world.

## You belong here

There is a myth that *"you have to be a coding wizard to contribute to open source."* **That is completely false.**

An open-source project is like a thriving city. It doesn't just need architects (developers). It needs:

- ✍️ **Writers** to create clear guides and documentation.
- 🎨 **Designers** to make interfaces beautiful and easy to use.
- 🔍 **Testers** to break things and report bugs.
- 🗣️ **Translators** to make the project usable around the world.
- 🎒 **Organisers** to welcome newcomers and keep the community running.

Whatever your superpower is, there is a seat at the table with your name on it.

## Why open source is low-key addictive

**🌍 The butterfly effect.** You are in your room with a cup of tea. You spend an hour improving a small piece of code, or rewriting a confusing page of documentation. You hit "Submit". Weeks later, a student in Brazil, a researcher in Japan and a creator in Canada are all using something **you** built. Your work becomes part of tools used by millions.

**🧠 Free mentorship from the best.** Your pull request is reviewed by experienced engineers from around the world. They will comment line by line: *"This is great! What if you wrote this loop this way to save memory?"* That is one-on-one engineering mentorship, from your bedroom, in your favourite sweatpants.

**🚀 A résumé that proves itself.** Your work is public. Instead of saying *"I know how to code,"* you send a link: *"See that feature in a project used by millions? I built it. Here is the code review."* It turns you from a job seeker into a proven creator.

---

# Part 2: How GSoC and similar programs work

## Why these programs exist

Fixing a typo, a small bug or a confusing error message is great. Every open-source project grows on thousands of small contributions like these.

But every project also has bigger ideas waiting: a new feature, a rewrite of a slow part, a whole new library. These need someone's **full attention for weeks**, and that is the hardest thing to find. Most maintainers are busy with their jobs, and most volunteers have only a few spare hours.

So organisations such as **Google**, the **Linux Foundation** and the **Open Source Security Foundation (OpenSSF)** fund and run mentorship programs. They pay a contributor to work on one project for about three months, and pair them with experienced mentors from that project. Everyone wins:

- **The project** gets a feature it could not find time for.
- **The contributor** gets paid, mentored, real-world experience.
- **The open-source world** gains a new long-term contributor, which is the real goal. Google started Google Summer of Code in 2005 to bring new people into open source, and over 20,000 contributors have taken part since.

## How GSoC works, step by step

[Google Summer of Code](https://summerofcode.withgoogle.com/) (GSoC) runs every year. It is open to anyone 18 or older who is a student or a beginner in open source.

1. **Organisations apply to Google.** Open-source organisations apply to be mentoring organisations, and Google accepts around 180 or more a year.
2. **Organisations publish their ideas.** Each accepted organisation shares an **ideas list**: features and projects it wants help with, usually with a mentor and an expected size for each.
3. **Contributors explore.** Applicants read the ideas, join the community, ask questions and start contributing, so they understand the project before proposing anything.
4. **Contributors submit proposals.** A proposal is a detailed plan of what you will build if selected, with a timeline, your background and links to your previous contributions to that organisation.
5. **Organisations pick.** Google gives each organisation a number of **slots**. The organisation's mentors, not Google, rank the proposals and choose who fills them.
6. **Community bonding.** Selected contributors spend a few weeks getting to know their mentors, the codebase and the plan.
7. **Coding.** The standard project is about 12 weeks, with longer timelines possible. Mentors evaluate your progress midway and at the end, and Google pays a stipend that depends on the project size and your country.

Check the [official timeline](https://developers.google.com/open-source/gsoc/timeline) for exact dates each year. Roughly: organisations are announced early in the year, proposals are due in spring, and coding runs through the summer.

## What a good proposal has

Mentors read many proposals. The ones they choose usually have:

- **A clear understanding of the problem.** You explain the idea in your own words and show you have read the relevant code.
- **A detailed, realistic plan.** Week-by-week deliverables, including tests and documentation, with some buffer time.
- **Proof, not promises.** Links to your merged pull requests, issues and reviews in that organisation. A small prototype of the hardest part is even better.
- **Your background.** What you know, what you will need to learn, and how much time you can give.
- **A name the mentors already know.** The strongest proposals come from people who have been helping the community for months.

## Other programs that work the same way

The tracker's Organizations page covers several of these. The habits in this guide work for all of them.

| Program | Run by | What it is |
| --- | --- | --- |
| [Google Summer of Code](https://summerofcode.withgoogle.com/) | Google | Yearly, about 12 weeks, organisations from every field |
| [LFX Mentorship](https://mentorship.lfx.linuxfoundation.org/) | Linux Foundation, including CNCF and OpenSSF projects | Three terms a year, about 12 weeks each |
| [Outreachy](https://www.outreachy.org/) | Software Freedom Conservancy | Paid internships twice a year for people underrepresented in tech |
| [Summer of Bitcoin](https://www.summerofbitcoin.org/) | Summer of Bitcoin | Summer internships on Bitcoin open-source projects |

---

# Part 3: Your backpack

Before you set out, pack a few tools. They sound alien at first, but they are easy to learn.

1. **Git:** your project's time machine. It tracks changes, saves your progress and lets you experiment without breaking anything.
2. **GitHub or GitLab:** where open-source projects live. It is where communities discuss, share code and build together.
3. **Markdown:** a simple way to format text, like the headings and bold text on this page.

### 🧭 Understand the basics

- [ ] Read [How to contribute to open source](https://opensource.guide/how-to-contribute/), the classic beginner guide.
- [ ] Watch these two short videos:

[![Open Source vs. Closed Source Software, by LearnFree](https://img.youtube.com/vi/2q91vTvc7YE/hqdefault.jpg)](https://youtu.be/2q91vTvc7YE)
*Open Source vs. Closed Source Software, by LearnFree.*

[![The Story of Open Source, by CodeSource](https://img.youtube.com/vi/pVuul3zWj3g/hqdefault.jpg)](https://youtu.be/pVuul3zWj3g)
*The Story of Open Source, by CodeSource.*

### 🛠️ Level up your skills

- [ ] **Git and GitHub:** learn by playing with [Learn Git Branching](https://learngitbranching.js.org/) or [Oh My Git!](https://ohmygit.org/).
- [ ] **Markdown:** the [Markdown Tutorial](https://www.markdowntutorial.com/) takes about 10 minutes.
- [ ] Watch the full Git and GitHub tutorial:

[![Complete Git and GitHub Tutorial, by Kunal Kushwaha](https://img.youtube.com/vi/apGV9Kg7ics/hqdefault.jpg)](https://youtu.be/apGV9Kg7ics)
*Complete Git and GitHub Tutorial, by Kunal Kushwaha.*

### 🎯 Your first official mission

The best way to break the ice is a practice contribution where it is 100% safe to make mistakes.

- [ ] **Step 1:** Open [First Contributions](https://github.com/firstcontributions/first-contributions) on GitHub.
- [ ] **Step 2:** Follow its five-minute guide to add your name to the contributors list.
- [ ] **Step 3:** Celebrate. You are officially an open-source contributor! 🎉

You don't have to change the world with your first click. A typo fix is celebrated as much as a hundred lines of code. Now let's go for the real thing.

---

# Part 4: The path to GSoC

Getting into GSoC is decided months before you apply, by how well an organisation's mentors already know you. These steps walk the path in the order that works: find the right organisation, use its tool, help its community, then write a proposal the mentors already expect from you.

## Step 1: Finding organisations the slow way

Most students start by scrolling lists, and it eats weeks. There are two usual places.

- **The official GSoC site.** The [organisations page](https://summerofcode.withgoogle.com/programs) lists every organisation of a year, with a short description and its ideas list. You must open each one to learn anything.
- **Community sites such as [GSoC Organizations](https://www.gsocorganizations.dev/).** They let you filter by year and technology, which is faster, but still leave you with hundreds of names.

![Clip: scrolling the official list, then a community site with Python ticked](docs/osguidelines/clips/01-manual-search.gif)
*Clip: the slow way. One organisation page after another, and a filter that still leaves 278 results.*

Both approaches share the same problems:

- You cannot see how many contributors an organisation takes each year, so you cannot judge your chances.
- You cannot see whether anyone you know already contributes there.
- You still have to open GitHub separately to see what the code is written in.

![The official GSoC 2026 organisations page](docs/osguidelines/01-gsoc-official-list.png)
*The official list: 183 organisations in 2026, 50 per page, and you open each one to learn anything.*

![gsocorganizations.dev with Python ticked](docs/osguidelines/02-gsoc-community-site.png)
*A community site with Python ticked: still 278 organisations.*

Use these lists to get a feel for what is out there, then move to the tracker to narrow down.

## Step 2: Narrow down on the tracker

The [Organizations page](https://os.nstsdc.org/organizations) puts every GSoC, LFX, Summer of Bitcoin and ESoC organisation in one place, with the numbers the official lists leave out.

**Why the tracker makes exploring smooth:**

| You want to know | The slow way | On the tracker |
| --- | --- | --- |
| How many contributors it takes | Not shown anywhere | Average slots on every card, and every year on hover |
| Whether the code matches your skills | Open GitHub for each organisation | Language filter, and "Languages in the code" in the panel |
| Whether it is taking contributors this year | Check each year's list | Year filter and current-year tags |
| Whether anyone you know is there | Ask around | "From NST" with names |
| Where to start | Hunt for links | Website, GitHub, ideas list and good first issues in one panel |
| Remembering your choices | 40 browser tabs | "Add to my organisations" |
| Whether a repo is alive, and who merges | Scroll through pull requests by hand | Repo Activity: contributors per month, maintainers and the days they are active |

![The tracker Organizations page](docs/osguidelines/03-tracker-organizations.png)
*Pick a programme from the tabs. Every card shows its average GSoC slots a year.*

1. **Pick the program and the year.** Start with GSoC and the latest year. Cards marked with the current year are taking contributors now.
2. **Read the slots first.** Each card shows the organisation's average slots a year. Hover over a card to see its slots for every year since 2016. Steady slots every year mean a real chance; gaps and single slots mean heavy competition.

![Clip: hovering over organisation cards to see slots by year](docs/osguidelines/clips/02-slots-on-hover.gif)
*Clip: hover over a card to see its slots for every year.*

![Slots by year for Sugar Labs and Meshery](docs/osguidelines/04-slots-by-year.png)
*Sugar Labs has taken 8 to 11 every year since 2017; Meshery has no slots in most years.*

3. **Filter by what you know.** Use the Language and Year filters to keep only organisations whose code you can read today.

![Clip: filtering by Python and 2026](docs/osguidelines/clips/03-filter-language-year.gif)
*Clip: pick Python and 2026, and 1,863 cards become 46.*

![Filtered by Python and 2026](docs/osguidelines/05-filter-language-year.png)
*Click Python under Language and 2026 under Year.*

4. **Look for NST names.** "From NST" shows students from our campuses already contributing there. They are the fastest people to ask.

![From NST counts on organisation cards](docs/osguidelines/06-from-nst.png)
*"From NST" counts students from our campuses with merged work there. Click "See who" for names.*

5. **Open the card.** The panel shows the GSoC and LFX history, past project titles, slots by repository, the languages in the code, the website, the ideas list and good first issues.

![An organisation panel on the tracker](docs/osguidelines/07-org-panel.png)
*Click a card to open its panel: links to the website, GitHub, good first issues and the ideas list, then slots by repository.*

6. **Save your shortlist.** Sign in with GitHub and use "Add to my organisations" so you can come back to three to five choices.

![Clip: opening a card and adding it to My organisations](docs/osguidelines/clips/04-add-to-my-organisations.gif)
*Clip: open a card and add it to My organisations.*

![Add to my organisations sign-in prompt](docs/osguidelines/08-add-to-my-organisations.png)
*"Add to my organisations" asks you to sign in with GitHub the first time.*

Aim for a shortlist of three. More than that splits your time too thin to be noticed anywhere.

## Step 3: Explore and judge each organisation

For each organisation on your shortlist, spend about 30 minutes exploring before you commit weeks to it. Go in this order:

1. **Open the tracker panel.** Read the description, past GSoC project titles and which repositories got the slots.
2. **Open the website.** What does it build, and who uses it?
3. **Open its GitHub organisation.** Sort repositories by recent activity. Note the one or two that matter, and their languages.
4. **Read the ideas list,** if there is one. Which ideas excite you?
5. **Check the pulse on [Repo Activity](https://os.nstsdc.org/repo-activity).** Paste the main repo and read how active it is. More on this just below.
6. **Find the community.** Where do people talk, and is it friendly?

![Clip: judging an organisation on GitHub](docs/osguidelines/clips/05-judge-an-organisation.gif)
*Clip: what it builds, which repos matter, and whether the tech stack matches yours.*

### Check the pulse on Repo Activity

The tracker's [Repo Activity](https://os.nstsdc.org/repo-activity) page shows how alive a repository is, in one scan. Open it from **Repo Activity** in the top menu, or from the "Repo activity" link in an organisation's panel.

1. **Paste the repository** as `owner/name`, for example `sugarlabs/musicblocks`, and click **Scan Repository**.
2. **Pick a time period**, from the last 24 hours to the last 12 months. Three months is a good start.
3. **Read the numbers.** Stars, forks and open issues, then **Contributors per month**: how many community contributors opened a pull request each month, and how many pull requests were merged.

![Repo Activity for sugarlabs/musicblocks](docs/osguidelines/12-repo-activity.png)
*Paste a repository and pick a period. Contributors per month shows whether outside pull requests are being opened and merged.*

4. **Meet the maintainers.** Switch the list to **Maintainers & bots** to see who has merge access, how many other people's pull requests each of them merged, and **when maintainers are active**: a calendar of the days they merge or review, and their busiest weekdays.

![When maintainers are active](docs/osguidelines/13-maintainers-active.png)
*Music Blocks maintainers are busiest on Thursdays. Post your questions and review requests on their active days.*

5. **See who is contributing.** The **Contributors** list ranks community contributors by merged pull requests. Students on our tracker carry an **Our student** badge, so you can find someone from NST to ask. Click any card to see their pull requests and issues in that repository.

**What to look for:**

| Sign | What it tells you |
| --- | --- |
| Pull requests merged every month | Outside contributions are welcome and get reviewed |
| Several maintainers merging others' work | You will not wait weeks for one busy person |
| Many open, few merged | Review is slow; expect to wait and keep pull requests small |
| Nothing merged for months | The project may be quiet; pick another |
| "Our student" badges | Someone from NST can help you get started |

Then answer these questions:

| Question | Where to look | Good sign |
| --- | --- | --- |
| What does it build, and who uses it? | Its website and README | You can explain it in one sentence |
| Which repositories matter? | Its GitHub organisation page, sorted by recent activity | One or two main repos with commits this week |
| Does the tech stack match yours? | The tracker's "Languages in the code" and each repo's language bar | Most of the code is in a language you already write |
| Is it active? | Repo Activity: contributors per month and maintainers' active days | Pull requests merged every month |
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

**Introduce yourself the useful way.** A bare introduction gives maintainers nothing to reply to. Show that you have already started.

> ❌ *"Hi everyone, I am Rahul, a second-year CS student. I want to contribute to this organisation. Please guide me and assign me an issue."*

> ✅ *"Hi, I'm Asha, a second-year student who writes Python. I set up the project locally from the README. On macOS, step 3 failed with a missing dependency, and installing it fixed it. Should I open a small docs PR for that? I'm also reading the open issues about the export feature and would like to help there."*

![A GSoC ideas repository](docs/osguidelines/11-ideas-list.png)
*Most organisations keep their ideas list and proposal template in a GSoC repository or wiki.*

By the end of the first week you should be able to run the project locally and explain what it does to a friend.

## Step 5: Work with issues

Issues are where you learn the codebase and where maintainers first learn your name. Bugs and small issues are normal and healthy: every piece of software grows by finding and fixing them.

- **Explore.** Read open issues, and recently closed ones to see how fixes are done.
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
- **Follow up, politely.** If your PR gets no response, wait a week before asking, not every day. Ask on the maintainers' active days, which Repo Activity shows. When another of your PRs is merged, ask that same maintainer to look at your open one.
- **Stay steady.** A few hours every week for three months beats one big burst. Several of our Wall of Fame students were rejected once and selected later because they kept showing up.

### Community calls and huddles

Many organisations hold open video calls or huddles: weekly community meetings, contributor syncs, office hours. They are the fastest way for mentors to put a face to your name.

**Before the call**

- Find the schedule. It is usually on the community page of the website, in the CONTRIBUTING guide, or pinned in the chat channel.
- Read the agenda or the previous meeting notes, if they are shared.
- Prepare a two-line update: what you worked on, and what you plan next. Add one question if you have one.

**During the call**

- Join on time, keep your microphone muted, and listen first.
- When updates go around, or when there is space, give your update in under a minute.
- Write down anything that is asked of you, and any names to follow up with.

**After the call**

- Post a short follow-up in the channel: the link to your PR, or the answer to something you were asked.
- Do what you said you would do before the next call.
- Come back every week. Showing up regularly matters more than saying something clever once.

Ask yourself each week: what did I make easier for someone else here?

## Step 7: From contributor to proposal

When the organisation list is announced, you should already be known in one of them. The proposal then confirms what the mentors have seen.

1. **Pick an idea from the ideas list** that builds on the area you have been working in. Tell the mentor early that you plan to apply for it.
2. **Ask which projects are top priority.** Do some research first: pick an idea or project you liked and explore it. Then ask the maintainers publicly whether it is a priority for them.
3. **Write the proposal in a shared doc and ask for feedback** well before the deadline. Mentors often comment if you ask politely and early.
4. **Show, do not claim.** Link your merged pull requests, reviews and issues. A small prototype of the hardest part beats a long description.
5. **Plan week by week.** Break the project into weekly deliverables with tests and docs, and leave buffer time.
6. **Keep contributing after you submit.** The review period is when mentors watch most closely.

And if you are not selected, keep going. A rejection means you had not yet fully met one project's expectations, not that you failed. Many of our students were rejected, stayed consistent, and were later selected, or became maintainers of the very projects that turned them down. Meet them in [Our achievers](#our-achievers-nst-students-who-did-it).

---

# Our achievers: NST students who did it

Everything in this guide has already worked for students from our own campuses. 24 of them are on the tracker's [Wall of Fame](https://os.nstsdc.org/achievers), and each one started exactly where you are now. Several were rejected first and kept going.

Find them on the [Wall of Fame](https://os.nstsdc.org/achievers), look at what they contributed, and ask them how they did it. Most are happy to help.

### Google Summer of Code

| Year | Student | Organisation | Project |
| --- | --- | --- | --- |
| 2026 | [Agnik Misra](https://github.com/Jitmisra) | OSIPI | [View](https://summerofcode.withgoogle.com/archive/2026/projects/UAEqFIyg) |
| 2026 | [Geetansh Goyal](https://github.com/geetxnshgoyal) | openSUSE Project | [View](https://summerofcode.withgoogle.com/archive/2026/projects/yJH1saNZ) |
| 2026 | [Kartik Yadav](https://github.com/antedotee) | omegaUp | [View](https://summerofcode.withgoogle.com/archive/2026/projects) |
| 2026 | [Kartikey Gupta](https://github.com/kartikeyg0104) | C2SI | [View](https://summerofcode.withgoogle.com/archive/2026/projects/7hkN7P2p) |
| 2026 | [Manshu Saini](https://github.com/manshusainishab) | OWASP Foundation | [View](https://summerofcode.withgoogle.com/archive/2026/projects/AGHe8ngy) |
| 2026 | [Tarunya K](https://github.com/TarunyaProgrammer) | C2SI | [View](https://summerofcode.withgoogle.com/archive/2026/projects/zuLPFjoe) |
| 2026 | [Tushar Verma](https://github.com/vtushar06) | JSON Schema | [View](https://summerofcode.withgoogle.com/archive/2026/projects/PSUr4vgB) |
| 2025 | [Agnik Misra](https://github.com/Jitmisra) | Apache Software Foundation | [View](https://summerofcode.withgoogle.com/archive/2025/projects/HH06mbPA) |
| 2025 | [Birajit Saikia](https://github.com/biru-codeastromer) | Jenkins | [View](https://summerofcode.withgoogle.com/archive/2025/projects/FQsbBQzK) |
| 2025 | [Krishna Dave](https://github.com/krishna-dave206) | Apache Software Foundation | [View](https://summerofcode.withgoogle.com/archive/2025/projects/SvnaDehF) |
| 2024 | [Mehak Jain](https://github.com/Mehak261124) | NumFOCUS | [View](https://summerofcode.withgoogle.com/archive/2024/projects/dT0khoRP) |

### LFX Mentorship

| Year | Student | Project | Role | Profile |
| --- | --- | --- | --- | --- |
| 2026 | [Kartikey Gupta](https://github.com/kartikeyg0104) | Open Programmable Infrastructure (OPI) | Mentee | [View](https://mentorship.linuxfoundation.org/mentees/9cb172c7-4dc6-43d8-b5fc-7429a0cb7070) |
| 2026 | [Krishna Gehlot](https://github.com/NSTKrishna) | Meshery | Mentee | [View](https://mentorship.linuxfoundation.org/mentees/79411513-fa36-482a-96d9-8e3cedbe1d49) |
| 2026 | [Kunal Sahu](https://github.com/kunaldevsahu) | Apicurio | Mentee | [View](https://mentorship.linuxfoundation.org/mentees/f7120094-c60c-4e76-98de-53fa51e3721b) |
| 2026 | [Rakshit Yadav](https://github.com/rakshityadav1868) | The Update Framework (TUF) | Mentee | [View](https://mentorship.linuxfoundation.org/mentees/d9a08317-6d60-4724-8d95-9c4abc418256) |
| 2026 | [Rishi Raj](https://github.com/rishiraj38) | Meshery | Mentee | [View](https://mentorship.linuxfoundation.org/mentees/42412e50-1b7b-480a-a172-a67b7971246a) |
| 2026 | [Saumya Kumar](https://github.com/oksaumya) | KubeStellar (CNCF) | Mentor | [View](https://mentorship.linuxfoundation.org/mentors/a3399620-22c3-4538-a9ce-2a5769f25bb1) |
| 2025 | [Abhijeet Dey](https://github.com/CWAbhi) | MagmaCore | Mentee | [View](https://mentorship.linuxfoundation.org/mentees/9f3e67fa-9047-4f0c-8719-adfea66ac8d4) |
| 2025 | [Saumya Kumar](https://github.com/oksaumya) | KubeStellar (CNCF) | Mentee | [View](https://mentorship.linuxfoundation.org/mentees/a3399620-22c3-4538-a9ce-2a5769f25bb1) |

### Maintainers

| Year | Student | Project | Role | Link |
| --- | --- | --- | --- | --- |
| 2026 | [Himanshu Verma](https://github.com/bitflicker64) | Kepler | CNCF · Technical Committee | [View](https://github.com/sustainable-computing-io/kepler/blob/main/MAINTAINERS.md) |
| 2026 | [Yatharth Katta](https://github.com/yats0x7) | Jenkins | Plugin maintainer | [View](https://github.com/jenkinsci) |

### International conferences

| Year | Student | Conference | Where | Link |
| --- | --- | --- | --- | --- |
| 2026 | [Garvit Gandhi](https://github.com/Garvit-png) | openSUSE.Asia Summit | Yogyakarta, Indonesia | [View](https://events.opensuse.org) |
| 2026 | [Geetansh Goyal](https://github.com/geetxnshgoyal) | openSUSE.Asia Summit | Yogyakarta, Indonesia | [View](https://events.opensuse.org) |
| 2026 | [Krishna Dave](https://github.com/krishna-dave206) | Community Over Code | Glasgow, Scotland | |
| 2026 | [Ravi Sharma](https://github.com/ravisharma-09) | openSUSE.Asia Summit | Yogyakarta, Indonesia | [View](https://events.opensuse.org) |
| 2026 | [SK Izaz Ahmed](https://github.com/SkIzazAhmed) | openSUSE.Asia Summit | Yogyakarta, Indonesia | [View](https://events.opensuse.org) |
| 2026 | [Sahitya Singh](https://github.com/Sahitya0805) | openSUSE.Asia Summit | Yogyakarta, Indonesia | [View](https://events.opensuse.org) |

### Internships through open source

| Year | Student | Organisation | Type |
| --- | --- | --- | --- |
| 2026 | [Dhiraj](https://github.com/dhiraj-143r) | Open Food Facts | Internship |
| 2026 | [Kushagar Garg](https://github.com/Dreamstick9) | Nirmata | Internship |
| 2026 | [Manshu Saini](https://github.com/manshusainishab) | Nirmata | Internship |

👉 **See every story on the [Wall of Fame](https://os.nstsdc.org/achievers).**

---

# Dos and don'ts

| ✅ Do | ❌ Don't |
| --- | --- |
| Introduce yourself with what you have already tried | Post "Hi, I want to contribute, please guide me" and wait |
| Read the docs and search old issues and chats before asking | Ask questions the README already answers |
| Ask in public channels, so others learn too | Privately message mentors about things that belong in the channel |
| Reproduce a bug before asking to take it | Claim issues you have not read, or several at once |
| Finish one issue before taking the next | Claim an issue and disappear |
| Understand every line of the code you submit | Submit AI-generated code you cannot explain |
| Keep pull requests small and focused on one change | Mix unrelated changes or reformat whole files |
| Wait a week before politely following up | Tag maintainers every day asking for a review |
| Thank reviewers and act on their feedback | Argue with review comments or take them personally |
| Review others' pull requests and answer newcomers | Measure yourself only by your PR count |
| Join community calls and share short updates | Show up only in the weeks before proposals are due |
| Keep going after a rejection | Treat one "no" as the end of the road |

---

> **Stuck? Book a 30-minute 1:1.** Weekdays, 3:00 to 6:00 PM IST, on Google Meet: [pick a slot](https://calendar.app.google/Ytbkhib3f979oGZE6). Bring your GitHub username and one specific question, such as the organisation you are judging or the issue you are stuck on.

# Checklist and weekly routine

Tick these off in order. Each one should take about a week.

- [ ] Finish the first mission in Part 3
- [ ] Shortlist three organisations on the tracker, using slots, language and NST contributors
- [ ] Explore and judge each with Step 3, and keep one or two
- [ ] Join the community channel and introduce yourself the useful way
- [ ] Install the project and note every setup problem
- [ ] File your first issue or docs fix from those notes
- [ ] Reproduce and fix a small issue
- [ ] Review someone else's pull request
- [ ] Attend one community call or huddle
- [ ] Tell a mentor which idea you plan to propose

A steady week looks like this:

| Day | Time | What to do |
| --- | --- | --- |
| Monday | 30 min | Read new issues, PRs and channel messages |
| Tuesday to Thursday | 1 to 2 hours a day | Work on your current issue or PR |
| Friday | 30 min | Review one pull request or answer one question |
| Weekend | 1 hour | Use the tool, note what feels broken, and post a short update |

**Your journey starts now. Where will you explore first?** 🧭 Start on the [tracker](https://os.nstsdc.org/organizations).
