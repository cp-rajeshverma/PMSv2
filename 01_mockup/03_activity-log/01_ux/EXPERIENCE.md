---
title: "Activity log UX"
capability: 03_activity-log
status: final
created: 2026-12-26
updated: 2026-12-26
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../02_run/02_brd/BRD.md
  - ../../04_user-access/02_brd/BRD.md
  - ../../../docs/feature-list.md
  - ../../../02_design/00_foundation/01_architecture/architecture.md
---

# Activity log UX

How people see who did what and when, in SIA and in RAM. It covers ACT-01, ACT-02 and ACT-03.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open [SIA](../../00_foundation/mockups/sia/index.html#/activity) or [RAM](../../00_foundation/mockups/ram/index.html#/activity). The screens are in [mockups/activity.js](mockups/activity.js).

## What the log is for

The log answers one question: "Who did this, when, and in which role?" Three things it is not:

| Not in the log | Where it is |
|---|---|
| Tokens and cost | Usage, `06_usage` |
| The text of a document | The document. The entry links to it |
| Technical errors | The server log, for technicians |

- Entries are written by the application, never by hand. Nobody can change or delete one, not even a platform admin. A mistake is corrected by a new action, which has its own entry.
- Reading a page is not recorded, and neither is a normal sign-in.
- The log does not count or compare the work of people.

## Two pages, two readers

| | Activity in SIA | Activity in RAM |
|---|---|---|
| Reader | The team that does the work | Sponsor, product owner, customer |
| Question | "Who changed this, and what was it before?" | "What was achieved and decided?" |
| Contains | Every change in SIA, also single saves, configuration and, for admins, people and roles | What matters for the result, sorted into six types |
| Only here | Values before and after, run, whole platform | Commits, working sessions, go and no-go |
| How current | At once | SIA's part as last published. Entries made in RAM at once |

The same event can be in both. "Validated journey UJ-02" is an entry in SIA at once, and a "Review" in RAM after the next publish.

## Screens

| Screen | Address | Who | Covers |
|---|---|---|---|
| Activity in SIA | `#/projects/<code>/activity` | Every role of the project | ACT-01, ACT-02 |
| Activity of the whole platform, in SIA | `#/activity/scope=all` | Platform admin | ACT-01, ACT-02 |
| Activity in RAM | `#/projects/<code>/activity` | Every role of the project | ACT-03 |
| Recent activity on the run page | `#/projects/<code>/runs/<run>` | Every role of the project | ACT-01 |

## One entry

| Part | Example | Note |
|---|---|---|
| Time | 24 Dec 2026, 17:40 | In the time zone of the person who reads it. The page names the zone |
| Who | Ravi Menon, product owner | The role in which the person acted, as it was then |
| What | validated journey UJ-02 | A short sentence in plain words. A reason that someone gave is quoted |
| What changed | Status: In review → Validated | Opens under the sentence, only when a value changed |
| Area | 1 Discovery & UX | A stage, Project setup, Runs, People and roles, or Templates, packs and models |
| Run | RUN-003 | "None" when the action does not belong to a run |
| Item | SIARAM-UXJ-PROJECT | Link to the document or the project |

- When SIA acts without a person, "Who" says "SIA, by itself". Example: the wait after five wrong passwords.
- When a run is deleted, its entries stay. The run and its documents are then plain text with "deleted", not links.
- A blocked person keeps their name in every entry.

## Activity in SIA

**Order:** newest first, grouped by day, 50 entries on a page with "Newer", "Older" and "Page 1 of 3" above and below the list. The mockup shows 10.

**Filters:**

| Filter | What it does |
|---|---|
| Search | Every word must appear in the person, role, sentence, area, run or item |
| Area | One area. The number of entries is behind each name |
| Run | One run |
| Until | Entries up to and including a day |
| Only configuration changes | Changes to the project, templates, packs and models |

- Filters work together and at once, without a button. "Clear filters" appears when one is set.
- The address keeps the filters, so a filtered list can be sent to a colleague. The colleague still sees only what their role allows.
- A configuration change carries the tag "Configuration", because it can change the result of later prompts (RUN-05).

**Who sees what:**

| Entries | Team member | Project admin | Platform admin |
|---|---|---|---|
| Work, runs and project setup of the project | Yes | Yes | Yes |
| People and roles of the project | No | Yes | Yes |
| Whole platform: all projects, accounts, templates, packs and models | No | No | Yes |

A platform admin switches between "This project" and "Whole platform". The second shows the project instead of the run.

**On the run page**, "Recent activity" shows the latest eight entries of that run. "All activity of RUN-003" opens this page with the run selected.

## Activity in RAM

RAM shows the history that a sponsor, a product owner or a customer needs. It has one type for each entry, and the filters Search, Type and Until.

| Type | What it shows | Comes from |
|---|---|---|
| Commit | A change in the project's repository, with its short number | SIA, at publish |
| Decision | A decision or ADR, a caveat after a no-go, a corrective action | SIA, at publish. Corrective actions: RAM, at once |
| Status change | A new status of a chunk, document, stage, run or project | SIA, at publish |
| Working session | A period of work on a document, with start and end | SIA, at publish |
| Review | Validated or sent back, with the reason | SIA, at publish |
| Gate | Go or no-go for a stage | RAM, at once |

- The line under the title says when SIA published its part. Entries made in RAM have the tag "Recorded in RAM".
- Validating a chunk is a review. It is not listed a second time as a status change.
- Never shown here: single saves, people and roles, and configuration of the platform. Admins see changes to people and roles in RAM on the [page of the person](../../04_user-access/01_ux/EXPERIENCE.md#history-of-access).
- Working sessions show no tokens or cost. Those are in Usage, for the platform's own company only (USE-07).

## States

The bar at the bottom of the mockup switches between them.

| State | SIA | RAM |
|---|---|---|
| Empty | "Nothing recorded yet" | "No activity published yet" |
| No match | "No entry matches these filters", with the number that is hidden | Same |
| Nothing published | – | As in the foundation |
| Refresh failed | – | Notice above the list. The last published entries stay |
| No active run | The log stays complete | – |
| A filter in the address that does not exist | It is ignored | Same |
| Loading, load error, no permission | As in the foundation | Same |

## Key flow: Tom finds out why the prompts changed

1. Tom, a dev lead, sees that a new BRD prompt names a second compliance pack.
2. Tom opens Activity and ticks "Only configuration changes".
3. **Key moment:** the first line says that Rajesh V changed the project on 22 Dec 2026, 09:55. "What changed" shows DPDP before, and DPDP with ISO27001 after.
4. Tom knows whom to ask, and nobody had to search in emails.

If it fails: the change was made for the whole platform. Tom does not see it here. The notice on the run page names the changed part, and a platform admin can look it up.

## Shared parts this capability added

| Part | Where |
|---|---|
| Row of filters, list grouped by day | `theme/layout.css` |

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| A session is a period of work on one document, taken from the usage log. RAM calls it "Working session" | [Activity in RAM](#activity-in-ram) |
| SIA reads commits from the project's repository at publish. RAM never opens the repository | [Activity in RAM](#activity-in-ram) |
| Team members do not see changes to people and roles. Admins do | [Activity in SIA](#activity-in-sia) |
| Customers see the names of people in RAM's activity | [Activity in RAM](#activity-in-ram) |
| The page buttons are above and below the list | [Activity in SIA](#activity-in-sia) |

## Open questions

None.
