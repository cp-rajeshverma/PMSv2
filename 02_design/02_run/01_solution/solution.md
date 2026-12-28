---
title: "Run solution"
template: solution-design
capability: 02_run
status: final
created: 2026-12-26
updated: 2026-12-28
sources:
  - ../../../01_mockup/02_run/02_brd/BRD.md
  - ../../../01_mockup/02_run/01_ux/EXPERIENCE.md
  - ../../01_project/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Run solution

How SIA builds what the [run BRD](../../../01_mockup/02_run/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open.

| Part | File |
|---|---|
| Entities | [tables.sql](tables.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API | [api.yaml](../02_contracts/api.yaml), with an example of every answer in `examples/` |
| Published run for RAM | [published-run.schema.json](../02_contracts/published-run.schema.json), [example](../02_contracts/examples/published-run.json) |
| Who owns documents | [ADR-007](../../00_foundation/04_adr/ADR-007-run-module-holds-documents.md) |

## Parts

```mermaid
flowchart LR
  P[Run pages] --> A[Routes] --> S[Run service]
  ST[Stages: vision, BRD ...] -- save a chunk --> S
  S --> D[(run entities)]
  S --> PR[Project service]
  S --> AC[Activity service]
  S -- job --> F[Files in the output folder]
  S -- job --> X[Exchange: published run]
  L[Later modules: review, usage, quality] -- register --> S
```

### What other modules may call

| Function | Does | First used by |
|---|---|---|
| `requireActive(project)` | The active run, or an error with RULE-RUN-07 | Every stage |
| `saveChunk(...)` | Saves a text, see [Saving a chunk](#saving-a-chunk) | Every stage |
| `setStatus(chunk, status, reason)` | Changes the status and counts the change. "Validated" locks the text | `10_review`, stages |
| `register(...)` | Adds a later module, see below | `06_usage`, `10_review`, `15_quality` |

A module that is built later registers what it adds. The run module asks all of them and does not know who they are (S01-4).

| It can add | Example |
|---|---|
| Facts on the run page and in the comparison | Tokens and cost, only for internal roles |
| Notices on the run page | No-go in RAM |
| A part of a publish, with its own schema. It may have a [second step](#publishing) | Reviews, open questions, [activity](../../03_activity-log/01_solution/solution.md#publishing) |
| Work inside the deleting transaction | Reviews go with the run |

Until `06_usage` exists, a run shows no usage.

## Data

```mermaid
erDiagram
  project ||--o{ run : has
  run ||--|{ run_configuration : "started with"
  run ||--o{ document : contains
  document ||--|{ document_chunk : "is split into"
  document_chunk ||--o{ chunk_text : "has text in revisions"
  document ||--o{ document_file : "is written as"
  run ||--o{ run_publish : "was published by"
```

The lines show meaning. They are not foreign keys. `project` belongs to `01_project`.

- **The active run is the one with `is_active` = 1.** There is no second column for it.
- **The row of a deleted run stays,** with `deleted_at` and an empty purpose. So the next number is always the highest one plus 1, and no counter is needed.
- **`org_id`** is the customer of the project. When the project gets another customer, the project service calls the run module in the same transaction (`onCustomerChange`).

- **Revisions belong to the document.** `chunk_text` holds a row only for a revision in which that chunk changed. The document in `r0.4` is the newest text of each chunk up to `r0.4`. Unchanged chunks are not copied.
- **Two counters on a run.** `version` goes up when the status changes and protects the actions on the run. `changes` goes up with every saved text and chunk status, and says what was not published yet. So a colleague who saves a chunk does not stop someone from deactivating the run.
- **What RAM shows** is the newest row of `run_publish` that was written. It is not stored a second time.

**Personal data (S04-9):** who started, changed or published a run (internal number). A published run contains the names of the person who started it and the person who published it, because readers of RAM need someone to ask. Document text can contain names and is treated as confidential.

## How each rule is kept

All rules are in the service (ADR-010). The last column names the function that decides. Each has a test that sends the forbidden request.

| Rule | How | Where |
|---|---|---|
| 01 Approved projects only | `requireApproved` of the project service, inside the transaction | `startRun` |
| 02 Purpose | Length in the contract; more than spaces; no request changes it | Contract, `startRun` |
| 03 Number | The highest number of the project plus 1. Deleted runs count, because their row stays | `startRun` |
| 04 Starts empty | Starting writes no document | `startRun` |
| 05 Configuration is recorded | Three rows with the text people read and a mark. No function changes them | `startRun` |
| 06 One active run | Every other run of the project is switched off in the same transaction | `startRun`, `activateRun` |
| 07 Where drafts go | `requireActive` in every save | `requireActive` |
| 08 Unsaved text | The save is refused, the page keeps the text in `keep` (AD-12) | Page |
| 09 Two people at once | `version`, and `replaces`: the run that the dialog named. If either is outdated, 409 | Every action on a run |
| 10 Archived project | The run module registers with `onArchive` of the project service | `onArchive` |
| 11 What counts | The mark changes with every save of that part | `getRun` |
| 12 Effect | Each text keeps the marks it was built with | `saveChunk` |
| 13 What is published | [Publishing](#publishing) freezes the run in the transaction | `publishRun` |
| 14 One run in RAM | A publish replaces everything RAM showed for the project | Import in RAM |
| 15 Nothing to publish | No document, or RAM shows this run and `changes` is the same | `publishRun` |
| 16 No minimum quality | No check | – |
| 17 RAM not available | SIA only writes a file. It never waits for RAM | Exchange job |
| 18 What can be deleted | Service. A publish on its way counts too | `deleteRun` |
| 19 What goes and what stays | [Deleting](#deleting) | `deleteRun` |
| 20 Two runs of one project | One project in the address, two different numbers. Reading only | `compareRuns` |
| 21 Same or different | [Comparing](#comparing). Usage is a fact for internal roles | `compareRuns` |

## Details worth fixing now

### Features

| Feature | Who has it at first | Locked |
|---|---|---|
| `run.read` | Every role in a project, platform admin | |
| `run.start`, `run.activate`, `run.publish`, `run.delete` | Project admin, platform admin | |

`run.read` covers list, page, document and comparison. `run.activate` covers activating and deactivating.

### Saving a chunk

In one transaction: the run is active, the chunk has the version the page saw, then

1. "Save" writes into the current revision of the document. If the text of this chunk in that revision is locked, the document first gets the next revision.
2. "Save as revision" always starts the next revision.
3. The chunk becomes a draft, `changes` goes up, the activity entry is written.

After that, a job writes the file `runs/<run>/<document>-<revision>.md`. If the file on disk is not the one SIA wrote last, it is left alone and the document shows "changed by hand" (AD-5). Other line endings do not count, because Git can change them. A missing file is written again.

The server can stop between writing the file and saving its hash. So the job saves the new hash as `next_hash` before it writes, and moves it to `hash` after. When it finds a `next_hash` of an earlier attempt, it first looks which of the two the file has. Otherwise SIA would take its own file for a change by hand.

### Configuration

| Part | Shown | Mark changes when |
|---|---|---|
| Project profile | `r0.2, saved 22 Dec 2026` | The project is saved |
| Compliance packs | `DPDP r0.1, ISO 27001 r0.1` | A pack is added, removed or revised |
| Models and routing | `r0.2` | They are saved |

### Publishing

```mermaid
sequenceDiagram
  participant P as Page
  participant S as SIA
  participant X as Exchange folder
  participant R as RAM
  P->>S: publish, with version, changes, replaces
  S->>S: check, freeze the run, write the activity entry
  S-->>P: 202, on its way
  S->>X: job writes run-SIARAM-00000007.json
  S->>S: mark as written, RAM shows this run
  R->>X: looks every 10 seconds
```

- The request carries what the dialog described. If a chunk was saved since, SIA answers 409 and the dialog shows the new numbers. Nobody publishes something they did not see.
- The content is frozen, so work can go on while the file is written.
- The number is one higher than the highest in `run_publish` and in the exchange folder. After a restore the database can be behind. If the folder cannot be reached, the number of the database is used. If it turns out to be taken, the publish is "failed", and "Try again" takes a new one.
- After three failed attempts the publish is "failed" and the page offers "Try again". RAM still shows the earlier data. A failed number is not used again; RAM only looks for the highest.
- One publish of a project is on its way at a time.
- The activity entry is written before the run is frozen, so the published history contains it.
- Freezing a part gets the earlier publishes that were written, with their run and number.
- A part may have a second step for something slow, for example reading commits. The job runs it before it writes the file. If it fails, the file is written without its result, and a notice on the run page says so.
- "Published" in SIA means that the file is written. RAM shows it some seconds later, or when it runs again.

### Deleting

1. SIA compares the files of the run with what it wrote last.
2. In one transaction, the service deletes texts, chunks, documents, the configuration and what later modules registered, in this order. The row of the run stays, marked as deleted. The paths and hashes of the files stay in `document_file`, switched off and without the id of the document. The entry in the activity log stays and names the run.
3. A job deletes the files, then the folder of the run if it is empty, and then the rows. A file that someone changed by hand stays, and the page names it.

### Comparing

- Documents are matched by id, chunks by their code, each with its newest text.
- When a text is saved, SIA stores a hash of it with every group of spaces and line breaks as one space. Two texts are the same when the hashes are equal, so a comparison reads no text. A page asks for the two texts when a person opens a chunk.
- The server puts the lower number on the left.

## What could be misused

| Misuse | Prevented by |
|---|---|
| A team member starts, publishes or deletes with a request of their own | Feature of the route (AD-7) |
| Reading a run of another project | The project is in every address and in every query; 404 |
| Script text in a document or a purpose | Shown as text everywhere, also in RAM (S05-6) |
| A document code or run number that leads to another file | Both must match a fixed pattern; the folders module checks the real path (AD-11) |
| Changing a published file in the exchange folder | Only the two server accounts may open the folder (ADR-003). Accepted for the MVP: files are not signed |
| Publishing more than intended | The dialog names documents, unfinished chunks and the replaced run |
| Seeing cost without being allowed to | The usage module adds its fact only for internal roles |

## Speed

Tried on 26 December 2026 with Node.js 26.15.1, 1,001 runs, 102,000 chunks of 4,000 characters, a database of 426 MB, on the development computer:

| Action | Middle value | Slowest |
|---|---|---|
| List of 20 runs with progress | 1 ms | 2 ms |
| Compare two runs of 2,000 chunks | 45 ms | 55 ms |
| Freeze a run of 2,000 chunks (9 MB) | 243 ms | 273 ms |
| Save one chunk | 1 ms | 2 ms |

While a run is frozen, other requests wait. A quarter of a second in the largest case is accepted, because publishing is rare.

**Tried again on 28 December 2026** with the new tables and 102,000 chunks: no action is slower than above, and all examples fit the contract. New are:

| Action | Time |
|---|---|
| Delete a run of 2,000 chunks | 11 ms |
| Another customer for a project with 22 runs and 5,960 chunks | 0.6 s |
| Look every night for rows that point to nothing | 43 ms |

Other requests wait while a project gets another customer. This is accepted, because it is rare and only possible while no user of the earlier customer has a role in the project.

## Order of building

1. Start, list, activate, deactivate; configuration; activity entries; the conflict check.
2. Saving a chunk, revisions, locks, files. A small test stage stands in for the vision canvas.
3. Run page with progress, and reading a document.
4. Publishing.
5. Deleting.
6. Comparing.

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| Every document of a run has a "Read" link that opens its text, also in an inactive run | `readDocument` in the [API](../02_contracts/api.yaml) |
| A file that someone changed by hand stays when its run is deleted, and the page names it | [Deleting](#deleting) |
| The run module holds the documents of all stages | [ADR-007](../../00_foundation/04_adr/ADR-007-run-module-holds-documents.md) |

Changed after approval, on 26 December 2026, as approved by Rajesh Verma with the design of `03_activity-log`: the second step of a part, and what freezing a part gets.

Changed on 27 December 2026, as approved by Rajesh Verma with story 7 of the coding foundation: `next_hash`, `run_file_removal`, and the number of a publish.

Changed on 28 December 2026, after decisions of Rajesh Verma on the database: tables without rules and with the common columns, the active run as `is_active`, the row of a deleted run stays, `run_counter` and `run_file_removal` are gone, and features instead of roles.

## Open questions

| Question | Owner | Until then |
|---|---|---|
| After a restore, RAM can show a publish that SIA no longer knows. How does the run page notice it, and what does it say? RULE-RUN-18 depends on what RAM shows | Rajesh Verma, before publishing is built | The next publish gets a higher number and replaces it |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 28 December approved | 28 Dec 2026 |
