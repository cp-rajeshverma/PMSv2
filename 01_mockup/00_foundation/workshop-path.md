---
title: "Guided paths through SIA and RAM"
status: draft
created: 2026-12-31
updated: 2026-12-31
sources:
  - mockups/sia/index.html
  - mockups/ram/index.html
  - open-questions.md
---

# Guided paths through SIA and RAM

- [SIA in 12 steps](#sia-in-12-steps): from a wish to the first change after go-live
- [From SIA to RAM in 12 steps](#from-sia-to-ram-in-12-steps): how the work is judged

## SIA in 12 steps

A guided path through the [SIA mockup](mockups/sia/index.html), for explaining the idea and for workshops. It takes about 15 minutes, without discussion.

### Before you start

- Open `mockups/sia/index.html` in Edge or Chrome. No server is needed.
- Load the page again before each workshop. Everything that was clicked or typed is then as at the beginning.
- The bar at the bottom belongs to the mockup. Leave it on "Populated".
- On the way, only look. Do not confirm or validate anything, because the figures in the words below then change. To try things, use the time after the path.
- Say this at the beginning: "All data is invented. Pages with the mark **Early idea** are first ideas to talk about. Nothing on them is approved."
- The story: Rajesh describes a platform. Its first function is Project setup, for which 10 requirements are followed from a wish to the first change after go-live. Today is 26 December 2026, and stage 2 is in progress. From stage 3 on, each page looks ahead to a day that it names.

### The path

A step is one click. Where a stage in the menu is still closed, it takes one more to open it. "Next" is at the end of each early page.

| Step | Click | Say |
|---|---|---|
| Start | None. You are on **Runs** | "A run is one attempt at turning an idea into documents. RUN-003 is the active one, with 3 documents." |
| 1 | Menu, stage 0: **Vision canvas** | "It starts with 20 questions in plain words. Nobody needs technical knowledge." |
| 2 | Menu, stage 1: **Expectations** | "People say what they want in their own words, and SIA says what it understood. Only what a person confirms counts." |
| 3 | Menu, stage 1: **Journeys and screens** | "Before anything is built, we see how people will work. Every screen says which wish it comes from." |
| 4 | Menu, stage 2: **BRD** | "The document is written in small parts. SIA shows at once that 2 of the 10 confirmed requirements are not covered yet." |
| 5 | **Go on with chunk B** | "Every document in SIA is made in the same five steps: prompt, answer, check, questions, save. A person stays in charge." |
| 6 | Menu, Work: **Section review** | "Nothing counts before people have read it. Four decisions are waiting, two of them for me, and each one is kept with name, role and date." |
| 7 | Menu, stage 3: **Solution design** | "Now we look ahead to 20 January. Each function names the requirements it fulfils, so a gap is visible before the first line of code." |
| 8 | Menu, stage 4: **Epics and stories** | "The design becomes 8 small stories. All 16 items of the BRD are in them." |
| 9 | **Next: Stories in build** | "One story at a time: first a test that fails, then the code. Everybody sees which step each story is in." |
| 10 | **Next: Tests and defects** | "This table goes from the wish to the test result. Two tests failed, and we know which wishes they touch." |
| 11 | **Next: Release checklist** | "People decide on facts whether to release. 9 points are met, and 1 has a warning." |
| 12 | Menu, stage 8: **Change requests** | "After go-live, every wish takes the same way again, in 10 steps. CR-002 is the wish of Ravi that was still waiting in step 2. Nothing that somebody asked for is lost." |

### When there is more time

| Topic | Show | Ask the group |
|---|---|---|
| Operation | Stage 8: Go-live checklist | How long do we watch closely after go-live? |
| Architects | Stage 3: Architecture, Principles and patterns, ADRs, Standards | Who decides which of the 330 practices apply? |
| Data protection | Stage 3: Data model | Who answers for how long something is kept? |
| Developers | Stage 3: API and event contracts, then ST-05 in stage 4 | What do you need from SIA when you begin a story? |
| Reviewers | Section review: open BRD chunk A, read it and validate it as business analyst. The number in the menu goes down | Which roles have to read which part? |
| Sponsors | Release checklist: record a go | Which points have to be met before you say yes? |

Collect the answers in the [open questions](open-questions.md).

## From SIA to RAM in 12 steps

This path shows why there are two applications: SIA is where the work is done, RAM is where it is judged. It takes about 15 minutes, without discussion. It can follow the path of SIA, or stand alone.

### Before you start with RAM

- Open `mockups/sia/index.html` again, so that SIA is as at the beginning. RAM opens from there.
- The bar at the bottom of both stays on "Populated".
- RAM shows what SIA published on 24 December 2026, 18:30. SIA is two days further. Say this once, because small differences come from it.
- On the way, only look. Whatever is clicked or typed is gone as soon as you change between SIA and RAM.

### The path to RAM

| Step | Click | Say |
|---|---|---|
| 1 | SIA, Runs: **RUN-003** | "This is the work of the team. Nobody outside sees it until a person selects Publish." |
| 2 | **Open in RAM**, at the top | "This is RAM. It shows what was published: 7 of 11 chunks validated, and who still has to read what." |
| 3 | Menu: **Overview** | "One page answers how we are doing. Health is amber, and the reason stands next to it." |
| 4 | In the strip: **Stage 2** | "At the end of each stage stands a gate. Three facts are on the table, and a person decides: go or no-go." |
| 5 | In the gate: **2 requirements not covered** | "RAM names what got lost between two steps: the customer of a project, and who approved what." |
| 6 | **Open in SIA**, at the top | "This is the same point in SIA, where it is corrected. The two applications always lead to each other." |
| 7 | **Open in RAM**, then menu: **Quality** | "Each document gets a score, and each score says where points were lost. A score informs, it never decides." |
| 8 | Menu: **4 Agile Planning** | "Now we look ahead to 29 January. Before anything is built, we see that every requirement has a design and a story." |
| 9 | Menu: **Build matrix** | "This is 12 February: 4 of 8 stories are done. Nobody has to write a status report for it." |
| 10 | Menu: **Delivery metrics**, then **Look ahead to 10 Mar 2027** | "Two results are near their target and two are off. Each of the two that are off has a person and a day." |
| 11 | Menu: **7 Release & Deployment** | "The release is decided in SIA, with 10 points. RAM shows the decision to everybody, with its reason." |
| 12 | Menu: **Change requests** | "After go-live, everybody sees what happens to a wish. CR-002 is in step 3 of 10. What is not known is said in words, never shown as zero." |

### When there is more time for RAM

| Topic | Show | Ask the group |
|---|---|---|
| Sponsors | Overview: timeline, what changed | What do you want to know every Monday? |
| Product owners | Stage 2: record a no-go. In the state "No-go in RAM" SIA then shows what happens | Who may decide at which gate? |
| Quality | Quality, then QS-005 | Is 75 the right pass mark for a document? |
| Reviewers | Artifacts, then the BRD | What do you have to see before you approve? |
| Delivery | Delivery metrics, both days | Which of the 23 mandatory metrics do you really need? |
| Risk and law | Risks; Decisions and ADRs | Who has to see a risk, and how early? |
| Those who doubt | Data and sources | When would you trust these figures? |
