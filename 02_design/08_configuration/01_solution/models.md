---
title: "Models solution"
template: solution-design
capability: 08_configuration
status: final
created: 2026-12-31
updated: 2026-12-31
sources:
  - ../../../01_mockup/08_configuration/02_brd/BRD.md
  - ../../../01_mockup/08_configuration/01_ux/EXPERIENCE.md
  - ../../05_vision/01_solution/solution.md
  - ../../06_usage/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Models solution

How SIA asks a model itself, chooses it by rules, keeps the keys secret and never exceeds a limit. It builds the [configuration BRD](../../../01_mockup/08_configuration/02_brd/BRD.md), rules 18 to 43 and 54. The [architecture](../../00_foundation/01_architecture/architecture.md#boundaries-for-ai-models) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open.

| Part | File |
|---|---|
| Entities | [tables-models.sql](tables-models.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API | [api-models.yaml](../02_contracts/api-models.yaml), with an example of every answer in `examples/` |
| Package and keys | [ADR-013](../../00_foundation/04_adr/ADR-013-calls-with-the-official-package.md) |
| Packs and templates | [packs-and-templates.md](packs-and-templates.md) |

## Parts

```mermaid
flowchart LR
  P[Page of a prompt] --> A[Routes of calls] --> S[Model service: all rules]
  S -- "promptFor" --> V[Vision, later stages]
  S --> D[(configuration, settings, calls)]
  S -- "job model_call" --> J[Jobs] --> M[Model module]
  M -- "only here: key and network" --> X[Anthropic]
  J -- "addMeasured, spentIn" --> U[Usage service]
  P -- "answer, with the call" --> C[checkAnswer of the vision]
```

- **The model service** holds every rule. **The model module** (`send.mjs`) is one file that knows the package, the keys and the network, and no rule. A test replaces it with stored answers (S09-7).
- **It imports downwards:** this module has build order 4, so it uses `01_project`, `02_run`, `05_vision` and `06_usage` through their services. The vision does not know it.
- **The prompts of the stages** come from `modules.mjs`: it gives this service `stages: () => [vision.prompts]`, and later the other stages, which are built after this module. The vision and the run service in turn get functions of this one. So `modules.mjs` creates them in the order of today, with `let models` and functions that are called only after the start, as it does for the projects.

### What a stage gives

`{ name, stage, chunks(), titleOf(prompt), mayWrite(person, code), promptFor }`, for example `vision`, 0, A to E. `titleOf` gives what people read, "chunk B of the vision". `promptFor(person, { code, run, prompt, trial })` first checks whether this person may write there, or may try this draft, and then gives the text, `made_from`, and what the usage says about it: kind, chunk, text and outcome. It refuses as `readPrompt` does.

### What other modules may call

| Function | Does | First used by |
|---|---|---|
| `configurationOf()` | `{ revision, mark }` for the configuration of a run (RULE-RUN-05) | `02_run`, handed over |
| `isAnswerOf(person, code, call, content)` | Whether this text is the answer of this call, so that it is not counted as pasted | `05_vision`, handed over |
| `lostRows()`, `loadFirst()`, `endInterrupted()` | For the nightly look, for the first start, and for calls that a stop interrupted. The last one runs before the jobs open | `start.mjs` |

## Data

| Entity | One row is | Worth knowing |
|---|---|---|
| `model_configuration`, `_revision` | All models with their use, and all rules, in one revision | One JSON text, because they are read and saved only together, and a rule names models of the same revision. A run compares its hash |
| `project_call_setting` | Limit and excluded models of a project | Without a row there is no limit, so no call |
| `model_call` | One prompt that SIA sends for a person | `prompt` is empty once the call has ended, `answer` once it is not needed any more |
| `usage`, of `06_usage` | What a model used | The new column `is_call` says that it counts for the limit |

- **A call is not the record of the usage.** It can go. The entry in `usage` stays, also when the run is deleted.
- **What is left of a call:** when its answer was saved, discarded or is 7 days old, `answer` becomes null and `is_active` 0. The nightly job deletes the row when nothing is held, otherwise after the end of the month.
- **What is held** counts while its call goes on, and after that in the month in which the call ended. So it stops counting at midnight, and not only when the nightly job has run.
- **Deleting a run** deletes its calls in the same change, with `register({ remove })` of the run service. A call that is running refuses it: "A model is still writing for this run." What is held after a broken connection must stay, so such a row keeps only its amount, and `run_id` becomes null.
- **Another customer:** the service registers with `onCustomerChange` and changes `org_id` in both tables with a project.
- **First content** is in `first-configuration.json` beside the service, like the first prices: three models with their use and two rules, those of the [examples](../../../01_mockup/08_configuration/02_brd/BRD.md#examples). `loadFirst` loads it at a start when nothing is there and the own organization exists, with one entry. After that the file means nothing any more. No project has a limit then, so nothing is ever sent by itself.
- **They are not items of the library.** They belong to an installation, with its accounts at a provider, and change at any time. An import needs a stop of SIA. So AD-14 does not name model profiles any more.
- **The number of a call** is `last_call` + 1 of its project, and never comes back when the row is gone. Otherwise a later call would look like one that was counted already.
- **In a backup** an answer can stay longer than 7 days, up to the 30 days of the nightly backups.
- **Personal data (S04-9):** who asked, who saved. Prompts and answers are confidential like document text and never get into a log.

## Models and rules

`saveModelConfiguration` gets everything that is on the page, with `version`. Order of the checks: role, version or repeat, mistakes, then one transaction.

| Check | Result |
|---|---|
| Each id once, one to 20 models, up to 50 rules, one to five models in a rule, each once, each of them exists | 422 at the field |
| The model is in the price list | 422 at the field |
| `key_name` has the form `SIA_KEY_` and up to 40 capital letters, digits and `_` | 400 at the field, from the contract. A value that begins like a key gets its own text and is never repeated in the answer or the log |
| Two models with the same name, or a name that is the id of another one | 422 at the field. A rule names a new model by its name until it has an id |
| Any text of the configuration that looks like a key | 422 at the field, as for `key_name`. A field is named as everywhere: `models.0.name` |
| Smallest size above the largest one | 422 at the field |
| A rule below one that catches everything, a kind of prompt without a rule | Saved, with a warning in the answer |

- **"Save"** writes into the current revision, unless `first_used_at` is set. Then it starts the next one, and the answer of the page before says so (`locked`).
- **Ids** of models with a use are made from the name when they are added, and stay.
- **Entry:** "changed models and routing, r0.2", area "Templates, packs and models", with the names of what was added, changed and removed. No prompt, no key name (RULE-ACT-10 is about keys, and the name helps nobody there).
- **The run:** its configuration gets the part `models` from `configurationOf`: shown `r0.2`, mark is the hash of the content. A plain save counts too (RULE-RUN-11). Excluding a model does not: it belongs to the project and changes no text.
- **What a prompt is made from** (`configurationMarks`) does not name the models: another model changes no prompt.

### Choosing a model

One pure function, used by a call, by the page of a prompt and by "Try a prompt":

```text
choose({ kind, stage, chunk, characters }, { models, rules, allowed, prices, keys })
  -> { rule: number or null, order: [{ id, name, model, provider, state, why }] }
```

1. The first rule from the top that fits. Empty means any. Sizes are inclusive.
2. For each model of the rule: `use`, `next` or `skipped`, with the first reason that applies: not offered here, not offered in the price list, no price, not allowed in this project, the prompt is too large, its key is not set.
3. The suggested model for copy and paste is the first one that is offered, allowed and takes the size.

"Characters" are those of `readPrompt`. "Try a prompt" sends the content of the page along, so it works before saving.

## Keys

| Topic | How |
|---|---|
| Where | Environment variables that begin with `SIA_KEY_`. On a development computer in `.env.sia`, which Git ignores and `npm run check` refuses |
| Who may read the file | Only the account of the server, and who runs it. The README says how to set this on Windows and Linux |
| At the start | `application.mjs` moves them out of `process.env` into a map that only the model module gets. So no later code, no program that SIA starts and no report about a crash finds them. The same for `ANTHROPIC_*`, which the package would read by itself |
| A wrong value | Empty, with a space or with a hidden character: SIA does not start and names the variable, never its value |
| To the other modules | One function: `isSet(name)`. `send` takes the name of the key, not the key |
| When | The package is loaded with the first call or key check, not at the start |
| To the provider | The package gets key, address `https://api.anthropic.com` and `logLevel: 'off'` in every call. So `ANTHROPIC_BASE_URL` cannot send a key somewhere else. Redirects are not followed |
| Errors | The model module catches every error of the package and gives only its own word for it, the status and the request number of the provider. The error itself, which can hold the headers, never leaves the file |
| Log | `model_call_failed` with call, model, word, status, request number. `key_not_accepted` with the name of the variable |
| Database and backup | No column for it. A backup is a copy of the database, so it has none |
| To replace one | Enter the new key at the server, start SIA again, "Check key", then withdraw the old one at the provider |
| A key that became known | Withdraw it at the provider first, then replace it. The limit in the console of the provider bounds the damage |

- **Only `SIA_KEY_` can be named.** Otherwise a platform admin could enter `SMTP_PASSWORD`, and SIA would send it to the provider.
- **`checkKey`** asks the provider for the description of one model (`GET /v1/models/{id}`). It costs nothing and has nothing of a project in it. Limit 10 seconds, so it is no job. The result is not stored. "Not accepted" on the page is what this start of SIA saw last.
- **Tests:** a test starts SIA as a process with an invented key, makes a call against a server of its own that fails in every way, and looks for the key and for parts of it in every answer, every log line, all tables, the backup and the pages. The search for keys in the repository knows keys of Anthropic already.

## A call, from beginning to end

**1. `startCall`,** in one transaction with the request key:

1. The role with the feature `model.call` and the right to write at this place, which the stage checks in `promptFor`. The run is active, the project approved and not archived.
2. This person has no other call that waits or runs.
3. The stage makes the prompt from what is saved now. The page sends only the name of the prompt.
4. `choose`. When nothing is left: 422 `RULE-CFG-22` with the reason.
5. Whether the highest cost of the first model fits. When not, the next one. When none fits: 422 `RULE-CFG-39`.
6. The page sends the model that it named to the person. When another one would be asked first now: 409 `other_receiver`, and the page shows the new one. So nobody sends a prompt to somebody whom the page did not name.
7. The row is saved with status `waiting` and what is held, `first_used_at` of the revision is set, and the job is started. One entry: "asked a model for chunk B of the vision". So it is also known who sent something out when no model answered.

An earlier call of this person for the same prompt is discarded in the same change.

**2. The job `model_call`** has `repeatable: false` and one attempt, because the module itself knows when another attempt is free. For each model that is left in the order:

1. In one transaction: everything of `startCall` again, because the project can be archived, the run inactive, the role gone, or key, offer, exclusion and price changed. Then `fits`. Then `held_running` is the highest cost of this model, and `sending` keeps its name, provider and price.
2. `send({ key_name, model, prompt, effort, longest_answer, signal })`.
3. In one transaction: the entry in the usage, both amounts as the [table](#counting-and-limit) says, and the state of the call.

These steps use `housekeeping`, as counting a pasted answer does: usage is a record of its own (AD-8), and the state of a call is like that of a job. The job itself ends without `change`.

**3. The page** asks `readCall` every 3 seconds with the header `Unattended`, so waiting keeps no session alive. After a reload `readCallChoice` names the call of this person for this prompt.

**4. The answer** goes to `checkAnswer` of the vision, like a pasted one, with `call`. The vision asks `isAnswerOf`: only a text that is exactly the answer of this call of this person counts as such, and is not counted again. A changed one is a pasted answer.

**5. After saving** the page calls `discardCall`. When this request is lost, the answer goes after 7 days.

**Stopping (S08-1):** `discardCall` for a call that waits or runs ends it. The model service keeps an `AbortController` for each running call, so the connection closes at once. This is `broken` without a next model: what arrived is estimated, and the rest stays held until the end of the month, because the provider can charge it. The page says so before. A waiting call costs nothing.

- **Why the prompt is stored until the end:** the answers can change while the call waits. The answer belongs to the prompt that was sent, and `made_from` goes with it. So the check can say what changed since.
- **The prompt is one message of the user.** There is no other instruction, so a pasted and a sent prompt are the same.
- **What is sent with it:** `model`, `max_tokens` (the longest answer), `output_config.effort`, `stream`. No tools, no files, no names of people beyond what the prompt has. Thinking cannot be switched off with the current models and counts as output, so the longest answer includes it.
- **Five at once.** Jobs of one kind run one after another today, so the jobs module gets `atOnce` for a kind, 1 when it is not given. The sixth call waits, and the page says "Waiting for its turn".
- **Refused prompts:** the package can offer another model by itself when a model declines. SIA does not use this, because the rule decides, and the project may have excluded that model.

### Failures

`send` gives `{ end, text, tokens, request }`. `end` is one of these words:

| `end` | When | Next |
|---|---|---|
| `complete` | `stop_reason` is `end_turn` | Done |
| `too_long` | `max_tokens`, `model_context_window_exceeded` | Failed at once: another model has the same limit in this rule or a smaller one |
| `declined` | `refusal` | Next model |
| `no_answer` | No connection, 408, 409, 429, 5xx, 529, after the two further attempts of the package | Next model |
| `account` | 402, or 429 because the amount of the month is used up | Next model |
| `key` | 401, 403 | Next model, `key_not_accepted` in the log |
| `wrong` | 400, 404, 413, and a `stop_reason` that nobody knows | Next model, an error in the log |
| `broken` | An error after the answer began, an end without its last event, 10 minutes are over, a person or the server stops it | Next model. After a stop: failed |

- **Two further attempts** are those of the package (`maxRetries: 2`). It makes them only before an answer has begun, so none of them can have an answer that was paid and thrown away.
- **10 minutes** are one limit for everything of one model, with `AbortSignal.timeout`, and together with the signal of the job. A whole call can take 50 minutes when a rule names five models. The page shows which one is writing.
- **After a stop** of the server `endInterrupted()` looks for calls that are `running`. It runs in the start before `jobs.open()`, which would otherwise begin waiting calls at once, and they would look interrupted. A running one is `failed` with the word `stopped`, and what was held for it moves to `held_broken`. A waiting one gets a job again, whatever became of its own: that one can have begun without sending anything. A second job for the same call does nothing, or, when the result of the first one could not be saved, only says that the call has failed.
- **What people read** is in `call-texts.mjs` as text for each word. The texts of the provider are never shown.
- **429 because the amount of the month is used up** has the code `enforced_spend_limit_reached` or `contract_spend_limit_reached`. The package tries it again all the same, which costs nothing.
- **An answer without any text** counts as reported, and the next model is asked.
- **While the package waits for its next attempt** nothing is on its way. When the 10 minutes are over then, or a person stops the call, it is `no_answer`, and nothing stays held.
- **When the server stops** during an answer the job writes nothing more, because the database closes. The next start says it, and everything stays held.

## Counting and limit

```text
bytes   = length of the prompt in UTF-8 + 1,000
highest = cost(input: bytes, output: longest answer)           with the price of now, and that for long prompts
fits    = spent + held + highest <= limit
spent   = sum of cost in `usage` of this project, is_call = 1, ended in this month
held    = sum of `held_running` of all other calls of this project, and `held_broken` of all calls, also of this one
```

- **More than one price:** when long prompts have their own price, the highest cost is that of the more expensive one that the prompt can get, because it can have fewer tokens than bytes.
- **What is accepted:** a connection that ends before an answer began counts as free, also when the prompt had arrived, and is tried again. This follows the [assumption](../../../01_mockup/08_configuration/02_brd/BRD.md#constraints-and-assumptions) that it costs nothing. If a provider charges it, the limit in its console holds.
- **Why bytes:** a token never stands for less than one byte, so the prompt can never have more tokens than bytes. An estimate with 2.7 characters could be too low. The difference is small, because the answer costs most of it.
- **`cost`** is the function of `06_usage`, with `BigInt`, rounded half upwards.
- **Two amounts,** because a call can go on with the next model after a broken connection. With one amount, the good answer of the second model would release what the first one may still cost.
- **An estimate is never more than what was held:** tokens of the prompt are at most its bytes, and those of the answer at most the longest answer. With many characters for one token an estimate could be above it otherwise.
- **`fits` and what is held are in one transaction,** and changes run one after another (AD-4). So two calls at once cannot both use the last dollar.
- **The month** begins at 0:00 of its first day on the clock of the server, like the nightly backup. SIA calculates it as two times in UTC and compares `ended_at`. What is held always counts in the month of now.

| After a model | Entry | Set aside |
|---|---|---|
| Nothing could be saved for a minute before a model was asked | None | The call has failed |
| Tokens were reported | `measured`, with the four kinds and `requests` 1 | `held_running` becomes 0 |
| `broken` | `estimated`: tokens of the prompt as reported, otherwise from its characters; the text that arrived, divided by the characters for one token | `held_running` becomes 0. `held_broken` grows by the highest cost less the cost of the entry, until the end of the month |
| `no_answer`, `account`, `key`, `wrong` | None | `held_running` becomes 0 |

- **`addMeasured(transaction, {...})`** is new in `06_usage`. It takes the tokens, and model, provider and price from `sending`. Unlike `countAnswer` it always writes, also when the project was archived or the model switched off meanwhile: the money is spent. It asks neither `requireOffered` nor whether the project is open. `mark` is a hash of project, number of the call and position of the model, so nothing counts twice. The session follows the same rule.
- **`spentIn(project, { from, to })`** is new too. It uses the index `usage_call`. **`priceList()`** gives every model with its price of now, and `costOfTokens` what a number of tokens costs at it.
- **When saving the result fails,** for example because the disk is full, the job tries for a minute. Then the call is `failed`, the amount stays held, and the log has the tokens. So the limit still holds.

### Limit and models of a project

| Route | Feature | Who has it at first |
|---|---|---|
| Asking a model, reading and discarding the own call | `model.call` | Sponsor, product owner, business analyst, team member, project admin, platform admin |
| `readProjectCalls` | `run.read`, every role | Without amounts for people who may not see cost: `limit`, `spent` and `held` are null |
| `saveAllowedModels` | `model.allow` | Project admin, platform admin |
| `saveLimit`, `listProjectCalls` | `model.limit`, locked | Platform admin |
| Everything of the configuration, `checkKey` | `model.configure`, locked | Platform admin |

- `state` in the answer is `off`, `on`, `warning` or `reached`. `reached` means: the cheapest model of any rule does not fit any more for an empty prompt. A person of a customer gets `on` instead of `warning`.
- **An exclusion stays** when no rule uses the model any more: `readProjectCalls` lists every model that a rule uses or that the project excludes. `saveAllowedModels` replaces the whole list, and refuses with 409 when the page saw another one.
- **Entries** are in the area Project setup, because the platform area cannot name a project. "Set the monthly limit" with the values before and after is an amount. RULE-ACT-10 forbids cost in entries, so the entry only says that it was set, raised, lowered or switched off. The page has the amount with person and time.
- "excluded Claude Opus 5.6 for the project" is there too, so every role of the project can read it.

## On the page of a prompt

`browser/pages.mjs` of this capability offers `answerWays({ code, run, prompt, manual, onAnswer })`. `application.mjs` hands it to the pages of the vision, which put it into "2. Answer". Without it they work as today.

- The last way is a setting in `keep`, `answer_way`.
- The text that arrives takes the place of the pasted one and is read at once. It is kept as unsaved text like a pasted one, together with the number of the call.
- **An answer never replaces what somebody typed.** When the person has changed the text or an answer meanwhile, the page says that the answer is there, and reads it only after a click.
- When other models follow in the rule, the page names them too, with what their provider does with the data: "If it does not answer: Claude Sonnet 5.6, Anthropic".

### Size of the scripts

Measured on 31 December 2026: the page of SIA has 192,781 of the 200,000 bytes that S07-5 allows. Both parts of this capability do not fit any more. So story 46 begins with this change, before any new page:

- The build divides the script (`splitting` of esbuild). `application.mjs` keeps the frame, the menu and signing in. The pages of a capability come when somebody opens one, with `import('../../../../08_configuration/02_code/sia/browser/later.mjs')`: a fixed name, which the check of the borders can read.
- A capability then offers two files to others in the browser: `pages.mjs` for what the menu and other pages need at once, and `later.mjs` with its pages. The check of the borders learns the second name.
- **What moved:** the pages of `06_usage`, `08_configuration` and `05_vision`. Without the vision there were 5 KB left. `answerWays` stays in `pages.mjs`, because every prompt needs it. `application.mjs` hands it to the vision with `useAnswerWays`.
- What everybody gets before signing in is a build of its own, so it shares no part with the application.
- **What counts for S07-5:** the script of the frame with styles and the largest part that a page loads later, together at most 200,000 bytes. The build stops above that, as today. On 1 January 2027 it was 187,000 bytes with the pages of the vision, and 103,000 without any later part.
- Parts that come later need a session, like the script of the application (AD-3). When one cannot be loaded, the page says so and offers "Try again".

## What changes in other modules

Nothing that exists changes its meaning.

| Where | Change | Story |
|---|---|---|
| Foundation, `jobs.mjs` | `atOnce` when a kind is declared | 45 |
| Foundation, `application.mjs` and `settings.mjs` | Reads `SIA_KEY_*`, removes them and `ANTHROPIC_*` from the environment, and hands them to the module that asks | 45 |
| Foundation, `check/files.mjs` and `check/browser.mjs` | Only `send.mjs` may use the package and the network | 45 |
| `05_vision`, service | `promptFor`, which is `readPrompt` with what the usage says. Gets `isAnswerOf` | 45 |
| Foundation, `pages.mjs`, `check/borders.mjs` and `check/browser.mjs` | Scripts in parts, see [size of the scripts](#size-of-the-scripts) | 46 |
| `05_vision`, contract | `call` in `CheckAnswer`, a code or null, not required. With it `model` is ignored | 45 |
| `05_vision`, pages | "2. Answer" gets the two ways. The tag for the suggested model | 46 |
| `06_usage`, service and table | `addMeasured`, `spentIn`, `is_call`. The part for RAM does not change: a measured entry is known there | 45 |
| `06_usage`, contract and pages | `is_call` in an entry. A measured one of a call says "Reported by the provider". After a broken connection the page says that the answer is an estimate of what had arrived | 46 |
| Foundation, `build.mjs` | Only SIA gets the package, with those behind it | 45 |
| `02_run`, `modules.mjs` | The part `models` in the configuration of a run. Runs that started before never get one | 45 |
| `03_activity-log` | The actions of models, limits and calls, see the [list](../../../01_mockup/03_activity-log/02_brd/BRD.md#recorded-actions) | 45 |
| `04_user-access` | Four features | 45 |
| `package.json` | `@anthropic-ai/sdk` in `dependencies`, and in the build of SIA only | 45 |

## What could be misused

| Misuse | Prevented by |
|---|---|
| Reading a key through SIA | Nothing in SIA has it but one file, see [keys](#keys) |
| Sending another secret or a project to another address | Only names with `SIA_KEY_`, one fixed address, no redirects |
| Somebody spends the money of others | One call at a time for each person, a limit for each project, five at once for the platform, each entry names the person |
| Two people at once, to get above the limit | One transaction |
| A person of another project reads an answer | The project in the address, and only the person who asked. Others get 404 |
| Text in an answer of a project gives the model instructions | As with copy and paste (RULE-VIS-27): the text is marked as information, the model has no tools, and a person reads the result |
| An answer with script text | Shown as text (S05-6) |
| A customer learns what calls cost | `seesCost` in every function. Refusals name no amount |
| A pasted answer is passed off as a call, so that it is not counted | The text has to be the answer of that call |
| A prompt goes to another model than the page named | The page sends the name it showed, and another one is refused |
| Prompts of a customer go to a provider that the customer does not allow | No limit, no call. Excluded models. The page names the receiver before each call |

## Speed

Measured on 31 December 2026 on the development computer, with 300,000 entries of 50 projects as in the [usage](../../06_usage/01_solution/solution.md#speed), 20 times each. The target is below 200 ms.

| | In the middle | At most |
|---|---|---|
| `readProjectCalls` | 1 ms | 4 ms |
| `readCallChoice` | 4 ms | 10 ms |
| `startCall`, with `discardCall` | 6 ms | 17 ms |
| `readCall` | below 1 ms | 1 ms |
| `listProjectCalls`, one project | 1 ms | 4 ms |

## Order of building

| Session | Stories | Side by side |
|---|---|---|
| 2 | 45 server, 46 pages and the vision | Yes. The contract and its examples are the border. The changes in the foundation and in the two contracts come first |

The other sessions are in [packs and templates](packs-and-templates.md#order-of-building).

A first real call needs a key and costs money. Story 45 makes one only after Rajesh Verma has entered a key and agreed. Until then all tests use stored answers.

## Tried

On 31 December 2026, outside the repository, with Node.js 26.15.1:

- The tables in SQLite, on top of the scripts that are installed today. All have the common columns, no trigger and no foreign key. Every example against its contract.
- Every figure and every choice of the [BRD](../../../01_mockup/08_configuration/02_brd/BRD.md#examples), calculated by a program of these rules.
- **The limit:** 6,225 invented calls in 200 projects, up to five at once, each with up to three models one after the other. 1,980 of 8,281 connections broke, and the provider then charged up to the highest cost. Neither used and set aside together nor the invented bill was ever above the limit. With one amount for what is held, as in an earlier version of this design, the same trial finds a bill above it.
- **The sum of a month** with 300,000 entries of 50 projects: 6 ms in the middle, 16 ms at most, with the index.
- The mockup: 22 pages in all 36 states, without an error. In Edge and Chrome, wide and on a phone, in light and dark: contrast, width, names of the fields, and the key flow with its dialogs. The pictures were looked at.

**Not tried:** a real call. It needs a key and costs money. So the behaviour of the package after an overload and after a broken connection is taken from the documentation of the provider, read on 31 December 2026, and story 45 tests it against a server of its own: [send](../../../03_coding/08_configuration/01_tests/send.test.mjs) and [keys](../../../03_coding/08_configuration/01_tests/keys.test.mjs).

## Decisions

Made by Rajesh Verma on 31 December 2026.

| Decision | Described in |
|---|---|
| Keys only in the environment, named with `SIA_KEY_`, changed by whoever runs the server | [Keys](#keys) |
| Anthropic first, with its official package | [ADR-013](../../00_foundation/04_adr/ADR-013-calls-with-the-official-package.md) |
| Opus 5.6 for drafts, Sonnet 5.6 for what is missing and as second choice. A project can exclude models | [Data](#data), [limit and models](#limit-and-models-of-a-project) |
| No calls without a monthly limit, which only a platform admin sets | [Limit and models](#limit-and-models-of-a-project) |
| Never above the limit: the highest cost is set aside before | [Counting and limit](#counting-and-limit) |
| Two more attempts, then the next model by itself | [Failures](#failures) |
| An unsaved answer is kept for 7 days for the person who asked | [Data](#data) |

## Open questions

They are in the [BRD](../../../01_mockup/08_configuration/02_brd/BRD.md#open-questions).

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The decisions above approved. The design itself is approved with its pull request | 31 Dec 2026 |
