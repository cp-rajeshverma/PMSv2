---
title: "Review solution"
template: solution-design
capability: 10_review
status: final
created: 2027-01-02
updated: 2027-01-02
sources:
  - ../../../01_mockup/10_review/02_brd/BRD.md
  - ../../../01_mockup/10_review/01_ux/EXPERIENCE.md
  - ../../02_run/01_solution/solution.md
  - ../../04_user-access/01_solution/solution.md
  - ../../05_vision/01_solution/solution.md
  - ../../09_discovery/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Review solution

How SIA builds what the [review BRD](../../../01_mockup/10_review/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open. It was compared with the code as of 2 January 2027.

| Part | File |
|---|---|
| Entities | [tables.sql](tables.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API | [api.yaml](../02_contracts/api.yaml), with an example of every answer in `examples/` |
| Reviews for RAM | [reviews.schema.json](../02_contracts/reviews.schema.json), [example](../02_contracts/examples/reviews.json) |

## Parts

```mermaid
flowchart LR
  P[Section review, review of a chunk] --> A[Routes] --> S[Review service]
  C[Card on the page of a chunk] --> A
  S --> D[(review_request, review)]
  S -- "documentsIn, requireChunk, setStatus, countChange" --> R[Run service]
  S -- "reviewRoles, namesWithRole" --> U[Access service]
  S -- "roles and checks of a chunk" --> G[Stages: vision, discovery, later ones]
  S -- "requirements to confirm" --> G
  S --> Y[Activity service]
  R -- "publish, remove, lastChange" --> S
```

- **The run module keeps the status and the lock.** It has both since story 28. The review module decides when a status changes, and keeps who decided what. Nobody else sets "In review", "Validated" or "Rework".
- **The review module knows no stage.** The start of SIA hands it one object for each type of document, as it does with the prompts for `08_configuration`:

| Part of it | Gives |
|---|---|
| `type` | The type of the document, for example `vision` or `mockups` |
| `rolesOf(chunk)` | The codes of the roles that have to decide (RULE-REV-04) |
| `checksOf({ code, run, chunk })` | The checks of the saved text now: `[{ result, text }]`, as its own page shows them |

- **`waitingOf(person, code, run)`** of `09_discovery` gives how many requirements wait, how many this person may confirm, and the first 20 with id and text.

A later stage only adds its own object. `11_requirement` puts the coverage of confirmed requirements into `checksOf`, and REV-03 holds for it without another line here.

## Data

```mermaid
erDiagram
  run ||--o{ review_request : "has chunks sent for"
  review_request ||--o{ review : receives
```

The lines show meaning. They are not foreign keys.

| Entity | One row is | Its own columns |
|---|---|---|
| `review_request` | A chunk that somebody sent for review | `run_id`, `document_code`, `chunk_code`, `revision` in which the text was saved, as in the file for RAM, `roles`: the codes of the roles that have to decide, as a JSON list. `created_by` sent it |
| `review` | A decision for one role | `request_id`, `role`, `decision`: `validated` or `sent_back`, `decided_by`: the name of somebody else who decided, or empty, `comment`, `is_own_text`: 1 when who entered it also wrote the text. `created_by` entered it |

- **Both have the common columns** of S04-4, and no `version`: nobody ever changes a row.
- **The roles are kept with the request.** When an update names other roles, a chunk that is in review keeps its own.
- **`is_own_text` is stored,** because the text can be saved again in the same revision by somebody else.
- **One index that identifies a row:** a role decides only once in the same way about one request.
- **Another customer, deleting, nightly look:** as in `09_discovery`. `onCustomerChange` changes `org_id` in both tables, `remove` deletes everything of a run, and `lostRows` looks for runs, requests and people that are not there.

**Personal data (S04-9):** who sent and decided (internal number), the name of somebody who decided without an account, and comments. Comments are confidential like document text and never get into the server log.

### Which decisions count

Nothing marks a decision as outdated. It follows from two facts:

- The **newest request** of a chunk is the one that counts.
- It counts only while the chunk is **In review** or **Validated**.

So a save, "Needs regeneration" and a chunk that leaves the plan need no call to this module: the run module changes the status, and the request no longer counts. After the next sending there is a newer one.

## Operations

| Operation | Address | Feature | Does |
|---|---|---|---|
| `readWaiting` | `GET /projects/{code}/waiting-reviews` | `run.read` | The number for the navigation: `{ run, mine, all }` of the active run |
| `readSectionReview` | `GET /projects/{code}/runs/{run}/review` | `run.read` | What waits, requirements to confirm, what is not ready, progress |
| `listReviews` | `GET /projects/{code}/runs/{run}/reviews` | `run.read` | Decisions, the newest first, with `limit` and `before` |
| `readChunkReview` | `GET …/documents/{document}/chunks/{chunk}/review` | `run.read` | The saved text, who wrote and sent it, checks, each role with its decision, earlier decisions, and `can` |
| `sendForReview` | `POST …/documents/{document}/chunks/{chunk}/send-for-review` | `chunk.send_for_review` | Draft becomes In review |
| `reviewChunk` | `POST …/documents/{document}/chunks/{chunk}/review` | `chunk.review` | One decision for one role |

- **`sendForReview` gets** `version`. **`reviewChunk` gets** `version`, `role`, `seen` (the decision of this role that the page showed, or null), `decision`, `comment` and `decided_by`. Both answer as `readChunkReview`.
- **No request key:** both are recognized as a repeat by person, version and content, as confirming a requirement is.
- **The checks are not in `readSectionReview`,** because they read every text. A chunk that cannot be validated now is named on its own page.

## Features

| Feature | Who has it at first | Locked |
|---|---|---|
| `chunk.send_for_review` | Sponsor, product owner, business analyst, experience designer, team member, project admin, platform admin | |
| `chunk.review` | The ten reviewer roles | RULE-ACC-07 |

- Reading needs `run.read`, which every role in a project has.
- `chunk.review` opens the door. Which role somebody decides in is checked inside the change (RULE-REV-06, 07).

## How each rule is kept

All rules are in the service (ADR-010). Each rule that forbids something has a test that sends the forbidden request.

| Rule | How | Where |
|---|---|---|
| 01 What can be sent | `setStatus` of the run service: only from Draft, only in the active run | `sendForReview` |
| 02, 13 Checks | [Checks](#checks) | `sendForReview`, `reviewChunk` |
| 03 Who sends | Feature, again inside the change | Route, `sendForReview` |
| 04 Deciding roles | `rolesOf` of the stage, kept with the request. A stage without a role stops the start of SIA | Start, `sendForReview` |
| 05 All, or one | Counted inside the change that adds the decision | `reviewChunk` |
| 06, 07, 08 In which role | `reviewRoles` inside the change. Not the own one: `decided_by` is needed | `reviewChunk` |
| 09 Own text | The run module says who saved the text | `reviewChunk`, `is_own_text` |
| 10 When | Status of the chunk | `reviewChunk` |
| 11 What the person saw | `version` of the chunk, and `seen`, the decision of the role | `requireChunk`, `reviewChunk` |
| 12 Comment | Length in the contract, needed for `sent_back` | Contract, `reviewChunk` |
| 14 Once for each role | The decisions of the newest request | `reviewChunk` |
| 15 One after the other | The address names one chunk | Contract |
| 16 Locked | `setStatus` with "Validated" | Run service |
| 17, 21 Another text, another input | [Which decisions count](#which-decisions-count) | – |
| 18 The same text again | The page offers it, the run service saves it already | `02_run`, page of a chunk |
| 19 Nothing is taken out | No function changes or deletes a row. `remove` goes with the run | – |
| 20 Role taken away | The role is looked up only when somebody decides | `reviewChunk` |
| 22, 23 What waits, documents | [What waits](#what-waits) | `readSectionReview`, `readWaiting` |
| 24 In RAM | [In a publish](#in-a-publish) | `publish` |

## Details worth fixing now

### Sending

In one change, in this order: the feature, `setStatus` with "In review", the checks, the row of `review_request`.

`setStatus` comes first, because it finds a repeat and a conflict. When a check fails afterwards, the whole change is taken back. So a repeat is answered also when a check fails by now.

### Deciding

In one change, in this order:

1. The feature, and the run is there and active.
2. **A repeat:** the same person entered exactly this decision about the newest request already. The saved state is the answer.
3. **The chunk** has the version that the page saw. Otherwise 409 with who changed it and when.
4. **The status:** In review, or Validated for sending back. Otherwise 422.
5. **The role** is one of the request, and its newest decision is the one in `seen`. Otherwise 409 says who decided and when. After "validated" of this role only "sent back" is possible, also while other roles still decide.
6. **In which role:** the person has it, or names somebody in `decided_by`. Somebody who has the role may name another person too. Who does not have it and types the own name is refused with 400, without regard to spaces and capital letters.
7. **The comment,** and for a validation the [checks](#checks).
8. The row of `review`. Then, when it was the last role or a sending back, `setStatus`. Otherwise an entry and `countChange`.

- **Two roles at the same moment** do not disturb each other: a decision that is not the last one leaves the version of the chunk as it is.
- **The status reason** of the run module gets the comment only when a chunk is sent back. So it stands on the page of the chunk, in the file for RAM and in the activity log, as since story 28.

### Checks

`checksOf` of a stage uses the function that the page and the save use already, with the saved text and what it was made from. So the three can never say something different.

| Result | Sending | Validating | Sending back |
|---|---|---|---|
| Blocking | Refused, `RULE-REV-02` with the first problem | Refused, `RULE-REV-13` | Possible |
| The stage refuses to check, for example because the plan is outdated for a journey | The same, with its words | The same | Possible |
| The library is not loaded | Refused: "The checks cannot be made." | The same | Possible |
| Warning, passed | Shown | Shown | Shown |

**Can a check fail for a chunk in review at all?** Most changes of an input mark the chunk, and then it is not in review any more. A new requirement marks the plan too (RULE-DIS-41). What stays is another template after an import or a change on its page. Later stages bring more, above all the coverage of the BRD.

### What waits

- **`all`** is the sum of the roles without a decision, over all chunks in review whose stage is known, and of the requirements to confirm. **`mine`** counts those of my own roles, and the requirements that I may confirm now. A new feature counts only for a product owner.
- **Entering for somebody else** never counts as mine.
- **In a run that is not active, and in an archived project,** nothing counts as mine: everything waits for others, because nobody can decide there.
- **Not ready** are chunks with the status Draft, Rework or Needs regeneration, with their reason and the address of their page.
- **The page of a chunk does not ask** while the chunk has no text. It knows that from its own answer, and the run may not have the document yet.
- **The status of a document** is calculated from its chunks (RULE-REV-23) and is in `readSectionReview` only.
- **The page asks** for the number when SIA is opened, when somebody comes back to the tab or chooses another project, and after each save, decision or change of the active run, also when it was refused. Nothing asks in between. It asks by itself, so it does not keep the session alive.

### Showing a text as a document

A reviewer without technical knowledge cannot read a table written with `|`. So a small function in the foundation makes elements from a saved text, in the browser:

| Shown | As |
|---|---|
| Headings, paragraphs, lists with up to three levels, tables, code blocks, bold, code inside a sentence | What they are |
| Links, pictures, HTML and everything else | The characters as they were saved |

- It uses `html` of the foundation, which escapes everything (S05-6). No package, and no HTML from the text.
- It reads headings, tables and code blocks with the code that the checks use (`tables.mjs`). So what a person sees as a table is what the next stage reads as one.
- **Nothing gets lost:** a test compares the words before and after for every example text of the stages.
- "Show the text as it was saved" stands below it.
- **For a mockup** the page also asks `readMockup` of `09_discovery`, which has the name of the screen and where its actions lead. It is shown with the frame of `09_discovery`, with both of its [walls](../../09_discovery/01_solution/solution.md#showing-a-mockup-safely).

### Activity

| Action | Sentence | In RAM |
|---|---|---|
| `chunk_send_for_review`, of the run service | "sent Vision chunk C for review" | Status change |
| `chunk_validate`, of the run service: the last role | "validated Mockups chunk SCR-01 as experience designer" | Review: "Mockups chunk SCR-01 was validated by the experience designer" |
| `review_validate`, new: every other role | The same sentence | Review: "Mockups chunk SCR-01 was validated by the product owner" |
| `chunk_send_back`, of the run service | "sent Vision chunk C back as product owner", with the comment as reason | Review: "Vision chunk C was sent back by the product owner" |

- **For another role** the sentence ends with "for the experience designer, Nina Park". The entry has the person who entered it, with the own role that allowed it (RULE-ACT-04). The sentence for RAM then ends with "for the experience designer" and has no name. Otherwise it would look like a decision in the own role.
- **One action, one entry** (RULE-ACT-01): the last role has the entry of the run service and no second one.
- A name has at most 60 characters here, and a title of a template at most 80, so the longest sentence stays below the 300 of the log.

### In a publish

The module registers the part `reviews`, with a schema of its own:

| Field | Has |
|---|---|
| `reviews` | Each decision: document, chunk, revision, role, decision, `decided_by`, `entered_by` (empty when it is the same person), time |
| `waiting` | Each role without a decision: document, chunk, role, since when |

Comments are not in it. The one for sending back is the reason of the chunk in the file already. RAM ignores the part until `07_dashboard` and `14_traceability` show it. `lastChange` says "a review", so a refused publish names the right person.

## What changes elsewhere

**No existing contract changes.** No operation, answer or exchanged file of another capability gets another form. What changes is inside the modules:

| Where | Change | Story |
|---|---|---|
| `02_run`, service | New `documentsIn(code, run)`: documents with code, type, title, stage and revision, and their chunks with title, status, reason, version and address, without texts | 59 |
| `02_run`, service | New `requireChunk(transaction, person, code, { run, document, chunk, version })`: the chunk as `readChunk` gives it, with type, title and stage of its document, and the run with id, number and project, as the entry and `countChange` need them. Or the refusal that `setStatus` gives. For a decision that is not the last one | 59 |
| `02_run`, service | New `activeRun(code)` for the navigation, and `idsOfRuns(project)`: these two tables have no column for the project, so another customer needs it. Found while building | 59 |
| `02_run`, service | `readChunk` also gives `saved_at`, `saved_by` as an id, and `text_revision`. One test compares the whole answer and changes with it | 59 |
| `02_run`, service | `setStatus` takes words for the end of both sentences, the one in SIA and the one for RAM: "as product owner", "by the product owner". Without them everything stays as it is | 59 |
| `02_run`, pages | The page of a chunk gets the card "Review", handed over by the start as the ways to an answer are. A text that was sent back can be saved as it is. Today this works only for "Needs regeneration" | 60 |
| `02_run` and `09_discovery`, pages | After a save, and after a requirement was confirmed, declined or explained again, the number in the navigation is asked for again. The start hands the function over, because neither may use this module (S01-4) | 60 |
| `02_run`, design | The table of its functions gets the new ones, with the story that builds them | 59 |
| `04_user-access`, service | `reviewRoles(user, project)`, which its design has and no code, `namesWithRole(role, project)`, and `reviewerRoles`: the ten with their names, because a role has a name also when nobody has it | 59 |
| `04_user-access`, BRD | BR-ACC-04 gets the exception that Rajesh Verma decided on 2 January 2027 | Done with this document |
| `05_vision`, `09_discovery`, service | The object for reviews with roles and checks. `09_discovery` also `waitingOf` | 59 |
| `05_vision`, pages | Its later part is divided into two: questions, and chunks. See below | 60, first |
| `09_discovery`, pages | Translating becomes a part of its own, for the same reason, and later the requirement packs too | 60 |
| `09_discovery`, pages | The frame of a mockup is offered to this module | 60 |
| `03_activity-log` | The list of recorded actions. "Approve a document" leaves it, because nobody does it (RULE-REV-23) | Done with this document |
| Foundation, `packages/browser/` | Showing a text as a document | 60 |
| Foundation, check of browser code | `tables.mjs` and `text.mjs` may be used in the browser too. They use nothing but each other, and the check looks for that (AD-3) | 60 |
| Foundation, navigation | The number behind an entry can be "2 of 4". Today only a whole number above 0 is shown | 60 |
| Foundation, `contract-files.mjs` | The contract and the schema for RAM, so that `npm run contracts` copies them | 59 |
| Foundation, `modules.mjs`, `start.mjs`, `application.mjs` | The new service, its routes, its nightly look, its pages and its entry in the navigation | 59, 60 |
| `06_usage`, `07_dashboard`, `08_configuration`, `01_project` | Nothing | – |

### What the comparison with the code found

- **The pages are almost full.** The largest page of SIA has 196,393 of 200,000 bytes (S07-5), measured on 2 January 2027 with the build. It is the one of the expectations. The one of the vision is next, with 193,573. The card and the entry of the navigation would not fit. So story 60 begins with dividing both later parts, without another behaviour. After that the largest page had 186,992 bytes, and with the pages of the reviews 188,944.
- **`setStatus` allows "Validated" from Draft.** The tests of `02_run` use it. This module validates only what is in review (RULE-REV-10), so nothing has to change there.
- **The lock, the reason of "Rework" and the notice about the chunk before** exist and work: `locked`, `reason` and `before` are in the answers of both stages. They have been tested with a validation that only the tests could set.
- **`setStatus` counts as the one action of a person in a change.** Each decision calls it once at most, so this fits.
- **A chunk that left the plan** is switched off. The run module does not list it, so its review waits for nobody. When it comes back, it needs regeneration.
- **The names of the two features** fit the form that `declareFeatures` wants.
- **Nobody can get a reviewer role on a page yet.** That is step 2 of `04_user-access`. Until then the tests write roles into the database, as the key flow of `09_discovery` does. See [open question 3](../../../01_mockup/10_review/02_brd/BRD.md#open-questions).

## What could be misused

| Misuse | Prevented by |
|---|---|
| An admin validates without a reviewer role | Locked feature, checked again inside the change |
| Somebody enters a decision that nobody made | It cannot be prevented, but it is never hidden: who entered it stands beside the name everywhere, also in the log |
| Somebody validates a text that changed while they read it | `version` of the chunk |
| A validation past the page although a check fails | The server repeats every check |
| Somebody decides as a role that is not asked | Only roles of the request are accepted |
| Script text in a comment, a name or a document | Shown as text. The document is built from escaped elements only |
| Reading or deciding in another project or run | Both are in every address and query; 404 |
| A very long text blocks the browser | At most 60,000 characters, read in one pass |
| Comments in the server log | Never logged (S06-4), with a test |

## Speed

Each operation has to stay below 200 ms (S07-1), with 2,000 chunks in a run, 200 of them in review, and 5,000 decisions. `readWaiting` runs most often and reads no text. Measured with story 59 at this size on 2 January 2027: reading takes 7 to 33 ms, sending and deciding about 20 ms.

## Order of building

| Session | Stories | Side by side | At the end a person can |
|---|---|---|---|
| 2 | 59 server, 60 pages | Yes. The contract and its examples are the border. Dividing the pages of the vision comes first | Send a chunk for review, validate it or send it back, and see what waits |
| 3 | 61 key flow, every rule with its test, full check | No | Use the complete capability |

**What waits for another capability**

| Capability | Brings |
|---|---|
| `04_user-access`, step 2 | Giving somebody a reviewer role on a page |
| `07_dashboard`, `14_traceability` | Reviews in RAM (DSH-10, TRC-04) |
| `11_requirement` | Coverage of confirmed requirements as a check (REV-03), and the roles for the BRD |
| `15_quality` | Locking after a score, and the gate of a stage |
| `24_notification` | A message when something waits |

## Decisions

Decided by Rajesh Verma on 2 January 2027: a reviewer may enter the decision of another role and names who decided. An admin without a reviewer role may not. After that also the two entities, the six operations with the part of a publish, and the changes in other modules.

Decided with this design, and reported with its pull request:

| Decision | Described in |
|---|---|
| The stages name the deciding roles in the code, and no page changes them | [Parts](#parts) |
| No mark on outdated decisions. What counts follows from the status | [Which decisions count](#which-decisions-count) |
| The checks of a stage are repeated with each sending and each validation | [Checks](#checks) |
| A small function of our own shows a text as a document, no package | [Showing a text as a document](#showing-a-text-as-a-document) |
| Comments of a validation stay in SIA | [In a publish](#in-a-publish) |

## Open questions

They are in the [BRD](../../../01_mockup/10_review/02_brd/BRD.md#open-questions).

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Entities, operations and the changes in other modules approved. The design itself is approved with its pull request | 2 Jan 2027 |
