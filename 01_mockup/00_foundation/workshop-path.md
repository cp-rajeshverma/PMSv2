---
title: "SIA in 12 steps"
status: draft
created: 2026-12-31
updated: 2026-12-31
sources:
  - mockups/sia/index.html
  - open-questions.md
---

# SIA in 12 steps

A guided path through the [SIA mockup](mockups/sia/index.html), for explaining the idea and for workshops. It takes about 15 minutes, without discussion.

## Before you start

- Open `mockups/sia/index.html` in Edge or Chrome. No server is needed.
- Load the page again before each workshop. Everything that was clicked or typed is then as at the beginning.
- The bar at the bottom belongs to the mockup. Leave it on "Populated".
- On the way, only look. Do not confirm or validate anything, because the figures in the words below then change. To try things, use the time after the path.
- Say this at the beginning: "All data is invented. Pages with the mark **Early idea** are first ideas to talk about. Nothing on them is approved."
- The story: Rajesh describes a platform. Its first function is Project setup, for which 10 requirements are followed from a wish to the first change after go-live. Today is 26 December 2026, and stage 2 is in progress. From stage 3 on, each page looks ahead to a day that it names.

## The path

A step is one click. Where a stage in the menu is still closed, it takes one more to open it. "Next" is at the end of each early page.

| Step | Click | Say |
|---|---|---|
| Start | None. You are on **Runs** | "A run is one attempt at turning an idea into documents. RUN-003 is the active one, with 3 documents." |
| 1 | Menu, stage 0: **Vision canvas** | "It starts with 20 questions in plain words. Nobody needs technical knowledge." |
| 2 | Menu, stage 1: **Expectations** | "People say what they want in their own words, and SIA says what it understood. Only what a person confirms counts." |
| 3 | **Next: Journeys and screens** | "Before anything is built, we see how people will work. Every screen says which wish it comes from." |
| 4 | **Next: BRD** | "The document is written in small parts. SIA shows at once that 2 of the 10 confirmed requirements are not covered yet." |
| 5 | **Go on with chunk B** | "Every document in SIA is made in the same five steps: prompt, answer, check, questions, save. A person stays in charge." |
| 6 | Menu, Work: **Section review** | "Nothing counts before people have read it. Four decisions are waiting, and each one is kept with name, role and date." |
| 7 | Menu, stage 3: **Solution design** | "Now we look ahead to 20 January. Each function names the requirements it fulfils, so a gap is visible before the first line of code." |
| 8 | Menu, stage 4: **Epics and stories** | "The design becomes 8 small stories. All 16 items of the BRD are in them." |
| 9 | **Next: Stories in build** | "One story at a time: first a test that fails, then the code. Everybody sees which step each story is in." |
| 10 | **Next: Tests and defects** | "This table goes from the wish to the test result. Two tests failed, and we know which wishes they touch." |
| 11 | **Next: Release checklist** | "People decide on facts whether to release. 9 points are met, and 1 has a warning." |
| 12 | Menu, stage 8: **Change requests** | "After go-live, every wish takes the same way again, in 10 steps. CR-002 is the wish of Ravi that was still waiting in step 2. Nothing that somebody asked for is lost." |

## When there is more time

| Topic | Show | Ask the group |
|---|---|---|
| Operation | Stage 8: Go-live checklist | How long do we watch closely after go-live? |
| Architects | Stage 3: Architecture, Principles and patterns, ADRs, Standards | Who decides which of the 330 practices apply? |
| Data protection | Stage 3: Data model | Who answers for how long something is kept? |
| Developers | Stage 3: API and event contracts, then ST-05 in stage 4 | What do you need from SIA when you begin a story? |
| Reviewers | Section review: tick the box and validate as business analyst. The number in the menu goes down | Which roles have to read which part? |
| Sponsors | Release checklist: record a go | Which points have to be met before you say yes? |

Collect the answers in the [open questions](open-questions.md).
