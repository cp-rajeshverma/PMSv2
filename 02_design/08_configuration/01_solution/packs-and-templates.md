---
title: "Packs and templates solution"
template: solution-design
capability: 08_configuration
status: final
created: 2026-12-31
updated: 2027-01-01
sources:
  - ../../../01_mockup/08_configuration/02_brd/BRD.md
  - ../../../01_mockup/08_configuration/01_ux/EXPERIENCE.md
  - ../../05_vision/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Packs and templates solution

How packs and templates are read and changed on pages, for the platform and for one project. It builds the [configuration BRD](../../../01_mockup/08_configuration/02_brd/BRD.md), rules 44 to 54, on top of the [library](solution.md), whose rules all stay. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply.

| Part | File |
|---|---|
| Entities | [tables-pages.sql](tables-pages.sql): changes of two tables that are installed, and two new ones |
| API | [api-library.yaml](../02_contracts/api-library.yaml), with an example of every answer in `examples/` |
| Models and calls | [models.md](models.md) |

## Parts

The library service gets the functions for the pages. Its checks are those of the [library](solution.md#what-is-checked), so a pack from a page has to be as right as one from a file.

```mermaid
flowchart LR
  P[Pages] --> A[Routes] --> S[Library service]
  F[library.json] -- import --> S
  S --> C[mistakesIn: one check for both]
  S --> D[(items, revisions, drafts, files)]
  S -- "current, rulesFor, template: with the project" --> O[Projects, vision, later stages]
  T[Try a draft] -- "promptFor with the draft" --> V[Vision]
```

### What other modules may call

| Function | Changes to | First used by |
|---|---|---|
| `current(project)` | Also gives the packs of this project, at the end and with `own: true`. Without a project only those of the platform | `01_project` |
| `rulesFor(project, packs, {...})` | Gets the project, and looks only at packs of the platform and of this project. Two projects can have the same id for different packs, so without it the rules of another customer could get into a prompt | Prompts |
| `template(id, project)`, `questionSet(id, project)` | The own one of this project when it has one in use, otherwise that of the platform. With `own` and `revision` | `05_vision` |
| `hadTemplate(id, project, { own, revision })` | New: whether that template ever had this revision, also an own one that ended. So a text names no prompt that SIA never made | `05_vision` |
| `draftOf(person, id, { code, version, own })`, `mayTry(person, code, { own })` | New: the draft of a template, for trying it with the answers of this project, and whether this person may. `own`: of the own template of the project | `05_vision` |
| `changeCustomer(transaction, { project })` | New: everything that belongs to the project gets the `org_id` of its new customer, in the same change | `01_project` |

In all of them `project` is the id. `ofProject(code)` gives the routes below `/projects` the same functions as for the platform. They are one code: it gets the place, and with it the feature, the area of the entries and the `project_id` of every query.

## Data

| Entity | One row is | Worth knowing |
|---|---|---|
| `library_item` | As before. `project_id` says to whom it belongs | `file_hash` and `file_is_offered` are what the last file said. Null: made on a page |
| `library_draft` | One change that nobody uses yet | At most one for each item. The content has the form of a revision, and may have mistakes |
| `library_file` | The certified PDF of one revision | In the database, so every backup has it, and a restore never misses a file |

- **A new item** is a row with `revision` 0 and its draft. `current()`, all lists for choosing and the nightly look for a missing revision leave it out. Its `sort_order` is one more than the highest of its kind. Discarding its draft sets `is_active` to 0. The id can then be used again, because nobody ever used it, and the same row comes back.
- **`draft_version`** of the item is the version of its last draft. The next draft goes on counting, also after one was used or discarded. Otherwise a page that was left open could use, overwrite or discard the next draft of a colleague, because both would be version 1.
- **Discarding a draft** deletes its row, as deleting an unsaved text. The entry says so.
- **`library_item_revision.import_id`** is null for a revision from a page. `created_by` says who put it into use.
- **`mark` and `revision`** follow the rules of today. So runs warn when a text for prompts changed, and only then.
- **The nightly look** also covers drafts, files and `project_id`.
- **An own template counts only with `is_offered` = 1.** Nobody else could be offered it, so the column says whether the project uses it: 0 while its first draft waits. `begun_from` of the item is the revision of the platform with which it began.
- **Another customer:** items, revisions, drafts and files of the project get the new `org_id`.
- **Size:** 12 files of 2 MB add 24 MB to the database and to each of the 30 nightly backups. A file of 10 MB is written in one transaction, see [tried](#tried).
- **Personal data (S04-9):** who changed something. A confirmation holds a position. A certified PDF can name the expert who signed it: the page says that everybody with a role can save the file.

## Drafts, and putting into use

| Step | What happens |
|---|---|
| First "Save draft" | The draft begins with the current revision, which it remembers in `begun_from` |
| Every save | One entry, as for a chunk. `version`, conflict and repeat as everywhere (AD-9). The answer has all mistakes that `mistakesIn` finds, also compared with all earlier revisions. The draft is saved in any case, unless it does not fit the contract |
| "Put into use" | In one transaction: version, no mistake, a reason, the item is still at `begun_from`. Then the next revision is written, `mark` calculated, the draft deleted, one entry |
| The item changed meanwhile, for example by an import | 409 `newer_revision`. The page shows both texts |
| A save after that | The page sends `begun_from` with every save. It stays as it was, unless the person chose "Go on from the new one" after seeing both. So nobody undoes an import without knowing it |

- **What counts as the same** is decided by the hash of today. A draft without a difference cannot be put into use.
- **Confirmed packs:** when rules, scope or standard differ, the new revision has `confirmed: null`. The person cannot keep the earlier confirmation. `confirmPack` writes the next revision with position and date, and needs no draft. While a draft waits, it is refused, because nobody would know what was confirmed.
- **No longer offered** (`setPackOffered`) is not content and gives no new revision, as with an import. It needs a reason.
- **Mistakes in plain words:** the checks name a mistake as for a file, and `page-mistakes.mjs` gives its place and text for a page: "Rule DPDP-02: It names no stage".
- **Texts of one line** get spaces for line breaks, because people paste from documents. A text that nobody changed stays exactly as it is.
- **The answer of a pack** also has `choices`: domains, kinds of data and regions with their names. Who only reads packs could not get the names otherwise.
- **Rule 01:** `mistakesAgainst` of today checks ids of rules that were removed or belonged to another pack. It gets the revisions of the platform and of the project.

### An import after a change on a page

For each item of the file, `file` is its content now, `last` is `file_hash`, and `now` is the hash of the current revision:

| Page changed it (`now` is not `last`) | File changed it (`file` is not `last`) | Import |
|---|---|---|
| No | No | Nothing |
| No | Yes | The next revision, as today |
| Yes | No | Nothing. The change on the page stays |
| Yes | Yes, and `file` is `now` | Nothing, only `file_hash` follows |
| Yes | Yes | Stops, and names the item |

- **To decide,** the command gets `--keep pack/dpdp` or `--take pack/dpdp`, once for each such item. The preview names them all. `--take` starts the next revision from the file, so the text of the page stays in the history. Both set `file_hash` and `file_is_offered` to those of the file, so a decision is asked for only once.
- **Pages only:** a pack that is still a draft, with the same id as one in the file, is named too. `--keep` leaves it a draft, `--take` starts its first revision from the file. A kept one is not asked for again until the file changes. When its draft is discarded, the pack comes from the file with the next import.
- **`offered`** is compared in the same way with `file_is_offered`.
- **Questions and template of a stage are decided together,** because a chunk needs its questions. When one of the two stops, both do, and `--keep template/vision` counts for both.
- **The result is checked too,** and not only the file: what stays from a page and what comes from the file have to fit together. Otherwise the import stops and names the mistake.
- **An open draft** stays. Its `begun_from` is then an earlier revision, so putting it into use says that something is newer.
- **An item that was made on a page and comes with a file too,** with the same id: named as a conflict. `--keep` or `--take` decides, and from then on it counts as one from a file.
- **Rule 11** looks only at items with a `file_hash`.
- Items of a project are never touched by an import.
- `library-file` and `npm run check` do not change: they compare files with files.

## Certified PDF

- **Adding:** `attachPdf` gets name and content as base64 in JSON. The route may have 14,000,000 bytes, `x-most-bytes` in the contract, all others stay at 1 MB. The largest file has 10,000,000 bytes.
- **Checked:** begins with `%PDF-`, the size, and a name of at most 120 characters without a path, which ends with `.pdf`. Otherwise a program could be saved on the computer of a reader under a harmless look. Nothing else: SIA cannot say whether a PDF is harmless. So it never opens one. The page saves it on the computer, where the protection of the computer looks at it.
- **Reading:** `readPdf` gives it as base64 too, only after "Save on this computer". Lists read name, size and revision, never the content.
- **Time:** a page waits 15 seconds for an answer, and longer for a large request or file: one second more for each 50,000 characters.
- **One file for a revision.** Another one for the same revision is refused with 422: the certified text would change without a trace. After `confirmPack` there is a new revision, which can have a new file.
- **Why in the database:** one place, one backup, no new door to the file system (AD-11). Above about 100 files this should be looked at again.

## Templates

**What a page can change:** of a question `text`, `example`; of a chunk `instructions` and its text; `missing` and `draft`. The contract has only these fields, so nothing else can arrive. The service puts them into the content of today. The checks then find a heading, a table or a placeholder that is gone.

- **One draft for two items.** The questions of a stage (`question_set`) and its `template` have the same id and are one thing for people. A draft of each is saved in the same transaction, and both are put into use together. Only what differs gets a new revision.
- **One revision for people.** The template gets the next revision also when only a question changed, on a page and with an import. So people see one number that always goes up, and a prompt that was made with other questions names another revision. The questions themselves get one only when they differ. Their text of an earlier revision is the newest one before that of the template.
- **Dividing lines of an answer** are in both prompts. A new check: `=== SIA TEXT ===`, `=== SIA QUESTIONS ===` and `=== SIA END ===` are there once in `draft`, the last two in `missing`, and `{{MARK}}` stands around the information. Without them no answer could be read, and text from people could look like an instruction (S05-9).
- **A template without `missing`,** such as `expectations`, has null there on the page, for reading and for saving. Nobody can add that prompt, and the vision cannot lose its own. An answer that is a list has `=== SIA ITEMS ===` in the place of `=== SIA TEXT ===`. Each template has placeholders of its own, and one that no stage uses is a mistake.
- **A chunk that stands for many** has `for_each`. In `journeys` the chunk `JOURNEY` stands for every journey of a run. It needs exactly one chunk before it, the plan. Nobody can change this on a page, and `sections` shows it. Who tries a draft then chooses one journey of the run, so the prompt is `journeys/UJ-01-trial`. In `mockups` the chunk `SCREEN` stands for every screen, alone and without sections, and the prompt is `mockups/SCR-01-trial`. Such a chunk has the answer `mockup`.
- **Several templates in one stage,** such as `expectations`, `journeys` and `mockups`, are one choice for a rule of "Models and routing", with the chunks of all of them.
- **Everything that SIA fills in has to be there,** in both prompts. Otherwise a model would miss for example the rules of the packs, and nobody would see it. What is asked in particular has no placeholder, because nothing would fill it in. Both are checked in files too.
- **Headings below the sections, the first line of each table and the places for figures** have to stay in the text of a chunk, compared with the revision with which the draft began. Only a page is checked for it, because a file can come together with other code.
- **No new template on a page.** A stage without code could not use it.

### Trying a draft

`tryTemplate` gets project, run and prompt. It asks the stage of the template for `tryPrompt` with the content of the draft instead of the template in use. The prompt of the expectations is called `next`.

- **Who:** whoever may change the template, with `run.read` in the project of the run. `promptFor` checks this for every trial, also for one that comes with `startCall`: without `library.update`, or `library.update_project` for an own template, it is refused. For the platform only projects of the own company, because the answers of a customer are not test data (S04-10).
- **The answer:** copied and pasted, or with a call. Then `checkTrial` runs the checks of the vision for this chunk. `startCall` gets the version of the draft, so the prompt is the one that the page showed. The call counts for the limit of that project. Its prompt has the name `vision/B-trial`, for an own template `vision/B-own-trial`, and the usage says "Tried a template".
- **`tried_at`** is set, without an entry, when an answer could be read, and only while the draft has the content that was tried. Every save empties it.
- **An answer belongs to one draft.** `made_from` of a trial has the version of the draft as `draft`. An answer to an earlier one is refused, because a call can arrive after the next save.
- **Which run:** copying works with the answers of any run. A call needs the active one, as every call. A draft with a mistake cannot be tried.
- **Nothing is saved in the run,** no text, no question, no mark.

This is the check of quality that the [architecture](../../00_foundation/01_architecture/architecture.md#left-to-later) asks for before templates can be edited. Comparing the results of many drafts by numbers belongs to `15_quality`.

## Packs and templates of one project

- **Own packs** are items of the kind `pack` with a project. Their id must not be one of the platform, and later one of the platform cannot take it either: the import names it, and the platform chooses another id. A ticked pack is known by its id only, so both would mean different things.
- **They are never suggested.** Project setup lists them below the suggestions, with "Only this project". Their fields for domains, data and regions are empty, and `for_any_project` is true. The service sets them, whatever a page sends.
- **Checks** look at the platform and at this project, never at another one. When the platform later brings a rule with an id that an own pack has, only that pack names it: its page says so at once (`clashes`), and its next draft has it as a mistake. Other own packs are not stopped, and neither is the import, because one project could hold back the updates of all.
- **An archived project** changes nothing of its own, as everywhere (RULE-PRJ-20). Before the approval it can, because its packs are chosen then.
- **An own template** has the id of that of the platform on purpose, and the kind says that this is allowed only for `template` and `question_set`. `beginOwnTemplate` makes both items with a draft that begins with the revision of the platform (`begun_from`). Until it is put into use, the project uses that of the platform. A newer one of the platform does not stop its first use: the page says it, and nothing is mixed. What stays fixed is compared with the text that the draft began with, so a chunk that the platform got later is no mistake.
- **The first use** writes the questions too, also when nobody changed them. Otherwise a later question of the platform could get between them and the chunks.
- **`endOwnTemplate`** sets `is_active` to 0 and discards the draft. A later own one goes on with the next revision of the same item, and begins with the text that the platform has then. Discarding a draft that was never used ends it too. The request names the draft that the page saw, so nobody discards one of a colleague unseen.
- **It is tried** only with the answers of its project, also of a customer's one: they stay in the project. The prompt is called `vision/B-own-trial`.
- **Whose template a text was made with:** today the vision keeps only the revision, and refuses a text whose revision is higher than the current one. With two templates, r0.3 of the platform and r0.1 of the project can follow each other. So `made_from` and `vision_draft` get `template_of`, `platform` or `project`, and revisions are compared only within the same one. A text of the other one gets the warning "The template changed", and can be saved. A `made_from` without `template_of`, which a browser kept from before, means the platform.

| Feature | Who has it at first |
|---|---|
| `library.read`: packs, with their files | Every role, platform admin |
| `template.read` | Project admin, platform admin |
| `library.update`: everything of the platform | Platform admin, locked |
| `library.update_project`: packs and own templates of the project | Project admin, platform admin |

Templates hold the prompts, so not everybody reads them. A project admin of a customer can change what a model is asked in the own project. The checks, the marks around information and the limit hold for them too.

## What changes in other modules

| Where | Change | Story |
|---|---|---|
| Foundation, API frame | `x-most-bytes` at an operation, from the contract into `contract.json` | 47 |
| `08_configuration`, command | `--keep`, `--take`, and the comparison with `file_hash` | 47 |
| `05_vision`, service | `promptFor`, `mayWrite` and `titleOf` know a prompt with the ending `-trial`, and `tryPrompt` and `checkTrial` are new. From story 49 on it hands the project to `template`, `questionSet` and `rulesFor` | 47, 49 |
| `05_vision`, contract and table | `template_of` in `MadeFrom`, not required, `platform` when it is missing. A column in `vision_draft` with a script of its own. `checkMadeFrom` compares within the same template | 49 |
| `01_project` | `current(project)`. Project setup shows own packs in the group `only_project`. `getProjectOptions` gets `own` for a pack, and the code of the project. Without it, or for somebody who may not open the project, there are none. First in its mockup | 49 |
| `01_project` | `projectsWithPacks()`: which projects have a pack now, without archived ones | 47 |
| `02_run` | Nothing | – |
| `03_activity-log` | The actions of the [list](../../../01_mockup/03_activity-log/02_brd/BRD.md#recorded-actions) | 47, 49 |

## What could be misused

| Misuse | Prevented by |
|---|---|
| Somebody weakens a pack or a prompt | Draft, reason, an entry with both revisions, every earlier text stays. For the platform only platform admins |
| Text in a pack gives a model instructions, for every project | Only platform admins write packs of the platform. A model has no tools, code checks its answer, a person reads it |
| A project admin changes a prompt so that checks are passed | The checks are code and stay the same |
| A pack of one project shows up in another, or its rules get into a prompt there | `project_id` in every query, also of `rulesFor`, and a test with two projects that use the same id |
| A confirmation stays with another text | The service removes it with the changed text |
| A harmful PDF | Never opened by SIA, saved only after a click, the page says who added it |
| Many large files | One for each revision, 10 MB, only people who may change the pack |
| An id that tells customers about each other | The refusal for an id says only that it is not free |

**Built** with stories 47 and 48, and 49 for one project, on 1 January 2027. What the build made clearer is in the text above.

## Order of building

| Session | Stories | At the end a person can |
|---|---|---|
| 2 | 45 and 46, see [models](models.md#order-of-building) | Get a checked draft from a model without copying, within a limit |
| 3 | 47 server of packs and templates, 48 their pages. Side by side, the contract is the border | Change a pack or a prompt, try it, and put it into use |
| 4 | 49 packs and templates of one project, server and pages. 50 key flow over everything, every requirement and rule with its test, full check | Give one project its own rules and prompts. The capability is complete |

The limit and the excluded models of a project come with session 2 already, because no call can be made without them.

## Tried

On 31 December 2026, outside the repository, with Node.js 26.15.1:

- The script on a database with items that are installed. They get what the last file said, and both new indexes refuse the same id twice in their part only.
- The five cases of an [import](#an-import-after-a-change-on-a-page).
- **A file of 10 MB:** 213 to 280 ms to save with the settings of SIA, 46 ms to read the request, which has 13,333,377 bytes. During this time SIA answers nobody else. That is accepted: files are added rarely.
- Every example against its contract.

**Not tried:** the pages with real data, and how a changed prompt changes the drafts of a model.

## Decisions

Made by Rajesh Verma on 31 December 2026.

| Decision | Described in |
|---|---|
| Changed on pages by platform admins, as a draft first, with a reason. A changed pack is a starter again | [Drafts](#drafts-and-putting-into-use) |
| Certified PDFs in the database, up to 10 MB each | [Certified PDF](#certified-pdf) |
| Rubrics and metrics come with `15_quality` and `16_metrics` | [BRD](../../../01_mockup/08_configuration/02_brd/BRD.md#scope) |
| Four sessions, this design included | [Order of building](#order-of-building) |

## Open questions

They are in the [BRD](../../../01_mockup/08_configuration/02_brd/BRD.md#open-questions).

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The decisions above approved. The design itself is approved with its pull request | 31 Dec 2026 |
