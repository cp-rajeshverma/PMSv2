---
title: "Configuration solution, loading part"
template: solution-design
capability: 08_configuration
status: final
created: 2026-12-29
updated: 2026-12-29
sources:
  - ../../../01_mockup/08_configuration/02_brd/BRD.md
  - ../../01_project/01_solution/solution.md
  - ../../02_run/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Configuration solution, loading part

How SIA builds what the [configuration BRD](../../../01_mockup/08_configuration/02_brd/BRD.md) asks for: the library gets into the database and is handed to `01_project`. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open.

| Part | File |
|---|---|
| Entities | [tables.sql](tables.sql), three tables |
| Form of the library | [library.schema.json](../02_contracts/library.schema.json), [example](../02_contracts/examples/library.json) |
| First content | [library/](../../../library/), starter content |
| API | None. This part has no page and no route |

## Parts

```mermaid
flowchart LR
  F[library/*.yaml] -- "npm run library-file" --> J[library.json, next to the code]
  J --> S[Library service: all rules]
  C[Command: preview, import] --> S
  T[Start of SIA: first loading] --> S
  S --> D[(library entities)]
  S --> Y[Activity service]
  S -- "handed over by the start" --> P[Project service]
```

**Library service** holds every rule. It gets the content of `library.json`, not a path, so it touches no file and tests can give it their own content.

### Why a prepared file

The files in `library/` are YAML, because people read and review them. SIA is delivered without a YAML reader ([ADR-009](../../00_foundation/04_adr/ADR-009-packages-for-contracts-and-checks.md)), and the build takes only code folders. So a tool puts all files into one `library.json` next to the code, as `contract.json` is made from the contracts. It is committed, and `npm run check` fails when it differs from the files.

- The code imports it like `contract.json`. No module needs access to files, so AD-11 stays as it is.
- The tool also writes the schema next to the code, because a build has no `02_design/`. `npm run check` compares both files.
- An installation has a complete library or none, never half of one.
- Prompts and templates are Markdown files. The tool puts their text into the same file, without the line break at the end.

### What other modules may call

| Function | Gives | First used by |
|---|---|---|
| `current()` | All items in their current revision and in their order: `domains`, each with its `sub_domains`, `regions`, `data_types`, `packs` and `not_covered`. Also those that are no longer offered, with `offered: false` | `01_project`, story 21 |
| `questionSet(id)`, `template(id)` | One item for a stage, as in the schema, with its `revision`. Null when it is not loaded | `05_vision`, story 36 |
| `rulesFor(packs, { stage, artifact })` | `[{ short_name, revision, rules: [{ id, title, text }] }]` in the order of the library: only packs with a rule for this stage and this artifact | The prompts of the chunks, story 38 |

One function is enough for what projects choose from, because the lists are small: 106 items, 26 KB. It is asked often, so it leaves out questions and templates, which have much text. What an item has:

| Item | Has |
|---|---|
| Every one | `id`, `offered`, `revision`, `mark` |
| Domain | `name`, `words`, `sub_domains` |
| Sub-domain, region, data type | `name` |
| Pack | `short_name`, `name`, `reason`, `confirmed`, `for_any_project`, `domains`, `data_types`, `regions`. Without its rules |
| Not covered | `text`, `domains`, `data_types`, `regions` |

- `revision` is `r0.2` and goes up with every change. `mark` is a hash, and a run compares it (RULE-RUN-11). For a pack it covers only what gets into prompts: short name, name, standard, scope and rules. So a confirmation without another word, or another reason for a suggestion, warns no run. For other items it covers the whole content.
- A missing condition is an empty list. A list that is not there and an empty one mean the same: not bound to it.
- The rules of a pack are read with `rulesFor` (GEN-09). A pack that is no longer offered goes on counting there for a project that has it.
- `01_project` and `05_vision` do not import this module (S01-4). `modules.mjs` hands them the functions that they use, as it does with functions for user access.

## The files

| File in `library/` | Holds |
|---|---|
| `library.yaml` | `format` and `version` of the whole library |
| `domains.yaml` | Domains with their words and sub-domains |
| `regions.yaml`, `data-types.yaml` | Regions, kinds of sensitive data |
| `not-covered.yaml` | What no pack covers yet |
| `compliance-packs/<id>.yaml` | One pack with its rules |
| `templates/<id>/questions.yaml` | The questions of a stage in steps, and the prepared rows of its volume table. A stage without questions has no such file |
| `templates/<id>/template.yaml` | The document of a stage: chunks with sections and instructions |
| `templates/<id>/missing.md`, `draft.md`, `<code>.md` | The two prompts, and the template of each chunk |

- The order in a file is the order on the page. Packs are in the order of their ids.
- `offered: false` says that no project can choose the item any more. Left out means true.
- Ids have the form that the [API of `01_project`](../../01_project/02_contracts/api.yaml) already uses: `dpdp`, `iso-27001`, `in`. People see the short name: DPDP, ISO 27001.
- A sub-domain has an id of its own in the whole library, because a project keeps only this id: `retail-loyalty` and `travel-loyalty`.

### When something matches

A domain **or** a data type matches, **and** the region matches when regions are named, as in [`01_project`](../../01_project/01_solution/solution.md#suggesting-domains-and-packs). There is one difference while no region is chosen: a pack is suggested with "check the region". A notice with regions is not shown yet, because it is only a text and cannot carry that mark.

### What is checked

The same function checks in the tool, in `npm run check`, at the first loading and at an import. It names every mistake with file or item and field, not only the first.

| Check | Example of a mistake |
|---|---|
| The [schema](../02_contracts/library.schema.json): fields, lengths, form of ids | `domain:` instead of `domains:` |
| An id is there once for its kind, a rule id once in the whole library | Two packs with the rule `PCI-01` |
| Every domain, data type and region that is named exists | `regions: [uae]` |
| `other` and `none` exist and are offered. `none` is named by nothing, `other` has no words and no sub-domains | A data type list without `none` |
| A pack for any project names no domain, data type or region | |
| The date of a confirmation is a real one and not in the future | `2027-02-30` |
| Texts have no hidden characters and no spaces at the ends. Only the prompts and the text of a chunk have several lines | A soft hyphen from a copied text |
| Questions, steps, prepared rows and chunks have each id once. A question names chunks of the template with the same id, and a prepared row that exists. `earlier` names only chunks before it | `used_by: [F]` |
| The text of a chunk has exactly its sections as headings, and every placeholder is one that SIA fills in there | `{{ANSWER}}` instead of `{{ANSWERS}}` |
| The name of the file is the id of its pack, the name of a folder in `templates/` is the id in its files, every file and folder has a name that is known, and a file is saved as UTF-8. Only in the tool | `DPDP.yaml` with the id `dpdp`, `region.yaml` |

Compared with an earlier version. `library-file` and `npm run check` compare with `library.json` on the branch `main`, so a mistake is found before anything is delivered. A branch that has not changed the library may be behind `main`. On `main` itself its last change is compared with what was there before, because two branches can bring the same version without a conflict in Git. The import compares again, with what is loaded:

| Check | Why |
|---|---|
| The version is higher | An earlier build must not take back a rule without anybody noticing. To go back, see [below](#importing-a-new-version) |
| Every item that was loaded is in the file | A deleted file or line would otherwise take a pack from everybody. The message says to write `offered: false` |
| A template keeps the codes of its chunks | Saved documents have them |
| A sub-domain stays in its domain | Projects with the earlier domain could not be saved any more. Withdraw it and add a new id |
| A rule id that was removed, or that belonged to another pack, is not used again. The import looks into all earlier revisions | Documents name rules by their id |
| A confirmed pack with other rules, scope or standard has a later date, or `confirmed: null`. The import looks into all earlier revisions | Otherwise a text looks confirmed that no expert has seen |

What no code can check, the reviewer of a change looks at: an id that gets another meaning, names of customers or people, text copied from a standard, and text that would mislead a model.

## Data

```mermaid
erDiagram
  library_item ||--|{ library_item_revision : "is described by"
  library_import ||--|{ library_item_revision : brought
```

The lines show meaning. They are not foreign keys.

| Entity | One row is | Worth knowing |
|---|---|---|
| `library_item` | A domain, sub-domain, region, data type, pack, notice about what is not covered, set of questions or template | `code` is the id in the files. `is_offered` = 0: no longer offered. It is not `is_active`, because S04-4 says that nothing uses such a row any more, and projects still do |
| `library_item_revision` | What it said in one revision | Never changed. `content` is JSON as in the file |
| `library_import` | One version that was loaded | The reason is in the activity log. Its hash includes the order of the items |

- **One pair of tables for all kinds.** Every kind has the same life: id, order, revisions, offered or not. Tables of their own would mean two for each kind, 12 now and more than 20 later, with the same rules in each.
- **The content is one JSON text.** Nobody searches inside it with SQL. The schema decides what is in it, not the database.
- **A sub-domain is an item of its own,** with its domain in the content. The content of a domain does not repeat its sub-domains, so a change of one gives the domain no new revision. Its name stays known when it is no longer offered.
- **A revision number counts in one database.** An installation that starts with version 3 of the library calls that text `r0.1`, an older one perhaps `r0.3`. Who compares two installations uses the version of the library.
- **`offered` and the order are not content.** Changing them gives no new revision.
- **The hash** is made from the content with its fields in alphabetical order. So another order of lines in a file is no change.
- **`org_id`** is the owner of the platform.
- The nightly look for rows that point to nothing (S04-2) includes these tables.

**Personal data (S04-9):** none. A confirmation names a position.

## How each rule is kept

All rules are in the service (ADR-010). Each has a test that tries to break it.

| Rule | How | Where |
|---|---|---|
| 01 Identity | Ids are compared exactly, those of rules with all earlier revisions. Another meaning is seen by the reviewer | `importLibrary` |
| 02 For all customers | Reviewer | Change of the files |
| 03 What points to a pack | Schema: conditions, or `for_any_project` | Check |
| 04 Always offered | `other` and `none` | Check |
| 05 Starter | `confirmed` is null, or has position and date. It does not outlive a change of the text | Schema, check |
| 06 Own words | Reviewer | Change of the files |
| 07 Not covered | Schema: needs a domain or a data type | Schema |
| 08 First loading | [First loading](#first-loading) | `loadFirst` |
| 09 All or nothing | All checks before the first change, then one transaction | `importLibrary` |
| 10 Version | Compared with the last import | `importLibrary` |
| 11 Nothing goes missing | Compared with all items | `importLibrary` |
| 12 Revisions | Hashes are compared | `importLibrary` |
| 13 Preview | The same comparison without the change | `previewLibrary` |
| 14 Decision and reason | The command refuses to import without `--reason` | `importLibrary` |
| 15 Current at once | `current()` gives the current revision. A project keeps only ids | `current` |
| 16 No longer offered | `is_offered`, and `offered: false` in the answer. The project service refuses it unless the project already has it | `saveProject`, story 21 |
| 17 A decision is kept | An import never touches a project | `importLibrary` |

## Details worth fixing now

### First loading

The library belongs to the owner of the platform, who does not exist before the command for the first person. That command works only while SIA is stopped, so a start always follows. Therefore:

- At each start, SIA loads the library when the own organization exists and nothing was loaded yet. This happens before the server accepts requests. So a person who can sign in always has the lists.
- The same happens once in an installation that exists already, with the first build that has the library.
- One activity entry, "SIA, by itself", with the reason "The library of a new installation". It says how many items of each kind there are.
- User access gets a function that says whether the own organization exists, and which one it is. Today `ownerId()` fails without one.

| State | Start of SIA | Preview | Import |
|---|---|---|---|
| No own organization yet | Loads nothing, says nothing | "First make the first person", exit code 1. A database that is not there is not made | The same |
| Organization, nothing loaded | Loads | Shows everything as new | Loads, with the given reason |
| Delivered is higher | Goes on with what is loaded, one line in the log | Shows the changes | Imports |
| Delivered is the same | Nothing to do | "Nothing to import", exit code 0 | The same |
| Delivered is lower, or the same version with other content | Goes on with what is loaded, one line in the log | Says why it cannot be imported, exit code 1 | The same |
| Delivered is wrong, nothing loaded | Does not start. The log names every mistake. This file never passed `npm run check`, so it is not the tested build | Names every mistake, exit code 1 | The same |
| Delivered is wrong, something is loaded | Goes on with what is loaded, an error in the log | Names every mistake, exit code 1 | The same |

**After a restore** the library is as old as the backup. The log says that a newer version waits, and the import is done again. When the backup is older than the first loading, SIA loads what is delivered, and its revisions start at `r0.1`.

### A build with a newer library

SIA changes nothing by itself (AD-14). It goes on with what is loaded and writes one line into the server log at each start:

| Event | When |
|---|---|
| `library_waiting`, both versions | The delivered version is higher. Import it, or leave it on purpose |
| `library_differs`, the version | The same version with other content. The version was not raised. SIA uses what is loaded |
| `library_older`, both versions | An earlier build runs. SIA uses what is loaded |
| `library_wrong`, every mistake | An error. SIA uses what is loaded, or does not start when nothing is |

### Importing a new version

```text
npm run sia:library                                        preview
npm run sia:library -- --import --reason "DPDP rules confirmed. Decided by the platform admin"
npm run library                                            the same two in a build
```

A preview for example says:

```text
Loaded is version 1, delivered is version 2.

Changed             Pack DPDP                 r0.1 -> r0.2
                      rule DPDP-05 changed, rule DPDP-07 new, rule DPDP-06 removed
                      confirmed by: Data protection officer, 2027-01-15
                    Domain Retail             r0.1 -> r0.2
                      words: webstore new
New                 Pack EU AI Act
No longer offered   Sub-domain Telehealth (telehealth) projects that have it keep it
Unchanged           103 items

Nothing was changed. To import it, add --import and --reason "...".
```

For each changed item the preview names the fields that changed. For a pack it also names each rule that is new, changed or removed, and for questions and templates each question, step, row and chunk, without its text. A sub-domain has its id behind its name, because two domains can have one with the same name. Another order of the items is shown too.

1. The command checks the delivered file before it opens the database. With a mistake it ends there.
2. It works only while SIA is stopped, because one process writes (AD-4).
3. It compares and shows the result. Without `--import` it ends here.
4. In one transaction it saves the new revisions, the order, what is offered, the import and one activity entry.

- **The entry** is in the area "Templates, packs and models". It lists what is new, changed, no longer offered and offered again, each with its revisions, and the ids of new, changed and removed rules. The command cannot know who sits at the keyboard. So the entry says "SIA, by itself" with the reason, as for the first person, and nobody can put a name into the log that is not proven. The reason should say who decided.
- **When this build also updates the database,** the command does that first, with a backup, as the command for the first person does. That is also so for a preview, and the command says it.
- **A higher version in which no item changed** is recorded too, so the line in the server log ends.
- **To take an import back,** the earlier content is delivered with a higher version. Nothing is deleted, so no backup of its own is needed. The rules above still hold, so three things differ from the earlier content: what the import added stays, with `offered: false`. A rule that it removed gets a new id. A pack whose rules, scope or standard it changed needs a new confirmation, or `confirmed: null`.

### Why a command and not a page

| | Command | Page |
|---|---|---|
| When a new version arrives | With a build. SIA is stopped then anyway | The same, plus a later sign-in |
| Who can do it | Whoever runs the server, after a platform admin decided | A platform admin, proven by the sign-in |
| Needs first | Nothing | Mockup, UX, contract, a feature, tests in browsers |
| Lives how long | Stays useful for installations | Replaced soon by the pages for templates and packs (CFG-01, CFG-03) |

Decided is the command. The page comes with CFG-03, where packs can also be read. It will call the same two functions.

### What a change means for projects

| Change | Effect |
|---|---|
| A pack gets a new revision | Counts at once in every project that chose it, also in approved ones and for all customers. Saved drafts keep what they were built with. The active run says "Compliance packs: changed" when the text for prompts is another one |
| A name or words change | The project shows the new name. Its choice stays |
| Something is no longer offered | Projects that have it keep it, and can save, send and be approved with it. The last revision goes on counting. Others cannot choose it |
| It is offered again | As before |
| Something new | Can be chosen at once. A project is told only when somebody opens its setup |
| A project removed a pack | Stays removed, whatever the pack says now |

A pack with a wrong rule is corrected with a new revision, not by no longer offering it. Otherwise the wrong rule goes on counting where the pack was chosen.

An earlier revision of a project shows its choices with today's names. Which wording counted at that time is known for every run, because a run keeps short name, revision and mark.

### What stories 21 and 22 need

| Where in `01_project` | Uses |
|---|---|
| `getProjectOptions` | Domains, regions and data types |
| `suggest` | Words, conditions, reasons, `not_covered`. Domains and notices that are no longer offered are left out. Such a pack is in the answer only when the saved project has it, then always in the group "chosen earlier". Once it was removed and saved, it cannot be ticked again |
| `saveProject` | Every id has to exist, and has to be offered unless the current revision of the project already has it. A sub-domain belongs to one of the two chosen domains |
| `sendProject`, `missing` | `other` needs a description of the domain. `none` counts as an answer and stands alone |
| `snapshot` | For each chosen pack: short name, revision and mark |

These approved parts of `01_project` have a gap that shows only now. Story 21 changes them:

| Change | Why |
|---|---|
| Option in `getProjectOptions`: `offered` | The form of a project with a domain that is no longer offered would show an empty field, and the next save would lose it |
| `getProjectOptions`: a list `packs` with `id`, `short_name`, `name`, `revision`, `confirmed`, `offered` | "Configuration in force" and an earlier revision have only ids. Names come only with a suggestion today |
| Pack in the answer of `suggest`: `confirmed`, `offered` | To show "Starter" and "No longer offered". Both words go into the mockup and the UX of `01_project` first (S11-1) |
| Nightly look for rows that point to nothing | Also ids of the library in the ticks and domains of a project |

## The first content

It is in [library/](../../../library/): 12 domains with 55 sub-domains, 7 regions, 6 data types, 12 packs with 73 rules, and 14 notices about what is not covered. All packs are starters.

It follows the sample data of the [mockup](../../../01_mockup/01_project/01_ux/mockups/project.js), with these differences:

| Difference | Why |
|---|---|
| GDPR and DPDP also match health data, payment card data and data of children | These are personal data too. Somebody who ticks only "Data of children" would get no privacy pack, without a word |
| 20 words left out, such as order, delivery, store, claim, permit and card | They are in many descriptions of software. "Teams order development work and follow it to delivery" and "An app that stores documents" would suggest Retail. The list is in `domains.yaml` |
| New notices: privacy laws of regions without a pack, online services for children, education outside the United States, telecom, HR | Personal data in the Middle East gave neither a pack nor a notice |
| WCAG names the UX work too, and HIPAA has a rule about access by the patient | Screens are made in stage 1. The other privacy packs have such a rule |
| The notice about health rules appears for health data too, and not for the United States alone | There the HIPAA pack applies |

**To confirm by an expert,** before the first project with sensitive data of a real customer. Each file says it at its top.

| Pack | To confirm |
|---|---|
| All | That the checklist is complete enough, and to whom it applies |
| GDPR, DPDP | Whether "Financial records or transactions" alone should point to them too, for example for salaries |
| DPDP | Fit with the Rules of November 2025. Most duties apply from May 2027 |
| HIPAA | The rule about access by the patient, and the changes of the Privacy Rule of November 2026. The planned Security Rule is not in force |
| GDPR | Whether EU and UK still fit in one pack |
| SOX | That the region means where the company is listed, not where its customers are |
| AML and KYC | It stands for no single law. Which countries matter, and whether insurance needs it |
| WCAG | Level, and laws that make it a duty |
| PCI DSS | Fit with version 4.0.1 |
| ISO 27001, TOGAF, TM Forum, SAFe | Edition in use. SAFe no longer has version numbers |
| Domains and not covered | Words, and whether an important topic is missing |

**Tried on 29 December 2026** with Node.js 26.15.1: content and example fit the schema, all ids exist and are there once. The six [suggestion examples](../../../01_mockup/01_project/02_brd/BRD.md#suggestion-examples) of `01_project` give exactly the expected packs, and the three sample projects of the mockup give the domain Information Technology only. The tables have the common columns, no trigger and no foreign key.

## Room for the later parts

Only to show that nothing has to be built anew. None of it is built now.

| Later | Fits as |
|---|---|
| Templates and prompts (CFG-01) | Kind `template`, text from Markdown files, in chunks. The first one and the kind `question_set` come with story 36, see the [vision design](../../05_vision/01_solution/solution.md#questions-and-template). Their pages come later |
| Certified PDF (CFG-04) | Not in `library.json`. The revision names a file and its hash, and the design of CFG-04 decides where the file is |
| Templates and packs of one project (CFG-02, CFG-05) | A column `project_id` in `library_item`, null for the platform. SQLite takes every null as different, so two unique indexes replace the one of today: for rows with a project and for rows without. A project cannot use an id of the platform, because a choice keeps only the id |
| Models (CFG-07) | Kind `model`. Only the name of the variable for the key, never the key |
| Routing (CFG-08) | One item of the kind `routing`, so its rules change together. This is the `r0.2` that a run shows |
| Rubrics and metrics (CFG-11) | Kinds `rubric` and `metric` |

A new kind is a list in the schema, and a line in the service. That raises `format` only when an earlier reader could not work any more.

**When people edit packs on a page,** three things are added:

- `version` in `library_item` (AD-9), and a column in the revision that says whether it came from a file or a person.
- An import compares with the last revision that came **from a file**. When the file has not changed, the edit stays. When both changed, the import stops at this item and a person decides. The same holds for `is_offered`: the page part also keeps what the last file said about it. So an import never overwrites an edit silently.
- Rule 11 then counts only for items that came from a file.

## What could be misused

| Misuse | Prevented by |
|---|---|
| Somebody weakens a pack in the files | Every change is reviewed (S02-10), the version has to go up, the preview names the pack, the entry has both revisions |
| Text in a pack gives a model instructions, for every project | The same review. Rules, templates and prompts are the texts of the library that get into prompts, and the answer of a model starts no action (S05-9). A page for editing needs an answer of its own to this |
| Somebody changes `library.json` on the server | Possible for whoever runs the server, like changing the code. It is checked again and needs an import with an entry. Accepted |
| A pack disappears by mistake | Refused (rule 11) |
| An earlier build brings back earlier rules | Refused (rule 10) |
| A change for one customer changes the rules of another | True for a shared installation: one library for all. The preview shows it, runs warn. Packs of one project come with CFG-05. Until then a wish of one customer does not go into a shared pack |
| Customers learn about each other from the library | It names none (rule 02). The entry about an import is seen only by platform admins |
| Somebody relies on a starter pack | "Starter" next to its name, the fixed text that packs are not legal advice, and the notices |
| Script text in a name | Shown as text (S05-6) |
| An import in the name of somebody else | The entry names no person |

## What changes elsewhere

Done with the approval of this design:

| Where | Change |
|---|---|
| Architecture, AD-14 | "when a platform admin imports a new version" becomes "when a new version is imported after a platform admin decided so". Domains, regions and data types are named too |
| Architecture, table of contracts | One line for `library.schema.json`. It is delivered with SIA and not exchanged, so it has no sequence number and no project code |
| BRD of `03_activity-log`, list of actions | "Load the library" by SIA itself, and "Import a new version", in the area Templates, packs and models |
| Feature list, "Library content at the start" | A line for domains, regions, data types and notices |

With story 20: README of the code (commands, `library-file`), `npm run check` compares `library.json` with the files, the build gets the script `library`, and the start hands its log to the modules. Done with story 21: [what `01_project` changes](#what-stories-21-and-22-need).

## Order of building

Story 20, server only:

1. Tool, `library.json` and its checks, also in `npm run check`.
2. Tables, and loading at the first start.
3. Preview and import, with the command.
4. `current()`, with the lines in the log about another version. The start hands it over in story 21, when `01_project` uses it.

**Built on 29 December 2026** with story 20. What the build made clearer is in the text above: the comparison with `main`, names of files and folders, `library_wrong`, the preview, and what it means to take an import back. "Not in the future" counts from the place on earth where the day begins first.

**Used by `01_project`** since 29 December 2026, with story 21. Differs from the text above in one point: a pack that is no longer offered can still be saved as a removed one, also by a project that never had it.

**Changed on 30 December 2026** with the design of `05_vision`, as approved by Rajesh Verma: two more kinds, `question_set` and `template`, and three functions. Their content is in `library/templates/vision/`. Story 36 built it and raised the version of the library to 2. A list that an earlier library does not have counts as empty, so its content stays the same for the comparison.

## Open questions

They are in the [BRD](../../../01_mockup/08_configuration/02_brd/BRD.md#open-questions).

## Decisions

Made by Rajesh Verma on 29 December 2026.

| Decision | Described in |
|---|---|
| A command imports a new version, no page for now | [Why a command](#why-a-command-and-not-a-page) |
| One set of three tables for all kinds of items, with the content as JSON | [Data](#data) |
| Projects keep an item that is no longer offered, and its last revision goes on counting there | [What a change means](#what-a-change-means-for-projects) |
| "Starter" stands next to a pack that no expert has confirmed | [What stories 21 and 22 need](#what-stories-21-and-22-need) |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 29 Dec 2026 |
