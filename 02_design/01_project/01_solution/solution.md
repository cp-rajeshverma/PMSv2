---
title: "Project setup solution"
template: solution-design
capability: 01_project
status: final
created: 2026-12-26
updated: 2026-12-26
sources:
  - ../../../01_mockup/01_project/02_brd/BRD.md
  - ../../../01_mockup/01_project/01_ux/EXPERIENCE.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Project setup solution

How SIA builds what the [project setup BRD](../../../01_mockup/01_project/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open.

| Part | File |
|---|---|
| Tables | [tables.sql](tables.sql) |
| API | [api.yaml](../02_contracts/api.yaml), with an example of every answer in `examples/`. Parts shared by all APIs are in [common.yaml](../../00_foundation/05_contracts/common.yaml) |
| Project list for RAM | [project-list.schema.json](../02_contracts/project-list.schema.json), [example](../02_contracts/examples/project-list.json) |

## Parts

```mermaid
flowchart LR
  P[Setup pages] --> A[Routes]
  A --> S[Project service]
  S --> D[(project tables)]
  S --> G[Suggestions]
  S --> F[Folders module]
  S --> L[Library module]
  S --> Y[Activity service]
  S --> C[Access service]
  S -- job --> X[Exchange: project list for RAM]
  R[Run module, built on top] -- registers for archiving --> S
```

**Project service** holds every rule. **Suggestions** is a pure function: text and choices in, suggestions out. It uses no model.

### What other modules may call

| Function | Gives | First used by |
|---|---|---|
| `requireApproved(code)` | The project, or an error | `02_run` |
| `snapshot(code)` | Revision, its version, when it was saved, packs with their revisions | `02_run`, to record the configuration of a run |
| `outputFolder(code)` | The checked path | Every stage that writes documents |
| `onArchive(fn)` | Calls `fn` inside the archiving transaction | `02_run`, to deactivate the active run |

A module never calls one that is built later (S01-4). That is why the run module registers for archiving, and the project module does not know runs.

### What it needs from the foundation

These parts do not exist yet. They are built before the first story of this capability.

| Part | Needed here | Its own design |
|---|---|---|
| Access | Who is signed in; role in a project; may this person create a project | `04_user-access`, basic part |
| Activity | `write(transaction, entry)` | `03_activity-log`, writing part |
| Library | Domains, sub-domains, regions, data types and packs, each with the words, domains and regions it matches | `08_configuration`; the loading part comes first (AD-14) |
| Folders, jobs, exchange | As in AD-6, AD-10 and AD-11 | Foundation in `03_coding/00_foundation/` |

## Data

```mermaid
erDiagram
  project_project ||--|{ project_revision : "is described by"
  project_revision ||--o{ project_choice : "has ticks"
  project_project ||--o{ project_approval : "went through"
```

- `project_project` holds identity and status. `project_revision` holds what was entered. `project_approval` holds every step of the approval and is only added to.
- "Save" changes the current revision. When that revision is approved, and always with "Save as revision", SIA copies it to the next number and changes the copy. `2` in the table is `r0.2` for people.
- `version` of the project goes up with every change, also of its revision, and is what the browser sends back (AD-9).
- The title of the current revision is also kept in lower case, with single spaces, in `title_key`. The database refuses a second one.

**Personal data (S04-9):** who changed, sent and approved a project (internal number of the person); the name of the compliance owner; folder paths, which may contain a name. The description could hold more, so its hint asks for what the application does, not for names.

## How each rule is kept

"DB" means that the database refuses it too, even if the code has a mistake.

| Rule | How | DB |
|---|---|---|
| 01 Title | Compared through `title_key`; archived projects count | Yes |
| 02 Code | See [Suggesting a code](#suggesting-a-code) | Yes |
| 03 Code is fixed | The save request has no field for it | Yes |
| 04 Description | Length in the contract | Yes |
| 05 A person decides | Suggestions are a separate request that saves nothing | – |
| 06 When a pack is suggested | [Suggesting packs](#suggesting-domains-and-packs) | – |
| 07 A decision is kept | Removed packs are stored as `pack_removed` and sent with each suggestion request | – |
| 08 Packs are checklists | `not_covered` in the answer; fixed text on the page | – |
| 09 Default folder | [Default folders](#default-folders) | – |
| 10 One repository each | Real paths of all projects are compared: same, inside or above. Both folders of every project count, also archived ones. The folder of the platform is that of the running code, the database, the backups and the exchange, not a clone of its repository in the workspace | Same folder only |
| 11 Folders on the server | Every path goes through the folders module (AD-11) | – |
| 12 Folders of the server only | The page has no other way to choose a folder | – |
| 13 Output folder | Not the repository and not above it. Writing goes only through the folders module | – |
| 14 Complete before sending | The service lists what is missing. The folder check runs again when sending | – |
| 15 Locked in review | Service | Yes |
| 16 Own project | Allowed. The activity entry says "own project" | – |
| 17 Change after approval | An approved revision cannot change; the next save copies it | Yes |
| 18 Two ways to save | `save: update` or `revision` | – |
| 19 Who archives | Roles of the route; not while in review | – |
| 20 What archiving does | `status_before` keeps the way back; `onArchive`; nothing can be deleted | Yes |
| 21 Compliance owner | Optional text | – |
| 22 Standard folders | [Creating folders](#creating-folders) | – |

## Details worth fixing now

### Suggesting a code

First letters of the words, then the next consonants of the last word, up to three letters. If that code is taken, one more of those consonants is added, up to six letters. If it is still taken, SIA suggests nothing and the person enters one.

### Suggesting domains and packs

- **Domain:** whole words of title and description are compared with the words of each domain, also with an added "s". The two domains with the most words are suggested. If equal, the order of the library decides.
- **Pack:** a domain or a data type matches, and the region matches when the pack names regions. Without a region the pack is suggested with "check the region".
- **Tick:** a suggested pack is ticked unless its id is in `packs_removed`. A saved pack that no longer matches stays ticked in the group "chosen earlier".
- The page asks 300 ms after the last key. A late answer to an older request is ignored.

### Default folders

- `<workspace>\<customer>\<title>` in lower case. Accents are removed, everything except letters a–z and digits becomes a hyphen, and each name has at most 60 characters.
- Names that Windows reserves, such as `con` or `nul`, get `-project` added.
- If nothing is left of the title, the code is used. If nothing is left of the customer, there is no default and the person chooses a folder.
- If the default is already used by another project, the code is added: `shop-orders-sho`.

### Creating folders

1. The save is written to the database. This is what counts.
2. SIA creates missing folders. A repository folder that SIA created, or that is empty, gets `01_mockup`, `02_design`, `03_coding` and `docs`. One that holds only some of these, all empty, is completed: an earlier attempt ended halfway.
3. The project keeps the real paths. If one leads somewhere else later, every access is refused.
4. If that fails, the project stays saved, the folder line says what went wrong, and sending for approval is off until the check passes.

### Customer and people

- Every save tells the access service code, title and customer (`placeProject`), in the same transaction. Creating a project also makes the creator its project admin (`addProjectAdmin`).
- Access refuses two cases, and the page shows the message at the field Customer: the customer changes while its people have a role in the project, or a person from a customer creates a project for another company or for none. More in [user access](../../04_user-access/01_solution/solution.md#customer-of-a-project).

### Project list for RAM

Approving, archiving, restoring, and a new title or customer of an approved project start a job that writes the complete list. RAM uses it to take archived projects out of its selector. A project appears in RAM when its first run is published. The number of the list is the highest one in the exchange folder plus 1. These jobs run one after the other, so no number is used twice.

### Checking the output folder

Only a real attempt shows whether SIA can write in a folder. If the output folder exists, the check writes an empty file and removes it at once. If not, the line says that SIA will create the folder.

## What could be misused

| Misuse | Prevented by |
|---|---|
| A project admin approves their own project | Only a platform admin has the route (RULE-PRJ-16 allows it for that role) |
| Someone opens a project of another customer by typing its code | 404, the same answer as for an unknown code (S03-8) |
| The folder list shows names of other customers | Folders of projects a person may not open are left out, and so is a customer folder that holds only those |
| A path with `..`, a link or a network address leads out of the workspace | The real path is checked on every access, not only at setup (AD-11) |
| A folder is replaced by a link after the check | The same: checked again before every write |
| A network address makes SIA contact a computer of the person's choice | Refused before anything is contacted, except the share of the workspace |
| Trying titles, codes or folders to find out about other projects | The answer only says "already used", without a name. This remains visible and is accepted |
| Script text in a title or description | Shown as text everywhere (S05-6) |
| Instructions for a model hidden in the description | The prompt marks project text as data (S05-9) |

## Order of building

Each step can be shown and tested on its own.

1. Create, list and save a draft, with activity entries and conflict check.
2. Suggestions for code, domains and packs.
3. Folders: default, list, check, create.
4. Send, withdraw, send back, approve; revisions.
5. Archive, restore, and the project list for RAM.

**Tried on 26 December 2026:** the tables on Node.js 26.15.1, with allowed and refused changes for every "Yes" above; all examples against the contract.

## Open questions

None.

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Described in |
|---|---|
| One shared database, and a dedicated one for a customer who asks | [ADR-006](../../00_foundation/04_adr/ADR-006-one-database-for-all-projects.md) |
| A person copies approved documents from `sia/` into the lane folders of the project. SIA writes only in `sia/` | RULE-PRJ-13 |
| A platform admin may create projects, and anyone who is project admin of a project or was invited as one. The creator becomes its project admin | Access service, `04_user-access` |

Changed after approval, on 26 December 2026, as approved by Rajesh Verma with the design of `04_user-access`: [customer and people](#customer-and-people), and the customer in the project list for RAM.

Changed on 27 December 2026, as approved by Rajesh Verma with story 7 of the coding foundation: what the folder of the platform is, half-made repositories, the number of the project list, and [checking the output folder](#checking-the-output-folder).

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
