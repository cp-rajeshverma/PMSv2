---
title: "Project setup solution"
template: solution-design
capability: 01_project
status: final
created: 2026-12-26
updated: 2026-12-29
sources:
  - ../../../01_mockup/01_project/02_brd/BRD.md
  - ../../../01_mockup/01_project/01_ux/EXPERIENCE.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Project setup solution

How SIA builds what the [project setup BRD](../../../01_mockup/01_project/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open.

| Part | File |
|---|---|
| Entities | [tables.sql](tables.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API | [api.yaml](../02_contracts/api.yaml), with an example of every answer in `examples/`. Parts shared by all APIs are in [common.yaml](../../00_foundation/05_contracts/common.yaml) |
| Project list for RAM | [project-list.schema.json](../02_contracts/project-list.schema.json), [example](../02_contracts/examples/project-list.json) |

## Parts

```mermaid
flowchart LR
  P[Setup pages] --> A[Routes]
  A --> S[Project service]
  S --> D[(project entities)]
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
| `requireApproved(code)` | The project as `{ id, org_id, code }`, or a refusal with the reason, also when it is archived | `02_run` |
| `snapshot(code)` | Revision, when it was saved, a mark that changes with every save and not with archiving or restoring, packs with their revisions and marks | `02_run`, to record the configuration of a run |
| `outputFolder(code)` | The checked path | Every stage that writes documents |
| `describe(code)` | Title, description, customer, the names of domains, regions and data types, and id, short name and name of each pack. A domain has its sub-domains behind it: "Retail (Online store)". "Other" is replaced by its description, and other sub-domains stand at the end. Also what is no longer offered | `05_vision`, for suggested answers and prompts |
| `onArchive(fn)` | Calls `fn(transaction, { project: { id, org_id, code }, person })` inside the archiving transaction, for each archiving once. If it throws, nothing is archived. It cannot wait for anything, because a change cannot | `02_run`, to deactivate the active run |
| `onCustomerChange(fn)` | Calls `fn(transaction, { project: { id, org_id, code } })` inside the transaction that gives a project another customer. `org_id` is the new one. It cannot wait for anything either | `02_run`, to change `org_id` in its rows. The project service calls `customerChanged` of `03_activity-log` itself, because that module is built before. `changeCustomer` of the library is handed to it at the start, because the library is made before the projects |
| `findProject(code)` | Its id, and the id of the customer as `org_id` | `04_user-access`, handed over at start |
| `projectWithId(id)` | Code and title | `04_user-access`, for the own account, handed over at start |
| `projectsOfCustomer(organization)` | The ids of its projects | `04_user-access`, for the projects of an initiator, handed over at start |
| `mayOpenSetup(person)` | Whether Project setup is for this person | `04_user-access`, for the menu, handed over at start |

A module never calls one that is built later (S01-4). That is why the run module registers for archiving, and the project module does not know runs.

### What it needs from the foundation

All of these exist.

| Part | Needed here | Its own design |
|---|---|---|
| Access | Who is signed in; role in a project; which features this person has; the organization for the name of a customer; the names of people and organizations by their id | [`04_user-access`](../../04_user-access/01_solution/solution.md#what-other-modules-may-call) |
| Activity | `write(transaction, entry)` | `03_activity-log`, writing part |
| Library | Domains, sub-domains, regions, data types and packs, each with the words, domains and regions it matches | `08_configuration`, loading part (AD-14). It has a later build order, so this module does not import it (S01-4). The start hands it over |
| Folders, jobs, exchange | As in AD-6, AD-10 and AD-11 | Foundation in `03_coding/00_foundation/` |

## Data

```mermaid
erDiagram
  project ||--|{ project_revision : "is described by"
  organization |o--o{ project_revision : "is customer in"
  project_revision ||--o{ project_choice : "has ticks"
  project ||--o{ project_approval : "went through"
```

The lines show meaning. They are not foreign keys. `organization` belongs to `04_user-access`.

- `project` holds identity and status. `project_revision` holds what was entered. `project_approval` holds every step of the approval and is only added to.
- **Ticks** are rows of their own for each revision. A tick that is taken away stays as a row that does not count. A new revision gets new rows for the ticks that count, and those of the earlier one stay as they are.
- "Save" changes the current revision. When that revision is approved, and always with "Save as revision", SIA copies it to the next number and changes the copy. `2` in the table is `r0.2` for people. An approved revision is never changed.
- **Archived is `is_active` = 0.** The status stays as it was, so restoring needs no second column. Pages and API still show the status "Archived".
- **The customer is an organization,** not a text. The page sends a name. Access finds the organization, or creates it, in the same transaction. Capital letters and extra spaces make no difference. If the name is corrected later, every project shows the new one.
- `org_id` of a project and of everything in it is the customer of the current revision, or the owner of the platform while there is none. One function changes it everywhere when the customer changes. In earlier revisions, ticks and approval steps only `org_id` changes. `changed_at`, `changed_by` and the customer of that time stay, because they say who entered what.
- `version` of the project goes up with every change, also of its revision, and is what the browser sends back (AD-9).
- The title of the current revision is also kept in lower case, with single spaces, in `title_key`, which has a unique index. It is made from capital letters first, so "GRÖSSE" and "Größe" are the same title.

**Personal data (S04-9):** who changed, sent and approved a project (internal number of the person); the name of the compliance owner, also in the activity entries of saves, which stay; folder paths, which may contain a name. The description could hold more, so its hint asks for what the application does, not for names.

## How each rule is kept

All rules are in the service (ADR-010). The last column names the function that decides. Each has a test that sends the forbidden request, and `npm run check` finds a rule without a test.

| Rule | How | Where |
|---|---|---|
| 01 Title | Compared through `title_key`; archived projects count | `saveProject` |
| 02 Code | See [Suggesting a code](#suggesting-a-code) | `createProject` |
| 03 Code is fixed | The save request has no field for it | Contract |
| 04 Description | Length in the contract | Contract |
| 05 A person decides | Suggestions are a separate request that saves nothing | `suggest` |
| 06 When a pack is suggested | [Suggesting packs](#suggesting-domains-and-packs) | `suggest` |
| 07 A decision is kept | Removed packs are stored as `pack_removed` and sent with each suggestion request. A saved pack that a save leaves out becomes a removed one, and only choosing it again takes that back, also when a request forgets it | `suggest`, `saveProject` |
| 08 Packs are checklists | `not_covered` in the answer; fixed text on the page | `suggest` |
| 09 Default folder | [Default folders](#default-folders) | `suggest` |
| 10 One repository each | Real paths of all projects are compared: same, inside or above. Both folders of every project count, also archived ones, and after the first approval also those of earlier revisions: SIA may have written there. The folder of the platform is that of the running code, the database, the backups and the exchange, not a clone of its repository in the workspace | `saveProject`, `checkFolders` |
| 11 Folders on the server | Every path goes through the folders module (AD-11) | Folders module |
| 12 Folders of the server only | The page has no other way to choose a folder | Page |
| 13 Output folder | Not the repository and not above it. Writing goes only through the folders module | `saveProject`, `checkFolders`, folders module |
| 14 Complete before sending | The service lists what is missing. The folder check runs again when sending. After the approval nobody checks again, so an approved project cannot lose what it needed: description, customer, domain, regions, data types and folders. Other folders are created and pass the check before they are saved | `sendProject`, `saveProject` |
| 15 Locked in review | No save while the status is in review, or while archived | `saveProject` |
| 16 Own project | Allowed. The activity entry says "own project" | `approveProject` |
| 17 Change after approval | An approved revision cannot change; the next save copies it | `saveProject` |
| 18 Two ways to save | `save: update` or `revision` | `saveProject` |
| 19 Who archives | Feature of the route; not while in review | `check`, `archiveProject` |
| 20 What archiving does | [Archive and restore](#archive-and-restore): `is_active` = 0, the status stays; `onArchive`; there is no request to delete a project | `archiveProject`, `restoreProject` |
| 21 Compliance owner | Optional text | Contract |
| CFG-16 No longer offered | An id has to be offered, unless the current revision has it already | `saveProject`, `createProject` |
| 22 Standard folders | [Creating folders](#creating-folders) | Folders module |

## Details worth fixing now

### Suggesting a code

First letters of the words, then the next consonants of the last word, up to three letters. If that code is taken, one more of those consonants is added, up to six letters. If it is still taken, or the title has too few letters, SIA suggests nothing and the person enters one.

- With each change of the title a suggested code disappears until the new one is there. So an early save cannot take the code of an earlier title, which would stay for good.
- Accents are removed, and only the letters A to Z count. "Children's" is one word, "E-commerce" are two.
- The page asks 300 ms after the last key in the title, and only while the code is empty or suggested. A code that the person typed stays.
- A suggestion can be taken by somebody else before the save. Then the save is refused at the field.

### Suggesting domains and packs

- The second domain differs from the first. `saveProject` refuses the same one twice, with the message at the field.
- **Domain:** whole words of title and description are compared with the words of each domain, also with an added "s". The two domains with the most words are suggested. If equal, the order of the library decides.
- **Pack:** a domain or a data type matches, and the region matches when the pack names regions. Without a region the pack is suggested with "check the region".
- **Words** are returned as they are in the text: "patients". A letter with an apostrophe is a word of its own, so "bank's" has the word "bank".
- **Tick:** a suggested pack is ticked unless its id is in `packs_removed`. A saved pack that no longer matches stays ticked in the group "chosen earlier". Which packs are saved is read by the server, and only for somebody who may open the project. A pack that SIA ticked and nobody saved disappears when it no longer matches.
- **Packs of this project** ([RULE-CFG-51](../../../01_mockup/08_configuration/02_brd/BRD.md#business-rules)) are in the group `only_project`, never suggested and never ticked by SIA. The lists and the suggestions have them only with the code of a saved project, and only for somebody who may open it.
- **No longer offered:** such domains and notices are left out. Such a pack is there only for a project that has it, always under "chosen earlier".
- **A pack in both lists,** chosen and removed, counts as chosen.
- The page asks 300 ms after the last key. A late answer to an older request is ignored.

### Saving choices

- Each id has to exist. A sub-domain belongs to one of the two domains. "None of these" stands alone. Each mistake is said at its question.
- A project that keeps a domain that is no longer offered can still choose its sub-domains, as long as they are offered.
- A pack that is no longer offered can still be named as removed, because that is a decision against it. So a page from before an import can always be saved.
- "Other" needs a description, as primary and as secondary domain, before the project can be sent. Without "Other" its description is not kept, because nobody sees the field then.
- The entry of a save has the names of the choices before and after, a sub-domain with its domain.
- Every night the service looks for ids of the library that exist nowhere, in domains and in ticks that count. A pack of one project exists only for that one.

### Choices on the page

- The page gets the lists with the project (`getProjectOptions`) and asks for suggestions when it opens and 300 ms after each change that matters. A project that has folders sends its repository along, so no disk is asked.
- A pack that only SIA ticked is no text of the person, like a default folder. It is saved with the next save, and until then the page says "not saved yet". So nothing is lost when somebody saves before the suggestion came.
- After a form was sent without an answer, SIA changes no tick and no folder, until the person changes something. This also holds after a reload. So a repeat is the same request.
- Without suggestions the page shows the chosen packs with their names, and those that the person has just changed. When earlier suggestions are there, they stay. Below them is the message with "Try again".
- The page keeps which packs the person decided about with the text that is not saved yet. A decision that was taken back is no unsaved text.
- The primary domain is switched off in the list for the secondary one. While the page is open, it remembers ticked sub-domains and a secondary domain that had to go, because the arrow keys pass over other domains.
- "Keep my text" after a conflict takes a sub-domain of the person together with their domains.
- When the form can only be read, the ticks are the saved ones. The suggestions still give the reasons and what is not covered.

### Default folders

- `<workspace>\<customer>\<title>` in lower case. Accents are removed, everything except letters a–z and digits becomes a hyphen, and each name has at most 60 characters.
- Names that Windows reserves, such as `con` or `nul`, get `-project` added.
- If nothing is left of the title, the code is used. If nothing is left of the customer, there is no default and the person chooses a folder.
- If the default is already used by another project, the code is added: `shop-orders-sho`. If that one is used too, there is no default.
- The code is the one that the person typed (`chosen_code`), otherwise the suggested one.
- When the person chose the repository, the request names it, and the default is only `sia` inside it. The server puts the path together, because it knows its own signs between folders.
- With each change of customer or title a default disappears until the new one is there, like the suggested code. So an early save cannot keep the folder of an earlier title.
- Without the workspace there is no default. `folders_problem` says why, and code and everything else still work.

### Steps of the approval

Send, withdraw, send back and approve go the same way, in one transaction: the role again (403), a repeat, the version (409), the status and what is missing (422). Then the status, one row in `project_approval` and one entry. The version of the project goes up by one.

- **A repeat** gets the project, not 409. It is one when the version is one higher than the page saw, and the same person took this step as the last change, with the same comment. With 409 nothing was done, and the page then shows the project as it is now.
- **Sending** makes missing folders and checks both, before the transaction, because a change cannot wait for the disk. Who may not send, or an incomplete draft, is refused before any folder is touched. If the check does not pass, its result is kept with the revision as after a save, the project stays a draft, and the answer names the folder. "Save" then tries it again. The disk can be slow: when the project has changed meanwhile, the answer is 409 or, for a repeat, the project. A check that ends late never changes a project that is in review or approved.
- **Approving** fills `approved_at` of the current revision. Nobody entered anything, so `changed_at` and `changed_by` of the revision stay. Who approved it is in the step.
- **Sending back:** the comment needs more than spaces. `sendProjectBack` refuses it otherwise, with the message at the field. It is cleaned like the description, and is the reason of the entry.
- **The entry of an own project** ends with "an own project". Own is a project that this person created.
- The page offers "Send for approval" only while it shows exactly what is saved. The server cannot know that. So this is help for the person, and no rule.

### Archive and restore

They go the same way as the [steps of the approval](#steps-of-the-approval), with the same answers. Only `is_active`, `version`, `changed_at` and `changed_by` of the project change. There is no row in `project_approval`: the entry in the activity log says who did it, and "archived on, by" on the page is the last change of the project, because nothing else changes an archived one.

- **A repeat of archiving** is one when the project is archived, the version is one higher than the page saw, and the same person made the last change.
- **A repeat of restoring** is one when the last change was neither a save nor a step of the approval. These have the same time as the project. So a restoring in the same second as the last save would not be recognized. The answer is 409 then, and nothing is lost.
- **Slow work with folders** that began before the archiving changes nothing in the project. After a save its folders say "Not checked yet" once it is restored, and the next save checks them. A folder that was being created can still appear.
- **Typed text** that is not saved belongs to the person and stays in the browser. The page shows it next to the saved text while the project is archived, and in the form after restoring. When somebody else has saved over the same project before, the page asks after restoring, as after any conflict.
- **While a step runs,** the buttons of that comparison do nothing. Otherwise its answer would have no place.

### Earlier revisions

- `getRevision` gives the profile, the folder check and the last step of that revision. Status, version and "archived" are those of the project now. Everything in `can` is refused.
- Names of domains, regions and packs are those of today. The page shows no suggestions, because those would be about today.
- The current revision gets the same answer as `getProject`.
- The list has a limit, 100 if nothing else is asked, and says if there are more (S03-7). The page asks for 500. An older revision opens with its address.

### The number in the navigation

It comes with `listProjects` as `waiting`. The page asks when SIA is opened, when the person comes back to the tab, and after each step. It asks as something that happens by itself, so it does not keep the session alive.

### Saving

`saveProject` checks in this order: wrong fields (400), the role again (403), the version (409), in review or archived (422), then title, customer and what an approved project needs (422). Everything after the fields is in one transaction.

- **Without a difference** "update" writes nothing: no version, no revision, no entry. "Save as revision" always starts the next revision, with an entry.
- **A repeat** of the last save gets the saved project, not 409, because perhaps only the answer was lost (S03-4). It is a repeat when the version is one higher than the page saw, the same person made this save as the last change, and the content is the same. Times have whole seconds. So if one person starts a revision and changes it again within one second, a third request for another revision with the same text counts as a repeat too. No text is lost, but there is no further revision. This is accepted.
- **Folders** are looked up before the transaction, because a change cannot wait for the disk. Inside it the service compares their real paths again with those of all other projects.
- **What is saved** is only a real path that the project can use. Anything else is refused at its field (422): not complete, outside, a wrong name, the platform, another project, an output folder above the repository, and a folder that cannot be reached. Folders that did not change need no disk, so a project can be saved while the workspace is away.
- **The entry** names every changed value before and after, and the revision when a new one starts. Its role is the one that allows the save at that moment.

**The description** is saved without characters that nobody can see, such as a soft hyphen from Word. The person could not find them, and they could hide something from the reader of a prompt. Emoji stay whole, and every kind of line break becomes a normal one. A title, a customer or a compliance owner with such characters is refused, because these are compared or stand for a person.

### Text that is not saved yet

- The page keeps what is typed in the browser with every key (AD-12): for each person and project, and for one new project. With it, it keeps the version and the saved values from the beginning of the change.
- After a reload the text is there again, with a notice and "Discard". It is compared with the project as it is now.
- When the version is another one, the page shows the fields that differ, with both texts. "Use the saved version" drops the own text. "Keep my text" takes it over into the form, and nothing is saved before "Save".
- Texts that look the same count as the same, for example with two spaces or another spelling of the customer. Nobody is asked about them.
- When a save got no answer, nobody knows what is saved. The fields that were sent count as changed from then on, also when the person takes the change back.
- Fields that the person did not change follow the project. Otherwise "Keep my text" would take back what somebody else saved in them.
- While nobody may save, for example in review, the text stays in the browser and is shown next to the saved one.
- A default folder that SIA filled in is not typed text: it asks nobody before leaving, and is not compared after a conflict. Once it was sent without an answer, it counts, because it can be saved.
- Two tabs with the same project: the store has the text of the one that was typed last. Saving in one tab never removes the text of the other. A tab whose text is not stored asks before it closes.
- While it is not known whether a new project was saved, SIA fills in no code and no folders by itself. Otherwise the repeat would differ from the first request.
- A new project keeps its request key with the text. So when only the answer was lost, saving again after a reload opens the project and makes no second one.

### The list

Projects are in the order in which they were created, archived ones last. Each row says whether this person may open the project. Projects without a role of this person are left out without a word. The number of waiting projects counts all in review, whatever the filter, and is 0 for those who may not approve.

Every role in a project gets the list, because pages for the whole team will need it. Project setup is only for those who may open or create a project. Its page asks with `for_setup`, and then the server refuses everybody else with 403. The menu gets the same decision with the own account, as `can.setup`. So the menu hides nothing that the server would give.

The page asks for 500 projects, the most at once. The answer took between 13 and 32 ms on the development computer.

### Two people save at once

Two projects can get the same title, code or folder at nearly the same moment. Saves run one after the other, so the second one sees the first and gets the message at the field. The unique indexes stay as identity of a project. The service never relies on their error.

### Features

| Feature | Who has it at first | Locked |
|---|---|---|
| `project.list` | Every role in a project, platform admin | |
| `project.read`, `project.update`, `project.send` | Project admin, platform admin | |
| `project.create`, `project.prepare` | Project admin, platform admin | |
| `project.approve` | Platform admin | Rule 16 |
| `project.archive` | Project admin, platform admin | Rule 19 |

`project.prepare` covers the lists, suggestions and the folder check of the setup page, for a new project and for a change.

### Creating folders

1. The save is written to the database. This is what counts.
2. SIA creates missing folders, and tries both. A repository folder that SIA created, or that is empty, gets `01_mockup`, `02_design`, `03_coding` and `docs`. One that holds only some of these, all empty, is completed: an earlier attempt ended halfway.
3. The project keeps the real paths. If one leads somewhere else later, every access is refused.
4. If that fails, the project stays saved, the folder line says what went wrong, and sending for approval is off until the check passes. The next save tries it again, also when nothing else has changed.

- **The result** is kept with the revision: `folders_passed_at`, or a short word for what is wrong in `repository_problem` and `output_problem`. It has an entry of its own (`project_prepare_folders`), without a path. Nobody entered it, so `changed_at`, `changed_by` and the version stay, and a page that is open can still save. It counts only when the revision still has these folders.
- **After creating a project** the page reads it again. The first answer is stored with the request key before the folders exist, and a repeat can come after somebody else has saved. So the page never works with an earlier version.
- **When the server ends in between,** the project has folders without a result: "Not checked yet". The next save makes them.
- **An approved project** gets other folders only when they are there and have passed. They always start the next revision, also with "update". Otherwise nobody would know any more in which folders its runs have written. Steps 1 and 2 change places: first everything is checked as for a save, then the folders are made, then the project is saved. If the save is refused at the last moment, empty folders stay behind.

### Customer and people

- Before a save with another customer, the service asks access whether that is allowed (`mayHaveCustomer`), in the same transaction. Creating a project also makes the creator its project admin (`addProjectAdmin`), with an entry of its own in the history of access.
- A project admin of the own company may name a customer that does not exist yet. The entry then says "New customer", so a typing mistake can be found.
- Two cases are refused, and the page shows the message at the field Customer: the customer changes while its people have a role in the project, or a person from a customer creates a project for another company or for none. More in [user access](../../04_user-access/01_solution/solution.md#customer-of-a-project).

### Project list for RAM

Approving, archiving, restoring, and a new title or customer of an approved project start a job that writes the complete list. RAM uses it to take archived projects out of its selector. A project appears in RAM when its first run is published. The number of the list is the highest one in the exchange folder plus 1. These jobs run one after the other, so no number is used twice.

- **When a job starts:** the service compares what the list says about the project before and after the change. So a project that was never approved starts none, and neither does a change of the description.
- **What it writes** is what is true when it runs, not when it was started. So a job that waited, or runs a second time, never says something old. A repeat after a crash writes the same list with the next number.
- **When the exchange folder cannot be reached,** the change of the project is saved and only the list waits. The job tries again after 1, 5, 25 and 125 minutes.
- **Every night at 03:00** SIA writes the list too, and at a start when that was missed or the last attempt had failed. So RAM gets it when all attempts failed, and after the exchange folder or the database was replaced.
- **While no project was ever approved,** SIA writes nothing. An empty list could only come from a wrong database, and RAM would hide every project.

### Checking the output folder

Only a real attempt shows whether SIA can write in a folder. If the output folder exists, the check writes an empty file and removes it at once. If not, the line says that SIA will create the folder.

The folder of another project is recognized before anything in it is read, also when the path goes through a link or a file. So the check says only "already used", whatever is in there. The code of the project counts only for somebody who may open it. Otherwise a person could name a foreign project to look into its folder.

### The list of folders

- It starts at the nearest folder that exists and that this person may see. For a hidden folder it gives the same answer as for one that does not exist.
- Hidden are the folders of projects that this person may not open, everything in them, and each folder above that holds no project they may open. With such a folder everything in it is hidden too.
- Links, hidden folders of the system and names that cannot be used are left out.

## What could be misused

| Misuse | Prevented by |
|---|---|
| A project admin approves their own project | Only a platform admin has the feature (RULE-PRJ-16 allows it for that role) |
| Someone opens a project of another customer by typing its code | 404, the same answer as for an unknown code (S03-8) |
| The folder list shows names of other customers | Folders of projects a person may not open are left out, and so is a customer folder that holds only those |
| A path with `..`, a link or a network address leads out of the workspace | The real path is checked on every access, not only at setup (AD-11) |
| Somebody saves a project in the customer folder of another company, to see the names in there | For people of a customer a folder directly in the workspace is closed when it holds only projects of other companies. The answer is "already used". A folder without any project is open for everybody who may set up projects. This is accepted |
| Asking about paths outside the workspace, to learn which files the server has | Every such path gets the same answer. Another disk is not touched |
| A folder is replaced by a link after the check | The same: checked again before every write |
| A network address makes SIA contact a computer of the person's choice | Refused before anything is contacted, except the share of the workspace |
| Trying titles, codes or folders to find out about other projects | The answer only says "already used", without a name. This remains visible and is accepted |
| After a project moved to another customer, somebody of that customer reads earlier revisions, with the name of the earlier customer, the description and the folders of that time | Only people with a role in this project can open them. An earlier revision stays as it was (RULE-PRJ-17). This is accepted for now. Whoever moves a project to another customer has to know it |
| Script text in a title or description | Shown as text everywhere (S05-6) |
| Instructions for a model hidden in the description | The prompt marks project text as data (S05-9) |

## Order of building

Each step can be shown and tested on its own. The [stories](../../../03_coding/stories.md#project-setup) take step 3 before the domains and packs of step 2, because folders do not need the library.

1. Create, list and save a draft, with activity entries and conflict check.
2. Suggestions for code, domains and packs.
3. Folders: default, list, check, create.
4. Send, withdraw, send back, approve; revisions.
5. Archive, restore, and the project list for RAM.

**Tried on 28 December 2026** with Node.js 26.15.1: the tables have the common columns, no trigger and no foreign key; all examples fit the contract.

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

Changed on 28 December 2026, after decisions of Rajesh Verma on the database: tables without rules and with the common columns, the customer as an organization, archived as `is_active`, and features instead of roles.

Changed on 28 December 2026 with story 15: when the library is needed and how it is handed over, `projectWithId`, new customers, and the order of steps 2 and 3. Agreed by Rajesh Verma before the story.

Changed on 28 December 2026 with story 16, as agreed by Rajesh Verma: [saving](#saving), [the list](#the-list), what stays in earlier revisions when the customer changes, what an approved project keeps, and `projectsOfCustomer`.

Changed on 28 December 2026 with story 17: `for_setup`, `can.setup` and `mayOpenSetup`, see [the list](#the-list).

Changed on 28 December 2026 with story 18: details of [suggesting a code](#suggesting-a-code), characters that nobody can see, [text that is not saved yet](#text-that-is-not-saved-yet), and the texts for a missing title and a wrong code, which are in the contract (`x-text`).

Changed on 29 December 2026 with story 19: [default folders](#default-folders), [saving](#saving), [creating folders](#creating-folders), [the check](#checking-the-output-folder) and [the list](#the-list-of-folders), folders of earlier revisions (rule 10), and two columns for what is wrong. In the contract: `chosen_code` and `repository_folder` for a suggestion, and `folders_problem` in its answer.

Changed on 29 December 2026 with story 22: [steps of the approval](#steps-of-the-approval), [earlier revisions](#earlier-revisions) and [the number in the navigation](#the-number-in-the-navigation). In the contract: descriptions, and the text for a missing comment.

Changed on 29 December 2026 with story 23: [archive and restore](#archive-and-restore), [the project list for RAM](#project-list-for-ram) when something goes wrong, and the limit of the list of [revisions](#earlier-revisions). In the contract: `limit` and `more` for the revisions, and 400 and 403 for archiving and restoring.

Changed on 29 December 2026 with story 21: [suggesting domains and packs](#suggesting-domains-and-packs), [saving choices](#saving-choices), [choices on the page](#choices-on-the-page), ticks of a new revision, and rules 07, 14 and CFG-16. In the contract: `offered`, `confirmed`, the list `packs`, and an empty `workspace` while SIA cannot reach it, as approved by Rajesh Verma with the design of `08_configuration`.

Changed on 29 December 2026 with the design check of `02_run`, as approved by Rajesh Verma: what `requireApproved` and `snapshot` give. Both, `outputFolder` and `onCustomerChange` are built with the stories of `02_run`. Story 25 built all of them except `outputFolder`, which came with story 29.

Changed on 30 December 2026 with the design of `05_vision`, as approved by Rajesh Verma: `describe`, built with story 36.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 28 December approved | 28 Dec 2026 |
