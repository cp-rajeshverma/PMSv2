---
title: "Usage solution"
template: solution-design
capability: 06_usage
status: final
created: 2026-12-30
updated: 2026-12-31
sources:
  - ../../../01_mockup/06_usage/02_brd/BRD.md
  - ../../../01_mockup/06_usage/01_ux/EXPERIENCE.md
  - ../../02_run/01_solution/solution.md
  - ../../04_user-access/01_solution/solution.md
  - ../../05_vision/01_solution/solution.md
  - ../../07_dashboard/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Usage solution

How SIA and RAM build what the [usage BRD](../../../01_mockup/06_usage/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open. It fits the code after stories 40 to 43.

| Part | File |
|---|---|
| Entities | [tables-sia.sql](tables-sia.sql), [tables-ram.sql](tables-ram.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API | [api-sia.yaml](../02_contracts/api-sia.yaml), [api-ram.yaml](../02_contracts/api-ram.yaml), [what both share](../02_contracts/common.yaml), with an example of every answer in `examples/` |
| Usage for RAM | [published-usage.schema.json](../02_contracts/published-usage.schema.json), [example](../02_contracts/examples/published-usage.json). The part `usage` of a [published run](../../02_run/02_contracts/published-run.schema.json) |
| What RAM needs first | [Dashboard, first part](../../07_dashboard/01_solution/solution.md) |

## Parts

```mermaid
flowchart LR
  subgraph SIA
    V[Vision, later stages] -- "countAnswer, handed over by the start" --> S[Usage service]
    S --> D[(usage entities)]
    S -- "registers facts and a part" --> R[Run service]
    S --> A["Access: seesCost"]
    C[Command: token log] --> S
    P[Pages] --> S
  end
  R -- published run --> X[Exchange] --> I[RAM: import of 07_dashboard]
  subgraph RAM
    I --> T[Usage service] --> E[(published_usage)]
    Q[Page] --> T
  end
```

- **The vision has an earlier build order,** so it does not import this module (S01-4). `modules.mjs` hands it two functions, as it does with the library.
- **Calculating, dividing into sessions, reading a token log and making texts** are pure functions without a database.
- **No total is stored.** Every sum is calculated from the entries, so it cannot contradict them.

### What other modules may call

| Function | Does | First used by |
|---|---|---|
| `countAnswer(person, {...})` | Adds one estimated entry, or nothing when it is there already. See [below](#counting-an-answer) | `05_vision`, every later stage with copy and paste |
| `modelChoices()` | The offered models: `[{ model, name }]`, by name | `05_vision` |
| `requireOffered(model)` | Refuses a model that is not offered, before an answer is read. So the rule stays here | `05_vision` |
| `previewTokenLog`, `loadTokenLog` | What a token log would add, and adding it | The command `token-log` |
| `lostRows()`, `loadFirst()` | For the nightly look, and for the first start | `start.mjs` |

Adding a measured entry comes with the first call that SIA makes itself (S02-7). The table has every column for it.

## Data

| Entity | One row is | Worth knowing |
|---|---|---|
| `language_model` | A model that people can name | `is_active` says whether it is offered. `characters_per_ten` is a whole number: 27 for 2.7 |
| `model_price` | One price of a model | The highest `number` counts. Prices for long prompts are a second row with the same number and `prompt_over` |
| `usage` | What one activity used with one model | Only added. It has names and numbers, not only ids, so it explains itself when its run is gone |
| `published_usage`, in RAM | One published entry, or the sum of the runs that were never published | All rows of a project are replaced together |

- **`run_number`, not the id of the run:** the row of a deleted run stays in `run`, so its status can always be asked for. Nothing is registered for `remove`. That alone keeps RULE-RUN-19.
- **Another customer:** the service registers with `onCustomerChange` of the project service and changes `org_id` of `usage` in the same transaction.
- **`mark`** makes an entry unique in its project. For an answer it is a hash of the run, the name of the prompt, what the prompt was made from, and the answer after the cleaning of `read-answer.mjs`. What it was made from is `inputs`, `template` and `configuration` of `made_from`, without the time. So the same words, for example "no questions", count again when somebody asked with other answers, and a request that is sent again counts once. For a line of the token log it is a hash of session, from, to, provider, model and version, as they stand in the file. The answer cannot be read from the hash.
- **Money** is whole millionths of a dollar. A price is stored for a million tokens: $4 is 4,000,000.
- **Personal data (S04-9):** `created_by`, the internal number of the person. Prompts and answers are not stored, only their length.

## How each rule is kept

All rules are in the service. Each rule that forbids something has a test that sends the forbidden request.

| Rule | How | Where |
|---|---|---|
| 01 to 03 What counts | [Counting an answer](#counting-an-answer) | `checkAnswer` of the vision, `countAnswer` |
| 04 What an entry holds | No column for a prompt or an answer | Table |
| 05 Whose run | The run in the address. No look at whether it is active | `countAnswer` |
| 06 From and to | `at` in `made_from` | `countAnswer` |
| 07 Never changed | The store has one `INSERT` and one `UPDATE` of `org_id` | Store |
| 08, 09, 13, 14, 17 Calculating | [Calculating](#calculating) | Pure functions |
| 10 Marked | `source` with every entry, an estimated part in every sum | Contract |
| 11 Models | [Models and prices](#models-and-prices). A model that is not offered is refused with 422 and `fields.model`, before the answer is read | `addModel`, `updateModel`, `countAnswer` |
| 12 List price | Words of the page | Page |
| 15 New price | A new row, never a changed one | `updateModel` |
| 16 No price | `cost` is null, in the table, in every answer and in the file | Contract |
| 18 Session | [Counting an answer](#counting-an-answer) | `countAnswer` |
| 19 Who sees it | [Who may see it](#who-may-see-it) | `check`, `seesCost` |
| 20 People | No answer has a sum for a person. The contract for RAM has no place for a name | Contract |
| 21, 22 Publishing | [Publishing](#publishing) | `freeze` |
| 23 to 26 Token log | [Loading the token log](#loading-the-token-log) | Command |

## Details worth fixing now

### Who may see it

**New function of the access service,** as its [design](../../04_user-access/01_solution/solution.md#what-other-modules-may-call) names it: `seesCost(person, project)`. True for an active platform admin, and for an active person of the organization that owns the platform with a role in this project. Without a project a role in any project counts. It is in `packages/server`, so RAM gets it too.

| Feature | Who has it at first | Locked |
|---|---|---|
| `usage.read` | Every role in a project, platform admin | |
| `price.read`, only SIA | The same | |
| `usage.read_platform`, only SIA | Platform admin | Rule 19 |
| `price.update`, only SIA | Platform admin | Rule 19 |

- **The feature alone is not enough:** a project admin of a customer has it. So every function of this module asks `seesCost` first and refuses with 403 `not_allowed`. The feature cannot hold this rule, because features belong to roles and not to companies.
- **`can.cost`** in the own account says it to the menu, also in RAM. It is `seesCost` without a project.
- **The page of a run and the comparison** leave the line out. They do not say that something is missing.
- **No tokens on the page of a prompt,** because everybody who writes sees it.

### Counting an answer

In `checkAnswer` of the vision, after the answer was read:

1. Only for `kind: answer`. Not when the reading itself failed: dividing lines are missing (RULE-VIS-14), the questions of "missing" cannot be read, or the answer belongs to another prompt. A chunk whose text has a blocking problem counts: the model has written it.
2. The vision makes the prompt again and takes its length. So nothing about it has to come from the page. When the prompt cannot be made any more, for example because a needed answer was removed meanwhile, nothing is counted (RULE-USE-03).
3. `countAnswer(person, { code, run, stage, use_case, type, subtype, text, prompt: { name, characters }, answer: { content, characters }, model, made_at })`.

| Field | For a chunk | For "what is missing" |
|---|---|---|
| `type`, `subtype` | Draft, Chunk B | Questions, What is missing |
| `text` | Vision chunk B drafted | Asked what is missing in the vision |
| `use_case` | Vision: the title of the document | The same |

In `countAnswer`, in one transaction: the project is approved and not archived, otherwise nothing happens. The entry is not there yet, otherwise nothing happens. Then model, tokens, price, times and session.

- **Characters** are counted as `readPrompt` counts them, after line breaks were made even.
- **Beginning:** `made_from.at`, the time when SIA made the prompt that was copied. It counts when it is not in the future and not more than 60 minutes ago. Otherwise, and when it is missing, the entry begins when it ends.
- **Session:** the newest entry of this person, run and outcome is looked up. With at most 60 minutes between its end and this beginning the new entry gets its session, otherwise a new random one (`newMark`).
- **No entry in the activity log.** The usage log is a record of its own (S06-1), and AD-8 is about changes of the work. So this uses `housekeeping`, which the check command lists.
- **An error** while counting is an error of the request, as in every other route. The pasted answer stays on the page.
- **Two people** who paste the same answer into the same prompt give one entry, of the first one.

### Calculating

```text
tokens = ceil(characters × 10 / characters_per_ten)          for the prompt, and for the answer
cost   = (input × price + output × price + 500,000) / 1,000,000, without the rest
shown  = (cost + 5,000) / 10,000 cents, without the rest
```

- With `BigInt`, never with decimal numbers. For measured entries the kinds of the cache are added in the same way.
- **Long prompts:** input and both kinds of the cache together are compared with `prompt_over`. The row with the highest limit that is exceeded counts for the whole entry.
- **The page gets texts for money** and formats only tokens. So two places never round differently.
- **The line for a run** is made by one function: `7,303 tokens, $0.06, estimated. 1 entry has no price`. "partly estimated" when a part is measured, "no price" in the place of the amount when no entry has one, "Not measured yet" without an entry.

### Models and prices

- **First models:** `first-models.json` beside the service has the four of `docs/usage/model-prices.json`, each with 2.7. `loadFirst` loads them at a start when the table is empty and the own organization exists, with one entry in the activity log. After that the file means nothing any more, and a later version of SIA changes no price.
- **They are not items of the library.** A price changes on a page at any time, and an import of the library needs a stop of SIA. The model profiles of `08_configuration` will name a model by the code that is used here.
- **`updateModel`** sends everything that belongs to the model. When a price differs, it gets the next number, with both rows. When only the other values differ, there is no new price. A save without a difference writes nothing.
- **Conflict and repeat** as everywhere: `version`, 409 with who and when. A repeat is one when the version is one higher, the same person made the last change, and the content is the same.
- **Amounts travel as text,** `0.125`, because a decimal number of JavaScript is not exact. At most six decimal places.
- **Refused with 422:** a code that is there already. A limit for long prompts without its two needed prices does not fit the contract, so it is refused with 400 at the fields.

| Action | Sentence | Area |
|---|---|---|
| `model_load`, by SIA itself | "loaded 4 models with their prices" | Templates, packs and models |
| `model_add`, `model_update` | "added the model Claude Opus 5.6", "changed the model ..." | The same |
| `usage_load`, by SIA itself, with the reason | "loaded 95 entries of the token log" | Project setup |

Declared fields: `Price` with the numbers before and after, `Offered`, `Characters for one token`. No amounts (RULE-ACT-10): the price list has them, with person and time. None of these goes to RAM.

### Reading

- **`listUsage`** asks the run service for the status of its runs, see [02_run](#what-changes-in-other-modules). Order: `ended_at`, then the number of the entry.
- **`runs` and `stages`** in the answer do not follow the filters, so the lists of the filters stay complete. A run or a stage without entries is ignored, and `filters` says which were used. `source` is never ignored: "Measured" can have no entry.
- **`listProjectUsage`** adds up in one query over all projects. It reads the table without an index, which was about four times faster when the entries of the projects are mixed. Title, customer and status come from the project service.

### Usage of a run

The run service gets a new kind of registration, `facts({ person, project, run })`, which gives `[{ name, value }]`. This module registers one: `Usage` with the line above, or an empty list when `seesCost` says no. The field `facts` is in the contract of `02_run` already, and so is this example.

### Publishing

The module registers the part `usage` with its schema and `freeze`. It has no second step.

- **Which runs:** `publish.run`, and every run in `publish.earlier`, which are the publishes that were written.
- **Everything of these runs,** also what was added after their last publish. Here it differs from the activity (RULE-ACT-18), because a sum that leaves something out would be wrong.
- **Sessions** get numbers from 1 in the file. The marks of SIA do not leave it.
- **The order** is that of the end of each entry.
- **`changes` of the run** is not touched by a new entry, so RULE-RUN-15 stays as it is.

### In RAM

The import of `07_dashboard` calls `replace(transaction, project, part)` of this module in the change that takes over the publish. When a publish has no part `usage`, the rows go, and the state is `no_usage`.

- **Rows without a price** have cost 0 and `without_price` 1. A sum is null when no entry in it has a price, so 0 is never shown for something that is not known.
- **`readPublishedUsage`** groups by stage and outcome in one query. Outcomes: the largest first, then by name.
- **`listUsageSessions`** groups by the number of the session. Outcomes, texts and models of the 20 sessions of a page are read afterwards.
- **The state** follows from `publishOf` of `07_dashboard`: without a publish `not_published`, with one and without rows `no_usage`. It also gives run and time for the line under the title.
- **A publish with usage of nobody** has no rows either. The page then says the same as for `no_usage`.
- **Sums and sessions on one page** are two answers. RAM can take over a newer publish between them, so the page reads the sums again after the sessions and repeats both when they differ (BR-DSH-02).
- **Money, sums and who may see them** are in `packages`, the same code as in SIA.
- `notices` come from [`07_dashboard`](../../07_dashboard/01_solution/solution.md#notices).

### Loading the token log

A command, as `npm run sia:library` is one, and only while SIA is stopped:

```text
npm run sia:token-log -- --project SIARAM --file ../docs/usage/token-log.csv
npm run sia:token-log -- --project SIARAM --file ../docs/usage/token-log.csv --import --reason "Decided by the platform admin"
npm run token-log -- ...          the same two in a build
```

1. **Read the file** before the database is opened: at most 20 MB, UTF-8, exactly the 22 columns of `log-usage.mjs`. The reader goes through the text once, character by character. It knows quotation marks and line breaks inside them.
2. **Check every line:** two times in order, whole numbers, `tokens_consumed` is the sum of the four kinds, an amount with at most six decimal places or nothing, `measured` or `estimated`, a session, a type that has a stage, no line twice. Days have to exist, and the file has to end with a line break, as `log-usage.mjs` writes it: a file that was cut off inside its last note would look complete. All mistakes are named with their line, and nothing is loaded.
3. **Show** how many lines are new, there already, or there with other content, and tokens and cost for each stage. Also the customer and application that the file names, beside those of the project, so that a wrong project is seen.
4. **With `--import`** add the new ones in one change, with one entry in the activity log.

- The project has to exist and must not be archived. It needs no approval, because the log can be older.
- Times are cut to whole seconds. The hash uses the text of the file.
- The file is not in the workspace, so the folders module is not asked (AD-11). `check/files.mjs` gets the command in its list, as "reads one file that a person names".

## What changes in other modules

Nothing that exists changes its meaning.

| Where | Change | Story |
|---|---|---|
| `04_user-access`, service | `seesCost(person, project)`, see [above](#who-may-see-it) | 40 |
| `04_user-access`, contract | `can.cost` in `AccountAnswer`, needed, with its example | 40 |
| `01_project`, service | `overviewOf(ids)`: `[{ id, code, title, customer, archived }]`, `customer` null when the project names none | 40 |
| `02_run`, `register` | `facts`. Today it accepts only `publish`, `remove` and `page` and refuses everything else | 40 |
| `02_run`, `getRun`, `compareRuns` | Fill `facts`, which are empty lists today. `compareRuns` does not get the person yet, so its handler hands it over | 40 |
| `02_run`, service | `statusesOf(code)`: `[{ number, status }]` of every run, also `deleted` | 40 |
| `02_run`, pages | Show `facts`, which no page does today: on the page of a run after "Chunks validated", in the comparison after the same line. A test says today that the comparison has no tokens, and changes | 41 |
| `05_vision`, service | Gets `usage: { countAnswer, modelChoices, requireOffered }`. The handler of `checkAnswer` hands over the person, which it does not today | 40 |
| `05_vision`, contract | See below | 40 |
| `05_vision`, pages | The list beside the pasted answer in `answerCard`, for both pages. The choice is a setting in `keep`, `model`. `startReading` in `prompt.mjs` shows `fields.model` of a refusal at the list; today every other 422 than one about the content loads the page again. `withText` in `drafted.mjs` compares `made_from` without `at`, otherwise a text that is as saved would stay as unsaved | 41 |
| `modules.mjs`, `start.mjs`, `contract-files.mjs`, `package.json`, `build.mjs` | The new module, its two contracts and the schema, and the command `token-log` | 40 |
| Foundation | `packages/stages.mjs` with the names of the nine stages, for SIA and RAM. The activity service of SIA takes them from there | 40 |
| Foundation, `input.mjs` | A wrong field deeper than two levels is named with its whole path, `price.rates.input`. Otherwise the two inputs of a price would have the same name | 40 |
| `03_activity-log`, RAM | See [07_dashboard](../../07_dashboard/01_solution/solution.md#signing-in-to-ram) | 42 |
| Theme | A class for cells whose text is never broken. First in `01_mockup/00_foundation/theme/` (S11-3). The mockup writes it at the cell | 41 |

**The contract of the vision** got three parts with story 40: `at` in `MadeFrom`, which is not required, because a text that an earlier version kept in the browser does not have it; `model` in `CheckAnswer`, a code or null, not required; and `models` in the answer with a prompt, always there.

- `made_from.at` is only for counting. It is not saved with the draft, and `madeFrom` of a saved text has none.
- A new prompt after "Add my answers and ask again" has a new time, so the next entry begins there.

## What could be misused

| Misuse | Prevented by |
|---|---|
| A person of a customer sends the request that the menu hides | `seesCost` in every function, in SIA and in RAM. A test asks every route, the page of a run, the comparison and the own account |
| A person of a customer reads the published file | Only the accounts of the two servers may open the exchange folder (ADR-003) |
| Many answers that nobody got from a model, to make the figures wrong | Only people who may write in the project. Each entry names the person |
| A pasted answer is found again through its hash | The hash has run and prompt in it. Whoever can guess the whole answer learns nothing new |
| A token log with script text or a formula | Shown as text (S05-6). There is no export |
| A token log that keeps the command busy | One pass, no pattern with repetition, a largest size |
| Changing prices to change what was spent | Recorded costs never change, and every change has an entry |

## Speed

Measured on 30 December 2026 with Node.js 26.15.1. SIA with its real code, RAM on 31 December with that of story 42, on disk with the settings of the database: 300,000 entries, 6,000 for each of 50 projects, 141 MB. Without HTTP:

| Action | Middle value | Slowest | When the entries of all projects are mixed one by one |
|---|---|---|---|
| Count one answer | 1 ms | 8 ms | 1 ms, slowest 6 ms |
| First page of a project with all sums | 10 ms | 12 ms | 38 ms, slowest 50 ms |
| Whole page of a run, with its sum | 1 ms | 3 ms | 2 ms, slowest 6 ms |
| All projects | 311 ms | 350 ms | 265 ms, slowest 350 ms |
| Freeze the part of a project, every run published, 1.4 MB | 43 ms | 55 ms | 97 ms, slowest 115 ms |
| Look of the night | 548 ms | 576 ms | 1.7 s, slowest 1.9 s |
| Another customer for a project | 95 ms | 95 ms | 1 s |
| Load a token log of 60,000 lines | 3.7 s | | 3.7 s |
| RAM: take over the part | 82 ms | 100 ms | |
| RAM: by stage and outcome | 16 ms | 46 ms | |
| RAM: one page of sessions | 9 ms | 17 ms | |

"All projects" is above 200 ms. This is accepted: only platform admins open it, and it stays below the target of 1 second. Freezing adds to the 363 ms that the largest run needs today. Another customer is rare, and the look runs at night.

## Order of building

The [stories](../../../03_coding/stories.md#usage-and-the-first-pages-of-ram) follow it.

| Session | Stories | Side by side |
|---|---|---|
| 2 | 40 server of SIA, 41 pages of SIA | Yes. The contracts and their examples are the border. The changed contracts of `04_user-access` and `05_vision` come first, before the two begin |
| 3 | 42 server of RAM, 43 pages of RAM and the key flow | Yes, but the key flow comes after both |

**What waits for another capability**

| Capability | Brings |
|---|---|
| `08_configuration`, models | Measured entries of calls that SIA makes, and the limits. Built with story 45: this module has `addMeasured`, `spentIn`, `priceList` and the column `is_call` for them, see [models](../../08_configuration/01_solution/models.md#counting-and-limit) |
| `03_activity-log`, step 3 | The history in RAM. Then working sessions follow from the entries here: outcome, beginning and end of each session, of the published runs |
| `09_discovery` and every later stage | Calls `countAnswer` with its own words |
| `07_dashboard`, the rest | A tile for usage |

**Tried on 30 December 2026,** outside the repository: both sets of tables in SQLite, every example against its contract, and all examples of the BRD, calculated by a program of these rules. The token log of this repository was loaded with 90 lines, then with all 95: 5 were added, then none. Its sums are those in the BRD. Three damaged copies were refused. The mockups were opened in Edge and Chrome, wide and on a phone, in light and dark.

**Not tried:** the pages and routes themselves, two people at once, and how close an estimate is to a real answer of the vision, because no pasted answer with a known number of tokens exists.

## Decisions

Made by Rajesh Verma on 30 December 2026.

| Decision | Described in |
|---|---|
| Counted when an answer is read, once | [Counting an answer](#counting-an-answer) |
| 2.7 characters for one token of a Claude model, 3 without a model | [Calculating](#calculating) |
| Price list as a page of SIA, not in the library. A new price counts from now on | [Models and prices](#models-and-prices) |
| Limits for spending are built with the first calls | [Order of building](#order-of-building) |
| All usage of the project in every publish, runs that were never published as one sum | [Publishing](#publishing) |
| The token log is loaded with a command that can be repeated | [Loading the token log](#loading-the-token-log) |
| Working sessions in the activity of RAM come with step 3 of `03_activity-log` | [Order of building](#order-of-building) |
| Three sessions for the capability | [Order of building](#order-of-building) |

## Open questions

They are in the [BRD](../../../01_mockup/06_usage/02_brd/BRD.md#open-questions).

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The decisions above approved. The design itself is approved with its pull request | 30 Dec 2026 |
