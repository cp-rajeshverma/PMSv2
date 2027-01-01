---
title: "Vision solution"
template: solution-design
capability: 05_vision
status: final
created: 2026-12-30
updated: 2026-12-30
sources:
  - ../../../01_mockup/05_vision/02_brd/BRD.md
  - ../../../01_mockup/05_vision/01_ux/EXPERIENCE.md
  - ../../02_run/01_solution/solution.md
  - ../../08_configuration/01_solution/solution.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Vision solution

How SIA builds what the [vision BRD](../../../01_mockup/05_vision/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply. This document says only what they leave open. It was compared with the code of `02_run`, `01_project` and `08_configuration` as of 30 December 2026.

| Part | File |
|---|---|
| Entities | [tables.sql](tables.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API of the vision | [api.yaml](../02_contracts/api.yaml), with an example of every answer in `examples/` |
| API of open questions, in the run module | [questions.yaml](../../02_run/02_contracts/questions.yaml) |
| Open questions for RAM | [open-questions.schema.json](../../02_run/02_contracts/open-questions.schema.json) |
| Who owns open questions | [ADR-012](../../00_foundation/04_adr/ADR-012-run-module-holds-open-questions.md) |
| Questions, template and prompts | [library/templates/vision/](../../../library/templates/vision/), in the form of [vision-template.schema.json](../02_contracts/vision-template.schema.json) |

## Parts

```mermaid
flowchart LR
  P[Vision pages] --> A[Routes] --> S[Vision service]
  S --> D[(vision entities)]
  S -- "chunks, status, questions" --> R[Run service]
  S --> AC[Activity service]
  S --> PR[Project service]
  L[Library service] -- "handed over by the start" --> S
  N[Stage 1, later] -- visionContext --> S
```

- **Vision service** holds every rule about answers, prompts and checks. Five parts of it are pure functions without a database: volumes, prompts, reading an answer, checks, and the tables of a text.
- **The text of the vision** belongs to the run module ([ADR-007](../../00_foundation/04_adr/ADR-007-run-module-holds-documents.md)). The vision keeps only what is special to it.
- **It imports no other module.** `modules.mjs` hands over the services of projects, access and runs, and functions of the library: `questionSet`, `template` and `rulesFor`. `08_configuration` has a later build order (S01-4).
- **It calls no model.** [`08_configuration`](../../08_configuration/01_solution/models.md#a-call-from-beginning-to-end) does, with the prompt of this module, and its answer goes to `checkAnswer` like a pasted one.

### What other modules may call

| Function | Gives | First used by |
|---|---|---|
| `visionContext(code, run)` | Goals, users, features, technical givens and volumes of the saved vision, with the state of the chunks they come from | `09_discovery` |

## Data

| Entity | One row is | Worth knowing |
|---|---|---|
| `vision_input` | The answers of one run | Made by the first save. Its `version` protects answers and volumes together |
| `vision_input_revision` | All answers of one revision | One JSON text, because they are read and saved only together, and nobody searches in them with SQL. The contract decides what is in it |
| `vision_draft` | What the newest text of a chunk was built with | The marks of the configuration are in `chunk_text` already |
| `open_question`, of the run module | One question of a document | Goes with its run |

- **The JSON** is `{ answers: { Q01: { text, does_not_apply } }, volumes: [{ id, what, who, normal, busiest, when }], growth, later: [{ id, section, question, answer }] }`. An answer without text and without "does not apply" is not stored. `input_marks` of `vision_draft` is JSON too: one hash for each thing that was used.
- **Before the first save** nothing is stored. `readVision` then gives the prepared rows and the growth of the library.
- **When a question leaves the library,** its answer stays in the JSON and is not shown. It comes back with the question. The page does not know it, so `saveAnswers` keeps every stored answer to a question that the library does not have.

- **Another customer, and the nightly look (S04-2, S04-4):** the vision service registers with `onCustomerChange` of the project service, and changes `org_id` in its three tables. It offers `lostRows`, which `start.mjs` asks like those of the other modules: a run or an input that is not there. It asks the run service with `hasRun`. `vision_draft` gets its row with the first saved text of a chunk.

**Personal data (S04-9):** who saved something (internal number), the name of the owner of an open question, and what people write into answers. Answers are confidential like document text and never get into a log.

## How each rule is kept

All rules are in the service. Each rule that forbids something has a test that sends the forbidden request.

| Rule | How | Where |
|---|---|---|
| 01 Needed | `needed` in the library, and `answered_by_volume` for Q13 | `progress`, `readPrompt` |
| 02 Does not apply | Refused for other questions, and together with a text | `saveAnswers` |
| 03 Whose answers | `requireActive` of the run service, with the run of the page, inside every change | Every change |
| 04 Two people | `version` | `saveAnswers`, `addLaterAnswers` |
| 05 Suggested | `describe` of the project service. Only in the answer of `readVision` | `readVision` |
| 06 Taking over | [Saving answers](#saving-answers) | `takeOverAnswers` |
| 07, 08 Figures, growth | Contract | Contract |
| 09 Five years | [Volumes](#volumes) | `fiveYears` |
| 10 Rows | Contract, and `last_volume` for new ids | `saveAnswers` |
| 11, 12 Questions back | The reader takes four. The page sends only what the person kept | `readQuestions` |
| 13 Order | `earlier` in the template | `readPrompt`, `saveVisionChunk` |
| 14 to 18 Checks | [Checks](#checks) | `checksOf` |
| 19 Checked again | `saveVisionChunk` calls the same function with the text and ignores what the page says | `saveVisionChunk` |
| 20 By hand | The page sends the `made_from` that it got with the text | `readVisionChunk` |
| 21 to 23 Changes | [Needs regeneration](#needs-regeneration) | `markOutdated` |
| 24, 25 Open questions | [Open questions](#open-questions-as-records) | Run service |
| 26 Context | Read each time | `visionContext` |
| 27 What leaves SIA | [Prompts](#prompts) | `readPrompt` |

## Details worth fixing now

### Features

| Feature | Who has it at first | Locked |
|---|---|---|
| `vision.save` | Sponsor, product owner, business analyst, team member, project admin, platform admin | |
| `question.update`, of `02_run` | The same | |

Reading needs `run.read`, which every role in a project has. The role is looked up again inside each change (`access.roleWith`), as everywhere.

### Questions and template

The library gets two new lists. Later stages use the same forms.

| List | Kind | One item | Tool reads |
|---|---|---|---|
| `question_sets` | `question_set` | The questions of a stage in steps, and the prepared volume rows | `templates/<id>/questions.yaml` |
| `templates` | `template` | Chunks with sections, instructions and text, and the two prompts | `templates/<id>/template.yaml`, `<code>.md` for each chunk, `missing.md`, `draft.md` |

- **An item is one unit with one revision,** so a prompt never mixes two versions.
- **What changes in `08_configuration`:** the schema (from [vision-template.schema.json](../02_contracts/vision-template.schema.json)), `KINDS`, the tool, and the preview, which names fields that changed. `mistakesIn` allows several lines only in `missing`, `draft` and the text of a chunk. It still refuses hidden characters there. The tool removes the line break at the end of each `.md` file.
- **A list that an earlier library does not have counts as empty.** `itemsOf` in `items.mjs` reads every list today and fails without it. The tool compares with version 1 on `main`, and an import with what version 1 has loaded. The schema still demands both lists of the delivered file.
- **New checks:** the id is the name of the folder. No id of a question, a prepared row or a chunk is there twice. Every chunk in `used_by` and `earlier` exists, and `earlier` names only chunks before it. `answered_by_volume` names a prepared row. The text of a chunk has exactly its sections as headings `## <number>. <title>`. Every placeholder is one that the code knows. A template with `chunks` keeps their codes: a code that is gone is a mistake, because saved documents have it.
- **`library.yaml` gets version 2.** `format` stays 1, because `library.json` is always delivered with the code that reads it.
- **An installation that already runs** keeps version 1 until somebody imports version 2. Until then `readVision` answers with empty `steps` and the notice "The questions of the vision are not loaded yet", and everything in `can` is off. Nothing fails.

**New functions of the library service,** handed over by `modules.mjs`:

| Function | Gives |
|---|---|
| `questionSet(id, project)`, `template(id, project)` | The item in its current revision, with `revision`, or null. The own one of the project when it has one in use, with `own` |
| `rulesFor(project, packs, { stage, artifact })` | For the packs of a project: `[{ short_name, revision, rules: [{ id, title, text }] }]`, only packs with a rule for this stage and this artifact. The function that [`08_configuration`](../../08_configuration/01_solution/solution.md#what-other-modules-may-call) left to the first prompt |

**New function of the project service:** `describe(code)` gives `{ title, description, customer, domains, regions, data_types, packs: [{ id, short_name, name }] }`. Domains, regions and data types are names, a domain with its sub-domains, also what is no longer offered: "Retail (Online store)". "Other" is replaced by what the person wrote about it. For Q06 the short names are suggested, for example "DPDP, ISO 27001". `rulesFor` gets the ids.

### Volumes

- **Calculated with whole numbers** (`BigInt`): `figure × (100 + growth)^(n−1) / 100^(n−1)`, rounded once at the end, half upwards. Decimal numbers of JavaScript give 379.49999999999994 for 330 users in the second year, which would be rounded to 379 instead of 380.
- The result can be larger than what JSON numbers hold exactly. With the largest figure and 500% it is 1.3 × 10^15, which is below the limit of 9 × 10^15.
- **While somebody types,** the page asks `calculateFiveYears`, 300 ms after the last key. The browser calculates nothing (AD-3). An answer that arrives after a newer question is thrown away. When the server cannot be reached, the five years are hidden with a line that says so, and typing goes on.
- **The two tables of §10** are made by the same function that the check uses:

```text
| Id | What | Who or which | Normal | Busiest | When is it busiest |
| --- | --- | --- | --- | --- | --- |
| VOL-02 | Users at the same time | | 60 | 200 | 9 to 10 on the last working day |

Growth: 15% a year.

| Id | What | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
| --- | --- | --- | --- | --- | --- | --- |
| VOL-02 | Users at the same time | 60 | 69 | 79 | 91 | 105 |
```

- The first table has the rows with a normal or a busiest figure, the second only those with a normal one. There are no five years of the busiest figure. Figures have no separators. An empty cell stays empty. `|` in a text becomes `\|`, and `\` becomes `\\`.
- A table without rows is replaced by the sentence "No figures were given." The check then expects this sentence, and no table.

### Saving answers

`saveAnswers` and `saveVisionChunk` use `runs.change`. `takeOverAnswers` and `addLaterAnswers` have a request key, so they use the `change` that the API frame hands over, as `startRun` does: one cannot be inside the other. `setStatus` without a person works in both.

In one change, in this order: the role, `requireActive`, whether the questions are loaded, the repeat (only without a request key), the version, the checks, then the revision is written, chunks are marked and the entry is written.

- **"Save"** writes into the current revision, **"Save as revision"** starts the next one. The first save makes `r0.1`, whichever button was used. Answers are never locked, because nobody validates them.
- **A repeat** is one when the version is one higher than the page saw, the same person made the last change, the revision is the one that this button gives after the one the page saw, and the content is the same. A new row is compared without its id. A repeat gets the saved state. A save that changes nothing is written all the same, as for a chunk.
- **Two first saves at once:** `seen` is null for both. The second gets 409.
- **409** says who saved and when. The page loads again and compares its own text with the new one, question by question, as the project page does.
- **Cleaned before saving:** answers as `cleanText` of `01_project` does, the texts of a row with `cleanLine` and `problemOf` of `packages/text.mjs`. So a row has no line breaks.
- **Refused with 422:** an id of a question that the library does not have, of a row above `last_volume`, or of a later answer that is not there. Any id twice. "Does not apply" where RULE-VIS-02 does not allow it, or together with a text.
- **At most 40 answers given later.** When more would be there, `addLaterAnswers` is refused with 422, which says that some can be put into the answers and removed. Each has up to 2,000 characters. So the largest save stays below the 1 MB that the server accepts, also with letters of three bytes.
- **A removed row** can come back with its own id, because a person can keep a text after a conflict that still has it. Only an id that this run never used is refused.
- **Numbers end at VOL-999 and LA-999.** After that nothing can be added, and the refusal says so.
- **A question that no longer allows "Does not apply"** after an import counts as not answered.
- **The answer to taking over and to answering later** is kept with its request key for up to 24 hours (S03-5), also when the run is deleted meanwhile. The same holds for the purpose of a run.
- **A new row** has the id null. SIA gives the next number after `last_volume`. The answer has the rows in the order in which they were sent.
- **Unsaved text:** one text for each run, `vision/SDC/RUN-003/answers`. Moving between questions changes the address with `history.replaceState`, so the frame does not ask about leaving. When the run is not active, `mayWait` is set, so nobody is asked about a text that cannot be saved now (RULE-RUN-08). What was pasted and typed for "what is missing" is a second text, `vision/SDC/RUN-003/missing`. It always has `mayWait`, because nothing there can be saved half done.
- **What is kept with it:** `gone`, typed text whose question or later answer somebody else removed, and `sentRows`, new rows as they were sent. Text in `gone` is never sent and never deleted without the person. The second text also has `copied`, the `made_from` of the prompt that was copied last: the page makes a new prompt each time it opens, and the warning about changed answers has to be about the copied one.
- **After a conflict** the page puts both texts together by question, growth, later answer, and for the volumes by each field of a row. A row that one of them removed is one decision. What the person did not touch is that of the colleague. The person decides about the rest.
- **Figures on the page:** a comma or a space counts only where thousands end, also as 12,34,567. "1.000" and "1,5" are mistakes at the field, because nobody knows what was meant.

**Taking over** needs the feature, an active run without a row in `vision_input`, and `from`: the run that the question named. It is the one with the highest `run_number` below this run that has at least one answer. When it is another one by now, or when somebody saved answers in this run meanwhile, the answer is 409. When no earlier run has answers, it is 422. The copy starts with `r0.1` and also takes `last_volume` and `last_later`. The entry names the earlier run. Deleting a run deletes its answers, so a deleted run is never offered.

### Prompts

`readPrompt` makes the text from what is saved now. Nothing is stored, because it can be made again.

- **Filled in two steps:** first the text of the chunk gets its volumes, then the prompt is filled in one pass. What a person wrote is never searched for placeholders. [readPrompt.json](../02_contracts/examples/readPrompt.json) and [readPrompt-missing.json](../02_contracts/examples/readPrompt-missing.json) are complete prompts.

| Placeholder | Becomes |
|---|---|
| `MARK` | 16 random characters |
| `SECTIONS` | Numbers and titles of the sections of this chunk: "5 Objectives, 6 Products and services, 7 Market" |
| `SECTION_LIST` | The same for all 16 sections |
| `PROJECT` | One line each: Title, Description, Customer, Domains, Regions, Sensitive data, Compliance packs. "Not stated" where there is nothing |
| `ANSWERS` | For each question `Q09 What should be better ...?` and under it the answer, "Does not apply" or "Not answered". Without an answer, `empty_means` is added: "Not answered. This means: 15% a year, no jumps". Q13 without a text but with a figure in its row says "See the volumes" |
| `VOLUMES` | Both tables of [§10](#volumes), only in the prompt for what is missing |
| `CLARIFICATIONS` | For each answer given later `Section 9: question`, and under it the answer. "None" otherwise |
| `EARLIER` | The tables of the earlier chunks. "None" otherwise |
| `OPEN_QUESTIONS` | For each question of this document: number, section, text, answer, open or answered. "None" otherwise |
| `PACK_RULES` | For each pack its short name, then id, title and text of each rule. "None" otherwise |
| `INSTRUCTIONS`, `TEMPLATE` | From the template of the chunk |
| `VOLUMES_FIRST_YEAR`, `VOLUMES_FIVE_YEARS` | The first table, and the growth with the second one |

- **Marking information (S05-9):** the characters of `MARK` are new for each prompt. So no answer can contain a line that ends the information. The random value is passed in (S02-8).
- **Answers** are only those with `used_by` this chunk. A prompt for what is missing has all of them.
- **Answers given later** belong to the chunk that has their section.
- **Earlier parts:** for C and E, the tables of goals, users and features from the saved chunks, not their whole text.
- **Rules of the packs:** only those for stage 0 and the artifact vision. Today only TOGAF has one. Without any, the place says "None", and the page says "no rule for the vision".
- **When it is refused,** 422 with the reason: an answer is missing (RULE-VIS-01), the text of an earlier chunk is missing (RULE-VIS-13), the run is not active. For "missing", at least Q01 needs an answer.

**`made_from`** goes out with the prompt and comes back with the text: version of the answers, `inputs`, revision of the template, `template_of`: whether it was that of the platform or the own one of the project, and the marks of the configuration from `configurationMarks` (RULE-RUN-12). The run service checks the last ones. A wrong hash only leads to a warning, so nobody gains anything by changing it.

**`inputs`** has one hash for each thing that the prompt used. So SIA can name what changed, although "Save" overwrites the earlier answer. What had no answer is not in it, and an answer that came or went also counts as a change.

| Key | Hash of |
|---|---|
| `Q09` | The answer, or "Does not apply" |
| `LA-01` | Section, question and answer of one given later, as JSON `[section, question, answer]` |
| `volumes` | All rows by their id, and the growth, as JSON `[rows, growth]`. Only for D and for what is missing |
| `goals`, `users`, `features` | Ids and names in the saved text of the earlier chunk. Only for C and E |

### Reading an answer

The answer has three lines that divide it: `=== SIA TEXT ===`, `=== SIA QUESTIONS ===`, `=== SIA END ===`. An answer to "missing" has only the last two.

1. Line breaks become one kind, and hidden characters are removed, as in `save.mjs`.
2. The first and the last dividing line are looked for. What stands before and after is ignored, for example the frame of a code block or a polite sentence. Spaces around a dividing line do not count.
3. A line that is missing, there twice or in another order: refused with "The answer is not complete. Copy it again with the copy button of the code block, from the first line to the last." When the headings have no `#`, the text adds that the assistant's page was copied instead of its code block.
4. The questions are read as JSON. When that fails, the text still counts, and a warning says that the questions could not be read. For "missing" it is blocking, also when there are questions but none has a text: otherwise it would look as if nothing was missing. Lines such as ```` ```json ```` between the dividing lines are ignored.
5. Each question needs a section and a text. The section can be a number or a text, with "§" or without, and 12.2 counts as 12. One that this prompt does not have becomes the first section of the chunk. For "missing" it becomes 2, and then the page shows no section. More than four: the first four, with a warning. Texts that are too long are cut at the limit of the contract, with a warning.

`checkAnswer` with a text that was corrected by hand is refused for "missing" with 422, because there is no text. The answer to the prompt of a chunk is recognized there, and the message says so.

An answer is only text. It is shown with `textContent`, never as HTML, and starts no action.

### Checks

One function for a pasted answer, a corrected text and the save. Blocking problems come first. Each says where and what to do.

| Check | Result |
|---|---|
| Dividing lines (RULE-VIS-14), only for a pasted answer | Blocking |
| Sections: missing, twice, of another chunk, another order, another title (RULE-VIS-15) | Blocking |
| A section without any text | Blocking |
| A dividing line inside the text, a section with one `#`, or a heading with two `#` that is no section of the vision | Blocking, because sections and tables could not be told apart later |
| The text has more than 60,000 characters | Blocking |
| Chunk D: each cell of both tables against the volume table (RULE-VIS-16). Spaces, commas and points between groups of three digits are ignored | Blocking, with id, column, what the draft says and what was typed |
| A table that stage 1 needs is missing, or has other columns. For technical givens a line that begins with "Not applicable" or "Not stated" is fine too. The context then has none | Blocking |
| Such a table has no row, a row with another number of cells, or its part, for example 8.1, is there twice | Blocking |
| A row or a second table stands apart from such a table, for example after an empty line | Blocking, because stage 1 would miss it |
| A code block without an end | Blocking. Everything after it would be shown as code |
| Ids of goals, users, features and technical givens: twice, another form (RULE-VIS-18) | Blocking |
| Chunk C and E name an id that B or C does not have | Blocking |
| Chunk D: more than one table in 10.1 or 10.2, or another growth in the line "Growth: ..." of 10.2, also in bold or in a list | Blocking. A line that is missing is not named |
| A feature without a user or a goal | Warning |
| Text before the first section | Warning |
| Something in angle brackets that is in the template is still there | Warning |
| An AI tool is named (RULE-VIS-17) | Warning, with the word |
| Something changed since the prompt: a hash in `inputs` is another one | Warning, which names the questions, the volumes, or the goals, users and features of the earlier chunk |
| "(assumed)" in the text | Warning, with their number |
| Everything that was checked and is right, one line for each kind | Passed |

- **What is not looked at:** ids that A, B and D name in their sentences. After 12 figures that differ, the check only says how many more there are.
- **Ids however they are written:** "obj-01", or an id with another hyphen, counts as an id that does not exist. Only "per-100" in small letters is an everyday word.
- **Code blocks:** their lines are text, and neither headings nor tables.
- **Reading tables:** the first table under the heading of the section. Cells are divided at `|`, but not at one that `\` protects. `\\` is a backslash and protects nothing. Columns are compared without regard to capital letters.
- **Tool names** are a list in the code: ChatGPT, GPT with a number, Claude, Copilot, Gemini, OpenAI, Anthropic, Llama, Mistral, "language model", LLM, "AI assistant", "as an AI". Whole words only. A word that one of the saved answers has is left out, because then the application is about it.

### Saving a chunk

`saveVisionChunk` works inside `runs.change`: the role, `requireActive`, the needed answers and earlier chunks, all checks again, then

1. `runs.saveChunk` with the text, the marks of the configuration and the definition of the document,
2. `runs.addQuestions` for those that stay open,
3. the row in `vision_draft`,
4. marks for later chunks, see [below](#needs-regeneration).

- **The document:** `<code of the project>-VISION-001`, type `vision`, title "Vision", stage 0, position 1, five chunks with the titles of the template. The test stage of `02_run` has used the same names, so its tests go on.
- **Repeats** are handled by the run service: a repeat gets the saved state, and nothing of this change is written, also no question twice.
- **Conflicts** come from the run service too, with who and when.
- **Questions that came back** are decided before saving. While a question has "Use this answer" and was not sent, the save pair is off and says: "Add your answers and ask again, or keep the question open." Otherwise the answer would be lost.
- **After "Add my answers and ask again"** the page reads the chunk and the prompt again, because the added answer can mark this chunk, which raises its version. A typed text stays on the page. When somebody saves it without a new answer, the check warns that the answers changed.
- **A correction by hand** of a chunk that needs regeneration makes it a draft again, although its `inputs` are old ones. The person saw the warning and decided. A notice of `readVisionChunk` then goes on naming what changed since.
- **When it is refused,** 422: the text has a blocking problem (`RULE-VIS-19`, with the first one), a needed answer or an earlier chunk is missing, a section of a question is not one of this chunk, or `made_from` names a version of the answers or a revision of the template that SIA never had (`unknown_prompt`).
- **Before the first save** `seen` is null, and both buttons start `r0.1`. When the text is locked, both start the next revision.
- **Unsaved text** of a chunk is kept as `vision/SDC/RUN-003/A`, with the text and its `made_from`, the pasted answer, the last check, what the person decided about each question, the marks of the prompt that was copied last, and what was sent when a save got no answer. So such a save is recognized after a reload, and its open questions are not sent again. Leaving asks only about a text that can be saved.
- **A conflict** is only another saved text. When a mark or another chunk raised version or revision meanwhile, the server refuses once, the page shows the text on top of the new state, and the next click saves it.
- **The largest vision** has 5 × 60,000 characters. A prompt usually has less than 20,000. When every answer has its full length, it can have about 170,000, and more with many open questions, which are all in it. The page shows its size.

### Needs regeneration

`markOutdated` compares before and after inside the change and calls `runs.setStatus` without a person, once for each chunk, with a reason.

| Change | Chunks | Reason |
|---|---|---|
| Answer to a question | Its `used_by` | "The answer to Q09 changed after this was drafted." Several: "The answers to Q09 and Q12 changed ..." |
| An answer given later is added, changed or removed | The one with its section | "An answer to a later question about §5 changed ..." |
| A volume row or the growth | D | "The volumes changed ..." |
| Id or name of a goal in B | C and E | "The goals in chunk B changed ..." |
| Id or name of a user or feature in C | E | "The users or features in chunk C changed ..." |

- **Several changes in one save** give one reason: "The answer to Q13 and the volumes changed after this was drafted."
- **`marks` of `readVision`** names every chunk that uses something and has a text, also one that is marked already.
- **The name** is the second column of its table: Objective, User, Feature. So another target or measure of a goal marks nothing.
- Only chunks with a text. One that is marked already keeps its first reason, because the run service allows no second mark.
- Texts are compared without regard to spaces at the ends. The order of volume rows does not count.
- Taking over marks nothing: without saved answers no chunk can have a text (RULE-VIS-01).
- A change of the configuration marks nothing: saved drafts keep what they were built with (RULE-RUN-12). The run page has the notice.

### Open questions as records

The run module holds them (ADR-012). New functions of its service:

| Function | Does |
|---|---|
| `addQuestions(transaction, person, code, { run, document, chunk, questions })` | Raises questions after `saveChunk` in the same change |
| `listQuestions`, `updateQuestion` | The two routes |
| `questionsOf(code, run, document)` | For prompts and for the number on the overview |

- **Which prompt gets them:** the prompt of every chunk lists the open questions of the document, so the same is not asked again, and answered ones with their answer.
- **`updateQuestion`** needs the active run and `version`. "Answered" needs an answer. It can be opened again. A repeat is recognized as for the status of a chunk. It raises `changes` of the run.
- **The same question is raised once:** when this person raised it already with the same section, text and answer in the same chunk, and nobody has changed it since. The answer to a save can get lost, and the same text can come back when it is no repeat any more.
- **"Answered" without an answer** is refused with 422 at the field `answer`.
- **The table and its dialog** are in the browser part of `02_run` (`open-questions.mjs`), because every stage shows them. The overview of the vision shows only the questions of its own document.
- **It marks no chunk.** The answer that was used for now often stays the final one, and SIA cannot know what depends on it. The next prompt has it. The dialog says so: "Draft chunk B again if the answer changes its text."
- **§16 of the text** has one sentence that says where the questions are, so nothing stands in two places. `readDocument` gets the list `questions`, and the page shows it under the last chunk. The file of the current revision gets the section "Open questions" at its end. So a change of a question also calls `files.saved` for the current revision.
- **For RAM:** the run module registers the part `open-questions` with its own `register`. It has no second step. It is in every publish, with an empty list when there is none. `questions` of `readDocument` and the section in the file are left out then.
- **An entry for RAM** only when a question is answered: "OQ-001 of the vision was answered", as a change of status.
- **When a publish is refused** because something was saved since, `savedSince` of `publish.mjs` names the last saved chunk today. It has to look at `changed_at` of the open questions too, and then says "changed an open question of RUN-003".
- **Comparing runs** does not include questions.

### Context for stage 1

`visionContext` reads the texts of B, C and E and gives the rows of their tables, in the columns of the template. Volumes come from `vision_input`. For each part it says from which chunk and with which status. A chunk without a text gives an empty list and a notice. A text that a later template cannot read gives the same, and never an error. It works for an inactive run too.

### Activity

All in the area of the stages, with stage 0. Those of the run module have the stage of their document. Only `question_answer` is declared for RAM, as a change of status: a single save is never shown there (RULE-ACT-22).

| Action | Sentence |
|---|---|
| `vision_save`, `vision_save_revision` | "saved the answers of the vision in r0.2". Changed: the ids of questions and volumes, without their text |
| `vision_take_over` | "took over the answers of RUN-002" |
| `vision_answer_later` | "answered 2 questions about what was missing" |
| `question_raise`, of the run module | "raised OQ-003 in Vision chunk B". The text of the question is not in it |
| `question_update`, `question_answer`, of the run module | "changed OQ-001", "answered OQ-001" |

Declared fields: `revision`, and `questions` and `volumes` with the ids that changed, for the vision. `owner`, `blocks` and `state` for a question, whose answer is a text and not in the entry.

Marked chunks have their own entries from the run service.

### Pages

- **Address:** `#/projects/SDC/runs/RUN-003/vision`. The menu has the group "Stages" with "Vision canvas", which opens `#/projects/SDC/vision`. That page asks `listRuns` for the active run and replaces its address. Without an active run it says so, with a link to Runs.
- **Which entry of the menu is marked:** today every address below `#/projects/SDC/runs` marks "Runs". The frame gets an optional `isHere(path)` for an entry. "Vision canvas" says yes to `#/projects/<code>/vision` and `#/projects/<code>/runs/<run>/vision...`, and "Runs" then says no.
- **The link of a chunk card:** the vision registers `page` with the run service, see below.
- **Save pair:** `can.save` with its reason. While somebody types, the page asks nothing of the server except the five years.
- **When a page finds the run inactive** after a refused save (RULE-RUN-07), it shows the notice, switches the save pair off and keeps the text. Coming back to the tab asks again.
- **The table of volumes** stands after the questions of the step with the id `size`. That id stays in the library.
- **Copying:** `navigator.clipboard` needs HTTPS or `localhost`. When it is refused, the text is selected and a line says to press Ctrl+C.
- **Theme:** a style for `progress` in the colour of the theme, and fields inside a table. They go into `01_mockup/00_foundation/theme/` first (S11-3), with story 37.

## What changes in 02_run

Nothing that exists changes its meaning, except the message of one conflict. Stories 36 and 38 add:

| Where | Added | Why |
|---|---|---|
| `register` | `page: { type, address({ code, run, chunk }) }`: the address of a chunk of the active run, for documents of this type | The chunk card becomes a link. In the contract: `page`, only where a stage has one |
| `register` | `remove(transaction, { run })` inside the change that deletes a run. `run` is its id | Answers go with the run |
| Service | `hasRun(id)` | For the nightly look |
| Service | `placeOf(code, run)`: `{ id, number, org_id, project_id, why, notices }`. `why`: why nothing can be saved, or undefined | A page of a stage says the same as the page of the run. The texts are there already, in `read.mjs` |
| Service | The three functions for [open questions](#open-questions-as-records), with `question.update` | ADR-012 |
| Service | `chunkStates(code, run, document)`: `[{ chunk, revision, version, status, reason }]` | Statuses without reading a text (S07-3) |
| `readChunk` | `built_with`: the marks of the configuration that the text was saved with | They are a part of `made_from` |
| `readChunk` | `locked`: whether the text of the current revision is locked | It does not follow from the status: a validated text stays locked when it needs regeneration |
| `publish.mjs` | `savedSince` also looks at open questions, see [above](#open-questions-as-records) | The message would name the wrong person |
| `readDocument` | `questions` | Reading a document |
| File of a document | The section "Open questions" | The same |
| Deleting, another customer, nightly look | `open_question` | S04-2, S04-4 |
| `contract-files.mjs` | A second contract of `02_run`, `questions.yaml`, with its own `questionApi` | The approved contract stays as it is |

Checked against the code, so no surprise is left for the build:

- `register` accepts `publish`, `remove` and `page`, each alone.
- `setStatus` without a person may be called several times in the change in which a person saved a chunk. `checkStage` allows it.
- `needs_regeneration` cannot follow itself. So the vision looks at the status first.
- `readChunk` reads through the open transaction, so it sees what the same change has saved.
- `requireActive` refuses an archived project first, then an inactive run.
- `runs.change` gives the answer of `saveChunk` for a repeat, not the one of the route. So the route reads the chunk again after the change, in every case.
- A run with saved answers and no document cannot be published: "nothing to publish". That is right, because RAM never shows answers.

## What could be misused

| Misuse | Prevented by |
|---|---|
| An instruction for the model hidden in an answer or in the description of the project | Marked as information with a random line (S05-9). The answer starts no action, is checked, and a person reads it |
| Script text in a pasted answer | Shown as text everywhere (S05-6) |
| Saving a text that the check refuses | The service checks again |
| Reading or changing answers of another project | The project is in every address and query; 404 |
| A role that only reads sends its own request | Feature of the route (AD-7) |
| Confidential answers leave SIA | Only when a person copies them. The page says so. Which assistant is allowed is a rule of the company |
| A very long answer blocks the server | Limits in the contract. Reading and checking are linear in the length of the text. No pattern with nested repetition |
| A text with very many hidden characters, table cells or headings keeps the server busy | No pattern has two repetitions side by side. A test sends such texts, see [Speed](#speed) |
| Prompts or answers in the server log | Never logged (S06-4), with a test |
| Somebody weakens a prompt in the library | Every change is reviewed, raises the version and needs an import, as for packs |

## Speed

Each operation stays below 200 ms (S07-1). Measured with story 36 over HTTP, with a database of 316 MB on disk and 751 runs with full answers. 95 of 100 were faster than:

| Operation | ms |
|---|---|
| `readVision` | 19 |
| `saveAnswers`, 20 answers of full length | 28 |
| `readPrompt` | 23 |
| `addLaterAnswers` | 52 |
| `takeOverAnswers` | 80 |
| `checkAnswer`, 200,000 characters | 11. With only hidden characters 128 |
| `lostRows`, at night | 98 |

Measured again with story 38, with 419 MB on disk, 751 runs with a full vision, and chunks of 60,000 characters:

| Operation | ms |
|---|---|
| `saveAnswers` that marks 5 chunks | 28 |
| `saveVisionChunk` with 4 open questions, marks 2 chunks | 18 |
| `checkAnswer` for a chunk, 200,000 characters | 24. The worst of about 50 kinds of texts made to be slow: 94 |
| `readVision`, `readVisionChunk`, `readVisionContext` | 10, 5, 6 |
| `readPrompt` of a chunk | 33 in the first, 8 in the second measurement |
| `listQuestions` with 500 questions | 37 |
| `lostRows` of the vision, and of the runs, at night | 235 and 387. Above 200 ms, but nobody waits for it, and they run one after the other |

## Order of building

The [stories](../../../03_coding/stories.md#vision) follow it. Each session ends with something that a person can use.

| Session | Stories | Side by side |
|---|---|---|
| 2 | 36 server, 37 pages | Yes. The contract and its examples are the border. Until story 38 `open_questions` is 0 and all marks are empty, because no chunk can have a text |
| 3 | 38 server, 39 pages with the key flow | Yes, but the key flow comes after both |

**What waits for another capability**

| Capability | Brings |
|---|---|
| `06_usage` | Tokens and cost, and estimated rows for copy and paste (USE-04). Nothing is counted before |
| `08_configuration`, models | "SIA asks a model", the suggested model. Built with stories 45 and 46: this module has `prompts` for it, and `call` in `CheckAnswer`, see [models](../../08_configuration/01_solution/models.md#what-changes-in-other-modules) |
| `08_configuration`, templates | Pages for questions and templates, and templates of one project. Built with stories 47 to 49: this module has `tryPrompt` and `checkTrial`, and `template_of`, see [packs and templates](../../08_configuration/01_solution/packs-and-templates.md#templates) |
| `09_discovery` | Uses the context |
| `10_review` | Validating and sending back. Then the notice about the chunk before disappears where it is validated |
| `07_dashboard`, `14_traceability` | Show open questions in RAM |
| When a project asks for it | A setting that makes AI tool names blocking, or switches the check off (GEN-07) |

## Decisions

Made by Rajesh Verma on 30 December 2026.

| Decision | Described in |
|---|---|
| Calling a model belongs to the models part of `08_configuration`, after `06_usage` | [Parts](#parts) |
| Questions, template and prompts are items of the library | [Questions and template](#questions-and-template) |
| Answers belong to the run, and a new run can take them over | [Saving answers](#saving-answers) |
| A changed answer marks the chunks that used it | [Needs regeneration](#needs-regeneration) |
| No validation before `10_review` | [What waits](#order-of-building) |
| Open questions are records in the run module, and are published | [Open questions](#open-questions-as-records) |
| The context is read each time, not copied | [Context](#context-for-stage-1) |
| AI tool names are always a warning | [Checks](#checks) |
| Six roles write | [Features](#features) |
| "Ask me what is missing" is built in session 2 | [Order of building](#order-of-building) |

## Open questions

They are in the [BRD](../../../01_mockup/05_vision/02_brd/BRD.md#open-questions).

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The decisions above approved. The design itself is approved with its pull request | 30 Dec 2026 |
