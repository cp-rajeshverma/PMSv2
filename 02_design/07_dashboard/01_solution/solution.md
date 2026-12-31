---
title: "Dashboard solution, first part"
template: solution-design
capability: 07_dashboard
status: final
created: 2026-12-30
updated: 2026-12-31
sources:
  - ../../../01_mockup/07_dashboard/02_brd/BRD.md
  - ../../../01_mockup/07_dashboard/01_ux/EXPERIENCE.md
  - ../../04_user-access/01_solution/solution.md
  - ../../02_run/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Dashboard solution, first part

How RAM builds what the [first part of the dashboard BRD](../../../01_mockup/07_dashboard/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. It fits the code after stories 42 and 43.

| Part | File |
|---|---|
| Entities | [tables.sql](tables.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API | [api.yaml](../02_contracts/api.yaml), with an example of every answer in `examples/` |
| What RAM reads | [Project list](../../01_project/02_contracts/project-list.schema.json), [published run](../../02_run/02_contracts/published-run.schema.json). Both stay as they are |

## Parts

```mermaid
flowchart LR
  X[Exchange folder: from SIA] --> I["Import: every 10 seconds"]
  I --> D[(project, published_run)]
  I -- "replace, in the same change" --> U[Usage, later also activity, questions, quality]
  A[Access service] -- findProject --> I
  P[Pages] --> R[Routes] --> S[Dashboard service] --> D
```

This module owns the import, because every capability of RAM needs it and none of them more than the others. It knows no other module.

### What other modules may call

| Function | Does | First used by |
|---|---|---|
| `register({ name, schema, replace })` | A part of the published run: its name, its schema, and `replace(transaction, project, part, publish)`. `part` is undefined when the publish has none. `project` is `{ id, org_id, code }`, `publish` is `{ sequence, at, run }` | `06_usage` |
| `onCustomerChange(work)` | `work(transaction, project)`, when the list names another customer | `06_usage` |
| `findProject(code)`, `projectWithId(id)`, `projectsOfCustomer(organization)` | As in SIA. The start hands them to the access service. The first gives only projects that are shown | `04_user-access` |
| `publishOf(code)` | `{ run, at }` of the publish that RAM shows, or null. So a page can say how old it is, and that nothing was published | `06_usage` |
| `noticesOf(code)` | See [Notices](#notices) | `06_usage` |
| `begin()` | Called when the server listens. Looks at once, and again 10 seconds after each look. Gives the function that ends it | `start.mjs` |
| `look()` | One look. `begin` repeats it | Tests |
| `lostRows()` | For the nightly look | `start.mjs` |

## How each rule is kept

| Rule | How | Where |
|---|---|---|
| 01 Only from files | No route changes a project or a run | Contract |
| 02 The newest | `newest` of the exchange module. The marks of the files that were taken over are kept in memory, so each start reads them once more | Import |
| 03 Together | One transaction for the run and all its parts | Import |
| 04 Not readable | [Taking over](#taking-over) | Import |
| 05 First the list | The list is read before the runs in every round | Import |
| 06 Approved projects | `is_active` of `project` | Import, `findProject` |
| 07 Customer | `organizationNamed` of the access service, `ownerId` without a name | Import |
| 08 No folder | The round ends, and nothing is changed | Import |

## Details worth fixing now

### Taking over

**Nothing before the first person:** while RAM has no own organization, a round does nothing. Otherwise the own company would be added as a customer, and the command for the first person would fail. This was tried. Story 42 tests RAM that was started before its first person.

A round, 10 seconds after the end of the one before. The first one begins when the server listens. It is a plain timer and no job, as agreed with story 7.

1. **The list,** when its mark is new: in one change, projects are added, changed, switched on, or switched off when they are archived or not there any more.
2. **Each run,** when its mark is new and its project is shown: read, check with its schema, check each registered part with its own schema, then in one change `published_run` and `replace` of every module. A part that nobody registered is ignored.
3. **When something is wrong,** nothing of this file is taken over. Its mark is kept with the reason, for the notice, so the same file is not read again before the next start. Only what can change without a new file is tried in every round: a project that is not in the list yet, a file that is gone, a folder that cannot be reached, and a save that the database cannot do at the moment, for example because the disk is full.
4. **When the folder does not answer** for 5 seconds, or a file for 30, this look ends with the notice about the folder. From the next look on this file fails at once until it answers, so the other projects have their turn.

- **`housekeeping`,** because it is an import and nobody did it in RAM. The check command lists it.
- **Between two files** the round gives way to requests. Reading and saving a file are two pauses, with a chance for requests in between. The [figures](#speed) are below.
- **At each start everything is read again.** So a new version of RAM fills the tables of a new capability by itself, and nobody has to publish again. It also means that the content of the file does not have to be stored.
- **An unknown project** is in the server log, and its run is tried again in the next round.
- **Restored projects:** the row and its published data stay while it is archived, so it comes back at once.
- **An archived project** that RAM never had is not added. A list that names a project twice counts as damaged.
- **An empty folder,** after the old one was lost: the notices about earlier files go, the data stays, and numbers can begin again.
- **Stopping:** the server waits for the round that is running, 10 seconds at most. After the reading of a file nothing new is saved.

### Notices

`noticesOf(code)` gives what the last round found, for every page of the project:

| Case | Kind | Text |
|---|---|---|
| Another format | bad | "Newer records cannot be read. They use format 2, and this RAM reads format 1. Update RAM, or publish again from a matching SIA. You see what was published before." |
| Damaged, or not fitting its schema | warn | "Newer records could not be read. You see what was published before." |
| The folder cannot be reached | warn | "RAM cannot look for newer records at the moment. You see what was published before." |

- **A problem with the list** concerns every project, so each of them gets it. `listShownProjects` gives it too: without any project the page then says that RAM cannot look, and not that no project is approved.
- They are kept in memory. After a start the first round finds them again.
- Without anything published before, the last sentence is left out.

### Signing in to RAM

The code of `04_user-access` is in `packages/`, and its tables are in the database of RAM already. Story 42 brought what was missing:

| Part | Change |
|---|---|
| `declare` of the activity service of RAM | Accepts `area`, only `people` or `platform`, and never together with a type. `write`: `platform` needs no person. Everything else stays: neither area nor type means people. None of them is on the activity page (RULE-ACT-22) |
| Setting `OWN_COMPANY` | Also for RAM, with the same name as in SIA. Without it RAM does not start any more, so every existing installation of RAM needs it before the update |
| Command `ram:first-person`, and `first-person` in the build of RAM | The same command with the modules of RAM |
| Contract | `contract-files.mjs` gets `04_user-access` for RAM. Its handlers move to `packages/server`, and SIA uses them from there |
| `modules.mjs`, `start.mjs` of RAM | Activity, access, dashboard, usage. `mayOpenSetup` is always no |
| Pages | `ram/browser/` with `sign-in.mjs`, `application.mjs` and the icon. `npm run ram` makes them first, as `npm run sia` does |
| `can.cost` | Comes with story 40 |

**People of a customer** cannot be invited to RAM before steps 2 and 6 of `04_user-access`. That design then also decides what happens to their roles when a project gets another customer. Until then nobody has such a role.

### What changes in the foundation

| Where | Change |
|---|---|
| `packages/stages.mjs`, new with story 40 | The names of the nine stages. Today they are only inside the activity service of SIA, which takes them from there then |
| `application.mjs` | What `connect` gives can have `begin()`, called when the server listens. It gives a function that ends it and can be waited for. RAM uses it for the import |
| `exchange.mjs` | The error for a format that is not known also has `format`, so the notice can name both. Today the number is only in the text |

### Pages

- `#/projects/<code>` is the overview. The first page is that of the project that was chosen last, otherwise the first one in the list.
- The project selector works as in SIA. It is a page part of this module, because RAM has no code of `02_run`.
- Coming back to the tab asks for the projects again. Nothing asks in between.
- Without a project the address is `#/no-project`. When a project came meanwhile, coming back to the tab opens it.
- With a notice and nothing published before, the page says "There is nothing to show yet", because nobody knows whether something was published. "Nothing published yet" is only for a project without a file.
- How the pages begin for somebody who is signed in is in `04_user-access`, for SIA and RAM.
- The links between SIA and RAM (GEN-12, RUN-06) come with the rest of this capability. They need an address of the other application in the settings.

| Feature | Who has it at first | Locked |
|---|---|---|
| `overview.read` | Every role in a project, platform admin | |

## What could be misused

| Misuse | Prevented by |
|---|---|
| Reading a project without a role | The project is in the address, and `check` answers 404 (S03-8) |
| Script text in a title or a purpose | Shown as text (S05-6) |
| A file that somebody else put into the folder | Only the accounts of the two servers may open it (ADR-003). Every file is checked before it is taken over |
| A file that keeps RAM busy | The exchange module has a largest size. The same file is read once |

## Speed

Measured on 31 December 2026 with the code of story 42, without HTTP, with 50 projects that have 6,000 entries of usage each. A request may wait at most 1 second (S07-1).

| Action | In all | Longest wait of a request meanwhile |
|---|---|---|
| Take over one project | 82 ms, slowest 100 ms | |
| All 50 projects for the first time | 9.1 s | 600 ms |
| All 50 projects after a start | 5.3 s | 233 ms |
| A look without anything new | 7 ms | 1 ms |
| A run with 2,000 chunks, 9.7 MB | 135 ms | 101 ms |
| A run with 2,000 chunks, 95.7 MB | 376 ms | 206 ms |
| All 50 projects get another customer in one list | 7.1 s | 7.1 s |

The last one is above the limit. This is an [open point](../../../03_coding/stories.md#open-points): it needs one customer with many large projects whose name is corrected.

## Order of building

Stories 42 and 43, together with [`06_usage`](../../06_usage/01_solution/solution.md#order-of-building).

**Tried on 30 December 2026,** in a copy outside the repository: these tables next to those of RAM, signing in, the example of the project list and of a published run with usage, written by the exchange module of SIA and read by that of RAM, `check` for a project that is there and for one that is not, and a file with an unknown format.

**Tried with stories 42 and 43:** the timer, stopping during a look, and both applications as processes of their own, from a pasted answer in SIA to RAM. An installation made with the code before was updated: every row stayed, there was a backup before, and after the command for the first person RAM showed what was published already.

**Not tried:** SIA and RAM on two computers.

## Decisions

Made by Rajesh Verma on 30 December 2026: what this first part contains, and that it is built with `06_usage`.

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The scope approved. The design itself is approved with its pull request | 30 Dec 2026 |
