---
title: "Dashboard BRD, first part"
template: brd
capability: 07_dashboard
status: final
created: 2026-12-30
updated: 2026-12-31
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../02_run/02_brd/BRD.md
  - ../../04_user-access/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Dashboard BRD, first part

## Table of Contents

- [Summary](#summary)
- [Scope](#scope): in, out and later
- [Business requirements](#business-requirements): BR-DSH-01 to BR-DSH-06
- [Business rules](#business-rules): RULE-DSH-01 to RULE-DSH-08
- [Information the business needs](#information-the-business-needs)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

RAM shows what SIA published. This first part makes that work: people sign in to RAM, RAM takes over the published projects and runs by itself, and a first page says which run is shown and how old it is. `06_usage` is the first capability that shows more. The other features of the dashboard will be added here.

What people see is in the [dashboard UX](../01_ux/EXPERIENCE.md). How it is built is in the [solution](../../../02_design/07_dashboard/01_solution/solution.md).

## Scope

| In | Out, and where it belongs |
|---|---|
| Taking over the list of projects and the published runs | Sending something back to SIA: `15_quality` |
| First page with project, run and date | Health, stages, tiles, board, trend and everything else of the [feature list](../../../docs/feature-list.md#07-dashboard): later parts |
| Signing in to RAM, with the rules of [user access](../../04_user-access/02_brd/BRD.md) | Inviting people to RAM: steps 2 to 6 of `04_user-access`. Until then only platform admins have an account in RAM |
| Room for the parts of other capabilities in a publish | What they show: `06_usage` now, others later |

## Business requirements

Priority: **Must** means nothing can be seen in RAM without it.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-DSH-01 | **By itself:** what SIA published appears in RAM without anybody doing something there | Project admin | DSH-01, RUN-11 | Must | A publish in SIA is in RAM within 30 seconds, also when RAM was stopped meanwhile |
| BR-DSH-02 | **Whole or not at all:** RAM never shows a mix of two publishes, and never something it could not read | Product owner | RUN-06 | Must | While files are written, broken or missing, every page shows one complete publish |
| BR-DSH-03 | **How old it is:** every page says which run it shows and when SIA published it | Product owner | DSH-01 | Must | The date equals that of the publish in SIA |
| BR-DSH-04 | **What is missing is said:** nothing published, or newer records that cannot be read | Product owner | DSH-12, DSH-13 | Must | Each case has its own words, and none shows 0 |
| BR-DSH-05 | **Right readers:** each person sees only approved projects in which they have a role | Platform admin | ACC-01, PRJ-12 | Must | Another project answers like one that does not exist |
| BR-DSH-06 | **Independent:** RAM works while SIA is stopped | Platform admin | RUN-06 | Must | With SIA stopped, every page of RAM works |

## Business rules

Owner: the platform admin. Source: the feature list, AD-1 and AD-6 of the [architecture](../../../02_design/00_foundation/01_architecture/architecture.md), and the decisions of 30 December 2026.

- **RULE-DSH-01 — Only from files:** RAM knows a project and a run only from what SIA published. Nobody enters or changes them in RAM.
- **RULE-DSH-02 — The newest:** the file with the highest number counts. RAM looks every 10 seconds, and reads every newest file once more at each start.
- **RULE-DSH-03 — Together:** a publish replaces everything that RAM had of this project, in one step.
- **RULE-DSH-04 — Not readable:** a file that cannot be read, or has a format that RAM does not know, changes nothing. RAM says so on every page of the project, and never takes an older file instead.
- **RULE-DSH-05 — First the list:** a run is taken over only for a project in the newest list. Until then it waits.
- **RULE-DSH-06 — Approved projects:** a project that is archived, or not in the newest list any more, disappears from RAM with all its pages. Restored, it comes back with what was published last.
- **RULE-DSH-07 — Customer:** a project belongs to the customer that the newest list names, and so does everything of it. Without one it belongs to the own company.
- **RULE-DSH-08 — No folder, no loss:** while the exchange folder cannot be reached, RAM shows what it has, with a notice.

### Examples

| Situation | RAM shows |
|---|---|
| RUN-003 was published, RUN-004 is started and not published | RUN-003 |
| RAM is stopped, SIA publishes three times, RAM starts | The third publish |
| The newest file is damaged | The publish before, with the notice |
| SIA was updated and writes format 2, RAM knows only format 1 | The publish before. The notice names both formats |
| A project is archived in SIA | The project is gone within 30 seconds |

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Code, title, customer of a project | Selector, first page, who may see it | Until RAM is removed. After archiving it is not shown |
| Run, purpose, start, who published it and when | First page, age of the data | Until the next publish |

**Personal data:** the name of the person who published a run.

## Traceability

The coding lane fills in the test column. `02_run` left two rules to this capability: RULE-RUN-14, that RAM shows one run, and RULE-RUN-17, that RAM shows it when it can read it.

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-DSH-01 | 01, 02 | DSH-01 | [Overview](../01_ux/EXPERIENCE.md#overview) | [Taking over](../../../02_design/07_dashboard/01_solution/solution.md#taking-over) | [take-over](../../../03_coding/07_dashboard/01_tests/take-over.test.mjs), [processes](../../../03_coding/07_dashboard/01_tests/processes.test.mjs), [update](../../../03_coding/07_dashboard/01_tests/update.test.mjs), [key-flow](../../../03_coding/06_usage/01_tests/key-flow.mjs) | Stories 42, 43 |
| BR-DSH-02 | 03, 04, 05 | DSH-12 | [States](../01_ux/EXPERIENCE.md#states) | [Taking over](../../../02_design/07_dashboard/01_solution/solution.md#taking-over) | [take-over](../../../03_coding/07_dashboard/01_tests/take-over.test.mjs), [ram-pages](../../../03_coding/06_usage/01_tests/ram-pages.mjs) | Stories 42, 43 |
| BR-DSH-03 | 02 | DSH-01 | [Overview](../01_ux/EXPERIENCE.md#overview) | [Pages](../../../02_design/07_dashboard/01_solution/solution.md#pages) | [take-over](../../../03_coding/07_dashboard/01_tests/take-over.test.mjs), [pages](../../../03_coding/07_dashboard/01_tests/pages.mjs), [ram-pages](../../../03_coding/06_usage/01_tests/ram-pages.mjs) | Stories 42, 43 |
| BR-DSH-04 | 04, 08 | DSH-13 | [States](../01_ux/EXPERIENCE.md#states) | [Notices](../../../02_design/07_dashboard/01_solution/solution.md#notices) | [take-over](../../../03_coding/07_dashboard/01_tests/take-over.test.mjs), [ram-read](../../../03_coding/06_usage/01_tests/ram-read.test.mjs), [pages](../../../03_coding/07_dashboard/01_tests/pages.mjs), [ram-pages](../../../03_coding/06_usage/01_tests/ram-pages.mjs) | Stories 42, 43 |
| BR-DSH-05 | 06, 07 | ACC-01 | [Overview](../01_ux/EXPERIENCE.md#overview) | [Signing in to RAM](../../../02_design/07_dashboard/01_solution/solution.md#signing-in-to-ram) | [rights](../../../03_coding/07_dashboard/01_tests/rights.test.mjs), [take-over](../../../03_coding/07_dashboard/01_tests/take-over.test.mjs), [pages](../../../03_coding/07_dashboard/01_tests/pages.mjs) | Stories 42, 43 |
| BR-DSH-06 | 08 | RUN-06 | [States](../01_ux/EXPERIENCE.md#states) | [Taking over](../../../02_design/07_dashboard/01_solution/solution.md#taking-over) | [take-over](../../../03_coding/07_dashboard/01_tests/take-over.test.mjs), [key-flow](../../../03_coding/06_usage/01_tests/key-flow.mjs) | Stories 42, 43 |

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The scope approved with the decisions of `06_usage`. The document itself is approved with its pull request | 30 Dec 2026 |
