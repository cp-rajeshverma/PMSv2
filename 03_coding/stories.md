---
title: "Stories of the coding lane"
status: final
created: 2026-12-27
updated: 2027-01-02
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
| 6 | Jobs, with the nightly backup kept for 30 days | Publishing, email, model calls (AD-10), recovery within 24 hours | Done, `ee10868` |
| 7 | Folders module and exchange folder | Project folders, and publishing from SIA to RAM (AD-6, AD-11) | Done, `f9e1047` |
| 44 | `npm run check:changed`: only the browser tests that a change needs. A browser test ends when its browser is gone | S10-2, S10-3 | Done, `d671e81`, `c6ea1b6` |

## User access, basic part

Step 1 of the [order of building](../02_design/04_user-access/01_solution/solution.md#order-of-building), for SIA.

| No. | Story | Needed for | State |
|---|---|---|---|
| 8a | The new database rules in what is built already: new scripts for the tables of the activity log and the foundation, the checks of `npm run check`, and `x-feature` in the API frame | ADR-010, S04-1 to S04-4, S05-1 | Done, `518a40a` |
| 8b | Tables, roles and features, and `check` for every route, connected to the start of SIA | ACC-01, and every route that needs a person (AD-7) | Done, `f4f2814` |
| 9 | Command for the first person, `OWN_COMPANY`, the first declared actions with their test (BR-ACT-01) | RULE-ACC-28 | Done, `dda7c67` |
| 10 | Signing in and out: cookie and network address in the API frame, password hash, attempts and wait, limit, removal at night, and the nightly look for rows that point to nothing (S04-2) | RULE-ACC-18 to 20 | Done, `d48f38d` |
| 11 | Using a link, common passwords, own account, new password, signing out elsewhere | RULE-ACC-13, 16, 17, 20 | Done, `b6c0966` |
| 12 | Serving pages: page frame, theme, `keep`, minifying, content security policy | Every page (AD-3, AD-12, S05-7) | Done, `4be92bd` |
| 13 | Sign-in pages: sign in, forgotten password, welcome, new password | ACC-05 | Done, `5833b4f` |
| 14 | "Your account" and "Sign in again", and the key flow in a browser | ACC-05, S09-3 | Done, `f44a435` |

`01_project` can start its server part after story 11 and its pages after story 14.

## Project setup

`01_project`, for SIA. It follows the [order of building](../02_design/01_project/01_solution/solution.md#order-of-building). Folders come before the suggestions for domains and packs, because they do not need the library.

| No. | Story | Needed for | State |
|---|---|---|---|
| 15 | Tables, what `01_project` needs from user access, `findProject` and `projectWithId`, create and read a project. Server | RULE-PRJ-01 to 04, RULE-ACC-04 | Done, `312f7a0` |
| 16 | List and save, revisions, conflict. Server. With `projectsOf` | PRJ-08, PRJ-10, RULE-PRJ-17, 18, AD-9 | Done, `2444983` |
| 17 | Project list as first page of SIA | PRJ-10 | Done, `9464f69` |
| 18 | Project page with the part "Your idea" and a suggested code, unsaved text, and another person in the same browser | PRJ-01, PRJ-02, PRJ-11, PRJ-13, AD-12 | Done, `de6981f` |
| 19 | Folders: default, choose, check, create | PRJ-06, PRJ-07, PRJ-15, PRJ-16 | Done, `bd1ef22` |
| 20 | Library, loading part, of `08_configuration`. Its [design](../02_design/08_configuration/01_solution/solution.md) is approved. Server only | AD-14, stories 21 and 22 | Done, `9e459b8` |
| 21 | Domains, regions, data types, packs and their suggestions | PRJ-03 to PRJ-05, PRJ-17 | Done, `aa7754c` |
| 22 | Send, withdraw, send back, approve, read earlier revisions | PRJ-12 | Done, `f9cf04e` |
| 23 | Archive, restore, and the project list for RAM | PRJ-14 | Done, `869f30a` |
| 24 | Key flow in Edge and Chrome, and every rule with its test | S09-2, S09-3 | Done, `56ee59e` |

## Runs

`02_run`, for SIA. It follows the [order of building](../02_design/02_run/01_solution/solution.md#order-of-building). Every story that changes something also serves BR-RUN-13 and BR-RUN-14. Pages are tested in Edge and Chrome.

| No. | Story | Needed for | State |
|---|---|---|---|
| 25 | Tables, start, list and read a run. In `01_project`: `requireApproved`, `snapshot`, `onCustomerChange`, with `customerChanged` of the activity log. Server | BR-RUN-01, 02, RULE-RUN-01 to 06 | Done, `00c3438` |
| 26 | Activate, deactivate, conflict and repeat, archiving a project, changed configuration, latest activity of a run (`ofRun`). Server | BR-RUN-03 to 05, 07, RULE-RUN-06, 09 to 11 | Done, `0d43bd8` |
| 27 | Project selector and the page Runs, with "New run", "Activate" and "Deactivate". Runs as first page, addresses with the project, link from an archived project | RUN-01 to 03, 08, 09, BR-PRJ-11, RULE-RUN-01, 02, 06, 09 | Done, `91e92af` |
| 28 | Save chunks, status, revisions and locks, with the test stage. Server | BR-RUN-01, 04 to 06, RULE-RUN-07, 08, 12 | Done, `571512a` |
| 29 | Files of documents, only in the output folder, also after the project got another one. With `outputFolder`. Server | BR-PRJ-10, RULE-PRJ-13, AD-5 | Done, `e48cb1d` |
| 30 | Run page, and reading a document | RUN-04, 05, BR-RUN-06, 07, RULE-RUN-07, 11 | Done, `5ab670e` |
| 31 | Publish: freeze, write the file, failure, after a restore. Server | BR-RUN-09, 11, RULE-RUN-13 to 17 | Done, `2b4bad8` |
| 32 | Publish on the run page | RUN-06, 11, BR-RUN-10, RULE-RUN-13 to 15 | Done, `8bed76f` |
| 33 | Delete a run, also from the output folder and the exchange folder. Server and page | RUN-10, BR-RUN-12, RULE-RUN-03, 18, 19 | Done, `f4bd7e7` |
| 34 | Compare two runs. Server and page | RUN-07, BR-RUN-08, RULE-RUN-20, 21 | Done, `1114253` |
| 35 | Key flow in Edge and Chrome, and every requirement and rule with its test. `02_run` joins the complete capabilities in `check/requirements.mjs` | S09-2, S09-3 | Done, `57130b7` |

**Order from story 27 on**, decided by Rajesh Verma on 29 December 2026:

| Session | Stories | Why |
|---|---|---|
| 1 | 27 and 29 side by side | One is pages, the other is server |
| 2 | 30 and 31 side by side | One is pages, the other is server |
| 3 | 32 and 34 side by side | Different pages. 34 needs the page Runs from 27 |
| 4 | 33 alone | Touches files, publishing and both pages |
| 5 | 35 alone | Tests everything together |

## Vision

`05_vision`, for SIA. It follows the [order of building](../02_design/05_vision/01_solution/solution.md#order-of-building). Every story that changes something also serves BR-VIS-12 and BR-VIS-13. Pages are tested in Edge and Chrome, wide and on a phone, in light and dark.

| No. | Story | Needed for | State |
|---|---|---|---|
| 36 | Questions, template and prompts in the library, version 2, with its import into an existing installation. Tables, answers in revisions, conflict and repeat, volumes and five years, suggestions from the project, taking over, the prompt for what is missing, reading its answer, and answers given later. In `01_project`: `describe`. In `02_run`: the place of a run, and deleting. Another customer and the nightly look for the new tables. Server | VIS-01 to VIS-03, BR-VIS-01 to 05, 08, RULE-VIS-01 to 12, 14, 27 | Done, `0e8db04` |
| 37 | Menu with the marked entry, and address of the active run, overview, questions, volumes, what is missing, answered later. Unsaved text, conflict, no active run, a role that only reads, no template | VIS-01 to VIS-03, BR-VIS-01 to 05, RULE-VIS-01 to 12, and the page part of RULE-RUN-07, 08 | Done, `f566e41` |
| 38 | Prompts of the five chunks with the rules of the packs, reading, all checks, saving, "Needs regeneration", context for stage 1. In `02_run`: `locked` in `readChunk`, open questions with their routes, their part of the message when a publish is refused, their part of a publish and in the file of a document, and the page of a chunk. Server | VIS-04, VIS-05, BR-VIS-06 to 11, RULE-VIS-11 to 27, RULE-RUN-12 | Done, `27583a0` |
| 39 | Pages of the chunks, open questions, context for stage 1, link from the page of a run, questions when a document is read. Key flow in Edge and Chrome, and every requirement and rule with its test. `05_vision` joins the complete capabilities in `00_foundation/02_code/check/requirements.mjs` | VIS-04, VIS-05, BR-VIS-06 to 13, S09-2, S09-3 | Done, `7de218c` |

**Order**, decided by Rajesh Verma on 30 December 2026:

| Session | Stories | Side by side | At the end a person can |
|---|---|---|---|
| 2 | 36 and 37 | One is server, the other is pages. The contract and its examples are the border | Describe an idea completely in SIA, with volumes and five years, and find out with any assistant what is missing |
| 3 | 38 and 39 | The same. The key flow comes after both | Turn that into a checked vision of 16 sections, publish it with its open questions, and see what a change does to it |

## Usage, and the first pages of RAM

`06_usage` for SIA and RAM, with the first part of `07_dashboard`. It follows the [order of building](../02_design/06_usage/01_solution/solution.md#order-of-building). Pages are tested in Edge and Chrome, wide and on a phone, in light and dark.

| No. | Story | Needed for | State |
|---|---|---|---|
| 40 | Tables, first models, price list, counting an answer, sums, all projects, usage of a run, the part of a publish, and the command for the token log. In `04_user-access`: `seesCost`, `can.cost`. In `01_project`: `overviewOf`. In `02_run`: `facts`, `statusesOf`. In `05_vision`: counting and the choice of models. Another customer and the nightly look for the new tables. SIA, server | USE-01 to USE-04, USE-08, BR-USE-01 to 10, 12 to 14, RULE-USE-01 to 26 without the pages, the part of RULE-RUN-19 and 21 that waited, BR-PRJ-04, BR-ACC-14 | Done, `a3fffa0` |
| 41 | Usage, all projects, model prices, the choice beside a pasted answer, usage on the page of a run and in the comparison, menu, and the two changes in the pages of `05_vision`. SIA, pages | USE-01 to USE-04, USE-07, BR-USE-01 to 10, RULE-USE-10, 11, 16, 17, 19, 20 | Done, `b054d7f` |
| 42 | Signing in to RAM: activity, settings, command for the first person, routes. Taking over projects and runs, with its notices. Overview. Usage by stage, outcome and session. RAM, server | [BR-DSH-01 to 05](../01_mockup/07_dashboard/02_brd/BRD.md#business-requirements), RULE-DSH-01 to 08, USE-05, USE-06, BR-USE-03, 09, 11, 12, 14, RULE-USE-19 to 21, RULE-RUN-14, 17 | Done, `63c8580` |
| 43 | Pages of RAM: signing in, own account, project selector, overview, usage. Key flow from a pasted answer in SIA to RAM, with both as processes of their own, in Edge and Chrome. Every requirement and rule with its test. `06_usage` joins the complete capabilities in `00_foundation/02_code/check/requirements.mjs` | USE-05 to USE-07, BR-USE-03, 09, 11, 12, BR-DSH-01, 03 to 06, S09-2, S09-3 | Done, `eae4698`, key flow `c490298` |

**Order**, decided by Rajesh Verma on 30 December 2026:

| Session | Stories | Side by side | At the end a person can |
|---|---|---|---|
| 2 | 40 and 41 | One is server, the other is pages. The contracts and their examples are the border. The changed contracts of `04_user-access` and `05_vision` come first | See in SIA what every attempt used and would cost, keep the price list, and load the token log |
| 3 | 42 and 43 | The same. The key flow comes after both | Sign in to RAM, and see the published usage by stage, outcome and session |

`07_dashboard` stays open after story 43, so it does not join the complete capabilities. Its requirements and rules of the first part all get their tests with these stories.

## Models, packs and templates

The rest of `08_configuration`, for SIA. It follows the designs of the [models](../02_design/08_configuration/01_solution/models.md) and of the [packs and templates](../02_design/08_configuration/01_solution/packs-and-templates.md#order-of-building). Every story that changes something also writes its entries. Pages are tested in Edge and Chrome, wide and on a phone, in light and dark.

| No. | Story | Needed for | State |
|---|---|---|---|
| 45 | Models with their use, rules, first content, choosing, trying a prompt. Keys from the environment and the test that looks for one everywhere. Calls as jobs, five at once, with every failure against a server of the test. Limit, excluded models, measured entries, answers for 7 days. Two test cases that the review of the design found: a broken connection before the next model, and a project that is archived while a model writes. In the foundation: `atOnce`, reading keys. In `05_vision`: `promptFor`, `call`. In `06_usage`: `addMeasured`, `spentIn`, `is_call`. In `02_run`: models in the configuration of a run. Server | CFG-07 to CFG-10, GEN-03, GEN-08, BR-CFG-09 to 17, RULE-CFG-18 to 43, 54 | Done, `f038d96`, after the review `34b5d0a` |
| 46 | "SIA asks a model" and the suggested model on the pages of the vision, calls by SIA, all projects, models and routing. First the scripts in parts, because 192,781 of 200,000 bytes are used (S07-5) | The same, for the pages | Done, `766f2f5`, after the review `34b5d0a` |
| 47 | Drafts, putting into use, confirming, certified PDF, larger requests, templates and trying them, import after a change on a page. Server | CFG-01, CFG-03, CFG-04, CFG-06, BR-CFG-18 to 22, RULE-CFG-44 to 50 | Done, `1615290`, after the review `a1fe85e` |
| 48 | Pages of packs and templates | The same, for the pages | Done, `fa692e2`, after the review `a1fe85e` |
| 49 | Packs and templates of one project, server and pages. In `01_project`: own packs in Project setup, first in its mockup | CFG-02, CFG-05, BR-CFG-23, RULE-CFG-51 to 54 | Done, `3cd9e81`, after the review `7d3f0d4` |
| 50 | Key flow from a limit to a saved draft of a model, and from a changed prompt to the next draft. Every requirement and rule with its test. `08_configuration` joins the complete capabilities in `00_foundation/02_code/check/requirements.mjs`. Full check | S09-2, S09-3, S10-2 | Done, `3cd9e81`, after the review `7d3f0d4` |

**Order**, decided by Rajesh Verma on 31 December 2026:

| Session | Stories | Side by side | At the end a person can |
|---|---|---|---|
| 2 | 45 and 46 | One is server, the other is pages. The contract and its examples are the border. The changes in the foundation and in the contracts of `05_vision` come first | Get a checked draft from a model without copying, within a limit that is never exceeded |
| 3 | 47 and 48 | The same | Change a pack or a prompt on a page, try it, and put it into use |
| 4 | 49 and 50 | No. The key flow comes last | Give one project its own rules and prompts. The capability is complete |

A real call needs a key and costs money. Session 2 makes one only after Rajesh Verma has entered the key on the server and agreed.

## Discovery

`09_discovery`, for SIA. It follows the [order of building](../02_design/09_discovery/01_solution/solution.md#order-of-building). Every story that changes something also serves BR-DIS-16 and BR-DIS-17. Pages are tested in Edge and Chrome, wide and on a phone, in light and dark.

| No. | Story | Needed for | State |
|---|---|---|---|
| 52 | Before anything else, `check:changed` judges a contract of a capability without code as a document, with a test. Then what two stages share, from `05_vision` into the foundation, without another behaviour: reading tables and sections, dividing lines, names of AI tools, hashes of inputs. Then tables, expectations in revisions, conflict and repeat, the prompt and the answer of a translation with all checks, confirming, correcting, changes with what differs, new features with their locked feature, taking over. Library version 3: the template `expectations`, and templates without a prompt for what is missing, with answers of their own form and placeholders. The prompt for "SIA asks a model" and for trying a draft. In `02_run`: `countChange`, and who changed it in the message of a refused publish. First in the contract of `08_configuration`: a template without `missing`. Counting in `06_usage`. Another customer, deleting and the nightly look for the new tables. Server | DIS-01 to DIS-05, BR-DIS-01 to 06, 13, 15, RULE-DIS-01 to 21, 38, 40, 43, 46 | Done, `b3254ae` |
| 53 | Expectations, translation, cards with "Is this what you meant?", today and proposed side by side, the decision of the product owner, taking over, menu and address of the active run. Unsaved text, conflict, no active run, a role that only reads, a vision without features. Pages | The same, for the pages | Done, `b3254ae` |
| 54 | First in `02_run` the list of chunks that can change: `chunks` in `saveChunk`, `setChunks`, `document_outline`, and `is_active` in every query of chunks. With a test that removes the file of an earlier revision and lets the nightly job write it again. Then requirement packs with their part of a publish, plan, journeys, all checks, "Needs regeneration" from requirements, plan and vision, answers to questions about a chunk, `requirementPacks`, `journeysOf` and `onRequirementChange` for later stages. In `05_vision`: `onNamesChange`. Library version 4: the template `journeys`. Server | DIS-06, DIS-07, BR-DIS-02, 05, 07 to 10, 13, 14, RULE-DIS-14, 22 to 32, 38 to 43, 45 | Done, `2a36ea5`, after the review `f338578` |
| 55 | Requirement packs, overview of journeys and screens, plan, journey, what saving the plan changes, the affected journeys on the card of a change. Pages | The same, for the pages | Done, `2a36ea5`, after the review `f338578` |
| 56 | First the two walls, each tested without the other, in both browsers: what a mockup may have, and `readMockupPage` with its headers. In the foundation: an answer that is a page, and `frame-src` only in SIA. Then the prompt, checks, preview, "Needs regeneration" of mockups, library version 5 with the template `mockups`, and the time of a publish with 100 mockups, also in RAM. Then the page of a mockup and the walk through. Server and pages | DIS-08, BR-DIS-02, 11 to 14, RULE-DIS-25, 33 to 40, 42, 44, 45 | Done, `c179059` |
| 57 | Key flow from a wish to the walk through, with a product owner as a second person, a refused mockup, and a changed requirement that is followed through. Every requirement and rule with its test. `09_discovery` joins the complete capabilities in `00_foundation/02_code/check/requirements.mjs`. Full check | S09-2, S09-3, S10-2 | Done, `c179059` |

**Order**, as Rajesh Verma planned the sessions on 1 January 2027. Session 1 made the documents:

| Session | Stories | Side by side | At the end a person can |
|---|---|---|---|
| 2 | 52 and 53 | One is server, the other is pages. The contract and its examples are the border. What moves to the foundation comes first | Write down wishes, see what SIA understood, and confirm it |
| 3 | 54 and 55 | The same. The list of chunks comes first | Read the requirement packs, and draft the plan and the journeys |
| 4 | 56 and 57 | No. The two walls come first, the key flow last | Walk through a journey with mockups. The capability is complete |

**Story 51 meanwhile:** when it is merged, sessions 2 to 4 run `check:changed` with `-- --faster` and write down time, number and names of the tests. Session 4 compares both ways, with mistakes put in on purpose, one of them in a page. Until Rajesh Verma accepts story 51, the full check that completes the capability runs without `--faster`.

## Review

`10_review`, for SIA. It follows the [order of building](../02_design/10_review/01_solution/solution.md#order-of-building). Every story that changes something also serves BR-REV-10 and BR-REV-11. Pages are tested in Edge and Chrome, wide and on a phone, in light and dark.

| No. | Story | Needed for | State |
|---|---|---|---|
| 59 | In `02_run`: `documentsIn`, `requireChunk`, who saved a text in `readChunk`, and words for the sentence of `setStatus`. In `04_user-access`: `reviewRoles`, `namesWithRole`. In `05_vision` and `09_discovery`: roles and checks of a chunk, and `waitingOf`. Then tables, sending, deciding for one role and for somebody else, what waits, the list of decisions, the part of a publish, `lastChange`. Another customer, deleting and the nightly look for the new tables. Server | REV-01 to REV-05, BR-REV-01 to 06, 08 to 12, RULE-REV-01 to 24, RULE-RUN-07, RULE-RUN-19, BR-ACC-04 | Done, `1deeb93`, after the review `4b99dab` |
| 60 | First the later parts of the pages of `05_vision` and of the expectations in two each, without another behaviour, because 193,573 and 196,393 of 200,000 bytes are used (S07-5). Then showing a text as a document, the number "2 of 4" in the navigation, Section review, the review of a chunk with its form, and the card on the page of every chunk. In `02_run`: a text that was sent back can be saved as it is. Pages | The same, for the pages, and BR-REV-07 | Done, `c2f4747`, after the review `4b99dab` |
| 61 | Key flow from a draft over a comment to a validated chunk, with a product owner as a second person, and a decision that is entered for an experience designer without an account. Every requirement and rule with its test. `10_review` joins the complete capabilities in `00_foundation/02_code/check/requirements.mjs`. Full check | S09-2, S09-3, S10-2 | Open |

**Order**, as planned on 2 January 2027. Session 1 made the documents:

| Session | Stories | Side by side | At the end a person can |
|---|---|---|---|
| 2 | 59 and 60 | One is server, the other is pages. The contract and its examples are the border. Dividing the pages of the vision comes first | Send a chunk for review, validate it or send it back, and see what waits |
| 3 | 61 | No | Use the complete capability |

## Navigation

In the foundation, for SIA and RAM. Agreed by Rajesh Verma on 1 January 2027, in a session of its own after `10_review`, on a branch of its own, and with the mockup first.

| No. | Story | Needed for | State |
|---|---|---|---|
| 58 | The areas of the left navigation open and close, see below | The long list in the left navigation gets a structure | Open, after 61 |

- The whole heading of an area is the button, with an arrow. Several areas can be open. Work and Stages are open at first, and Configuration is closed. The area of the current page opens by itself.
- This browser remembers what is open, for SIA and RAM apart.
- A closed area shows how much waits in it, as "2 of 4".
- "You" leaves the panel. "Your account" stays in the menu at the top right.
- An area with one entry has no arrow. RAM has only such areas today.

## Faster full check

No feature. Agreed by Rajesh Verma on 1 January 2027, to be done before the next capability, on a branch of its own. Only the tools that run the tests change: the same tests run in Edge and Chrome, and no standard changes.

| No. | Story | Needed for | State |
|---|---|---|---|
| 51 | The pages are built once for each check, fresh at its start and never kept for the next one. Then three browser files at a time instead of two. Each step is measured alone, and stays only when it helps and several full checks in a row are green. One shared browser for all files only if these two are not enough | S10-2, S10-3 | Built, on trial with `--faster`. Not accepted: the proof is open |

**Proof before it is accepted:** the old and the new check run the same tests by number and name, in both browsers. Mistakes that are put in on purpose, one of them in a page, are found by both. The earlier way stays available, and is used before a release until Rajesh Verma trusts the new one.

**Decided by Rajesh Verma on 1 January 2027:** no series of full checks only for this story. The earlier way stays the one without a switch. The proof comes from checks that `09_discovery` needs in any case. Still open:

- the time of a full check in both ways, and of each step alone. `--faster` switches on both steps, so measuring one alone needs a temporary change in `run.mjs`
- the names and the number of the tests, compared in both ways and both browsers
- mistakes put in on purpose, one of them in a page, found by both ways
- several full checks in a row with `--faster` that are green

**First trial, 1 January 2027:** `check:changed -- --faster` failed after 19 minutes, 14.5 of them for 22 browser test files. Four tests in Edge waited too long for a page, three of `01_project` and one of `05_vision`. Two tests without a browser failed too, before the first browser started, and passed when their files were repeated. So the computer was probably slow during the run. Whether three files at a time add to it is not known.

**The same check without `--faster`, the same day:** 17 minutes, and the same 22 browser test files passed. One test without a browser, which kills SIA during a publish, ran into its limit of 150 seconds. Repeated alone, all 1,682 tests without a browser passed, and it needed 23 seconds. Rajesh Verma agreed to push with this result. So `--faster` has shown no gain yet, and stays a trial.

**With session 2 of `09_discovery`, 1 and 2 January 2027:** all 42 browser test files in both ways, one after the other on the same computer, on mains power and awake. The second run has one corrected line more.

| | With `--faster` | Without |
|---|---|---|
| Whole check | 28 min 30 s | 27 min 0 s |
| Browser tests alone | 24 min 37 s | 22 min 52 s |
| Results in Edge and Chrome, with the 42 groups | 942 | 942 |
| Different names of browser tests | 442 | 442, the same ones |
| Failed browser tests | 4 | 14 |

- **With `--faster`** two of the four were one real mistake, in both browsers, and two waited too long for a page in Chrome. One test without a browser, which kills SIA during a publish, ran into its limit of 150 seconds.
- **Without it** all of these passed, after the mistake was corrected. The 14 are 7 tests in both browsers that expect "today", and the run crossed midnight. Their 6 files were repeated alone, and passed.
- **So `--faster` was not faster here,** and waited too long three times more. It stays a trial. Mistakes that are put in on purpose are still open, and come with session 4.

**With session 3 of `09_discovery`, 2 January 2027:** 43 of 44 browser test files in both ways, one after the other on the same computer, on mains power and awake. Between them three tests were corrected, and no code of the application.

| | With `--faster` | Without |
|---|---|---|
| Whole check | 27 min 34 s | 32 min 0 s |
| Browser tests alone | 23 min 37 s | 27 min 45 s |
| Results in Edge and Chrome, with the 43 groups | 961 | 961 |
| Different names of browser tests | 461 | 461, the same ones |
| Failed browser tests | 5 | 1 |
| Tests without a browser | 1,897, all passed | 1,897, all passed |

- **With `--faster`** two of the five were one test in both browsers that did not know the new entry of the menu. Two were faster than the page: one in `01_project`, one in the key flow of `08_configuration`. In the last one, two tabs of `05_vision` in Chrome, a save took longer than 20 seconds.
- **Without it** one test of `08_configuration` in Edge was faster than the page.
- **After the corrections** the files of all failed tests were repeated, and passed. No run of everything was green in one go.
- **So `--faster` was 4 minutes faster here,** for the first time. Three of its failures need a slow moment of the computer, against one without it. It stays a trial.

**With session 4 of `09_discovery`, 2 January 2027:** four mistakes put in on purpose, in a copy outside the repository: walking through a journey skips a step, "Today" shows the proposed text, a project admin may confirm a new feature, and a mockup may have a script. The first two are in pages. Then `check:changed` in both ways, one after the other.

| | With `--faster` | Without |
|---|---|---|
| Whole check | 12 min 46 s | 12 min 57 s |
| Browser tests alone, 22 files | 7 min 55 s | 8 min 44 s |
| Browser results, with their groups | 266, 18 failed | 266, 18 failed |
| The four mistakes | All found | All found, by the same tests |
| Failed beside them | One test without a browser, by its limit of 30 seconds | None |

- **Both ways find the same mistakes,** also those in pages. This part of the proof is there.
- **Still open** are the time of each step alone, and several full checks in a row with `--faster` that are green. So it stays a trial, until Rajesh Verma decides.

**The full check that completes `09_discovery`, 2 January 2027, without `--faster`:** 32 min 30 s. All 50 browser test files passed in Edge and Chrome. Of 1,945 tests without a browser one reached its limit of 30 seconds, so the check ended with 1. It starts five programs, which takes 5 seconds alone and 27 to 30 beside all others. In the repeat another one of this kind did. So the limit for a test without a browser is 90 seconds now. It is only for a test that hangs. After that all 1,945 passed, in 4 min 54 s. The browser tests were not repeated, because nothing that they use was changed.

## After the foundation

The order inside a capability is in its design. The capabilities after these follow the build order in the [feature list](../docs/feature-list.md#capabilities).

| Capability | Stories |
|---|---|
| `04_user-access`, the rest | [Order of building](../02_design/04_user-access/01_solution/solution.md#order-of-building), steps 2 to 6 |
| `03_activity-log`, the rest | [Order of building](../02_design/03_activity-log/01_solution/solution.md#order-of-building), steps 2 to 5 |

## Agreed for the stories to come

By Rajesh Verma, on 27 December 2026, with the plan of the foundation and before story 5. It is in no design document.

| Story | Agreed |
|---|---|
| 5 | Table `request_key`: request key, person, route, hash of the content, status, first answer, created at, saved in the same transaction as the change (S03-5) |
| 5 | The same key with other content is refused with 422. A refused or failed attempt stores nothing |
| 5, 6 | Keys older than 24 hours are removed at each start and with each new key. Story 6 adds the nightly removal |
| 5 | Until `04_user-access` exists, every route that needs a person answers 401. Tests use an invented person |
| 6 | Table `job`: kind, input, status (waiting, running, done, failed), attempts, most attempts, repeatable or not, next attempt at, last error, created, started and ended at |
| 6 | The nightly backup runs at 02:00 on the clock of the server. When it was missed, one runs after the start |
| 6 | The 30-day rule removes only backups of the same application, known by their name, and only after a new one was made |
| 6 | The state of a job, the backup and the removal of keys have no activity entry. A job that changes data writes its own entry, in the transaction that also ends the job |
| 6 | Three attempts, after 1 and 5 minutes. The backup has five, after 1, 5, 25 and 125 minutes |
| 6 | When an update was taken back completely, the backup made for it is removed |
| 6 | Ended jobs are removed after 30 days. Their input holds only ids |
| 6 | When the server ends because of an error or is killed, the attempt of a running job counts. After a normal stop it does not |
| 7 | The folders module says which exchanged file is the newest, and reads and checks it. The look every 10 seconds is a plain timer of the module that owns the data, not a job. That module copies the data and keeps what it copied last |
| 7 | If the newest file cannot be read, no older one is used instead |
| 7 | The schemas of exchanged files come into the build with the first capability that needs them. The caller gives them to `read` and `write` |
| 7 | Reading commits with Git comes with step 4 of `03_activity-log`, in the folders module |

On 28 December 2026, before story 8. What is not in a design yet gets there with its story. The names follow the new [design](../02_design/04_user-access/01_solution/solution.md).

| Story | Agreed |
|---|---|
| 9 | The command works only while SIA is stopped. It takes email and name, and prints the link once in the console, never in the log |
| 9 | The same email again gives a new link, and the earlier one ends. An active platform admin gets a link for a new password. Another email while there is a platform admin needs `--reason`. Inactive accounts and people of customers are refused |
| 9 | `OWN_COMPANY` is needed by SIA. The command saves the name in the database. When the setting later names another company, SIA does not start. Renaming needs its own decision. On the development computer it is `SOFTSMITH` |
| 9, 11 | Of the links, only the table, `checkToken`, `signUp` and `resetPassword` belong here. Only the command makes links |
| 9 | The command saves the own organization, the roles and the features in one transaction, so `saveFeatures` also has to work inside a change. It refuses a second own organization |
| 10 | Before the first person there is no own organization, which `sign_in_attempt` needs. A wrong sign-in then gets the normal answer and is not counted |
| 10 | Only operations that the contract marks get the cookie and the network address, and may set the cookie (`x-browser` in the contract) |
| 10 | Optional setting `WEB_SERVER`: the IP address of the web server in front. Only a connection from there may name another address, in the last place of `X-Forwarded-For`, without its port. Too many requests get 429 |
| 10 | Signing in and using a link have no request key, so nothing is stored for a repeat. A second sign-in ends the earlier session of that browser. A used link does not work any more |
| 10 | The fifth wrong password starts the wait. The count is read again after the hash. At most 20 wait for a hash, others get 503 |
| 10 | Wrong attempts count for one hour. Ended sessions, and attempts older than that, are removed at each start and every night. Used and ended links after 30 days |
| 11 | A wrong current password is 422 with a message at the field. 401 always means that nobody is signed in |
| 11 | Common passwords of 12 or more characters come from a public list, after its licence was checked |
| 12 | `/` gives the sign-in pages without a session, and the application with one. Scripts of the application need a session. Links from emails open `/link`, for example `/link#/welcome/<secret>` |
| 12 | The first pages are only placeholders. Story 13 and 14 replace them |
| 12 | esbuild 0.28.2 with a decision record, LowDB 7.0.1 for `keep`, which holds only settings for now. Styles inside HTML become classes |
| 13 | Until email exists, "I forgot my password" says that SIA cannot send email yet and whom to ask |
| 13, 14 | Browser tests control Edge and Chrome directly, without a package. Firefox (S11-8) is not installed on the development computer |
| 11 | A test through the real start of SIA shows that `check` is connected. Planned for story 10, but the first route that needs a person is the own account |
| 14 | "Your account" is the first page until `01_project` exists. What has no page yet is not shown |

On 28 December 2026, before story 15. What is not in a design yet gets there with its story.

| Story | Agreed |
|---|---|
| 15 | A project admin of the own company may name a new customer by typing its name. The activity entry says that it is new. People of a customer can only create projects for their own company |
| 15 to 19 | They do not need the library. Until the story that checks it, SIA refuses domains, regions, data types, packs and folders |
| 15, 21 | `01_project` cannot import `08_configuration`, which has a later build order (S01-4). The start of SIA hands the library over |
| 15 | Creating a project writes two entries: one about the project, one about the new role of its creator |
| 16 | `listProjects` gives 403 to a person without any role, as `common.yaml` allows for every route. The list has the order in which the projects were created, archived ones last. Each row says whether this person may open the project |
| 16 | When the customer changes, only `org_id` changes in earlier revisions, ticks and approval steps |
| 16 | A repeat of the last save gets the saved project, not 409. "Update" without a difference writes nothing |
| 16, 19, 21 | An approved project cannot lose what it needed for the approval. Now description and customer. The stories that save folders, domains, regions and data types do the same for theirs |
| 16, 02_run | `onCustomerChange` and `customerChanged` come with the first story that writes rows of runs, commits or publishes. Nothing writes them yet |
| 21 | A new revision copies the columns of the earlier one. The story that saves ticks also decides about its ticks |
| 17 | The first page is Project setup for admins. Without any role it says "You are not in a project yet. Ask a project admin or a platform admin." Team members and reviewers get "Your account" until Runs exists, and do not see Project setup in the menu |
| 17 | The filter by status is also in the address, as in the activity log: `#/setup/status=draft`. The page asks for 500 projects, the most at once |
| 17 | "Project setup" is for who may open or create a project. The page asks with `for_setup`, and the server refuses the others. Without it every role in a project still gets the list |
| 17, 18 | The empty list has no button yet. Story 18 adds "New project" there and above the list, and makes the title of a project a link when `can.open` allows it |
| 22 | The number of waiting projects in the navigation. Before that story no project can wait |
| 18 | The texts for wrong fields stand in the contract, next to the field: "Give your idea a title." and "Enter three to six letters." Others stay general |
| 18 | Every request names the person to whom the page belongs. When somebody else is signed in, the server refuses, and the page covers its content and offers to load again. It also asks when the tab becomes visible |
| 18 | Unsaved text comes back after a reload or a closed tab, with a notice and "Discard". Leaving the page asks, and "Leave" deletes it. Signing out names what is unsaved, and deletes it |
| 18 | After a conflict the page shows which fields differ, with "Use the saved version" and "Keep my text" |
| 19 | The first answer with a request key is saved before the folders exist. The page reads the project after creating it, so it never has an outdated version |
| 21 | `getProjectOptions` comes with the lists of the library. Until then the page says "inside the workspace" without its path |
| 02_run | The project selector comes with the first page that depends on it |

Decided while story 19 was built, on 29 December 2026, and reported to Rajesh Verma with it. Details are in the [design](../02_design/01_project/01_solution/solution.md#creating-folders).

| Story | Decided |
|---|---|
| 19 | A path that no project can use is refused at its field when saving. What is saved without a passed check is a folder that SIA could not create or cannot use |
| 19 | After the first approval the folders of earlier revisions stay with their project, because SIA may have written there |
| 19 | An approved project gets other folders only when they are there and have passed the check. This always starts the next revision |
| 19 | For people of a customer, a folder directly in the workspace is closed when it holds only projects of other companies |

On 29 December 2026, with the design of `08_configuration`, loading part.

| Story | Agreed |
|---|---|
| 21 | The gaps in `01_project` that the design names under [what stories 21 and 22 need](../02_design/08_configuration/01_solution/solution.md#what-stories-21-and-22-need): `offered`, the list of packs, "Starter" and "No longer offered". Mockup and UX get the two words first |

Decided while story 21 was built, on 29 December 2026, and reported to Rajesh Verma with it. Details are in the [design](../02_design/01_project/01_solution/solution.md#saving-choices).

| Story | Decided |
|---|---|
| 21 | A new revision gets rows of its own for the ticks that count. Those of the earlier revision never change |
| 21 | The server remembers every removed pack, also when a request forgets it. Only choosing it again takes that back |
| 21 | A pack that only SIA ticked is no unsaved text. Until the next save it says "not saved yet" |
| 21 | "Other" needs its description before sending, also as secondary domain |
| 21 | After a save the page loads the lists again only when the project has a pack that it does not know. So nobody waits for them |
| 21 | "Configuration in force" shows profile, packs with their revision, and compliance owner. Models follow with their capability |

Decided while story 22 was built, on 29 December 2026, and reported to Rajesh Verma with it. Details are in the [design](../02_design/01_project/01_solution/solution.md#steps-of-the-approval).

| Story | Decided |
|---|---|
| 22 | Sending is possible only while the page shows exactly what is saved, also when only SIA has ticked a pack |
| 22 | When the folders do not pass any more at sending, the result is kept, and the next save tries it again |
| 22 | "Withdraw" asks nothing first. A platform admin may withdraw too |
| 22 | Earlier revisions have a list and a page of their own, without suggestions |
| 22 | A platform admin sees the number of waiting projects after opening SIA, coming back to the tab, and each step. Nothing asks in between |

Decided while story 23 was built, on 29 December 2026, and reported to Rajesh Verma with it. Details are in the [design](../02_design/01_project/01_solution/solution.md#archive-and-restore).

| Story | Decided |
|---|---|
| 23 | Typed text that is not saved stays when a project is archived. The mockup said that it is lost, and was changed |
| 23 | "Restore project" asks nothing first, because archiving again takes it back |
| 23 | A project that was never approved starts no list for RAM, because it is not in it |
| 23 | The list for RAM is also written every night at 03:00. So nobody has to repair it after the exchange folder was away. SIA never writes an empty one |
| 23 | The page shows the newest 500 revisions. An older one opens with its address |

Decided while story 24 was built, on 29 December 2026, and reported to Rajesh Verma with it.

| Story | Decided |
|---|---|
| 24 | The key flow runs with SIA as a process of its own, in Edge and Chrome, only with the keyboard: once on a wide screen in light, once on a phone in dark |
| 24 | In it the first person gets the link from the real command. The second one is written into the database while SIA is stopped, because nobody can be invited yet |
| 24 | A change after the approval needs no other approval (RULE-PRJ-17), so the flow approves only once after sending back |
| 24 | `npm run check` finds requirements and rules without a test, for each capability that is built completely. The first is `01_project` |
| 24 | What needs a run, usage, the project selector or a page of RAM is not tested with an invented one. The [BRD](../01_mockup/01_project/02_brd/BRD.md#traceability) names the capability that brings it |

On 29 December 2026, with the design check of `02_run`. Details are in its [design](../02_design/02_run/01_solution/solution.md).

| Story | Agreed |
|---|---|
| 25 to 35 | They come before `05_vision`. Until then only tests write documents, through a small test stage that is never in a build |
| 27 | The address of every page of a project has its code. This also holds for Activity |
| 31, 33 | After a restore a notice asks to publish again, and no run of the project is deleted before |
| 33 | Deleting a run also removes its older files from the exchange folder, never the newest file of the project |
| 35 | What needs vision, usage, models or a page of RAM is not tested with an invented one. The BRD names the capability that brings it |

Decided while story 25 was built, on 29 December 2026, and reported to Rajesh Verma with it. Details are in the [design](../02_design/02_run/01_solution/solution.md#starting).

| Story | Decided |
|---|---|
| 25 | The entry about a started run does not contain its purpose. The mockup of the activity log shows one |
| 25 | A change of the active run that the person has not seen is refused with who changed it and when |
| 25 | Until their stories come, a run has no documents, progress, publish, facts, notices or latest activity, and each of its buttons says "SIA cannot do this yet." |
| 30 | The page needs words for a pack that shows another revision and still says "Same", because only its confirmation is new |

Decided while stories 26 and 28 were built, on 29 December 2026, and reported to Rajesh Verma with them. Details are in the [design](../02_design/02_run/01_solution/solution.md#activating-and-deactivating).

| Story | Decided |
|---|---|
| 26 | Activating the active run, or deactivating an inactive one, is refused with 422. The contract got this answer for deactivating |
| 26 | A page that is outdated because the project was archived reads who deactivated the run |
| 26 | The sentence of an entry says why a run was deactivated: because of another run, or because the project was archived |
| 26 | The notice about a changed configuration also stands on inactive runs |
| 28 | The page names its run when it saves. When another run is active by now, nothing is saved, so a text never gets into the wrong run |
| 28 | A repeat of a save gets the saved state and writes nothing, also nothing of the stage. So a stage saves inside `change` of the run service |
| 28 | A person saves one chunk in each change. SIA can mark others as "Needs regeneration" in it |
| 28 | A validated text is locked in every revision that shows it, also when it was written in an earlier one |
| 28 | A stage gets the marks of the configuration with its prompt, and hands them back with the text |
| 28 | Which status can follow which is in the [design](../02_design/02_run/01_solution/solution.md#status-of-a-chunk). Sending back and "Needs regeneration" need a reason |
| 28 | Who may save is decided by the stage, with its own feature |
| 28 | Until story 29, every document says that its file is waiting. No file, row or job is made |

Decided while stories 27 and 29 were built, on 29 December 2026, and reported to Rajesh Verma with them. Details are in the [design](../02_design/02_run/01_solution/solution.md#pages-and-the-project-selector).

| Story | Decided |
|---|---|
| 27 | The kept project belongs to one person. When it is not approved any more, the first one in the list takes its place |
| 27 | Somebody who has a role but no approved project reads "No project is approved yet" instead of getting "Your account" |
| 27 | On the pages of an archived project the selector says "Choose a project". The link to its runs is there once it was approved |
| 27 | After a conflict "New run" stays open with its purpose and names the run that it would replace now. The other questions close, and the page says who did what and when |
| 27 | While a project is archived, `can` says that first, and not "Ask a project admin" |
| 27 | With the arrow keys the selector goes through the projects, and opens one only with Enter |
| 29 | A file has the title, id, revision and run, and each chunk with its saved text. It has no status, because that changes without a save |
| 29 | A file that was written into an earlier output folder counts as written and is not copied |
| 29 | Inactive runs and archived projects still get the files of what was saved before |
| 29 | "Failed" comes after the third attempt. "Changed by hand" ends when the file is put back or removed |
| 29 | After a restore a newer file counts as changed by hand and is left alone |
| 30 | `getRun` has no notice about an archived project yet. The run page needs it |

Decided while stories 30 and 31 were built, on 29 and 30 December 2026, and reported to Rajesh Verma with them. Details are in the [design](../02_design/02_run/01_solution/solution.md#publishing).

| Story | Decided |
|---|---|
| 30 | One notice says why nothing can be saved: archived or not approved project, no active run, or this run is not active. Then publishing, then the configuration |
| 30 | A written file has no words on its card. The others say what happened and what SIA or the person does next |
| 30 | "Same" with two revisions, and "Changed" with the same date twice, each get a line that explains it |
| 30 | The reason of "Rework" and "Needs regeneration" waits for the page of the chunk |
| 30 | The page does not ask again by itself while a file is waiting |
| 31 | After a restore the same run can be published again although nothing changed (exception from RULE-RUN-15). Otherwise nobody could do what the notice asks |
| 31 | A taken number, or content that does not fit, fails at once. Everything else gets three attempts |
| 31 | The look into the exchange folder takes 3 seconds at most. Without an answer the number of the database counts |
| 31 | "Waiting" holds for all runs of the project, because only one publish is on its way. The notice about a failure stands only on the active run. Changed with story 32: also on an inactive one |
| 31 | The new column `parts_missing` keeps which second step failed. So a repeat writes the same content, and the notice stays after the content was removed |
| 31 | Validating a text does not change when it was saved, because RAM shows that time |
| 31 | A stop of the server never counts as a failed publish |
| 31 | "Publish again" is not shown while the project is archived, because nobody can publish there. It comes back with the restore |
| 33 | `whyNoDeletion` of the run service looks into the folder and says why nothing can be deleted. Inside the change `whyNoDeletionNow` says it again |

Decided while stories 32 and 34 were built, on 30 December 2026, and reported to Rajesh Verma with them. Details are in the [design](../02_design/02_run/01_solution/solution.md#pages-and-the-project-selector).

| Story | Decided |
|---|---|
| 32 | The server gives the one notice about a failed publish, also for an inactive run and an archived project. "Try again" stands beside it only for somebody who can publish now |
| 32 | "Not published yet" stands on the page only when that is sure. An earlier run can have been published and replaced, so it is "not in RAM" |
| 32 | The question also lists each document and counts chunks without a text, because they are published too |
| 32 | The page asks every 2 seconds without keeping the session alive. While a question is open nothing changes behind it, and afterwards only what differs is drawn again |
| 32 | When somebody else publishes while the question is open, the answer is 409 with who and when. After a restore the page says that SIA does not know what RAM shows (new field `published.may_be_later`) |
| 34 | One run twice is refused with 422, also when somebody asks for the texts of a chunk |
| 34 | Title and place of a document or chunk come from the later run. Another title alone is no difference |
| 34 | Chunks without a text in both runs are shown and not counted |
| 34 | Boxes and "Compare" are there from two runs on. Ticks are gone when the page loads again |
| 33 | `askFirst` in `browser/switch.mjs` asks before an action on a run, and handles a conflict and a lost answer. After a deletion the page has to lead to the list |

Decided while story 33 was built, on 30 December 2026, and reported to Rajesh Verma with it. Details are in the [design](../02_design/02_run/01_solution/solution.md#deleting).

| Story | Decided |
|---|---|
| 33 | The answer says when SIA could not look at every file (new field `files_not_checked`), and the page says so. The run is deleted anyway, because its text is in the database |
| 33 | A file that the page named as changed by hand stays for good, also when somebody puts it back before the job runs |
| 33 | Somebody else who deletes the same run gets 409 with who and when. Every other request to a deleted run gets 404 |
| 33 | The job reads the run inside each older file of the exchange folder, because after a restore the database does not know all numbers |
| 33 | A second job looks every night at 04:00 for what is left. An output folder that is not there counts as unknown, not as empty |
| 33 | A run whose file is the newest one in the exchange folder is not deleted either, for example because a later file was lost |
| 33 | What an interrupted write left in the two folders goes too, because it holds the text |
| 33 | While nobody knows what RAM shows, no page says that RAM shows a run |
| 33 | The transaction takes about 100 ms for 2,000 chunks and not 11, because SIA overwrites deleted text. This stays |
| 33 | The question names reviews and usage as the mockup does, although neither exists yet |
| 35 | A deletion in the key flow needs another run in RAM first, or a run that was never published |

Decided while story 35 was built, on 30 December 2026, and reported to Rajesh Verma with it.

| Story | Decided |
|---|---|
| 35 | The documents of the key flow are saved while SIA is stopped, by the test stage and the rules of the run service. SIA then writes their files with its own jobs. So the process of SIA has the same code as a build, and nothing of the tests |
| 35 | After each step the flow compares the newest file as RAM reads it, the files of runs in the exchange folder, the output folder with every text, and the activity of each run. A deleted run gives no answer any more, so its last entry is looked up at the end, in the database |
| 35 | The project of the flow is made by the services. Its pages are the key flow of `01_project` |
| 35 | The check needs no exception: each requirement and rule has a test for the part that is built. The [BRD](../01_mockup/02_run/02_brd/BRD.md#traceability) names the parts that wait and who brings them |
| 35 | Each rule was tried by breaking the code on purpose, in a copy. New tests came for RULE-RUN-02, 04, 05, 16 and 17, whose tests did not prove all of it |
| 35 | Three page tests of `01_project` depended on how fast the computer was: one waited for a message that SIA shows for a moment, two typed and clicked in two steps. They now do it in one step, or write down what the page showed. The pages did not change |

On 30 December 2026, with the design of `05_vision`. Details are in its [design](../02_design/05_vision/01_solution/solution.md).

| Story | Agreed |
|---|---|
| 36 to 39 | Two sessions build them. "Ask me what is missing" is in the first |
| 36 to 39 | Only copy and paste. Calling a model belongs to the models part of `08_configuration`, after `06_usage` |
| 36 | Questions, template and prompts are items of the library. Answers belong to the run, and a new run can take them over |
| 36, 38 | Sponsor, product owner, business analyst, team member, project admin and platform admin write. Everybody else in the project reads |
| 38 | A changed answer marks the chunks that used it. The text stays |
| 38 | AI tool names are always a warning. A setting comes when a project asks for it |
| 38 | The run module holds the open questions of all documents ([ADR-012](../02_design/00_foundation/04_adr/ADR-012-run-module-holds-open-questions.md)) |
| 38 | Stage 1 reads the saved vision each time. Nothing is copied |
| 39 | Nothing is validated before `10_review`. The page says so and lets a person continue |

Decided while stories 36 and 37 were built, on 30 December 2026, and reported to Rajesh Verma with them. Details are in the [design](../02_design/05_vision/01_solution/solution.md#saving-answers).

| Story | Decided |
|---|---|
| 36 | The function `rulesFor` of the library is built and tested. The vision gets it with story 38, because the prompt for what is missing has no rules of packs |
| 36 | `current()` of the library leaves out questions and templates, because it is asked with every page of a project |
| 36 | A removed row can come back with its own id after a conflict. Only an id that the run never used is refused |
| 36 | The hash of the volumes in the example `readPrompt-missing.json` was corrected: it had left out the growth, which the design includes |
| 37 | The overview shows the chunks without links and says that the draft comes with the next version. Open questions and the next stage are not shown before story 39 |
| 37 | "Answered later" is a page of its own after Q20, and is there only when there is something in it |
| 37 | What was pasted for "what is missing" stays in the browser until it is used or discarded, and leaving asks nothing |
| 37 | Typed text whose later answer or question somebody else removed stays on the page as "Text without a place" until the person removes it |
| 37 | A new row can be there twice when the answer to a save is lost, a colleague then changes that row, and the person saves again. The page shows both, and one can be removed |
| 37 | "1.000", "1,5" and "12,34" are mistakes at their field. "1,000", "1 000" and "12,34,567" are figures |
| 37 | The test of the page frame allows a script of 200 KB instead of 100, as S07-5 does. The page of SIA has 146 KB of scripts and styles |

Decided while stories 38 and 39 were built, on 30 December 2026, and reported to Rajesh Verma with them. Details are in the [design](../02_design/05_vision/01_solution/solution.md#checks).

| Story | Decided |
|---|---|
| 38 | `readChunk` also gives `built_with`, and the run module has the new function `chunkStates`, which gives statuses without reading a text |
| 38 | The checks also stop a dividing line inside the text, a heading that does not fit, a needed table without rows or with broken rows, a second table in §10, and another growth in §10.2. Otherwise stage 1 could not read the text |
| 38 | The same question of the same person is raised once until somebody changes it. A code block is only text, and has to have an end |
| 38 | Several changes in one save give one reason, and a chunk that is marked already keeps its first one |
| 38 | The part `open-questions` is in every publish, also when it is empty |
| 39 | The table of open questions and its dialog belong to `02_run`, because every stage shows them. The overview shows those of the vision |
| 39 | "Check the text" is a button of its own. After a blocking problem nothing can be saved until a check has passed |
| 39 | A conflict is only another saved text. A mark that came meanwhile is refused once, and the next click saves |
| 39 | After a conflict the page of a chunk shows both whole texts, and the person chooses one |
| 39 | "Continue anyway" is remembered until SIA is loaded again |
| 39 | What the key flows of the stages share is in `02_run/01_tests/flow-parts.mjs` |

Decided while stories 40 and 41 were built, on 30 December 2026, and reported to Rajesh Verma with them. Details are in the [design](../02_design/06_usage/01_solution/solution.md#counting-an-answer).

| Story | Decided |
|---|---|
| 40 | A model that is not offered is refused before the answer is read. The rule is in `06_usage`, and the vision asks for it |
| 40 | A wrong field deeper than two levels is named with its whole path, `price.rates.input`. Otherwise both inputs of a price would have the same name |
| 40 | A run or a stage without entries is ignored as a filter, as the contract says. The kind never is, because "Measured" can have no entry |
| 40 | The characters of an answer are those of the whole pasted text with even line breaks. Its hash is made from the cleaned text, so the same answer with other line breaks is counted once |
| 40 | The same words count again when the prompt was made from something else, for example when nothing was missing twice, with other answers |
| 40 | A token log that does not end with a line break is refused, because its end can be missing |
| 40 | The nightly look also reports entries whose run was never there |
| 41 | The filters and the page stand in the address, `#/projects/SDC/usage/run=RUN-003&stage=0`, so it can be sent to a colleague. What is wrong there or has no entries is ignored and the address corrected. A filter adds no step to the history of the browser |
| 41 | Without a match the cost says "None" and not "No price", because there is no entry that could have one |
| 41 | After a conflict about a price the values of now stand beside each field that differs, and the next save replaces them |
| 41 | Somebody of the own company without the role sees "This area is for platform admins" at `#/usage`. A person of a customer sees "Usage is not shown to you" |
| 41 | The remembered model belongs to the browser, not to the person |
| 41 | Beside the mockup: name and version of a model are two fields, "Since" also has the time, "By run" also says how much is estimated, and "All projects" marks archived projects |
| 41 | The browser tests of the vision are two files for each browser, because one needed 237 of the 300 seconds that a file has |

Decided while stories 42 and 43 were built, on 31 December 2026, and reported to Rajesh Verma with them. Details are in the designs of [`07_dashboard`](../02_design/07_dashboard/01_solution/solution.md#taking-over) and [`06_usage`](../02_design/06_usage/01_solution/solution.md#in-ram).

| Story | Decided |
|---|---|
| 42 | When saving is not possible at the moment, for example because the disk is full, RAM tries the same file again. Every other error waits for a new file or the next start |
| 42 | A folder that does not answer for 5 seconds counts as not reachable for this look |
| 42 | An archived project that RAM never had is not added. A list that names a project twice is damaged. A customer name of only spaces means the own company |
| 42 | When the exchange folder is empty again, the notices about earlier files go, and the data stays |
| 42 | Money, sums and the rule who sees them are one code for both applications, in `06_usage/02_code/packages`. The routes of user access and the command for the first person too |
| 43 | Sums and sessions are two answers. The page reads the sums again after the sessions, so both are always of one publish |
| 43 | While there is a notice and nothing was published before, the page says "There is nothing to show yet" and not "Nothing published yet", because nobody knows |
| 43 | A session with both kinds is "Partly estimated". The sentence about estimates is there only when something is estimated |
| 43 | How the pages for somebody who is signed in begin is one code for SIA and RAM, in `04_user-access` |
| 43 | In the key flow the person of the customer gets account and role in the database, while RAM is stopped, because nobody can be invited yet |

Decided while stories 45 and 46 were built, on 31 December 2026 and 1 January 2027, and reported to Rajesh Verma with them. Details are in the [design](../02_design/08_configuration/01_solution/models.md).

| Story | Decided |
|---|---|
| 45 | What a prompt is made from does not name the models, because another model changes no prompt. The configuration of a run does |
| 45 | What is set aside after a broken connection counts in the month in which the call ended, so it stops at midnight and not with the nightly job |
| 45 | An estimate after a broken connection is never higher than what was set aside |
| 45 | An answer without any text counts as reported, and the next model is asked |
| 45 | While the package only waits for its next attempt, a stop or the end of the 10 minutes costs nothing |
| 45 | A call that waited when SIA stopped gets a new job at the next start |
| 45 | A wrong field is named `models.0.key_name`, as the frame names it. The example of the contract was corrected |
| 45 | When a result could not be saved for a minute, no second job asks another model for the same call. The call has failed, and everything stays set aside |
| 45 | When long prompts have a lower price, the highest cost is calculated with the normal one |
| 45 | A connection that ends before an answer began counts as free, as the BRD assumes, also when the prompt had arrived |
| 45 | The package of the provider is loaded when somebody asks a model for the first time. Each start would take about 0.4 seconds longer otherwise. A delivery leaves out its source maps and types |
| 45 | Every wrong setting and every wrong key is named at once, and RAM does not get the package of the provider |
| 46 | The pages of the vision are a later part too. Without that 5 KB were left for both parts of `08_configuration` |
| 46 | An answer that a person corrected still belongs to its call, so the call ends when the text is saved. "Discard" asks first when something was changed |
| 46 | An answer of a model never replaces what somebody typed meanwhile. The page says that it is there, and the person reads it with a click |
| 46 | Beside the mockup: a rule and a model that is not saved yet can be removed, "Try a prompt" can name a project, and "Discard" removes the answer of a call |
| 46 | "Calls by SIA" is in the menu for everybody with an approved project. People of a customer see there which models are allowed, and no amount |
| 46 | An entry of the usage says whether SIA asked the model itself (`is_call`), because an estimate after a broken connection is calculated in another way |
| 46 | "Try again" for a part that could not be loaded loads the whole page. Typed text comes back |

Decided while stories 47 and 48 were built, on 1 January 2027, and reported to Rajesh Verma with them. Details are in the [design](../02_design/08_configuration/01_solution/packs-and-templates.md).

| Story | Decided |
|---|---|
| 47 | A template gets the next revision also when only its questions changed, on a page and with an import. People see one number for both, and a prompt says that it was made with other questions |
| 47 | The version of a draft goes on counting after it was used or discarded. The review found that an old page could otherwise use the next draft of a colleague |
| 47 | Both prompts need everything that SIA fills in, and information only between the lines with the mark. This counts for files too |
| 47 | Only a page is checked for headings below the sections, tables and places for figures. A file can come together with other code |
| 47 | An answer to a trial belongs to one version of the draft. Copying works with any run of the own company, a call only with the active one |
| 47 | A pasted answer to a trial is not counted in the usage. A call is |
| 47 | The name of a certified file has to end with `.pdf`, so nobody saves a program under a harmless look |
| 47 | "Used by" names only projects that are not archived, and only those that the person may see |
| 47 | The contract gives a pack the names of domains, data and regions (`choices`), and has no `hint` of a question any more, because no stage uses it |
| 47 | The entries of the activity log name the pack or template in their text. Its items are only projects and documents |
| 48 | The pages of packs and templates are a part of their own, `browser/library/later.mjs`. With those of the models together they would have come close to the 200,000 bytes |
| 48 | Adding a PDF asks first, because it cannot be exchanged. A page waits longer for a large file, one second for each 50,000 characters |
| 48 | The dialog of a rule only asks for its id. Everything else that is missing is listed after saving |
| 48 | A text that was typed in a dialog of a template comes back after a reload, with what a colleague has saved there meanwhile |
| 48 | "Templates" is in the menu for platform admins and project admins, "Compliance packs" for everybody with a role in a project |

Decided while stories 49 and 50 were built, on 1 January 2027, and reported to Rajesh Verma with them. Details are in the [design](../02_design/08_configuration/01_solution/packs-and-templates.md#packs-and-templates-of-one-project).

| Story | Decided |
|---|---|
| 49 | The packs and templates of a project are kept also before it is approved, because packs are chosen then. Nothing of an archived project changes |
| 49 | An own template counts only after its first use. A newer one of the platform is named, and stops nothing |
| 49 | The first use writes the questions too, so a later question of the platform never gets between them and the chunks |
| 49 | Ending an own template discards its draft. The review found that this could be the unseen draft of a colleague, so the page says which draft it saw |
| 49 | An own template is tried only with the answers of its own project, also of a customer's one |
| 49 | When an import brings a rule with an id that an own pack has, the import goes on and the page of the own pack says it. Otherwise one project could stop the updates of all. The id of a whole pack does stop it, because a ticked pack is known only by its id |
| 49 | A text whose prompt was made with the other template gets a warning and can be saved. A name of a template that the project never had is refused |
| 49 | Entries about own packs and templates stand under "Project setup" in the log of the project |
| 49 | "This project" and "All projects" lead from one list to the other, as on "Calls by SIA". The menu leads to those of all projects, as before |
| 50 | In the key flow the prompt is changed by a project admin in an own template. A server of the test stands at the address of the provider |
| 50 | Rules 02 and 06 have a test for what code can see: known names, addresses, quotations, length. The rest stays with the reviewer |

On 1 January 2027, with the design of `09_discovery`. Details are in its [design](../02_design/09_discovery/01_solution/solution.md).

| Story | Agreed |
|---|---|
| 52 to 57 | Expectations and requirements belong to the run. A new run can take them over with their confirmations. Decided by Rajesh Verma, together with the entities and operations |
| 52 | A confirmed requirement never changes. A change is a new one that replaces it |
| 52 | Only a person with the role product owner confirms a new feature, never on behalf. No admin can change that |
| 52 | Stage 1 has no set of questions in the library |
| 54 | The plan is the first chunk of the document, and saving it makes, switches off and brings back the chunks of journeys and mockups |
| 52, 54 | Additions after the independent review, approved by Rajesh Verma: `document_outline` in `02_run`, who confirmed in `expectation_requirement_map`, `is_to_translate`, and `saveChunkAnswers` with a column in `discovery_draft` |
| 56 | A mockup is the inside of a page with the style of SIA. It has no script, no style of its own and no link, and is shown with a policy of its own in a frame |
| 56 | The document of journeys is `<code>-UXJ-001`, that of mockups `<code>-MOCKUP-001`. The mockups of SIA and RAM were changed to this. Examples of earlier contracts keep `SIARAM-UXJ-PROJECT`, which is a valid code too |
| Documents | The branch was pushed without browser tests. `check:changed` wanted all of them, because a contract of a capability without code is unknown to it. Rajesh Verma granted this once as an exception to S10-2 (S01-7), for this push only. No code of SIA or RAM was changed, and everything without a browser passed |

Decided while stories 52 and 53 were built, on 1 January 2027, and reported to Rajesh Verma with them. Details are in the [design](../02_design/09_discovery/01_solution/solution.md).

| Story | Decided |
|---|---|
| 52 | A template that is tried can have the prompt `next`. Approved by Rajesh Verma, because it changes the contract of `08_configuration` |
| 52 | The page behind an entry of the menu for the active run is in `02_run` and not in the foundation, which may not use another module |
| 52 | `check:changed`: the contract of a capability without code runs only the browser tests that read it |
| 52 | In the models part a translation counts as a draft without a chunk, so the rules for drafts choose its model |
| 52 | Who explains an expectation again also closes its open question |
| 52 | An expectation has at most 40 answers, so a prompt stays a prompt |
| 52 | Deciding about a new feature does not disturb somebody who confirms the rest of the card. Another wording does, because nobody explains away a wording that they did not see |
| 52 | Two requirements with the same words are never in force. Found by the review: one answer could bring the same twice |
| 52 | In the prompt every further line of a person begins with ">", so a wish of several lines cannot look like the next one. Found by the review |
| 52, 53 | When the words of an expectation, its name or an answer to it changed since the prompt, the server refuses to take the answer over (RULE-DIS-05). Another vision or another confirmed requirement stays a warning, and the page shows a new one before anything is taken over. Decided by Rajesh Verma on 2 January 2027 |
| 53 | Only the text that was read can be taken over. After a change of the pasted answer the button is off until it is read again. Found by the review |
| 52 | The entries of the log name expectations and requirements in their sentence. Its items are only projects and documents |
| 52 | Which journeys a change affects is empty until story 54 brings them |
| 53 | What stands in the fields when somebody saves is saved too, without "Add" |
| 53 | After a conflict "Keep my text" makes a new expectation where the words cannot change any more (RULE-DIS-03), and the page says so before |
| 53 | "Translate" is offered also when it is not possible now, because its page says what is missing and leads there |
| 53 | Links to the requirement packs and to journeys come with story 55 |
| 53 | "Declined" has a neutral look. The mockup shows a green tick, but nothing went well |

Decided while stories 54 and 55 were built, on 2 January 2027, and reported to Rajesh Verma with them. Details are in the [design](../02_design/09_discovery/01_solution/solution.md).

| Story | Decided |
|---|---|
| 54 | Names of the prompts that are tried: `PLAN` and `UJ-01` with the template `journeys`. Approved by Rajesh Verma with the other changes in the contract of `08_configuration`, before SQL was written |
| 54 | An answer for the plan or a journey is refused when the answers about this part changed since the prompt, or what an earlier journey says about a screen of this one (RULE-DIS-05) |
| 54 | Only a warning, because the approved design says "Needs regeneration": another requirement, another id or name of a user or feature, what the plan says about the journey, the other template, and a saved text that is corrected by hand |
| 54 | Also blocking: a screen in section 4 that is not of this journey, "In addition" for a screen that is described here, a user that the vision does not know, a row apart from its table, an action without a name, a step in which nobody does anything, more than one user in "Who". Most found by the review |
| 54 | `setChunks` writes no entry in the log of its own. The save that calls it writes one |
| 54 | An answer about a mockup gets "not found" until story 56. The marks of mockups (RULE-DIS-42, 44) are built already |
| 54 | The list of what a save changes never names the part that is saved itself. Found by the tests in a browser |
| 55 | The page of a chunk moved from `05_vision` to `02_run`, not to the foundation, because it knows runs |
| 55 | The page checks the text once more right before each save, so nobody changes other chunks without having read it |
| 55 | What was answered already about a chunk is a card of its own, where it can be changed and removed |
| 55 | A requirement pack shows 50 requirements at a time |
| 55 | In "Models and routing" the prompts of a stage are one entry |

Decided while stories 56 and 57 were built, on 2 January 2027, and reported to Rajesh Verma with them. Details are in the [design](../02_design/09_discovery/01_solution/solution.md).

| Story | Decided |
|---|---|
| 56 | Names of the prompts: `mockups/SCR-01`, tried `mockups/SCR-01-trial`, and `SCREEN` in "Models and routing". Approved by Rajesh Verma before a contract was changed, with `x-page` for `readMockupPage` and the changes in the contracts of `08_configuration`. No SQL was needed |
| 56 | An answer about other answers is refused. Another UX summary since the prompt is only a warning, because "Needs regeneration" marks the mockup for it. So the first mockup of a screen can be saved as a draft although its UX summary changed meanwhile: the check says it before, and its page afterwards |
| 56 | One style has all eight looks, and so one hash. The design had eight |
| 56 | The prompt asks for a code block with four backticks, because a mockup has one inside |
| 56 | What plan, journeys and mockups do in the same way moved from `journeys.mjs` into `drafting.mjs`. Its tests stayed and prove it |
| 56 | The same checked text keeps its key for the preview, so two tabs do not disturb each other |
| 56 | "Show the code" is open when something in it has to be corrected. After a change the page says that its frame shows another text |
| 56 | The overview has "Walk through" beside each journey with steps, and its open questions are those of both documents |
| 56 | The value of a tick box does not count as a field that somebody sees, and a label counts only for the field that a browser connects with it. Found by the review |
| 56 | Trying a template shows only the checks of a mockup and not the mockup, as the contract has it |
| 57 | Ravi, the product owner, gets the account in the database of the test, because nobody can be invited yet |

On 2 January 2027, with the design of `10_review`. Details are in its [design](../02_design/10_review/01_solution/solution.md).

| Story | Agreed |
|---|---|
| 59 | Whoever has a reviewer role in the project may enter the decision of another role, and names who decided. An admin without one may not. Decided by Rajesh Verma, and later the two entities, the six operations and the changes in other modules |
| 59 | The stage names the roles that decide: product owner for vision, plan and journeys, product owner and experience designer for mockups |
| 59 | Only a chunk in review can be validated. A new text needs all decisions again |
| 59 | The checks of the stage are repeated with each sending and each validation |
| 60 | A text is shown as a document, with a small function of our own and no package |
| 59 | The run module also gives the code of the active run, and the ids of all runs of a project: the two tables of the reviews have no column for the project |
| 59 | In a run that is not active, and in an archived project, nothing waits for anybody in person. Everything stands under "Waiting for others" |
| 59 | Sending back needs at least one letter or number. The own name counts as the own one also with a sign in it that nobody can see |
| 60 | Not the vision but the expectations had the largest page, so both were divided. The requirement packs are a part of their own too |
| 60 | `tables.mjs` and `text.mjs` of the foundation may be used in the browser too, so the check for AD-3 knows them. Otherwise a person could see another table than the checks read |
| 60 | A text that the page does not show cannot be sent for review: somebody saved another one while something was typed here |
| 60 | A decision whose answer was lost, and that does not count any more when it is sent again, says so |
| 60 | Enter in "Who decided?" does nothing. Otherwise it would validate |

## Open points

| Point | Decide with |
|---|---|
| How a team without its own API key gets answers from a model inside SIA. Each provider decides which subscriptions may be used by another application. Until then copy and paste works with all of them | The models part of `08_configuration` |
| A start changes the features of a role without raising its `version`. A page that is open during an update could then take away a new feature without a conflict | `saveRoleFeatures` |
| A project gets another customer in SIA while people of the earlier one still have a role in RAM. RAM then refuses the import (RULE-ACC-04), each time again | `04_user-access`, step 6 |
| A page that is open while the name of a customer is corrected sends the earlier name with its next save. SIA would then make a new customer with it | `updateOrganization` |
| Somebody with `project.update` but without `project.read` gets the whole project as the answer to a save. Today both belong to the same roles | The page for the features of a role |
| Which parts of the menu a role gives is decided when SIA is opened. Approved projects are asked for again meanwhile. When somebody gets or loses a role, the server counts it at once, but Project setup comes or goes in the menu only after a reload | The first page on which roles are changed |
| On the development computer the start of any program is slow: 0.2 seconds for the smallest one, more than a second while browsers run, and up to 48 seconds for a page of a browser. Two security programs are installed, and they are the likely reason, which was not proven. An exception for the folder of the project is not possible, as Rajesh Verma said on 1 January 2027. So story 51 makes the check faster in another way | Nothing to decide |
| Tests in Firefox (S11-8). It is not installed on the development computer, and the helper of the tests controls only Edge and Chrome. Decided by Rajesh Verma on 28 December 2026: later | Before go-live |
| The dialog "Sign in again" says "Your session has ended. This page stays as it is." and shows the email. The mockup says "after a time without use", which is not always the reason. The mockup gets the new text | With the other texts of user access, before step 2 |
| Who confirms the starter packs, and how a project learns that a new pack may concern it | Before the first project with sensitive data of a real customer; the page for packs (CFG-03) |
| Somebody who may open a project but not prepare one (`project.read` without `project.prepare`) cannot open its page, because the lists need the second feature. Today both belong to the same roles | The page for the features of a role |
| Two windows next to each other: when somebody else signs in in one, the other stays visible until its next request | Accepted, look at it again before go-live |
| "What each role may do" has no page yet, so "Your account" has no link to it | Step 2 of user access |
| The key flow of user access in the UX (a project admin brings a designer into the project) needs inviting. Until then the whole path of a person is tested: link, account, new password, out and in | Step 2 of user access |
| SIA has no link to RAM in the top bar, and RAM none to SIA: neither knows the address of the other. No setting has it yet | The rest of `07_dashboard` |
| After a restore, jobs that were open in the backup run again. An email could be sent twice. For publishing it is solved: the same file counts as written, and another one gets a new number | Email |
| The exchange folder on a network share: hard links, and what happens when the share is gone for a while. Seen already: when it does not answer, SIA starts after 8 seconds, and its process ends about 10 seconds after "stopped". When four questions to dead computers are open, all work with files waits for some seconds, also local work. Try too: a mapped drive as workspace. On this computer it was tried only through its own share | Before go-live, if SIA and RAM get different computers |
| The server does nothing else while it checks a finished backup: about half a second for 300 MB on a local disk. Measure it with the real folder on the other disk or computer | Before go-live |
| How the server is stopped on Windows without cutting off work | Before go-live |
| In RAM a project gets another customer while people of the earlier one have a role in it: they still open its overview. Nobody can have such a role before invitations | `04_user-access`, steps 2 and 6 |
| One entry in the exchange folder that cannot be looked at, for example a broken link with the name of a run, stops all newer records in RAM. Every page says that RAM cannot look | When it happens |
| When one list gives very many projects another customer at once, RAM answers nobody meanwhile: 7 seconds for 50 projects with 6,000 entries each, 0.14 seconds for one | When a customer has more than 7 projects of this size |
| The page for signing in to RAM says "A project admin invites you by email", as in SIA. Until invitations exist this is not possible | Step 2 of user access |
| Beside a pasted answer the page says "It is used to estimate what the work costs", as the mockup does. People of a customer read it too. It has no figure | Before the first person of a customer works in SIA |
| The usage of an archived project can be opened only with its address. "All projects" has no links | When somebody misses it |
| The computer sometimes becomes five times slower for a minute, without a visible program that causes it. On 31 December 2026 two page tests of `05_vision` that open a second tab failed because of it, in two runs: a request took longer than the 15 seconds after which a page gives up. Repeated 12 times each they passed, with this code and with that before it. The tests now give a request more time, the application does not | When it happens again |
| Twice a browser of the tests stopped answering, in several files at the same moment, and the same files passed in the next run. The cause was not found. A third time, on 31 December 2026, the computer was in standby, the browsers were gone, and the check waited for 13 hours. Since story 44 every open question to a browser fails when its connection closes, so a check ends. The computer still has to stay awake during it: a result from a time in standby says nothing. On 1 January 2027 it happened in a full check, awake and on mains power: two files of `05_vision`, one in each browser, stood still at the same moment, and passed when they were repeated | When it happens again |
| `check:changed` of stories 59 and 60, 2 January 2027: 37 minutes, all 52 browser files, awake and on mains power. All tests without a browser passed, and 3 of 1,058 results of the browsers failed, each in one browser. Two tests were faster than the page, and wait for it now. One page of `05_vision` in Chrome was complete just after its 20 seconds. The five files were repeated, and all passed. No run of everything was green in one go | The full check of story 61 |
| Nobody can get a reviewer role on a page yet, so a real team cannot use reviews | Step 2 of user access |
| A real call to the provider. It was agreed on 1 January 2027, but no key was set, so nothing was sent. Everything was tested against a server of the tests. How to make it is in the [README](README.md#keys-of-model-providers) | When Rajesh Verma has entered a key |
| A save in the second of two tabs took longer than 20 seconds once, in Chrome, on 2 January 2027, with three browser files at a time. It passed in the two later runs | When it happens again |
| A repeated save of a chunk of the vision is checked before SIA sees that it is a repeat. When something else changed meanwhile, the answer says that nothing was saved, although it was. Plan and journeys look for the repeat first | With the next change of saving in `05_vision` |
| Two people who open the pages of two different screens before any mockup is saved: the second save is refused once, because the first one made the document. The text stays, and a second "Save" works. The rule belongs to `02_run` and holds for every document | When somebody is disturbed by it |
| The frame of a mockup was not tried in Firefox | With the tests in Firefox (S11-8) |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 27 Dec 2026 |
