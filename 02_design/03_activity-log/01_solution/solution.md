---
title: "Activity log solution"
template: solution-design
capability: 03_activity-log
status: final
created: 2026-12-26
updated: 2026-12-30
sources:
  - ../../../01_mockup/03_activity-log/02_brd/BRD.md
  - ../../../01_mockup/03_activity-log/01_ux/EXPERIENCE.md
  - ../../02_run/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Activity log solution

How SIA and RAM build what the [activity log BRD](../../../01_mockup/03_activity-log/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open.

| Part | File |
|---|---|
| Entities | [tables-sia.sql](tables-sia.sql), [tables-ram.sql](tables-ram.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API | [api-sia.yaml](../02_contracts/api-sia.yaml), [api-ram.yaml](../02_contracts/api-ram.yaml), with an example of every answer in `examples/` |
| History for RAM | [published-activity.schema.json](../02_contracts/published-activity.schema.json), [example](../02_contracts/examples/published-activity.json). It is the part `activity` of a [published run](../../02_run/02_contracts/published-run.schema.json) |

## Parts

```mermaid
flowchart LR
  subgraph SIA
    M[Every module] -- write --> S[Activity service]
    P[Activity page] --> S
    S --> D[(activity entities)]
    R[Run module] -- "asks for the history" --> S
    S --> G[Folders module: commits]
  end
  R -- published run --> X[Exchange] --> I[RAM: import]
  subgraph RAM
    I --> T[Activity service] --> E[(activity entities)]
    N[Every RAM module] -- write --> T
    Q[Activity page] --> T
  end
```

The activity module calls no other capability. Every module uses it, so a call back would be a circle (S01-4). What it needs from others is handed to it: the person and role with each entry, and the functions below at start.

### What other modules may call

| Function | Does | In | First used by |
|---|---|---|---|
| `declare(actions)` | Makes the actions of a module known at start, see [Writing](#writing) | Both | Every module |
| `write(transaction, entry)` | Adds one entry | Both | `01_project` |
| `ofRun(project, run, count)` | The latest entries of a run, for its page, as `{ at, by, role, text }`. `project` is its id, `run` its number. An entry by SIA itself has the role "by itself" | SIA | `02_run` |
| `ofPerson(person, projects, page)` | History of access | Both | `04_user-access` |
| `freeze(transaction, publish)`, `complete(publish, part, { signal })` | The part for RAM, see [Publishing](#publishing). `publish` is `{ sequence, at, project: { id, org_id, code }, run, earlier: [{ run, sequence }] }`. `complete` adds the commits. It can run again after a stop of the server | SIA | `02_run`, with its `register` |
| `replacePublished(transaction, project, part)` | Takes over what SIA published | RAM | Import |
| `customerChanged(transaction, project, organization)` | Changes `org_id` of commits, publishes and, in RAM, published entries. Built in SIA, in RAM it comes with the import | Both | `01_project`, in RAM the import |

| Handed over at start | By | Until then |
|---|---|---|
| The account that belongs to an email, with name and role in the project | `04_user-access` | Commits show the name from the repository |
| Working sessions of a project, for given runs up to a given time | `06_usage` | RAM shows no working sessions |

## Data

```mermaid
erDiagram
  activity ||--o{ activity_publish : "was the newest one at"
  repository_commit }o--|| project : "found in its repository"
  published_activity }o--|| project : "RAM only, replaced by each publish"
```

The lines show meaning. They are not foreign keys.

- **An entry is one row that explains itself.** Name, role, project code and run number are in it as they were at that moment. So it stays readable when the run is deleted, the account deactivated or a name corrected.
- **Two sentences.** `text` is for the team: "validated journey UJ-02". `ram_text` is for readers of RAM: "Journey UJ-02 was validated". An entry without `ram_text` never leaves SIA.
- **Order is the number of the entry**, not the time, so entries of the same second keep their order.
- **An entry has `created_at` and `created_by`** and no columns about a change, because nothing changes it (S04-4).
- **Configuration is not stored as a mark.** It is every entry in the areas Project setup and Templates, packs and models, so the filter cannot miss one.

**Personal data (S04-9):** name, role and internal number of the person who acted, and of the person whose access changed; name of the author of a commit. The email of a commit is used to find the account and is not stored.

## How each rule is kept

All rules are in the service (ADR-010). The last column names the function that decides. Each has a test that sends the forbidden request.

| Rule | How | Where |
|---|---|---|
| 01 One action, one entry | The service of the module writes one entry for each run, project or person it affects | `write`, called by the module |
| 02 Together | [Writing](#writing): a change without an entry is taken back | `change` of the foundation |
| 03 Written by the application | No request writes, and no function changes or deletes, see [Writing](#writing) | Store, check command |
| 04 Role of the moment | Access names the role with each request, see [user access](../../04_user-access/01_solution/solution.md#checking-a-request) | `check` |
| 05 Without a person | No person and no role; a reason is then needed | `write` |
| 06 Values | `changed` holds field, before, after. Only declared fields are accepted | `write` |
| 07 Reasons | `reason`; an action can be declared as needing one | `write` |
| 08 Not recorded | Reading changes nothing. Sessions are housekeeping, see [Writing](#writing) | `housekeeping` |
| 09 Refused actions | The transaction is taken back, and the entry with it. The wait after wrong passwords is an action of its own | `change` of the foundation |
| 10 Never in an entry | Only declared fields. A test searches all entries after a full run (BR-ACT-12) | `write`, test |
| 11 How long | Nothing removes entries | – |
| 12 Deleted run | The number stays. "Deleted" is known from the entry of the deletion itself | `deleteRun`, `listActivity` |
| 13 Name of a person | Stored with the entry | `write` |
| 14 Who sees what | Without `activity.read_people` the area People is left out, in list, search and counts | `listActivity` |
| 15 Whole platform | A route of its own, for platform admins | `check` |
| 16 Order and time | Number of the entry. UTC in the answer, the page shows the person's time zone | `listActivity` |
| 17 When | RAM changes its copy only with a publish | `replacePublished` |
| 18 Which runs | [Publishing](#publishing) | `freeze` |
| 19 Six types | One type for each action, declared once | `declare` |
| 20 Commits | [Reading commits](#reading-commits) | `complete` |
| 21 Working sessions | The contract has no place for tokens or cost. The start is a field of its own, so the page can show it in the person's time zone | `freeze` |
| 22 Never in RAM | People and platform cannot have a type for RAM. In RAM, entries about people have none | `declare`, `write` |

## Details worth fixing now

### Writing

Each module declares its actions once, at start:

| Declared | Example |
|---|---|
| Action, area | `run_publish`, Runs. An action that is possible in every stage has the area "stage", and each entry says which stage |
| Type for RAM, or nothing | Status change. Each entry then brings the sentence, "RUN-003 was published" |
| Fields that may appear under "What changed" | Status |
| Whether a reason is needed | No |

- `write` refuses an action, a field or a missing reason that does not fit, and a sentence for RAM that is missing or was not declared. A module cannot invent a type for RAM in passing.
- **A test goes through all declared actions** and fails when one has no test of its own. This is how the [list of recorded actions](../../../01_mockup/03_activity-log/02_brd/BRD.md#recorded-actions) stays complete (BR-ACT-01).
- The foundation offers two ways to change data. `change` takes everything back when no entry was written. `housekeeping` needs none and may be used only for jobs, sessions and imports. The check command lists every use of it.

**How entries stay as they are.** The database has no protection of its own (ADR-010). Four things in the code take its place:

1. The store of this module has one statement that writes to `activity`: a plain `INSERT` without a number. No function changes or deletes.
2. The database module of the foundation refuses every statement that changes, replaces or deletes rows of `activity`, before SQLite runs it. A script of an update is not refused, so point 3 looks at the scripts too.
3. The check command reads all SQL of the product, scripts included. It fails when another statement changes, replaces or deletes rows of `activity`, or when another module writes there.
4. `write` checks what the tables no longer check: an entry without a person has a reason, a person has a role, and a sentence for RAM comes with its type and its project. A sentence has at most 300 characters, a reason 1,000. Ids and the number of a run are whole numbers above 0, and a value like 0 or an empty text is refused, not saved as if it were left out.

The stories that first write to `activity_publish`, `repository_commit` and `published_activity` also keep the rules for these rows in the service, each with a test: sequence and position are above 0, the form of a hash, at most 300 characters of text, the entry in `last_activity_id` exists, and only a working session has a start.

### Features

| Feature | Who has it at first | Locked |
|---|---|---|
| `activity.read` | Every role in a project, platform admin | |
| `activity.read_people` | Project admin, platform admin | Rule 14 |
| `activity.read_platform` | Platform admin | Rule 15 |

`activity.read_people` has no route. It decides whether list, search and counts contain the area People. RAM has only `activity.read`.

### Reading in SIA

- **Search** compares each word with one column that holds person, role, both sentences, reason, area, project, run and item in lower case.
- **Areas and runs** in the two lists come from what this person may see, without the other filters. A value in the address that has no entries is ignored, and the answer says which filters were used.
- **Links:** the server says for each entry whether this person can open the item. A document can be opened while its run exists; the project only by its admins.

### Publishing

RAM takes only the newest file (AD-6). If RAM was stopped, it never sees the ones in between. So **every publish brings the complete history**, and RAM replaces its copy.

```mermaid
sequenceDiagram
  participant R as Run module
  participant A as Activity service
  participant G as Repository
  participant X as Exchange folder
  R->>A: write "published the run"
  R->>A: freeze, with the publishes that were written before
  A->>A: note the newest entry for this publish
  A-->>R: entries for RAM
  Note over R: transaction ends, person gets the answer
  R->>A: job: add commits
  A->>G: read, 10 seconds at most
  A-->>R: commits, or none
  R->>X: write the file
```

| Entries | Included |
|---|---|
| Without a run | All up to now |
| Of the run that is published | All up to now |
| Of a run published earlier | Up to its last publish that was written. What happened in it later was never published by anyone |
| Of any other run | None |

A failed publish does not count: RAM never showed it.

### Reading commits

- The folders module runs the installed Git in the project's repository and reads the branch that is checked out: number, time, author and first line, without merges, the newest 5,000.
- New commits are stored. The history in RAM therefore stays when the repository is moved, cannot be read or was rewritten.
- If reading fails, the file is written with the commits known so far. The run page then shows the notice "RAM has no new commits, because the repository could not be read."
- **A repository is not trusted.** Its own settings can name programs that Git starts, even for a plain `git log`. This was tried, and a program from the repository did run. SIA therefore switches off signatures, hooks, file watching, loading from the network and questions with every call. The same trial then started nothing.

### History in RAM

The page joins the published entries with those made in RAM, by time. At the same second, entries made in RAM come first. "Refresh failed" is the notice that every page of RAM shows, and belongs to the import.

## What could be misused

| Misuse | Prevented by |
|---|---|
| Changing or deleting an entry to hide something | No route, no function, and a check of all SQL, see [Writing](#writing). Someone with access to the database file can do it; this is accepted in the BRD |
| A team member finds out about roles through search or numbers | People are left out before searching and counting |
| Reading the log of another project | Project in the address and in every query; 404 |
| Script text in a purpose, a reason or a commit | Shown as text everywhere, also in RAM (S05-6) |
| A repository that starts a program on the server | [Reading commits](#reading-commits) |
| A commit under the name of someone else | Git does not prove who wrote a commit. RAM shows it as type Commit, and it counts for nothing |
| A file for RAM with more than intended | The contract is checked before writing. It has no field for email, tokens or cost |

## Speed

Tried on 26 December 2026 with Node.js 26.15.1 and 1,000,000 entries, 20,000 for each of 50 projects, 335 MB, on the development computer:

| Action | Middle value | Slowest |
|---|---|---|
| First page of a project, with the count | 31 ms | 43 ms |
| Last page of a project | 175 ms | 185 ms |
| Search with two words in a project | 157 ms | 167 ms |
| Latest entries of a run | 0.1 ms | 0.5 ms |
| Search in the whole platform, nothing found | 697 ms | 700 ms |
| Freeze the history of a project: 3,810 entries, 852 KB | 24 ms | 27 ms |
| Write one entry | 0.6 ms | 8 ms |

The slowest search is within the target of 1 second, but other requests wait meanwhile. This is accepted, because only platform admins can start it and the log needs years to reach this size. A search index is added when a measurement on the live server asks for it (S07-6).

These times are from the tables before 28 December. The indexes are the same, so they are not measured again before step 2.

## Order of building

1. Foundation, before the first story of `01_project`: tables, `declare`, `write`, and the change that needs an entry. SIA and RAM. Built, and changed to these tables by a new script.
2. Activity in SIA: list, filters, pages, whole platform; latest entries on the run page (`ofRun` is built, with story 26).
3. History for RAM without commits: freeze, contract, import, page in RAM.
4. Commits.
5. Working sessions, from the entries of `06_usage`. They need step 3.

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| RAM shows the commits of the branch that is checked out, without merges, the newest 5,000 | [Reading commits](#reading-commits) |

On 27 December 2026, with the coding of the writing part:

| Decision | Described in |
|---|---|
| An action that is possible in every stage is declared once, and each entry says which stage | [Writing](#writing) |
| Only the type for RAM is declared. The sentence comes with each entry, because it names the item | [Writing](#writing) |

On 28 December 2026:

| Decision | Described in |
|---|---|
| The activity log has no triggers either. The service alone protects its entries | [Writing](#writing) |

With it: new names and columns of the tables, and features instead of roles.

Changed on 30 December 2026, as decided by Rajesh Verma with `06_usage`: working sessions come after step 3, and what the activity service of RAM [accepts](../../07_dashboard/01_solution/solution.md#signing-in-to-ram) from modules that both applications share.

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 28 December approved | 28 Dec 2026 |
