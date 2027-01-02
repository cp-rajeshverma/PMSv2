---
title: "sdlcpipe architecture"
template: arch-spine
status: final
created: 2026-12-26
updated: 2026-12-31
sources:
  - ../../../docs/feature-list.md
  - ../../../01_mockup/00_foundation/EXPERIENCE.md
  - ../../../01_mockup/00_foundation/ux-system-siaram.md
  - ../../../01_mockup/01_project/02_brd/BRD.md
  - ../../../01_mockup/02_run/02_brd/BRD.md
---

# sdlcpipe architecture

## Table of Contents

- [Context](#context): what is settled, size, qualities
- [Design and boundaries](#design-and-boundaries): the parts and what each owns
- [Boundaries for AI models](#boundaries-for-ai-models)
- [Rules every capability follows](#rules-every-capability-follows): AD-1 to AD-14
- [Conventions](#conventions)
- [Technology](#technology): versions
- [Structure and operations](#structure-and-operations): folders, deployment, backup, data
- [Contracts](#contracts)
- [Capabilities](#capabilities): which rules matter where
- [Left to later](#left-to-later)
- [Open questions](#open-questions)
- [Approval](#approval)

## Context

SIA runs the software lifecycle of an application in small chunks. RAM shows and judges what SIA publishes. This document fixes only what two people building separately could get incompatibly wrong. Everything else belongs to the design of a capability, in `02_design/<capability>/`.

Approved on 26 December 2026.

**Already decided**

| Decision | Source |
|---|---|
| HTML, CSS and JavaScript in the browser, Node.js on the server | [UX decisions](../../../01_mockup/00_foundation/ux-system-siaram.md#decisions) |
| SQLite on the server for everything that counts. LowDB in the browser for settings and unsaved text | [UX decisions](../../../01_mockup/00_foundation/ux-system-siaram.md#decisions) |
| SIA and RAM are deployed separately and share no pages, code at run time or data files | [Separate applications](../../../docs/feature-list.md#sia-and-ram-are-separate-applications) |
| Rules, prompts, scoring and keys stay on the server | [Handoffs](../../../01_mockup/00_foundation/ux-system-siaram.md#artifacts-and-handoffs) |
| All project folders are on the server, inside one workspace | [Project BRD](../../../01_mockup/01_project/02_brd/BRD.md#business-rules) |

**Size it is built for:** up to 50 people, 20 at the same time; 50 projects; 20 runs for each project; 2,000 chunks for each project. One server computer for each application is enough. Nothing here is built for more.

**Qualities it must reach**

| Quality | Target |
|---|---|
| Speed | A page or a save answers within 1 second for 95 of 100 requests. Model calls are not included |
| No lost work | After a crash, everything a person saw confirmed as saved is still there |
| Recovery | After the loss of the server, at most 24 hours of work are missing, and service is back within 4 hours |
| Independence | Stopping RAM changes nothing in SIA, and the other way round, except the date of the data |

## Design and boundaries

Each application is **one Node.js process with modules inside, one for each capability**. There are no separate services, no message broker and no cache. At this size they would add work and failures without a benefit.

```mermaid
flowchart LR
  subgraph S[SIA server]
    SB[Browser pages] --> SA[API]
    SA --> SM[Capability modules]
    SM --> SD[(SIA database)]
    SM --> SF[Folders module]
    SM --> SL[Model module]
  end
  subgraph R[RAM server]
    RB[Browser pages] --> RA[API]
    RA --> RM[Capability modules]
    RM --> RD[(RAM database)]
  end
  SF --> P[Project folders]
  SL --> M[Model providers]
  RM --> RF[Folders module]
  SF -- writes --> X1[Exchange folder: from SIA]
  X1 -- reads --> RF
  RF -- writes --> X2[Exchange folder: from RAM]
  X2 -- reads --> SF
```

| Part | Owns | May use |
|---|---|---|
| Browser pages | How things look; unsaved text | The API of its own application only |
| API | Sign-in check, input check, answer format | Modules |
| Capability module | Its rules and its tables | Services of other modules, never their tables |
| Folders module | Every access to project folders and the exchange folder | The server's file system |
| Model module | Every call to a model provider | The network |
| Exchange folder | Published files. Each side writes only its own half | – |

A module may use a module with a lower or equal build order. It never uses one that is built later.

## Boundaries for AI models

- **A model only writes text.** It has no tools, no access to files or the database, and never decides a status. Code checks the answer, and a person saves it.
- **One path for both modes.** Copy and paste and API key use the same chunk definition, prompt, reading of the answer and checks. Only the way the answer arrives differs.
- **Answers are not trusted.** They are read strictly, shown as text and never run or inserted as HTML. The one exception is a mockup of `09_discovery`: it is shown as a page of its own in a frame, in which nothing can run, be loaded or be sent, see [its design](../../09_discovery/01_solution/solution.md#showing-a-mockup-safely).
- **When a call fails:** at most two more attempts, then the next model in the routing rules, then copy and paste. Work never depends on a provider being available.
- **Limits:** every call has a time limit and a largest prompt size from the model profile. One person runs one call at a time.
- **Keys** are read from the server's environment by name, in variables that begin with `SIA_KEY_`. They are never stored, logged or sent to the browser ([ADR-013](../04_adr/ADR-013-calls-with-the-official-package.md)).
- **Money:** a call starts only when its highest possible cost fits into the monthly limit of the project.
- **Project data leaves the server only in a prompt.** The page shows which provider receives it before the call.

## Rules every capability follows

### AD-1 — Two applications, nothing shared at run time

- **Applies to:** everything
- **Prevents:** SIA breaking because RAM changed
- **Rule:** SIA and RAM each have their own process, database, sign-in and copy of shared packages (theme, contract checks). A script compares the copies. Neither calls the other over the network.

### AD-2 — A module owns its tables

- **Applies to:** all server code
- **Prevents:** two capabilities changing the same data in different ways
- **Rule:** only the owning module reads or writes a table. Others call its service. A table is named after its entity, for example `project`, `run`. The script that creates it says which module owns it.

### AD-3 — The server decides, the browser shows

- **Applies to:** all pages
- **Prevents:** rules that exist twice, and valuable logic in a readable script
- **Rule:** every answer of the API includes what this person may do now, and the reason when something is off. The browser holds no rule about roles, statuses, checks or suggestions. Suggestions and checks are requests to the server. Browser scripts are minified, without source maps, and sent only after sign-in; the sign-in page has its own small script.

### AD-4 — SQLite is the truth, one process writes

- **Applies to:** all stored data
- **Prevents:** damaged or contradicting data
- **Rule:** each application has one database file, opened by one server process. A change is one transaction. Changes run one after the other. Business rules are in the service of the module, and the database holds entities only. Structure changes are numbered scripts that run once at start, after a backup.
- **Records:** [ADR-001](../04_adr/ADR-001-sqlite-in-node.md), [ADR-010](../04_adr/ADR-010-database-holds-entities-only.md) for where rules are, and for the shared and the dedicated database [ADR-006](../04_adr/ADR-006-one-database-for-all-projects.md)

### AD-5 — Document text lives in the database, files are copies

- **Applies to:** every stage, review, compare, publish. The tables belong to the run module, see [ADR-007](../04_adr/ADR-007-run-module-holds-documents.md)
- **Prevents:** a file and a status that disagree
- **Rule:** the text of each chunk and revision is stored in SQLite. After a save, SIA writes the document to the output folder as a Markdown file. SIA does not read these files back as the truth. If a file was changed by hand, SIA says so and does not overwrite it until a person chooses.
- **Folders:** `<output folder>/runs/<run>/<document id>-<revision>.md`
- **Record:** [ADR-002](../04_adr/ADR-002-document-text-in-database.md)

### AD-6 — SIA and RAM exchange numbered files

- **Applies to:** publishing, go or no-go decisions
- **Prevents:** RAM showing a mix of old and new, or SIA waiting for RAM
- **Rule:** a publish is one complete JSON file with the next number. It is written under a temporary name and then gets its own, so it appears complete or not at all. A published file is never changed. The reader takes the highest number, checks format and content, and copies it into its own database. A file it cannot read is reported, and the last good data stays.
- **What SIA writes:** published runs, and the list of approved and archived projects (code, title, customer, status), so that an archived project leaves RAM and people of a customer get roles only in its projects. **What RAM writes:** go or no-go decisions.
- **Record:** [ADR-003](../04_adr/ADR-003-exchange-by-files.md)

### AD-7 — Closed unless opened

- **Applies to:** every request
- **Prevents:** a hidden button being the only protection
- **Rule:** the server refuses a request unless the route names a feature and the person has a role with this feature in that project. Which roles have a feature is data. The session is a cookie that scripts cannot read and other sites cannot send. Passwords are stored as salted `scrypt` hashes. A request that changes something must come from the application's own address.

### AD-8 — No change without a log entry

- **Applies to:** every change
- **Prevents:** a change nobody can explain
- **Rule:** the change and its activity entry are in the same transaction. The entry holds person, role, project, run, action, item and time. Entries are never changed or deleted. What an activity used is recorded in `06_usage`, a record of its own (S06-1), and has no second entry.

### AD-9 — Nobody overwrites someone else

- **Applies to:** every change to an existing item
- **Prevents:** a lost update when two people work on the same item
- **Rule:** the browser sends the version it saw. If the item changed since, the server refuses and answers who changed it and when. The typed text stays in the browser.

### AD-10 — Slow work runs in the background

- **Applies to:** model calls, writing files, publishing, backups
- **Prevents:** pages that hang, and work lost at a restart
- **Rule:** slow work is a job in the database with status, attempts and last error. The request that starts it answers at once. After a restart, open jobs continue. A model call that was running is marked as failed instead, because repeating it costs money.

### AD-11 — One door to the file system

- **Applies to:** project folders, exchange folder
- **Prevents:** reading or writing outside the agreed folders
- **Rule:** only the folders module touches files in the workspace and the exchange folder. It resolves links and checks the real path on every access, not only during setup: it must be inside the workspace, and exactly the path that the project keeps. Links below an output folder are refused.
- **What it may write and delete:** SIA in output folders and in `from-sia`, RAM only in `from-ram`. RAM has no workspace. The one exception is creating a missing project folder with its standard folders. It deletes only files that it wrote, and a folder of a run when it is empty.
- **Not covered:** files of the installation itself, which are the database, its backups and the build. The check command has the list of server files that may use the file system.

### AD-12 — The browser keeps little

- **Applies to:** all pages
- **Prevents:** data that exists only on one computer, and confidential text left behind
- **Rule:** one small script, `keep`, is the only code that stores data in the browser. It holds settings, and unsaved text for each person and item. Unsaved text is removed when it is saved or discarded, or after 7 days. Signing out asks first if there is any.
- **Record:** [ADR-004](../04_adr/ADR-004-lowdb-in-browser.md)

### AD-13 — Open questions, decisions and risks are records

- **Applies to:** every document
- **Prevents:** questions hidden in the text of documents
- **Rule:** a question has a record with document, text, owner, answer used for now, what it blocks, date and status. The document shows it from there. Published runs contain these records, so RAM can list them together (TRC-05, DSH-17). The run module holds the questions of all documents, see [ADR-012](../04_adr/ADR-012-run-module-holds-open-questions.md).
- **Whose record it is:** a record belongs to exactly one project, the application that is being built with sdlcpipe. Until SIA runs, questions and decisions about sdlcpipe itself stay in the documents of this repository: open questions in the document that raises them, decisions in `03_decisions/` of a capability or in `04_adr/`. After that, sdlcpipe is the project SIARAM like any other, and new ones are its records.

### AD-14 — The library fills the database once

- **Applies to:** domains, regions, data types, questions of a stage, templates, compliance packs, rubrics, metrics
- **Prevents:** two versions of the same template in force
- **Rule:** files in `library/` are loaded when the platform is installed, or when a new version is imported after a platform admin decided so. After that the database is the truth. What a person changed on a page is never overwritten by an import without a decision. Every item has revisions, and a run records which ones it used.

## Conventions

| Topic | Convention |
|---|---|
| Ids | People see `SIARAM`, `RUN-003`, `SIARAM-BRD-PROJECT`, `r0.3`. Tables also have an internal number, which never leaves the server |
| Table and column names | Lower case with underscores, singular: `project`, `started_at` |
| Tables | `STRICT`, without foreign keys and triggers. The same columns for organization, active and who changed it (S04-4) |
| Time | Stored in UTC as `2026-12-26T10:30:00Z`. Shown in the person's time zone |
| Money | Whole millionths of a US dollar, never a decimal fraction |
| Addresses of the API | `/api/v1/projects/SIARAM/runs/RUN-003` |
| Answers of the API | JSON with `data` and `can` (allowed actions, with a reason when off) |
| Errors | JSON with `code`, `message` in plain words, and `fields` when a field is wrong. 400 wrong input, 401 not signed in, 403 not allowed, 404 not found or not visible, 409 changed by someone else, 422 rule not met, 500 a mistake of the server, 503 something is not available |
| Request key | A `POST` that creates has the header `Request-Key`. The key, a hash of the content and the first answer are saved in the same transaction as the change, for 24 hours. The same key with other content is refused with 422 |
| Requests without a person | A page that asks again by itself sends the header `Unattended: 1`. Such a request does not keep the session alive |
| Whose page it is | Every request of a page has the header `Page-Person` with the code of the person to whom the page belongs. When somebody else is signed in in the same browser, the server refuses with 409 `other_person` before anything else, and the page covers its content. The header gives no rights |
| Contract first | A capability's API is written as OpenAPI 3.1 in `02_contracts/` and approved before code |
| Settings of the server | Environment variables. The server refuses to start when a needed one is missing. `ADDRESS` is the address of the application in the browser, which AD-7 compares |
| Server log | One JSON line for each event, with request number. Never passwords, keys, prompts or document text |
| Texts on screen | As in the [voice rules](../../../01_mockup/00_foundation/EXPERIENCE.md#voice-and-tone) |

## Technology

Checked on 26 December 2026.

| Name | Version | Used for |
|---|---|---|
| Node.js | 26 LTS (26.15.1), supported until April 2029 | Server |
| SQLite | The one inside Node.js, module `node:sqlite` | Database |
| Fastify | 5.12.10 | API: routes, input checks, answer format |
| LowDB | 7.0.1, not 8 | Browser storage. See [ADR-004](../04_adr/ADR-004-lowdb-in-browser.md) |
| esbuild | 0.28.2 | Minifying browser scripts, at build time only. See [ADR-011](../04_adr/ADR-011-esbuild-for-pages.md) |
| Nodemailer | 11.4.0 | Sending email. See [ADR-008](../04_adr/ADR-008-mail-with-nodemailer.md) |
| ajv | 8.21.0 | Checking exchanged files. See [ADR-009](../04_adr/ADR-009-packages-for-contracts-and-checks.md) |
| @anthropic-ai/sdk | 1.25.0 | Asking a model, only in SIA. From story 45 on. See [ADR-013](../04_adr/ADR-013-calls-with-the-official-package.md) |
| yaml, Biome | 2.9.1, 2.6.12 | Reading contracts; format and lint. Only while developing and building. See [ADR-009](../04_adr/ADR-009-packages-for-contracts-and-checks.md) |
| Git | Installed on the server of SIA | Reading the commits of a project for its history in RAM |
| Node.js test runner | Built in | Tests |
| JavaScript modules | No framework, no TypeScript | Browser and server |

Fastify is chosen in [ADR-005](../04_adr/ADR-005-api-with-fastify.md). A new package needs a decision record. The aim is few packages, each with a clear use.

## Structure and operations

**Code.** Each capability keeps its code in its own folder. A build puts the parts of one application together, so SIA is delivered without RAM's code and the other way round.

```text
03_coding/
  00_foundation/02_code/
    packages/           server, API frame, database, jobs, folders, theme: copied into each application
    sia/  ram/          start, settings and what else differs
    check/              npm run check
    build.mjs           writes dist/sia and dist/ram
  01_project/02_code/sia/
    server/             routes, service, store, database scripts
    browser/            page scripts
  03_activity-log/02_code/
    sia/  ram/          a shared capability has a part for each
```

### Folders: workspace and runtime

Everything is under one root in the MVP. **Workspace** holds what people and SIA write: the source of each project. **Runtime** holds what runs: builds and data. Both have a folder for each customer and, inside it, for each project.

```text
D:\sdlcpipe\
  workspace\
    softsmith\ai-sdlc-pipe-platform\     SIARAM: a clone of this repository
    aismith\software-development-center\  SDC
      01_mockup\  02_design\  03_coding\  docs\
      sia\                                where SIA writes
    rv-tech\open-capability-platform\     OCP
  runtime\
    softsmith\ai-sdlc-pipe-platform\
      sia\        dist, logs
      ram\        dist, logs
      database\   sia\sia.db, ram\ram.db
      exchange\   from-sia, from-ram
    aismith\software-development-center\  its test copy, once it is built
```

| Rule | Why |
|---|---|
| Each project in the workspace is its own Git repository. This repository ignores both folders | A project can be moved out at any time |
| Names are written in lower case with hyphens: `RV Tech` becomes `rv-tech` | The same path works on Windows and Linux |
| The places are settings: `WORKSPACE_DIR` for SIA, and `DATABASE_FILE`, `BACKUP_DIR` and `EXCHANGE_DIR` for each application. The workspace is apart from the others and from the running code, otherwise SIA does not start | Workspace and runtime can go to different disks or computers without a code change |
| Databases are in `database\`, with a folder for each application. Each server opens exactly one file, named in its settings | A build can be replaced without touching data, and there is room for further databases |
| SIA can write in the output folders of the workspace, never in the runtime of another project | A mistake in one project cannot stop another |
| No path in code or in a document of a project starts at the root. Paths are relative to the project | The folder of a project works anywhere |

To give a project its own place: stop work on it, move its folder, and enter the new path in Project setup. The new place must be inside the workspace that SIA uses. If RAM runs on another computer, only the exchange folder has to be reachable from both.

| Topic | Choice |
|---|---|
| Environments | Development on a person's computer; test; live. The same build, other settings |
| Secure connection | HTTPS everywhere except on a development computer. A web server in front handles the certificate |
| Addresses | SIA and RAM have different host names, also on the same computer. Browsers do not separate cookies by port |
| Backup | Every night at 02:00 on the clock of the server, and before each update: a copy of the database made while it is in use, kept for 30 days. If the server was off at 02:00, the copy is made after the start. `BACKUP_DIR` is a folder on another disk or computer, so it is not in the folders above. SIA and RAM of one project can share it. A restore is tested before go-live and then every quarter |
| Health | `/health` says whether database, folders and exchange folder can be used. Only yes or no for each part. The details, such as failed jobs and the last backup, are in the server log until a platform admin has a page for them (S06-8) |
| Update | Stop, back up, replace `dist`, start. A few minutes outside working hours are accepted |
| Cost | No licence cost. Model calls are the only cost that depends on use. They are recorded in `06_usage` |

**Main records.** Names and relations only. Columns belong to each capability.

```mermaid
erDiagram
  PROJECT ||--o{ PROJECT_REVISION : "is described by"
  PROJECT ||--o{ RUN : has
  RUN ||--o{ DOCUMENT : contains
  DOCUMENT ||--o{ CHUNK : "is split into"
  CHUNK ||--o{ CHUNK_REVISION : "has text in"
  CHUNK_REVISION ||--o{ REVIEW : receives
  DOCUMENT ||--o{ OPEN_QUESTION : raises
  RUN ||--o{ PUBLISH : "is shown by"
  RUN ||--o{ USAGE : costs
  PERSON ||--o{ MEMBERSHIP : has
  PROJECT ||--o{ MEMBERSHIP : grants
  PROJECT ||--o{ ACTIVITY : records
```

Activity and usage keep the number of a run as text, so they stay when the run is deleted.

## Contracts

| Contract | Written by | Read by | Status | Place |
|---|---|---|---|---|
| Published project list | SIA | RAM | Approved | `02_design/01_project/02_contracts/` |
| Published run | SIA | RAM | Approved | `02_design/02_run/02_contracts/` |
| Open questions, a part of the published run | SIA | RAM | Approved | `02_design/02_run/02_contracts/` |
| History of a project, a part of the published run | SIA | RAM | Approved | `02_design/03_activity-log/02_contracts/` |
| Go or no-go decision | RAM | SIA | To be written | `02_design/15_quality/02_contracts/` |
| Requirement packs of a project, a part of the published run | SIA | RAM | Approved with its pull request | `02_design/09_discovery/02_contracts/` |
| Reviews of a run, a part of the published run | SIA | RAM | Approved with its pull request | `02_design/10_review/02_contracts/` |
| Usage of a project, a part of the published run | SIA | RAM | Approved | `02_design/06_usage/02_contracts/` |
| Library, delivered with SIA and not exchanged. So it has no sequence number and no project code | The platform | SIA | Approved | `02_design/08_configuration/02_contracts/` |
| Parts shared by all APIs | – | All APIs | Approved | `02_design/00_foundation/05_contracts/common.yaml` |
| API of each capability | Its server | Its browser pages | `01_project` to `06_usage`, and the first part of `07_dashboard`, approved, others with the capability | `02_design/<capability>/02_contracts/` |

Every exchanged file starts with format number, sequence number, time and project code. A new field that a reader may ignore keeps the format number. Any other change raises it, and RAM reads the current and the one before.

## Capabilities

Every capability follows all rules. These need the most attention:

| Capability | Watch |
|---|---|
| `01_project` | AD-3 for suggestions, AD-11 for folders, AD-6 for the project list |
| `02_run` | One active run is a rule of the service (AD-4), AD-5 for compare and delete, AD-6 for publishing, AD-9 |
| `03_activity-log` | AD-8. It is needed by the first change of `01_project`, so its writing part is built with the foundation |
| `04_user-access` | AD-7. Its basic part is needed before any other page |
| `05_vision`, `09_discovery`, `11_requirement`, `12_solution` | [Boundaries for AI models](#boundaries-for-ai-models), AD-5, AD-10, AD-13 |
| `06_usage` | AD-10 for calls, money convention |
| `07_dashboard`, `13_artifact` to `17_decision-risk` | AD-1, AD-6. They read only RAM's database |
| `08_configuration` | AD-14, AD-10 for calls, [Boundaries for AI models](#boundaries-for-ai-models) |

## Left to later

| Topic | Decided in | When |
|---|---|---|
| Columns and API of a capability | Its own design | When the capability starts |
| Spending limits for model calls | Designed in [`08_configuration`](../../08_configuration/01_solution/models.md#counting-and-limit) | Built with story 45 |
| Company sign-in | `04_user-access` | When a customer asks for it (ACC-03) |
| Checks of prompt quality after a template or model changes | Trying a draft is designed in [`08_configuration`](../../08_configuration/01_solution/packs-and-templates.md#trying-a-draft). Comparing results by numbers: `15_quality` | Built with story 47 |
| Another database or more than one server | New decision record | When the size in [Context](#context) is exceeded |

## Open questions

None. Answered on 26 December 2026:

| Question | Answer |
|---|---|
| LowDB in the browser | Version 7.0.1, behind one script |
| Accounts for a person who uses SIA and RAM | Two, until company sign-in exists |
| Size and recovery | As in [Context](#context) |
| Where SIA and RAM run at first | On the same computer, with one exchange folder |
| A document file that someone changed by hand | Overwritten only after a person chooses |
| Where new questions and decisions about sdlcpipe go once SIA runs | They become records of the project SIARAM (AD-13). The documents here stay |

Changed after approval, on 26 December 2026, as asked by Rajesh Verma: [workspace and runtime](#folders-workspace-and-runtime), and whose record a question is (AD-13). With the designs of `03_activity-log` and `04_user-access`: Nodemailer and Git, host names, the header `Unattended`, the customer in the project list, and the history as a contract.

Changed on 27 December 2026, as approved by Rajesh Verma with the plan of the coding foundation: the folder `database`, shared server code in `packages/`, `/health`, and the packages of ADR-009. With story 5 of the foundation: the request key, the setting `ADDRESS`, and the errors 500 and 503. With story 6: the time of the nightly backup, and its folder on another disk or computer. With story 7: what AD-11 covers, what each application may write and delete, and the settings of the folders.

Changed on 28 December 2026, after decisions of Rajesh Verma on the database: AD-2, AD-4 and AD-7, see [ADR-010](../04_adr/ADR-010-database-holds-entities-only.md). With story 18 of the coding lane: the header `Page-Person`.

Changed on 29 December 2026, as approved by Rajesh Verma with the design of `08_configuration`, loading part: AD-14, and the contract of the library.

Changed on 30 December 2026, as approved by Rajesh Verma with the design of `05_vision`: who holds open questions (AD-13), questions of a stage in the library (AD-14), and the contract of open questions. With the design of `06_usage`: usage and the activity log (AD-8), the contract of usage, and spending limits.

Changed on 31 December 2026, as decided by Rajesh Verma, with the design of the rest of `08_configuration`: keys and money in the boundaries for AI models, the package for calls, models no longer in AD-14, and what an import may overwrite.

Changed on 1 January 2027 with the design of `09_discovery`, approved with its pull request: how a mockup is shown, and the contract of requirement packs.

Changed on 2 January 2027 with the design of `10_review`, approved with its pull request: the contract of reviews.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 28 December approved | 28 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 29 December approved | 29 Dec 2026 |
