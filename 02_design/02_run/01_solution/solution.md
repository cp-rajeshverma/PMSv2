---
title: "Run solution"
template: solution-design
capability: 02_run
status: final
created: 2026-12-26
updated: 2026-12-30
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
| Open questions, built with story 38 | [API](../02_contracts/questions.yaml), [part for RAM](../02_contracts/open-questions.schema.json), [ADR-012](../../00_foundation/04_adr/ADR-012-run-module-holds-open-questions.md). Their table and rules are in the [vision design](../../05_vision/01_solution/solution.md#open-questions-as-records) |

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
| `requireActive(code, run)` | The active run of a project, or an error with RULE-RUN-07. `run` is the one that the page shows, and can be left out | Every stage |
| `readChunk(code, run, document, chunk)` | Text, status, reason, version of the chunk and revision of the document. Of the text also when it was saved, by whom and in which revision. Also of an inactive run. `null` when the run does not have the document yet | Every stage |
| `configurationMarks(code)` | The marks of the configuration of now. The stage keeps them with a prompt and hands them back with the text | Every stage |
| `change(work)` | The transaction in which a stage saves, together with something of its own, see [Repeats](#repeats-and-archived-projects) | Every stage |
| `saveChunk(transaction, person, code, {...})` | Saves a text. The first save of a document brings its code, type, title, stage, position and complete chunk list, which the stage owns, see [Saving a chunk](#saving-a-chunk). With `chunks` the list of the document changes, see [A list of chunks that changes](#a-list-of-chunks-that-changes) | Every stage |
| `setChunks(transaction, code, {...})` | The same for a document whose list another document decides, in the change in which that one is saved | `09_discovery` |
| `chunksAfter(code, run, document, chunks)` | For a page before a save: which chunks another list would bring, take away or bring back, and whether it starts the next revision | `09_discovery` |
| `setStatus(transaction, person, code, {...})` | Changes the status and counts the change. "Validated" locks the text. With `ending` the two sentences about it end with the role, "as product owner". See [Status of a chunk](#status-of-a-chunk) | `10_review`, stages |
| `requireChunk(transaction, person, code, {...})` | For a decision that leaves the status as it is: the chunk with its document and its run, or the refusal that `setStatus` would give | `10_review` |
| `documentsIn(code, run)` | Every document of a run with its chunks: title, status, reason, version and the address of the page, without texts. Also of an inactive run | `10_review` |
| `activeRun(code)` | The code of the active run, or `null` | `10_review` |
| `idsOfRuns(project)` | The ids of all runs of a project, for a module that keeps only the id of a run, when the project gets another customer | `10_review` |
| `placeOf(code, run)` | `{ id, number, org_id, project_id, why, notices }`. `why`: why nothing can be saved into this run now, or undefined. `notices`: those of its page about the project and the active run. Also of an inactive run | `05_vision` |
| `hasRun(id)` | Whether there is a run with this id that is not deleted. For the nightly look of a module that keeps something for a run | `05_vision` |
| `register({ publish, remove })` | Adds a later module, see below. Each part can be given alone | `05_vision`, `06_usage`, `10_review`, `15_quality` |

The stage has a feature of its own for saving. So the stage looks up the role again inside the change and hands over the person with it. The run module does not check who may save.

A module that is built later registers what it adds. The run module asks all of them and does not know who they are (S01-4).

| It can add | Example |
|---|---|
| The address of the page of a chunk. Without it the chunk card is no link | Vision canvas |
| Facts on the run page and in the comparison | Tokens and cost, only for internal roles |
| Notices on the run page | No-go in RAM |
| A part of a publish, with its own schema. It may have a [second step](#publishing) | Reviews, open questions, [activity](../../03_activity-log/01_solution/solution.md#publishing) |
| Work inside the deleting transaction: `remove(transaction, { run: its id })`. When it fails, the run is not deleted. It cannot wait for anything | Answers and reviews go with the run |

Today a part of a publish, `remove` and `page`, the page of a chunk, can be registered. `lastChange` came with `09_discovery`: a module that changes something of a publish calls `countChange`, and says with `lastChange` what it changed last, by whom and when. So a refused publish names the right person. The others come with the first module that needs them, each under a name of its own next to `publish`. What `05_vision` added is in [what changes here](../../05_vision/01_solution/solution.md#what-changes-in-02_run).

Until `06_usage` exists, a run shows no usage. Runs that started before `08_configuration` had models have no part "Models and routing", and never get one.

## Data

```mermaid
erDiagram
  project ||--o{ run : has
  run ||--|{ run_configuration : "started with"
  run ||--o{ document : contains
  document ||--|{ document_chunk : "is split into"
  document_chunk ||--o{ chunk_text : "has text in revisions"
  document ||--o{ document_outline : "had these chunks"
  document ||--o{ document_file : "is written as"
  run ||--o{ run_publish : "was published by"
```

The lines show meaning. They are not foreign keys. `project` belongs to `01_project`.

- **The active run is the one with `is_active` = 1.** There is no second column for it.
- **The row of a deleted run stays,** with `deleted_at` and an empty purpose. So the next number is always the highest one plus 1, and no counter is needed.
- **`org_id`** is the customer of the project. When the project gets another customer, the project service calls the run module in the same transaction (`onCustomerChange`).
- **Revisions belong to the document.** `chunk_text` holds a row only for a revision in which that chunk changed. The document in `r0.4` is the newest text of each chunk up to `r0.4`. Unchanged chunks are not copied.
- **Two counters on a run.** `version` goes up when the status changes and protects the actions on the run. `changes` goes up with every saved text and chunk status, and says what was not published yet. So a colleague who saves a chunk does not stop someone from deactivating the run. `changed_at` and `changed_by` of the run also change only with its status. Otherwise a conflict would name the person who saved a chunk last.
- **What RAM shows** is the newest row of `run_publish` that was written. It is not stored a second time. SIA knows that it wrote the file, not that RAM has read it.
- **A file belongs to a folder.** An approved project can get another output folder. So `document_file` keeps the folder that was used. New files go to the current one, and files in an earlier one stay there. Deleting a run finds both.

**Personal data (S04-9):** who started, changed or published a run (internal number). A published run contains the names of the person who started it and the person who published it, because readers of RAM need someone to ask. Document text can contain names and is treated as confidential.

## How each rule is kept

All rules are in the service (ADR-010). The last column names the function that decides. Each rule that forbids something has a test that sends the forbidden request.

| Rule | How | Where |
|---|---|---|
| 01 Approved projects only | `requireApproved` of the project service, inside the transaction. It also refuses an archived project. The list gives the same reason before anybody tries | `startRun`, `activateRun`, `publishRun`, `deleteRun` |
| 02 Purpose | Length in the contract; one line with a letter or a number; no request changes it | Contract, `startRun` |
| 03 Number | The highest number of the project plus 1. Deleted runs count, because their row stays | `startRun` |
| 04 Starts empty | Starting writes no document | `startRun` |
| 05 Configuration is recorded | One row for each part with the text people read and a mark. No function changes them | `startRun` |
| 06 One active run | Every other run of the project is switched off in the same transaction | `startRun`, `activateRun` |
| 07 Where drafts go | `requireActive` in every save and every change of a status. The page names its run, so a text never gets into another one | `requireActive` |
| 08 Unsaved text | The save is refused, the page keeps the text in `keep` (AD-12) | Page |
| 09 Two people at once | `version`, and `replaces`: the run that the dialog named. If either is outdated, 409 with who did what and when. A repeat by the same person whose answer was lost gets the run, see [Repeats](#repeats-and-archived-projects) | Every action on a run |
| 10 Archived project | The run module registers with `onArchive` of the project service. Its entry says "deactivated the run, because the project was archived" | `archive`, called by `onArchive` |
| 11 What counts | The mark changes with every save of that part | `getRun` |
| 12 Effect | Each text keeps the marks it was built with. They are those of its prompt, because the project can change before the text is saved | `configurationMarks`, `saveChunk` |
| 13 What is published | [Publishing](#publishing) freezes the run in the transaction | `publishRun` |
| 14 One run in RAM | A publish replaces everything RAM showed for the project | Import in RAM |
| 15 Nothing to publish | No document, or RAM shows this run and `changes` is the same. After a restore it can be published again without a change, see [After a restore](#after-a-restore) | `publishRun` |
| 16 No minimum quality | No check | – |
| 17 RAM not available | SIA only writes a file. It never waits for RAM | Exchange job |
| 18 What can be deleted | [Deleting](#deleting). A publish on its way counts too, and [a later one that SIA does not know](#after-a-restore) | `deleteRun` |
| 19 What goes and what stays | [Deleting](#deleting) | `deleteRun` |
| 20 Two runs of one project | One project in the address, two different numbers. Reading only | `compareRuns` |
| 21 Same or different | [Comparing](#comparing). Usage is a fact for internal roles | `compareRuns` |

## Details worth fixing now

### Features

| Feature | Who has it at first | Locked |
|---|---|---|
| `run.read` | Every role in a project, platform admin | |
| `run.start`, `run.activate`, `run.publish`, `run.delete` | Project admin, platform admin | BR-RUN-13 |

`run.read` covers list, page, document and comparison. `run.activate` covers activating and deactivating.

### Pages and the project selector

- Every page of a project has its code in the address: `#/projects/SDC/runs/RUN-003`. Each project has a RUN-003, so an address without the code could open the wrong one.
- The project selector shows approved projects that this person may see, from `listProjects` with `status=approved`. It follows the address. The last choice is kept in the browser as a setting.
- Runs is the first page of SIA for everybody with an approved project. Without one, whoever may open Project setup gets that, and others read that no project is approved yet. Then the menu has no "Runs".
- The kept choice belongs to one person. Another person in the same browser starts with a choice of their own. When the project is not approved any more, the first one in the list takes its place.
- SIA asks for the approved projects again when Runs opens, after each save or step on a page of a project, and when somebody comes back to the tab. When they cannot be loaded at the start, SIA says so and does not guess a first page.
- An archived project is not in the selector, which then says "Choose a project". Its runs open from its page in Project setup, or with their address, only to read. The link is there once the project was approved.
- **With the keyboard:** an arrow key or a letter only moves through the closed selector. The project opens with Enter, so everybody can reach each one. Leaving the selector without Enter opens nothing.
- **Notices of the list** come from the server: the project is archived, it is not approved yet, or no run is active.
- **The page of a run** first says why nothing can be saved, with one notice: the project is archived or not approved, no run is active, or this run is not. Then comes what concerns publishing, then a changed configuration.
- **"Publish"** is on the active run. It is off, with the reason in the summary, when only the run or another publish is in the way. Whoever may not publish has no button, and reads who can. An inactive run has none.
- **"Last published"** says when, by whom and how many changes since. "Not published yet" stands there only when that is sure: RAM shows nothing of the project, or this run started after the publish that RAM shows. An earlier run can have been published and replaced, so there it says "RUN-001 is not in RAM. RAM shows RUN-002."
- **While a publish is on its way** the page asks for the run every 2 seconds, until it is left. It asks by itself, so it does not keep the session alive and opens no sign-in. After a 401 it asks every 30 seconds. While a question is open it neither asks nor changes anything. Afterwards only the parts of the page that differ are drawn again, so focus and scrolling stay.
- **A chunk is no link** before its stage has a page. The reason of "Rework" and "Needs regeneration" stands on that page, not on the card.
- **"Delete"** is on Runs and "Delete run" on the page of a run, only where `can.delete` allows it. The reasons of the other runs stand under the list, each one once. The question gives the number of documents, says what stays, and that it cannot be undone.
- **After a deletion** comes the list, with the message. A notice above it names the files that stay, up to 20, or says that SIA could not look at every file. It is shown once. When somebody else has deleted the run, its page says "not found", with who and when above it.
- **Activating and deactivating** use the same dialogs on both pages. After a conflict the page of a run also loads again, with who did what and when above it.
- **Reading a document** shows each text as it was saved, with its spaces and line breaks, and never as HTML. A run or document that does not exist, or that the person may not see, is "not found", with a link to the runs.
- **After a conflict** the page shows the runs as they are now, and above them who did what and when. "New run" stays open with its purpose and names the run that it would replace now. When only the answer was lost, nothing in it changes, so sending it again starts no second run.

### Starting

In one transaction: the role is looked up again, the project is approved and not archived, and `replaces` is still the active run. Then the active run is switched off, and the new one is saved with its configuration.

- **When another run is active by now,** the answer is 409 and says who started, activated or deactivated which run, and when.
- **Two entries** (RULE-ACT-01): "deactivated the run, because RUN-004 was started" for the earlier run, "started the run" for the new one. Both also have a sentence for RAM. The one about the earlier run does not name the new one there, because RAM shows nothing of a run that nobody published (RULE-ACT-18).
- **The entry has no purpose.** An entry stays when the run is deleted, and the purpose does not.

### Activating and deactivating

In one transaction, in this order: the role is looked up again, the run exists, it is no [repeat](#repeats-and-archived-projects), `version` and `replaces` are what the page saw, the project is approved and not archived, and the run does not have the wanted status already. So a page that is outdated because of the archiving reads who deactivated the run, and not only that the project is archived.

- **Activating the active run, or deactivating an inactive one,** is refused with 422 when the page was up to date.
- **Two entries** when another run was active: "deactivated the run, because RUN-002 was activated" and "activated the run". Both have a sentence for RAM that names only their own run.
- **`can`** gives the same reasons before anybody tries: first the project, then the role, then the status. While a project is archived, "Ask a project admin" would help nobody. The action itself looks at the role first.

### Repeats and archived projects

- **A repeat** of activating or deactivating is one when the version is one higher than the page saw, the run has the wanted status, and the same person made the last change. It gets the run, not 409, as the steps in [`01_project`](../../01_project/01_solution/solution.md#steps-of-the-approval) do. This also holds when the same person made the last change in another way, for example by archiving the project. A repeat of publishing is one when the newest publish is of this run, by this person and with the same `changes`, and has not failed. Once it was written, it is none when RAM may show a later publish: then it is the publish that the notice asks for.
- **A repeat of saving a chunk or setting its status** is one when the version of the chunk is one higher than the page saw, the same person made the last change, and text, marks and button, or status and reason, are the same. It gets the saved state. Nothing is written, also nothing that the stage saves in the same change. So a stage uses `change` of the run service. A person saves only one chunk, or sets one status, in each change: a second one would be lost with the repeat, without anybody knowing. SIA can mark other chunks as "Needs regeneration" in the same change.
- **In an archived project** nothing about a run can change: no start, activation, publish or deletion, and no saved text. Everything can be read. A publish that was on its way when the project was archived is still written.

### Saving a chunk

In one transaction: the project is approved and not archived, the run of the page is active, the chunk has the version and the document the revision that the page saw, then

1. "Save" writes into the current revision of the document. If the text of this chunk in that revision is locked, the document first gets the next revision. That text can come from an earlier revision, when the chunk did not change since.
2. "Save as revision" always starts the next revision.
3. The chunk becomes a draft, `changes` goes up, the activity entry is written.

- **The first save of a document** makes it with all its chunks. It starts with `r0.1`, whichever button was used. When two people do it at once, the second gets 409, also for another chunk.
- **A save without a difference** is written and counts, because the stage may save something of its own with it.
- **Text:** line breaks become one kind, and characters that nobody can see are removed. Spaces and tabs stay, because they mean something in Markdown. An empty text is refused. The contract of each stage sets the most characters.
- **A wrong chunk list** is a mistake in the code of the stage, and not an answer to a person.
- **The entry** of a save is never for RAM. It names the document, the chunk and the revision.

After that, a job writes the file `runs/<run>/<document>-<revision>.md`. If the file on disk is not the one SIA wrote last, it is left alone and the document shows "changed by hand" (AD-5). Other line endings do not count, because Git can change them. A missing file is written again.

**What a file contains:** the title, then id, revision and run, then each chunk with its code, its title and exactly the saved text. A chunk without a text says so. The status of a chunk is not there, because it changes without a save.

**Two jobs:** `run_file_write` starts in the transaction of the save. It writes every revision of the document that is not written yet, each with its own text. `run_file_check` runs every night. They take turns, one file at a time.

- **The older text never wins.** A save empties `written_at` of its revision. After writing, the job compares the file with the text of now, and only when they are the same it counts as written. Otherwise the job of the later save writes again.
- **The output folder of now counts.** A file that was written into an earlier one stays there, counts as written and is not copied. One that was not written there goes into the current folder.
- **Inactive runs and archived projects** still get their files, because the text was saved before.
- **"Failed"** comes after the third attempt. Before it is "waiting". A folder that cannot be reached does not change what is written there.
- **"Changed by hand"** stays when the folder cannot be reached. It is also found at night. It ends when the file is as SIA wrote it, or is gone.
- **After a restore** a file can be newer than the database. SIA then takes it for a change by hand and leaves it alone.
- How writing ended has no activity entry, like the state of a job.

**How writing ended** is kept in `document_file`: written, waiting, or `problem` with `failed` or `changed_by_hand`. The card of the document says so in words, and nothing when the file is written. The page does not ask again by itself. The next save of the document tries again, and so does a job every night at 04:00 for every file of an existing run that is not written, or is missing. The database stays the truth, so nothing is lost meanwhile.

The server can stop between writing the file and saving its hash. So the job saves the new hash as `next_hash` before it writes, and moves it to `hash` after. When it finds a `next_hash` of an earlier attempt, it first looks which of the two the file has. Otherwise SIA would take its own file for a change by hand.

### A list of chunks that changes

Built with `09_discovery`, where the journeys follow from their plan. Its design says [what happens to each chunk](../../09_discovery/01_solution/solution.md#journeys-as-chunks), and its [tables.sql](../../09_discovery/01_solution/tables.sql) has `document_outline`.

- **A chunk that leaves** gets `is_active` 0. Only the functions for the list see it. Every other query reads active chunks only.
- **Earlier revisions** are made from the newest row of `document_outline` up to that revision. A document without a row has a fixed list, and a stage that wants to change it is told that this is a mistake.
- **Something validated** makes another list start the next revision, whichever button was used. A title or a place is a difference too.
- **Another place alone** keeps the version of a chunk, so nobody who works on it gets a conflict.
- **A chunk that comes back** with a text needs regeneration, with a reason and an entry. One that needed it before keeps its first reason.
- **`setChunks` writes no entry of its own.** The entry of the save that caused it is in the same change, and without one the change is taken back (AD-8).

### Status of a chunk

| To | From | Reason | Type in RAM |
|---|---|---|---|
| Draft | Only by saving a text | Removes the earlier one | – |
| In review | Draft | – | Status change |
| Validated | Draft, in review | – | Review |
| Rework | In review, validated | Needed | Review |
| Needs regeneration, set by SIA | Draft, in review, validated, rework | Needed | Status change |

Anything else is refused with 422, also every status for a chunk without a text. A validated text stays locked when it is sent back or needs regeneration. Locking does not change when the text was saved, because RAM shows that time. Who validated it is kept with the chunk.

### Configuration

| Part | Shown | Mark changes when |
|---|---|---|
| Project profile | `r0.2, saved 22 Dec 2026` | The project is saved. The mark is made from the revision, its content and the time of the save. The version of the project is not used, because archiving and restoring raise it too |
| Compliance packs | `DPDP r0.1, ISO 27001 r0.1`, or `None` | A pack is added or removed, or gets another text for prompts, see [`08_configuration`](../../08_configuration/01_solution/solution.md) |
| Models and routing, of [`08_configuration`](../../08_configuration/01_solution/models.md#models-and-rules) | `r0.2` | They are saved |

- The day is that of the clock of the server, because the text is stored. The page of a reader in another time zone can show another day for the same save.
- A pack that was only confirmed has a new revision with the same text for prompts. The page then shows two revisions and "Same", and says that what goes into prompts is the same.
- Two saves on one day show the same text twice and "Changed". The page says that it was saved again.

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

- The request carries what the dialog described. If a chunk was saved since, SIA answers 409 and the dialog shows the new numbers. Nobody publishes something they did not see. When another publish was started since, the answer is 409 too, with who published which run and when.
- The content is frozen, so work can go on while the file is written.
- The number is one higher than the highest in `run_publish` and in the exchange folder. After a restore the database can be behind. SIA looks into the folder before the transaction, for 3 seconds at most. If the folder cannot be reached, the number of the database or of the last look is used. If it turns out to be taken, the publish is "failed" at once, and "Try again" takes a new one. The same holds for content that does not fit its schema, because another attempt would not help.
- **Order of the reasons** why a run cannot be published: the project, the role, the run is not active, no document, nothing changed, another publish is on its way.
- **`published.state`** is about the project: "waiting" also while another run is on its way, because this one cannot be published meanwhile. "Failed" only when the newest publish was of this run. The notice about a failure stands on that run, also when it is not active any more or the project is archived. "Try again" is beside it only for somebody who can publish the run now.
- After three failed attempts the publish is "failed" and the page offers "Try again". RAM still shows the earlier data. SIA writes an entry of its own about the failure, without a person, because the log already says "published the run". It never goes to RAM. A failed number is not used again; RAM only looks for the highest.
- One publish of a project is on its way at a time. When the server ends during the last attempt, only the job is marked as failed. So SIA looks at each start and every night at 05:00, with the job `run_publish_check`, for a publish that waits without an open job, and marks it as failed. Otherwise nobody could publish or delete any more.
- The frozen content is removed when the publish was written, and also when it failed. "Try again" freezes the run anew.
- The activity entry is written before the run is frozen, so the published history contains it. The history itself is the part `activity`, which comes with step 3 of `03_activity-log`. Until then the file is complete without it.
- Freezing a part gets the earlier publishes that were written, with their run and number.
- A part may have a second step for something slow, for example reading commits. The job runs it before it writes the file, and gives it 10 seconds if the part names no other time. Then it is told to stop. If it fails, the file is written without its result, and a notice on the run page says so. The result is saved before the file is written (`parts_missing`), so an attempt after a stop writes the same content under the same number.
- "Published" in SIA means that the file is written. RAM shows it some seconds later, or when it runs again.

### After a restore

A restored database can be behind the exchange folder. RAM then shows a publish that SIA does not know. SIA notices it when the highest number in the folder is above the highest one that it has as written, and nothing is on its way. It looks at each start, every night at 05:00, before each publish and before each deletion. The number is not stored, because every start looks again.

- **Notice** on Runs and on the page of each run: "RAM may show a later publish than SIA knows. Publish again."
- **The page does not say what RAM shows,** because nobody knows it (`published.may_be_later`). It names only the last publish that SIA knows, and the question says that this one replaces a later one.
- **The same run can be published again** although nothing changed since. Otherwise nobody could do what the notice asks. The notice is hidden while that publish is on its way, and while the project is archived, because nobody can publish there.
- **No run of this project can be deleted** until the next publish was written. That one gets a higher number and replaces the unknown one.
- **When the folder cannot be reached,** a deletion is refused with this reason, because nobody can know what RAM shows. Everything else works on.
- The same happens when a file was written but the server ended before SIA noted it.

### Deleting

**Before the change,** because it cannot wait for a folder:

1. SIA looks into the exchange folder, for 3 seconds at most, and says why nothing can be deleted now (`whyNoDeletion`).
2. It compares the files of the run with what it wrote last, for 4 seconds at most.

**In one transaction,** in this order: the role is looked up again, the run exists, it is no repeat, nobody has deleted it already, `version` is what the page saw, the project is approved and not archived, and the run can be deleted ([rule 18](#how-each-rule-is-kept)). Then later modules remove what they keep for the run, and the service deletes texts, chunks, documents and the configuration. The row of the run stays, marked as deleted. The paths and hashes of the files stay in `document_file`, switched off and without the id of the document. The entry says "deleted the run", without the purpose, and never goes to RAM.

**After it, a job** (`run_file_removal`):

3. It deletes the files, then the folder of the run if it is empty, and then the rows. A file that someone changed by hand stays, and the page names it. Its row stays too, so a repeat gives the same answer.
4. It removes the older files of this run from the own half of the exchange folder. They hold the whole text. The newest file of the project is never removed: it is of another run, otherwise the run could not be deleted. The job reads the run inside each file, because after a restore the database does not know all numbers.

- **Order of the reasons** why a run cannot be deleted: the project, the role, the run is active, a publish is on its way, RAM may show a later publish, RAM shows this run. The look adds one: the newest file in the exchange folder is of this run, because a later one was lost. While nobody knows what RAM shows, SIA does not say that it shows this run. That the folder cannot be reached is known only when somebody tries.
- **Two people at once:** when somebody else has deleted the run, the answer is 409 with who and when, and not 404. Every other request to a deleted run gets 404.
- **A repeat** is one when the same person deleted the run and the version is one higher than the page saw. It gets what the rows say now, also in an archived project.
- **What the answer promises:** a file that it names as changed by hand stays, also when somebody puts it back before the job runs. When SIA could not look at a file, or not remove it yet, `files_not_checked` is true, and the page says so. The row then has the problem `failed`.
- **While a file is written** nobody compares or removes one: all work on files of documents takes turns. So SIA never takes its own text for a change by hand, and a job that was writing leaves nothing behind.
- **What an interrupted write left,** in both folders with the ending `.unfinished`, goes too.
- **Every night at 04:00** the job `run_file_removal_check` tries again what is left. It reads every earlier file of each project that has a deleted run. An output folder that is not there counts as unknown, not as empty: it can come back with its files. What stays without the page having said so is in the server log (`files_of_deleted_run_stay`), as numbers.
- **After a restore of the database** the output folder can hold files that are newer than it. SIA does not know them, so they stay, and the answer cannot name them.
- **A person's copy** and the backups are not touched. Backups keep the text for up to 30 days. The answer to starting the run, with its purpose, is kept for a repeat for up to 24 hours (S03-5).

### Comparing

- Documents are matched by id, chunks by their code, each with its newest text.
- When a text is saved, SIA stores a hash of it with every group of spaces and line breaks as one space. Two texts are the same when the hashes are equal, so a comparison reads no text. A page asks for the two texts when a person opens a chunk.
- The server puts the lower number on the left, for both operations and whatever the order in the address.
- One run twice is refused with 422 and RULE-RUN-20. A run that is deleted or of another project is 404, and so is a chunk that neither run has. When only one run has it, the other side is empty.
- Title and place of a document or chunk come from the later run, when both have it.
- "No text to compare" is not counted: the numbers say how many chunks are different, the same, or have a text in only one run.
- The page asks for the texts once for each chunk. Somebody can save meanwhile, so a text can be newer than the result beside it, until the page is loaded again.
- Everybody who can read the runs can compare them, also in an archived project.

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
| Delete a run of 2,000 chunks | 11 ms, without overwriting the deleted text. See the trial of 30 December |
| Another customer for a project with 22 runs and 5,960 chunks | 0.6 s |
| Look every night for rows that point to nothing | 0.6 s, measured on 29 December 2026 on disk with 102,000 texts |

**Tried on 29 December 2026** with the code of story 28, on disk with 102,000 chunks of 4,000 characters:

| Action | Middle value | Slowest |
|---|---|---|
| Save one chunk | 1.6 ms | 8.5 ms |
| List of 20 runs with progress | 0.4 ms | 2.2 ms |
| One run with 2,000 chunks | 2.6 ms | 5.2 ms |

A save takes a little longer than in the first trial. This is accepted: nobody notices it.

**Freezing, tried on 29 December 2026** with the code of story 31, on disk with 102,000 chunks, while other tests ran on the same computer:

| Action | Middle value |
|---|---|
| Freeze a run of 2,000 chunks | 266 ms in the best series, 363 to 368 ms with the final code |
| The whole request to publish it | 331 ms in the best series, 436 to 441 ms with the final code |
| Write its file of 8.3 MB, in the job | About 100 ms |

This is slower than in the first trial. It is only for the largest case and still well below a second.

**Comparing, tried on 30 December 2026** with the code of story 34, on disk with 102,000 chunks, while nothing else ran. Without HTTP:

| Action | Middle value | Slowest |
|---|---|---|
| Compare two runs of 2,000 chunks, another pair each time | 37 ms | 88 ms, the very first one |
| Compare the same two again | 34 ms | 58 ms |
| Both texts of one chunk | Below 0.1 ms | 0.8 ms |

**Deleting, tried on 30 December 2026** with the code of story 33, on disk with 102,000 chunks, while nothing else ran. Without HTTP:

| Action | Middle value | Slowest |
|---|---|---|
| The transaction that deletes a run of 2,000 chunks | 100 to 111 ms | 175 ms |
| The whole request, with the look into both folders and 20 files | 141 to 151 ms | 229 ms |

This is ten times the 11 ms of the first trial. The reason is that SIA overwrites deleted text in the database file (`secure_delete`), so it does not get into later backups. Without that the same transaction takes 10.5 ms. It is accepted: deleting is rare, and the text has to be gone.

Other requests wait while a project gets another customer. This is accepted, because it is rare and only possible while no user of the earlier customer has a role in the project.

## Order of building

1. Start, list, activate, deactivate; configuration; activity entries; the conflict check; the project selector and the page Runs.
2. Saving a chunk, revisions, locks, files. A small test stage stands in for the vision canvas. It is only in the tests and never in a build.
3. Run page with progress, and reading a document.
4. Publishing.
5. Deleting.
6. Comparing.
7. The key flow in Edge and Chrome, with SIA as a process of its own. Its documents come from the test stage while SIA is stopped, so the process has nothing of the tests in it.

The [stories](../../../03_coding/stories.md#runs) follow this order.

**What waits for another capability**

| Capability | Brings |
|---|---|
| `05_vision` | The first documents outside of tests, the link from a chunk to its page, and the page part of RULE-RUN-08: typed text stays when the run was deactivated. Prompts with the latest configuration (RULE-RUN-12), and buttons for saving that are off without an active run |
| `06_usage` | Tokens and cost on the run page and in the comparison |
| `07_dashboard` | RAM reads the file and shows the run. "Open in RAM", with the address of RAM |
| `08_configuration` | "Models and routing". Built with story 45 |
| `10_review` | Reviews: saved only into the active run, and deleted with their run |
| `15_quality` | The notice about a no-go on the active run |
| `03_activity-log`, the rest | The link to all activity of a run, and the history in a publish |
| `13_artifact` | Reading earlier revisions of a document |

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| Every document of a run has a "Read" link that opens its text, also in an inactive run | `readDocument` in the [API](../02_contracts/api.yaml) |
| A file that someone changed by hand stays when its run is deleted, and the page names it | [Deleting](#deleting) |
| On 29 December 2026: the address of a page has the code of its project | [Pages](#pages-and-the-project-selector) |
| On 29 December 2026: deleting a run also removes its older files from the exchange folder | [Deleting](#deleting) |
| On 29 December 2026: after a restore a notice asks to publish again, and nothing is deleted before | [After a restore](#after-a-restore) |
| The run module holds the documents of all stages | [ADR-007](../../00_foundation/04_adr/ADR-007-run-module-holds-documents.md) |

Changed after approval, on 26 December 2026, as approved by Rajesh Verma with the design of `03_activity-log`: the second step of a part, and what freezing a part gets.

Changed on 27 December 2026, as approved by Rajesh Verma with story 7 of the coding foundation: `next_hash`, `run_file_removal`, and the number of a publish.

Changed on 28 December 2026, after decisions of Rajesh Verma on the database: tables without rules and with the common columns, the active run as `is_active`, the row of a deleted run stays, `run_counter` and `run_file_removal` are gone, and features instead of roles.

Changed on 29 December 2026, after the design check before story 25, as approved by Rajesh Verma: addresses with the project, archived projects and repeats, locked features, the folder of each file and how its writing ended, a publish that hangs or fails, [after a restore](#after-a-restore), older files in the exchange folder, and what waits for other capabilities. In the contract: the status of a chunk when reading a document, no earlier revisions there, and the text for a missing purpose.

Changed on 30 December 2026 with story 35: what `10_review` and `15_quality` bring, in the [order of building](#order-of-building). In the contract: 400 for wrong values, which SIA always gave, and examples with the words, notices and entries of SIA.

Changed on 30 December 2026 with story 33: [deleting](#deleting) with its order, its repeat, what the answer promises and the nightly look, deleting on the [pages](#pages-and-the-project-selector), and the measured speed. In the contract: `files_not_checked`.

Changed on 30 December 2026 with stories 32 and 34: publishing on the page of a run in [pages](#pages-and-the-project-selector), where the notice about a failure stands in [publishing](#publishing), [comparing](#comparing), and its measured speed. In the contract: 422 for the two texts of a chunk, and `may_be_later`.

Changed on 30 December 2026 with story 31: the form of `register`, the folder look, reasons, state and second step in [publishing](#publishing), publishing again [after a restore](#after-a-restore), the column `parts_missing`, locking and the time of a save, and the measured speed.

Changed on 29 December 2026 with story 30: the page of a run and reading a document in [pages](#pages-and-the-project-selector), and the words for files and for the [configuration](#configuration).

Changed on 29 December 2026 with story 29: what a file contains, its jobs and which folder counts, in [saving a chunk](#saving-a-chunk).

Changed on 29 December 2026 with story 27: the first page, the selector, notices and conflicts in [pages](#pages-and-the-project-selector), and the order of the reasons in `can`.

Changed on 29 December 2026 with story 28: what stages may call, [saving a chunk](#saving-a-chunk), [status of a chunk](#status-of-a-chunk), its repeats, and the measured speed.

Changed on 29 December 2026 with story 26: [activating and deactivating](#activating-and-deactivating). In the contract: 422 for deactivating, and the text of the example of a conflict.

Changed on 29 December 2026 with story 25: [starting](#starting), the day and the packs in the [configuration](#configuration), and the time of the nightly look. In the contract: 404 for starting a run, as every other route of a project has it.

Changed on 30 December 2026 with the design of `05_vision`, as approved by Rajesh Verma: the run module holds the [open questions](../../05_vision/01_solution/solution.md#open-questions-as-records) of all documents, and what `05_vision` [adds here](../../05_vision/01_solution/solution.md#what-changes-in-02_run). In the contract: `page` of a chunk and `questions` of a document, both not in every answer, and a second contract, `questions.yaml`. Story 36 built `placeOf`, `hasRun` and `remove`. Story 38 built the rest, and `chunkStates` and `built_with` of `readChunk` in addition.

Changed on 2 January 2027 with story 54: [a list of chunks that changes](#a-list-of-chunks-that-changes), as approved with the design of `09_discovery`.

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 28 December approved | 28 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 29 December approved | 29 Dec 2026 |
