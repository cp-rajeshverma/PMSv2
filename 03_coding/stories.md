---
title: "Stories of the coding lane"
status: final
created: 2026-12-27
updated: 2026-12-27
---

# Stories of the coding lane

What is built, in which order, and what it is for. The aim of sdlcpipe is in the [README](../README.md): SIA runs the software lifecycle of an application in small chunks, RAM shows its progress and quality. What this needs is in the [feature list](../docs/feature-list.md), which stays the measure of the scope. A story that serves no feature, rule or quality from there is not built.

## Foundation

No feature is visible after these stories. Every capability needs them.

| No. | Story | Needed for | State |
|---|---|---|---|
| 1 | Project frame, build of SIA and RAM, `npm run check` | SIA and RAM delivered separately (AD-1), every later story | Done, `f1373b5` |
| 2 | Server: settings, health, log, clean stop | Every page and API | Done, `760ac16` |
| 3 | Database: numbered scripts, backup before an update, changes in one transaction | Everything that is saved (AD-4), "no lost work" | Done, `00a8d73` |
| 4 | Activity log, writing part | ACT-01, and no change without an entry (AD-8) | Done, `3e23578` |
| 5 | API frame: input check, roles for each route, error format, request key | Every API (AD-3, AD-7) | Done, `667e06a` |
| 6 | Jobs, with the nightly backup kept for 30 days | Publishing, email, model calls (AD-10), recovery within 24 hours | Next |
| 7 | Folders module and exchange folder | Project folders, and publishing from SIA to RAM (AD-6, AD-11) | Open |

## After the foundation

The order inside a capability is in its design. The capabilities after these follow the build order in the [feature list](../docs/feature-list.md#capabilities).

| Capability | Stories |
|---|---|
| `04_user-access`, basic part | [Order of building](../02_design/04_user-access/01_solution/solution.md#order-of-building), step 1 |
| `01_project`, `02_run` | Written when the capability starts |
| `03_activity-log`, the rest | [Order of building](../02_design/03_activity-log/01_solution/solution.md#order-of-building), steps 2 to 5 |

## Agreed for the stories to come

By Rajesh Verma, on 27 December 2026, with the plan of the foundation and before story 5. It is in no design document.

| Story | Agreed |
|---|---|
| 5 | Table `foundation_request`: request key, person, route, hash of the content, status, first answer, created at, saved in the same transaction as the change (S03-5) |
| 5 | The same key with other content is refused with 422. A refused or failed attempt stores nothing |
| 5, 6 | Keys older than 24 hours are removed at each start and with each new key. Story 6 adds the nightly removal |
| 5 | Until `04_user-access` exists, every route that needs a person answers 401. Tests use an invented person |
| 6 | Table `foundation_job`: kind, input, status (waiting, running, done, failed), attempts, most attempts, repeatable or not, next attempt at, last error, created, started and ended at |

## Open points

| Point | Decide with |
|---|---|
| Each failed start with a broken new script leaves one more complete backup | Story 6 |
| The command for the first platform admin works only while SIA is stopped, because the server locks its database. Recommended: keep it so | `04_user-access` |
| The texts for wrong fields are general, for example "Fill this in". The example in the contract of `01_project` says "Give your idea a title" | `01_project` |
| A handler of the API frame cannot set or read a cookie and does not know the network address. Signing in and out and the limit of 60 attempts need this | `04_user-access` |
| How the server is stopped on Windows without cutting off work | Before go-live |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 27 Dec 2026 |
