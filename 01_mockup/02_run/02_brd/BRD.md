---
title: "Run BRD"
template: brd
capability: 02_run
status: final
created: 2026-12-25
updated: 2026-12-30
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../00_foundation/EXPERIENCE.md
  - ../../01_project/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Run BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-RUN-01 to BR-RUN-14
- [Business rules](#business-rules): RULE-RUN-01 to RULE-RUN-21, and the run statuses
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

A run is one attempt at turning the idea of a project into documents. A team may need more than one attempt: to try another approach, to start again from changed inputs, or to compare results. SIA keeps one active run per project, compares two runs, and shows a run in RAM only when a project admin publishes it.

This document says what the business needs. What people see is in the [run UX](../01_ux/EXPERIENCE.md). How it is built is decided in `02_design/02_run/`.

Approved on 26 December 2026.

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | Everyone works in the same attempt | A project never has more than one active run |
| 2 | Another approach can be tried without risk | Starting, activating or deactivating a run changes no document of any run |
| 3 | The better attempt is chosen on facts | For any two runs, a person can see which parts differ, how far each got and what each cost |
| 4 | Readers of RAM see only what was meant for them | RAM never shows work that no project admin published |
| 5 | It is clear what a result was based on | Every run shows the configuration it started with and what changed since |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Project admin | Decides which attempt the team works on and when others see it | Starts, activates, publishes and deletes runs |
| Team member | Knows where to work; work is not lost | Works in the active run, compares runs |
| Reviewer | Reviews the right attempt | Reviews chunks of the active run |
| Reader of RAM, for example the product owner or a customer | Sees a consistent picture and its date | Decides go or no-go from what is published |
| Platform admin | Order across projects | May do what a project admin does |

## Scope

| In | Out, and where it belongs |
|---|---|
| Starting, activating, deactivating, comparing and deleting a run | Writing the documents: each stage, from `05_vision` |
| Progress of a run and its recent activity | The full activity list: `03_activity-log`. Reviews: `10_review` |
| The configuration a run started with | Changing the configuration: `01_project`, `08_configuration` |
| Publishing a run to RAM | How RAM shows it: `07_dashboard`. Scores and gates: `15_quality` |
| Usage of a run, as a total | Recording usage and prices: `06_usage` |

Not in the MVP: starting a run with documents of an earlier run, and copying a part from one run to another. A new run starts empty. A stage may offer to take over what a person entered before, as `05_vision` does with [its answers](../../05_vision/02_brd/BRD.md#business-rules) (RULE-VIS-06). A document is never taken over.

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| Trying another approach puts the first result at risk | Each attempt is a run of its own. Going back is one action |
| People work in different attempts without knowing it | A project has one active run, and drafts are saved only there |
| Nobody can say which attempt was better | Two runs are compared by text, progress, usage and configuration |
| Unfinished work is read as final | RAM shows a run only when a project admin publishes it, and each part with its status |
| Results change and nobody knows why | A run records the configuration it started with and names what changed |

One run is active, and publishing is a decision.

```mermaid
flowchart LR
  A[Project admin starts a run with a purpose] --> B[Earlier run becomes inactive]
  B --> C[Team works in the active run]
  C --> D{Ready to show?}
  D -- yes --> E[Project admin publishes] --> F[RAM shows this run]
  D -- not yet --> C
  C --> G[Compare with an earlier run]
  G -- earlier one is better --> H[Activate the earlier run] --> C
  G -- not needed any more --> I[Delete the inactive run]
```

## Business requirements

Priority: **Must** means the first stage, vision, cannot be used correctly without it. **Should** means the MVP includes it, but it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-RUN-01 | **Separate attempts:** a project can have several runs, and the work of each stays apart | Project admin | RUN-01, RUN-02 | Must | A document saved in one run does not appear in, or change, another |
| BR-RUN-02 | **Purpose:** everyone can see why a run exists | Project admin | RUN-01 | Must | A run without a purpose is refused |
| BR-RUN-03 | **One active run:** the team always knows where to work | Project admin | RUN-03 | Must | After starting or activating a run, exactly one is active, also when two people act at the same moment |
| BR-RUN-04 | **Going back:** an earlier attempt can be continued where it stopped | Project admin | RUN-08, RUN-09 | Must | After deactivating and activating a run, its documents, reviews and progress are as before |
| BR-RUN-05 | **Pause:** work on a project can stop without choosing another run | Project admin | RUN-09 | Should | With no active run, documents can be read and no draft can be saved |
| BR-RUN-06 | **Progress:** a person sees how far each run is | Project admin | RUN-02, RUN-04 | Must | The number of documents and of validated chunks equals a count by hand |
| BR-RUN-07 | **Basis of the work:** it is known which configuration a run started with, and whether it changed | Project admin | RUN-05 | Must | After a change to the project, the active run names the changed part, with both values |
| BR-RUN-08 | **Compare:** a person can judge two attempts by their texts, progress, usage and configuration | Project admin | RUN-07 | Should | For two runs with known differences, every difference is found and no equal text is reported as different |
| BR-RUN-09 | **Publishing is a decision:** RAM shows a run only after a project admin publishes it | Project admin | RUN-11, RUN-06 | Must | Saving, starting and activating change nothing in RAM. Publishing does |
| BR-RUN-10 | **Known before publishing:** the person knows what will be shown, including unfinished parts | Project admin | RUN-11 | Must | Before confirming, the person sees the documents, the number of chunks not validated and the run that is replaced |
| BR-RUN-11 | **All or nothing:** a failed publish never leaves RAM with a mix of old and new | Platform admin | RUN-11 | Must | When publishing is interrupted, RAM shows the earlier data completely, and the person is told |
| BR-RUN-12 | **Clearing up:** an attempt that is not needed can be removed without losing the record of what it cost | Project admin | RUN-10 | Should | After deletion, documents and reviews are gone, and usage totals and activity are unchanged |
| BR-RUN-13 | **Right people:** only a project admin or platform admin changes which run is active, published or deleted | Platform admin | RUN-01, RUN-08 to RUN-11, ACC-01 | Must | A team member is refused each action, also when the page is bypassed |
| BR-RUN-14 | **Accountability:** it is always known who started, activated, deactivated, published or deleted a run | Platform admin | ACT-01 | Must | Each action has an entry with person, role, run and time, also after the run is deleted |

If something has to wait, the "Should" rows go first, BR-RUN-08 last among them.

## Business rules

Owner: the platform admin for rules 03, 14 and 17 to 19; the project admin for the others. Source: the feature list, the UX and the decisions of 25 December 2026.

**Starting**

- **RULE-RUN-01 — Approved projects only:** a run starts only in an approved project.
- **RULE-RUN-02 — Purpose:** needed, up to 200 characters. It is not changed later.
- **RULE-RUN-03 — Number:** RUN-001, RUN-002 and so on, counted for each project. The number of a deleted run is never used again.
- **RULE-RUN-04 — Starts empty:** no document is taken over from another run.
- **RULE-RUN-05 — Configuration is recorded:** the project profile, the compliance packs, and the models and routing in force at the start are kept with the run. Models and routing are kept as soon as they can be configured.

**Active and inactive**

- **RULE-RUN-06 — One active run:** starting or activating a run deactivates the active one. A project may also have none.
- **RULE-RUN-07 — Where drafts go:** drafts and reviews are saved into the active run only. Documents of an inactive run can be read, not changed.
- **RULE-RUN-08 — Unsaved text:** text that a person typed when the run was deactivated is not lost. It stays in that person's browser and can be saved when the run is active again.
- **RULE-RUN-09 — Two people at once:** an action based on an outdated status is not carried out. The person sees who changed the run and when.
- **RULE-RUN-10 — Archived project:** archiving deactivates the active run. Restoring does not activate it. While the project is archived its runs can be read, and nothing about them changes.

**Configuration changes**

- **RULE-RUN-11 — What counts:** any saved change to the project profile, the packs or the models counts, also a plain save without a new revision.
- **RULE-RUN-12 — Effect:** new prompts use the latest configuration. Saved drafts keep what they were built with. The run is not stopped.

**Publishing**

- **RULE-RUN-13 — What is published:** the active run as saved at that moment, including chunks that are not validated, each with its status.
- **RULE-RUN-14 — One run in RAM:** RAM shows one run for each project, the one published last. Publishing another run replaces it.
- **RULE-RUN-15 — Nothing to publish:** a run without a document, or without a change since its last publish, cannot be published. One exception: when RAM may show a later publish than SIA knows, for example after a restore, the same run can be published again without a change.
- **RULE-RUN-16 — No minimum quality:** publishing needs no score and no completed review. RAM judges what it receives.
- **RULE-RUN-17 — RAM not available:** when RAM is not deployed or cannot be reached, SIA works on. RAM shows the published records when it can read them.

**Deleting**

- **RULE-RUN-18 — What can be deleted:** a run that is not active and that RAM does not show. It cannot be undone. When RAM may show a publish that SIA does not know, for example after a restore, nothing is deleted before the next publish.
- **RULE-RUN-19 — What goes and what stays:** documents and reviews go, also from the output folder and from earlier published files in the exchange folder. A file that a person changed by hand stays. Activity, usage and the number stay, and usage still counts for the project.

**Comparing**

- **RULE-RUN-20 — Two runs of one project:** a comparison changes nothing and shows no scores, which belong to RAM.
- **RULE-RUN-21 — Same or different:** texts are the same when only spaces and line breaks differ. Tokens and cost are shown to internal roles only.

### Run statuses

| From | Action | By | To | Effect on the other runs |
|---|---|---|---|---|
| – | Start | Project admin | Active | The active run becomes inactive |
| Active | Deactivate | Project admin | Inactive | None |
| Active | Another run is started or activated | Project admin | Inactive | – |
| Active | The project is archived | Project admin or platform admin | Inactive | None |
| Inactive | Activate | Project admin | Active | The active run becomes inactive |
| Inactive, not in RAM | Delete | Project admin | Removed | None |

Whether RAM shows a run is separate from its status: an inactive run can still be the one in RAM.

### Examples

| Situation | Result |
|---|---|
| RUN-003 is active and in RAM. RUN-004 is started | RUN-004 is active. RAM still shows RUN-003 |
| Then RUN-004 is published | RAM shows RUN-004. RUN-003 can now be deleted |
| RUN-004 is deleted, and another run is started | The new run is RUN-005 |
| The project is saved without a new revision while RUN-003 is active | RUN-003 shows that the configuration changed |

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Number, purpose, status, who started it and when | Finding the right run | With the run |
| Configuration at the start | Knowing the basis of the work | With the run, never changed |
| Documents and chunks with status, and their reviews | Progress, comparison | With the run, until it is deleted |
| Tokens and cost | Comparison, cost of the project | In the usage log, also after deletion |
| Last publish: run, person, time, changes since | Knowing what RAM shows | With the project |
| Actions on runs | Accountability | In the activity log, also after deletion |

Personal data here is limited to names of people.

## Constraints and assumptions

- SQLite on the server holds the runs. The browser keeps only settings and text that is not saved yet.
- SIA and RAM are separate applications. RAM learns about runs only from what is published.
- The output folder is one for each project. How runs are kept apart inside it is decided in `02_design/`.
- If the team keeps the output folder under version control, copies of a deleted run can remain in its history. SIA does not change that history.

## Cost and benefit

No cost has been estimated. The expected benefit is that a second attempt no longer puts the first one at risk, and that readers of RAM are not misled by unfinished work.

## Traceability

The design lane filled in the design column, and the coding lane tests and tickets with each story. Every requirement and every rule has a test. What needs a later capability is not tested with an invented one: the ticket column names the capability that brings it.

| Part of a rule | Waits for |
|---|---|
| RULE-RUN-05, RULE-RUN-11: models and routing | Nothing any more. Tested with story 45, see [configuration](../../../03_coding/08_configuration/01_tests/configuration.test.mjs) |
| RULE-RUN-07, RULE-RUN-19: reviews | `10_review` |
| RULE-RUN-08: the page keeps typed text in the browser. That SIA refuses the save, loses nothing and takes the same text later is tested | Nothing any more. Tested with the first pages that save, story 37 of `05_vision` |
| RULE-RUN-07: the buttons for saving are off without an active run, and say why. That SIA refuses the save is tested | Nothing any more. Tested with story 37 of `05_vision` |
| RULE-RUN-12: a new prompt uses the latest configuration. That a stage gets the marks of now, and that a text keeps its own, is tested | Nothing any more. Tested with story 38 of `05_vision` |
| RULE-RUN-14, RULE-RUN-17: what RAM shows. Built and tested with story 42 in [take-over](../../../03_coding/07_dashboard/01_tests/take-over.test.mjs) | `07_dashboard` |
| RULE-RUN-19, RULE-RUN-21: usage, tokens and cost | `06_usage` |

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-RUN-01 | 01, 03, 04 | RUN-01, RUN-02 | [Run rules](../01_ux/EXPERIENCE.md#run-rules) | [Data](../../../02_design/02_run/01_solution/solution.md#data) | [start](../../../03_coding/02_run/01_tests/start.test.mjs), [read](../../../03_coding/02_run/01_tests/read.test.mjs), [save](../../../03_coding/02_run/01_tests/save.test.mjs), [pages](../../../03_coding/02_run/01_tests/pages.mjs), [files](../../../03_coding/02_run/01_tests/files.test.mjs), [read-document](../../../03_coding/02_run/01_tests/read-document.test.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Stories 25, 27 to 30. Story 35: the key flow |
| BR-RUN-02 | 02 | RUN-01 | [Run rules](../01_ux/EXPERIENCE.md#run-rules) | [Rules](../../../02_design/02_run/01_solution/solution.md#how-each-rule-is-kept) | [start](../../../03_coding/02_run/01_tests/start.test.mjs), [read](../../../03_coding/02_run/01_tests/read.test.mjs), [pages](../../../03_coding/02_run/01_tests/pages.mjs) | Stories 25 and 27. Story 35: it is never changed later |
| BR-RUN-03 | 06, 09 | RUN-03 | [Run rules](../01_ux/EXPERIENCE.md#run-rules) | [Rules](../../../02_design/02_run/01_solution/solution.md#how-each-rule-is-kept) | [start](../../../03_coding/02_run/01_tests/start.test.mjs), [switch](../../../03_coding/02_run/01_tests/switch.test.mjs), [pages](../../../03_coding/02_run/01_tests/pages.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Stories 25 to 27 and 30. Story 35: the key flow |
| BR-RUN-04 | 06, 07, 08 | RUN-08, RUN-09 | [Runs](../01_ux/EXPERIENCE.md#runs) | [Data](../../../02_design/02_run/01_solution/solution.md#data) | [switch](../../../03_coding/02_run/01_tests/switch.test.mjs), [save](../../../03_coding/02_run/01_tests/save.test.mjs), [together](../../../03_coding/02_run/01_tests/together.test.mjs), [pages](../../../03_coding/02_run/01_tests/pages.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Stories 26 to 28 and 30. Unsaved text in the page: `05_vision`. Reviews: `10_review`. Story 35: the key flow |
| BR-RUN-05 | 06, 07, 10 | RUN-09 | [States](../01_ux/EXPERIENCE.md#states) | [Rules](../../../02_design/02_run/01_solution/solution.md#how-each-rule-is-kept) | [switch](../../../03_coding/02_run/01_tests/switch.test.mjs), [archive](../../../03_coding/02_run/01_tests/archive.test.mjs), [save](../../../03_coding/02_run/01_tests/save.test.mjs), [together](../../../03_coding/02_run/01_tests/together.test.mjs), [pages](../../../03_coding/02_run/01_tests/pages.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs), [read-document](../../../03_coding/02_run/01_tests/read-document.test.mjs) | Stories 26 to 28 and 30 |
| BR-RUN-06 | 07 | RUN-02, RUN-04 | [Run page](../01_ux/EXPERIENCE.md#run-page) | [Data](../../../02_design/02_run/01_solution/solution.md#data) | [documents](../../../03_coding/02_run/01_tests/documents.test.mjs), [save](../../../03_coding/02_run/01_tests/save.test.mjs), [pages](../../../03_coding/02_run/01_tests/pages.mjs), [files](../../../03_coding/02_run/01_tests/files.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs) | Stories 27 and 28: the numbers. Story 29: the state of a file. Story 30: the page of a run |
| BR-RUN-07 | 05, 11, 12 | RUN-05 | [Run page](../01_ux/EXPERIENCE.md#run-page) | [Configuration](../../../02_design/02_run/01_solution/solution.md#configuration) | [start](../../../03_coding/02_run/01_tests/start.test.mjs), [configuration](../../../03_coding/02_run/01_tests/configuration.test.mjs), [switch](../../../03_coding/02_run/01_tests/switch.test.mjs), [save](../../../03_coding/02_run/01_tests/save.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs) | Stories 25, 26, 28 and 30. Models and routing: `08_configuration` |
| BR-RUN-08 | 20, 21 | RUN-07 | [Comparing](../01_ux/EXPERIENCE.md#comparing) | [Comparing](../../../02_design/02_run/01_solution/solution.md#comparing) | [compare](../../../03_coding/02_run/01_tests/compare.test.mjs), [compare-pages](../../../03_coding/02_run/01_tests/compare-pages.mjs), [together](../../../03_coding/02_run/01_tests/together.test.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Story 34. Tokens and cost: `06_usage`. Story 35: the key flow |
| BR-RUN-09 | 13, 14, 16 | RUN-06, RUN-11 | [Publishing](../01_ux/EXPERIENCE.md#publishing) | [Publishing](../../../02_design/02_run/01_solution/solution.md#publishing) | [publish](../../../03_coding/02_run/01_tests/publish.test.mjs), [together](../../../03_coding/02_run/01_tests/together.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs), [compare-pages](../../../03_coding/02_run/01_tests/compare-pages.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Story 31. The page: story 32. Story 35: the key flow. That RAM shows it: `07_dashboard` |
| BR-RUN-10 | 13, 14, 15 | RUN-11 | [Publishing](../01_ux/EXPERIENCE.md#publishing) | [Publishing](../../../02_design/02_run/01_solution/solution.md#publishing) | [publish](../../../03_coding/02_run/01_tests/publish.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Story 31: nothing is published that the person has not seen. The dialog: story 32. Story 35: the key flow |
| BR-RUN-11 | 14, 17 | RUN-11 | [Publishing](../01_ux/EXPERIENCE.md#publishing) | [Publishing](../../../02_design/02_run/01_solution/solution.md#publishing) | [publish](../../../03_coding/02_run/01_tests/publish.test.mjs), [publish-job](../../../03_coding/02_run/01_tests/publish-job.test.mjs), [publish-parts](../../../03_coding/02_run/01_tests/publish-parts.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs) | Story 31. "Try again" on the page: story 32. Story 35: SIA works on while the folder is away. What RAM shows meanwhile: `07_dashboard` |
| BR-RUN-12 | 03, 18, 19 | RUN-10 | [Deleting](../01_ux/EXPERIENCE.md#deleting) | [Deleting](../../../02_design/02_run/01_solution/solution.md#deleting) | [start](../../../03_coding/02_run/01_tests/start.test.mjs), [publish-job](../../../03_coding/02_run/01_tests/publish-job.test.mjs), [delete](../../../03_coding/02_run/01_tests/delete.test.mjs), [delete-files](../../../03_coding/02_run/01_tests/delete-files.test.mjs), [delete-pages](../../../03_coding/02_run/01_tests/delete-pages.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Story 33. Story 31: when nothing can be deleted. Reviews: `10_review`. Usage: `06_usage`. Story 35: the key flow |
| BR-RUN-13 | 09 | RUN-01, RUN-08, RUN-09, RUN-10, RUN-11, ACC-01 | [Who can do what](../01_ux/EXPERIENCE.md#who-can-do-what) | [Misuse](../../../02_design/02_run/01_solution/solution.md#what-could-be-misused) | [start](../../../03_coding/02_run/01_tests/start.test.mjs), [declared](../../../03_coding/02_run/01_tests/declared.test.mjs), [switch](../../../03_coding/02_run/01_tests/switch.test.mjs), [pages](../../../03_coding/02_run/01_tests/pages.mjs), [publish](../../../03_coding/02_run/01_tests/publish.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs), [together](../../../03_coding/02_run/01_tests/together.test.mjs), [delete](../../../03_coding/02_run/01_tests/delete.test.mjs), [delete-pages](../../../03_coding/02_run/01_tests/delete-pages.mjs) | Stories 25 to 27 and 30: starting, activating, deactivating, and the locked features. Stories 31 and 32: publishing. Story 33: deleting |
| BR-RUN-14 | 19 | ACT-01 | [Run page](../01_ux/EXPERIENCE.md#run-page) | [Deleting](../../../02_design/02_run/01_solution/solution.md#deleting) | [start](../../../03_coding/02_run/01_tests/start.test.mjs), [declared](../../../03_coding/02_run/01_tests/declared.test.mjs), [switch](../../../03_coding/02_run/01_tests/switch.test.mjs), [archive](../../../03_coding/02_run/01_tests/archive.test.mjs), [together](../../../03_coding/02_run/01_tests/together.test.mjs), [publish](../../../03_coding/02_run/01_tests/publish.test.mjs), [publish-job](../../../03_coding/02_run/01_tests/publish-job.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs), [delete](../../../03_coding/02_run/01_tests/delete.test.mjs), [key-flow](../../../03_coding/02_run/01_tests/key-flow.mjs) | Stories 25, 26 and 30: starting, activating, deactivating. Story 31: publishing. Story 33: deleting. Story 35: the key flow |

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | RULE-RUN-05, 10, 18 and 19 made more precise after the design check | 29 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | RULE-RUN-15: exception after a restore | 30 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Scope: a stage may offer earlier answers in a new run | 30 Dec 2026 |
