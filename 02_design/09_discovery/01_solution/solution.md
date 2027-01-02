---
title: "Discovery solution"
template: solution-design
capability: 09_discovery
status: final
created: 2027-01-01
updated: 2027-01-01
sources:
  - ../../../01_mockup/09_discovery/02_brd/BRD.md
  - ../../../01_mockup/09_discovery/01_ux/EXPERIENCE.md
  - ../../05_vision/01_solution/solution.md
  - ../../02_run/01_solution/solution.md
  - ../../08_configuration/01_solution/packs-and-templates.md
  - ../../00_foundation/01_architecture/architecture.md
---

# Discovery solution

How SIA builds what the [discovery BRD](../../../01_mockup/09_discovery/02_brd/BRD.md) asks for. The [architecture](../../00_foundation/01_architecture/architecture.md) and the [standards](../../00_foundation/03_standards/README.md) apply, and what the [vision](../../05_vision/01_solution/solution.md) settled for every stage. This document says only what they leave open. It was compared with the code as of 1 January 2027.

| Part | File |
|---|---|
| Entities | [tables.sql](tables.sql). Only entities, see [ADR-010](../../00_foundation/04_adr/ADR-010-database-holds-entities-only.md) |
| API of expectations and requirements | [api-expectations.yaml](../02_contracts/api-expectations.yaml) |
| API of journeys and mockups | [api-journeys.yaml](../02_contracts/api-journeys.yaml). Both with an example of every answer in `examples/` |
| What a model answers to the translation | [translation-answer.schema.json](../02_contracts/translation-answer.schema.json) |
| Requirement packs for RAM | [requirements.schema.json](../02_contracts/requirements.schema.json) |
| Templates and prompts | `library/templates/expectations/`, `journeys/` and `mockups/`, written by the stories that use them, see [library](#library) |

## Parts

```mermaid
flowchart LR
  P[Pages] --> A[Routes] --> S[Discovery service]
  F[Frame of a mockup] -- readMockupPage --> A
  S --> D[(expectation and requirement entities)]
  S -- "chunks, status, questions, list of chunks" --> R[Run service]
  S -- visionContext --> V[Vision service]
  V -- "names changed" --> S
  S --> AC[Activity service]
  L[Library, models, usage] -- "handed over by the start" --> S
  N[Stages 2 and 3, later] -- "requirementPacks, journeysOf" --> S
```

- **Discovery service** holds every rule. Pure functions without a database: reading an answer, checks, the tables of a text, the check of a mockup, and the page of a mockup.
- **Two kinds of content.** Expectations and requirements are records of this module, because each has a life of its own. Plan, journeys and mockups are documents of the run module ([ADR-007](../../00_foundation/04_adr/ADR-007-run-module-holds-documents.md)), so revisions, locks, files, publishing and comparing are there already.
- **It calls no model.** It gives `prompts` to `08_configuration`, as the vision does.

### What other modules may call

| Function | Gives | First used by |
|---|---|---|
| `requirementPacks(code, run)` | `{ business, technical, to_confirm }`: the requirements in force with id, text, feature, user and who confirmed them | `11_requirement`, `12_solution` |
| `journeysOf(code, run)` | Each journey of the plan with title, person, requirements, steps and status, each screen with its UX summary, additions and the status of its mockup, and what is missing as notices | `11_requirement`, `12_solution` |
| `onRequirementChange(listener)` | Calls the listener inside the change in which requirements are confirmed, replaced or ended | `11_requirement` |

All are read each time, and work for an inactive run too.

## Data

```mermaid
erDiagram
  run ||--o| expectation_list : has
  run ||--o{ expectation : has
  expectation ||--|{ expectation_text : "says, by revision"
  expectation ||--o{ expectation_answer : "was explained by"
  expectation ||--o{ expectation_requirement_map : "led to"
  requirement ||--|{ expectation_requirement_map : "came from"
  requirement ||--o| requirement : replaces
  project ||--o| requirement_number : "counts with"
  run ||--o{ discovery_draft : "has chunks made with"
```

The lines show meaning. They are not foreign keys.

| Entity | One row is | Worth knowing |
|---|---|---|
| `expectation_list` | The list of one run | Made by the first save or by taking over. Holds the revision of the save pair |
| `expectation` | One wish | `understood` is the playback. A removed draft has `is_active` 0, so its number stays used |
| `expectation_text` | Words and "raised by" in one revision | Only for a revision in which they changed, as `chunk_text` |
| `expectation_answer` | An answer to a question, or an explanation | `question` is empty for an explanation |
| `requirement` | One requirement, in any state | Text, kind, feature and number never change once it is confirmed |
| `expectation_requirement_map` | Why an expectation and a requirement belong together | `brings`: it came from here. `covers`: it was there already. `ends`: no longer wanted |
| `requirement_number` | The highest numbers of a project | Outlives every run (RULE-DIS-04) |
| `discovery_draft` | What a chunk was made with, and answers to its questions | One for each chunk. It can be there before the chunk has a text |
| `document_outline`, of the run module | The chunks of a document from one revision on | Only for documents whose list can change, see [journeys as chunks](#journeys-as-chunks) |

- **State of a requirement:** `to_confirm`, `confirmed`, `replaced`, `ended`, `declined`, `dropped`. "In force" is `confirmed` only. People read "To confirm", "Confirmed", "Replaced", "No longer wanted" and "Declined". Dropped ones are not shown.
- **Status of an expectation** follows from its rows, in this order: draft while `is_to_translate` is 1 or nothing came from it yet, to confirm while something waits, declined when everything was declined, and confirmed otherwise.
- **`is_to_translate`** is 1 for a new or changed expectation. A translation sets it to 0. Explaining it again and answering its open question set it to 1, also when a part of it is confirmed already.
- **An open question** is a row of `expectation_answer` with an empty answer. It is there only when a translation brought a question and no requirement.
- **Feature and user** are kept with id and name, so a page can say what it was when the vision has changed.
- **Who confirmed:** person, role, time, and the name on whose behalf. For `covers` and `ends` they are in the map, because there is no new requirement. `readRequirements` shows who ended one in `ended`.
- **Another customer, deleting, nightly look:** as in the vision. `onCustomerChange` changes `org_id` in all eight tables of this module, and the run module in its own. `remove` deletes everything of a run, but not `requirement_number`. `lostRows` looks for runs, expectations and requirements that are not there.

**Personal data (S04-9):** who did something (internal number), names of people who raise or stand behind something, and what people write. Expectations are confidential like document text and never get into a log.

## How each rule is kept

All rules are in the service. Each rule that forbids something has a test that sends the forbidden request.

| Rule | How | Where |
|---|---|---|
| 01 Own words, 03 Only before a requirement | Contract for the length. Refused when a requirement ever came from it that was not dropped | `saveExpectations` |
| 02 Whose | `requireActive` with the run of the page, inside every change | Every change |
| 04 Numbers | `requirement_number`, in the same transaction | `saveExpectations`, `saveTranslation` |
| 05 Two people | `version` of each expectation, requirement and chunk | Every change |
| 06 Taking over | [Taking over](#taking-over) | `takeOverExpectations` |
| 07 to 13 Translation | [Translating](#translating) | `readTranslationPrompt`, `itemsOf` |
| 14 Only confirmed counts | One function gives the requirements in force, and prompts and checks use only that | `inForce` |
| 15 to 21 Confirmation | [Confirming](#confirming) | `confirmExpectation`, `decideFeature` |
| 22 to 24 Packs | [Requirement packs](#requirement-packs) | `requirementPacks` |
| 25, 26 Plan and chunks | [Journeys as chunks](#journeys-as-chunks) | `saveJourneyChunk` |
| 27 to 32, 37, 38 Checks | [Checks](#checks) | `checksOf` |
| 33 to 36 Mockups | [Mockups](#mockups) | `mockupIn`, `pageOfMockup` |
| 39 By hand, 40 Prompts | As in the vision, see [prompts](#prompts) | `readJourneyPrompt` |
| 41 to 45 Changes | [Needs regeneration](#needs-regeneration) | `markOutdated` |
| 46 Who | [Features](#features) | Route, and again inside the change |

## Details worth fixing now

### Features

| Feature | Who has it at first | Locked |
|---|---|---|
| `expectation.save`: write, translate, answer, reword, take over | Sponsor, product owner, business analyst, stakeholder, module SME, team member, project admin, platform admin | |
| `requirement.confirm` | The same | |
| `requirement.confirm_feature` | Product owner | RULE-DIS-16 |
| `journey.save`: plan, journeys, mockups | Product owner, business analyst, experience designer, team member, project admin, platform admin | |

- Reading needs `run.read`, which every role in a project has.
- `requirement.confirm_feature` is locked and belongs only to a reviewer role, as RULE-ACC-07 wants it for decisions. So no admin can give it to another role.
- "SIA asks a model" needs `model.call` in addition. Who does not have it copies and pastes.

### Saving expectations

`saveExpectations` gets only what changed: new, changed and removed entries, at most 40 of each in one save. So the largest request stays below 1 MB. With more the page says "Save first" before it takes another one.

- **In one change:** the role, `requireActive`, a repeat, the version of each named expectation, rule 03, then the texts, the revision and one entry. When one version is outdated, nothing is saved, and 409 names in `fields` each entry that differs.
- **Two people who add** something at the same time do not disturb each other: a new entry needs no version. "Save as revision" needs the version of the list, because two people could otherwise start two revisions.
- **A repeat** has a request key only when something is new (S03-5). So the operation always asks for one, and the page makes a new one after each answer.
- **The save pair:** "Save" writes into the current revision, "Save as revision" starts the next one. The list is never locked.
- **At most 300 expectations and 1,000 requirements in a run.** The refusal says so.
- **Unsaved text:** `discovery/SDC/RUN-003/expectations`, and a second one for what was pasted in the translation, with `mayWait` as in the vision.

### Translating

`readTranslationPrompt` takes the oldest 10 with `is_to_translate`, by number. One with an open question is not among them until somebody answers it or explains the expectation. So ten of them never stop the others. Nobody chooses, so a prompt that SIA sends by itself is the one that the page showed.

- **What was decided already** stands beside an expectation that is explained again, so the model does not bring it twice.
- **Refused with 422:** nothing to translate, the run is not active, chunk C of the vision has no text, or the template is not loaded.
- **The answer** has the lines `=== SIA ITEMS ===`, `=== SIA QUESTIONS ===` and `=== SIA END ===`. Between the first two stands JSON in the form of [translation-answer.schema.json](../02_contracts/translation-answer.schema.json). It is read as the vision reads an answer: what stands around it does not count, a missing line is refused.
- **`action` of a requirement:** `new`, `replace` with `of`, `end` with `of`, `same` with `of`.

| Check | Result |
|---|---|
| Dividing lines, JSON that cannot be read or has another form | Blocking |
| An expectation of the prompt is missing, is there twice, or is not one of the prompt | Blocking |
| An expectation without "understood", or with neither a requirement nor a question | Blocking |
| `belongs_to` names a feature, or `user` a user, that the vision does not have | Blocking |
| `of` is not in force, or has the other kind | Blocking |
| Two requirements of this answer replace or end the same one | Blocking |
| A business requirement without `belongs_to`, a technical one with it | Blocking |
| The same text, without regard to spaces and capital letters, is in force already | Blocking: it has to be `same` |
| Two requirements of this answer have the same text | Blocking |
| A new feature is among them | Warning |
| An AI tool is named, as in the vision | Warning |
| The words of an expectation, its name or an answer to it changed since the prompt | Blocking: the prompt has to be made again (RULE-DIS-05). `saveTranslation` refuses with 409 and names who |
| Vision or requirements changed since the prompt | Warning, with what |
| What was checked and is right | Passed |

- **Right before taking over, the page checks the same answer again.** When something has changed since the person read it, the page shows the new warning first. When the words of an expectation are others by now, the server refuses.
- **`saveTranslation`** gets the answer again and repeats every check, so nobody can add a requirement that the page did not show. Changed meanwhile: an expectation that is no draft any more is refused with 409.
- **In one change:** numbers, requirements with `to_confirm`, map rows, `understood`, one entry. `same` and `end` bring no requirement, only a map row that is not confirmed.
- **Questions:** each names its expectation. `answerExpectation` keeps the used answers in `expectation_answer`, and answers an open question by its text. An expectation with a question and no requirement keeps the question open, and its entry in the list shows it. Who shows the requirements for confirmation without using an answer accepts what was recommended, because the requirements assume it. The page says so.

### Confirming

| Operation | Does |
|---|---|
| `confirmExpectation` | Confirms everything of this expectation that waits, except new features. With `on_behalf_of`, which may be empty |
| `decideFeature` | Confirms or declines one new feature. Has no `on_behalf_of` in its contract |
| `changeRequirement` | Another wording, only for `to_confirm` |
| `answerExpectation` with an explanation | Drops everything of this expectation that waits, and sets `is_to_translate`. What is confirmed or declined stays. Possible while something waits, was declined, or has an open question. When everything is confirmed, another wish is another expectation |

- **In one change, in this order:** the role, `requireActive`, a repeat, the versions, rule 20, then the states, the [marks](#needs-regeneration), one entry. The request names each requirement with the version that the page showed, and the version of the expectation. So nobody confirms a wording that they did not see.
- **Replacing:** the earlier one gets `replaced` in the same change. When it is not in force any more, 422 `RULE-DIS-20` names what replaced it, by whom and when. The card has the same facts from `readExpectations`, in `blocked`.
- **What follows:** `affects` of a requirement in `readExpectations` names the journeys whose text names the earlier one, and the plan.
- **When the same would be there twice:** a wording that a confirmed requirement has already is refused with `RULE-DIS-11`.
- **After a wording was changed by hand** the requirement keeps its place. A new feature stays one.
- **A new feature that replaces something** also needs the product owner.
- **A repeat** is recognized by version and person, as for the status of a chunk.

### Taking over

`takeOverExpectations` needs a run without a row in `expectation_list`, and `from`, the run that the question named: the newest earlier one with an expectation that was not removed. Another one by now, or a list that somebody saved meanwhile: 409. A run in which somebody saved and removed everything has a list, so it cannot take over any more.

- **Copied:** expectations that were not removed, with their newest text, answers, requirements in every state but `dropped`, and map rows that count. `replaces_id` and both ids of the map point to the new rows. The list starts with `r0.1`.
- **Numbers:** what somebody has decided keeps its number: a requirement in any state but `to_confirm`, and an expectation with such a requirement. Everything else can still change in both runs, so it gets a new number of the project. Otherwise one number could have two meanings.
- `confirmed_at`, `confirmed_by`, role and name stay as they were. `created_by` is who took over.
- **Features and users:** the new run can have another vision. So the page compares id and name with the vision of now, as after every change (RULE-DIS-43), and names those that are gone.

### Requirement packs

- A pack is a question to the database, not a record. It needs no revision: each requirement never changes, and what counted in a publish is frozen with it.
- `readRequirements` also gives those that no longer count, and the features of the vision that no requirement in force names.
- **For RAM:** the module registers the part `requirements`, in the form of [requirements.schema.json](../02_contracts/requirements.schema.json). It is in every publish, also when it is empty. RAM ignores it until `07_dashboard` shows it. Expectations are not in it, because they are words of people that were not meant for readers outside of the project.
- **A changed requirement counts as a change of the run,** so it can be published. This needs `countChange` of the run service. The module also registers `lastChange`, which says what changed last, by whom and when. Otherwise a refused publish would name whoever saved the last chunk.

### Journeys as chunks

| Document | Code | Type, position | Chunks |
|---|---|---|---|
| Journeys and screens | `SDC-UXJ-001` | `journeys`, 1 | `PLAN`, then `UJ-01`, `UJ-02` ... in the order of the plan |
| Mockups | `SDC-MOCKUP-001` | `mockups`, 2 | `SCR-01`, `SCR-02` ... in the order of the plan |

The run module knows the chunks of a document from its first save. Here the list follows from the text of the plan. So it gets two additions:

- **`saveChunk` gets `chunks`,** the list `[{ code, title }]` that the document has from this save on. The plan hands it over.
- **`setChunks(transaction, code, { run, document, chunks })`** does the same for a document whose list another document decides: the mockups, in the change in which the plan is saved.

| A chunk is | Then |
|---|---|
| In the list and not in the document | Added as "Not started" |
| In both | Gets title and position of the list. Text, status and revision stay |
| In the document and not in the list | `is_active` becomes 0. No page, count, file, comparison or publish has it any more. The text stays |
| In the list, and was there before | Active again, with its text. It gets "Needs regeneration", because what it was made from has changed |

- **Every query of the run module** that reads chunks gets `is_active = 1`. Today no chunk is ever switched off, so nothing else changes.
- **Revision, decided before anything is written:** when the list differs (a chunk comes, leaves, or has another title or place) and the current revision has a validated text, the change starts the next revision, whichever button was used. So a validated revision stays as it was validated, in its text and in its parts. `checkJourneyAnswer` says it before the save.
- **Earlier revisions keep their parts.** The new table `document_outline` has the list for each revision in which it changed. The file of a revision is made from the newest list up to this revision, and not from the chunks of now. Otherwise the nightly job would write a missing earlier file without a journey that left since. A document without a row there, such as the vision, has all its chunks in every revision, as today.
- **The file** of the current revision is written again.
- **Open questions** of a chunk that left stay in the list, because they are records (AD-13).
- **The first save of the plan** makes the document with the whole list. The document of the mockups is made by its first saved mockup, with all screens of the plan, and follows with `setChunks` from then on.
- **Repeats** still work: a repeated save of the plan gets the saved state, and `setChunks` is not reached.
- **At most 50 journeys and 100 screens** (RULE-DIS-27), checked with the plan. So a run has at most 151 chunks of this stage.

### What the texts say

The tables are read by code, so the next stages and the checks get them without a model. Columns are fixed.

| Chunk | Section | Table |
|---|---|---|
| `PLAN` | 1. Journeys | Id, Journey, Who, Requirements, Screens |
| | 2. Screens | Id, Screen, What it is for |
| | 3. Requirements without a journey | Requirement, Why |
| `UJ-01` | 1. The journey | Item, Value: Who, Wants to, Begins when, Ends when |
| | 2. Steps | No., The person, The application, Screen, Requirements |
| | 3. When something goes wrong | Situation, What the person sees |
| | 4. Screens | For each described one `### SCR-01 List of projects` with its purpose, "Fields" (Field, Control, Needed, Comes from), "Actions" (Action, Who, Leads to) and "States". For each other one `### SCR-01 In addition`, with the same tables |
| `SCR-01` | – | One sentence, and one code block `html` |

**Where a screen is described** is not in the plan's text. It follows from it: the first journey in the order of the plan that uses it. So both can never contradict each other, and the prompt and the page say it.

### Prompts

`readJourneyPrompt` makes the text from what is saved now, in the way of the [vision](../../05_vision/01_solution/solution.md#prompts). `MARK`, `PROJECT`, `OPEN_QUESTIONS`, `PACK_RULES`, `INSTRUCTIONS` and `TEMPLATE` mean the same. The rules of the packs are those for stage 1 and the artifact `ux`.

| Placeholder | Becomes | In |
|---|---|---|
| `VISION` | The tables of goals, users, features and technical givens | expectations |
| `REQUIREMENTS` | Requirements in force: id, text, feature, user. For a journey and a mockup only its own | all three |
| `EXPECTATIONS` | For each draft its id, words, and under it each question with answer, or the explanation | expectations |
| `USERS` | The users of the vision | journeys |
| `PLAN` | The saved plan, or "None". For the plan itself: "Keep the ids of what stays the same" | journeys |
| `THIS_ONE` | The row of this journey, and which screens it describes and which it only adds to. For a mockup its UX summary with all additions | journeys, mockups |
| `OTHER_SCREENS` | The UX summaries of screens that an earlier journey describes | journeys |
| `ANSWERS` | Answers to questions about this chunk | journeys, mockups |
| `ALLOWED` | The elements, attributes and classes of a mockup | mockups |

- **Answers to questions about a chunk** are kept by `saveChunkAnswers` in `discovery_draft`, at most 10, before or after the chunk has a text. Nobody else uses them.
- **`made_from`** has `inputs` with one hash for each thing: `EXP-012`, `NT-0012`, `users`, `features`, `plan`, `summary`, `answers`, and the marks of template and configuration as in the vision.
- **Names of the prompts** for `08_configuration`: `expectations/next`, `journeys/PLAN`, `journeys/UJ-01`, `mockups/SCR-01`. Its rules choose by chunk. They cannot know each journey, so `promptFor` gives the chunks `PLAN`, `JOURNEY` and `SCREEN` for choosing, and the code of the chunk for the usage.
- **Marks of a journey:** `plan` is only what the plan says about this journey: its title, person, requirements, and its screens with their names and which ones it describes. So a change of another journey is no change here. `summary` is what earlier journeys say about its screens.
- **What is refused:** the plan without a business requirement in force, a journey that the plan does not have or to which it gives a requirement that is not in force any more, a mockup whose describing journey has no text.
- **Size:** 1,000 requirements of full length make a prompt of about 550,000 characters. That is more than the largest prompt of the models today. The page shows the size, and copying still works. A run of the expected size has about 200 requirements and 60,000 characters.

### Checks

One function for a pasted answer, a corrected text and the save, as in the vision. Sections, headings, tables, dividing lines, code blocks, AI tool names and "(assumed)" are checked with the same code, which moves to the foundation, see [what changes elsewhere](#what-changes-elsewhere).

| Chunk | Check | Result |
|---|---|---|
| Plan | An id of a journey or screen is there twice or has another form | Blocking |
| | A requirement is not in force, or is technical. A user does not exist | Blocking |
| | A business requirement in force is in no journey and not in section 3, or is in both. Section 3 gives no reason | Blocking |
| | A journey names no requirement or no screen. A screen is in no journey, or a journey names one that section 2 does not have | Blocking |
| | More than 50 journeys or 100 screens | Blocking |
| | An id has another name than in the saved plan. Capital letters and spaces do not count | Warning |
| Journey | The plan gives it a requirement that is not in force any more | Blocking, with "Draft the plan first". Prompt and save are refused, so the mark cannot be ended with an outdated plan |
| | The person is not the one of the plan | Blocking |
| | A requirement of the plan is in no step, or a step names one that the plan does not give | Blocking |
| | The screen of a step is not one of this journey, and not "Background" | Blocking |
| | A screen that is described here is missing or there twice, or has no purpose or action | Blocking |
| | An action leads to a screen that the plan does not have | Blocking |
| | A screen that is described elsewhere is described again in full | Warning |
| | A screen of the plan is used by no step | Warning |
| | Section 4 has a screen that the plan does not give to this journey, or says "In addition" for one that is described here | Blocking: nobody would find it later |
| | A user is named that the vision does not have | Blocking |
| | A row stands apart from its table in section 4, an action has no name, or a step says nothing | Blocking: otherwise it would get lost |
| Both | Answers about this part, or what an earlier journey says about one of its screens, changed since the prompt | Blocking, see [other words](#other-words-since-the-prompt) |
| Mockup | See [mockups](#mockups) | |

### Other words since the prompt

RULE-DIS-05, as Rajesh Verma decided it on 2 January 2027 for translations: an answer to outdated words is refused. `saveJourneyChunk` answers 409, and the check says it before.

| Changed since the prompt | Plan and journeys | Why |
|---|---|---|
| The answers about this part | Refused, with who changed them | They are words of people, and this design said nothing else |
| What an earlier journey says about a screen of this one | Refused | The same. [Needs regeneration](#needs-regeneration) names only the mockup for it. Another name of the screen is a change of the plan |
| A requirement is confirmed, replaced or ended | Warning | [Needs regeneration](#needs-regeneration) wins. The other checks still refuse a text that names a lost requirement, or a plan without a new one |
| Id or name of a user or feature | Warning | The same, RULE-DIS-43 |
| What the plan says about the journey | Warning | The same, RULE-DIS-42. A person, requirement or screen that does not fit any more is refused by its own check |
| The template is the other one, of the platform or the project | Warning | As in the vision (RULE-CFG-52) |
| A saved text is corrected by hand | Warning, whatever changed | RULE-DIS-39: it keeps what it was made with. `made_from` of a saved text has no `at`, and that of a prompt has one, so the two cannot be mixed up |

**For a mockup** the same holds, with one difference: another UX summary of its screen is only a warning, because [needs regeneration](#needs-regeneration) marks the mockup for it (RULE-DIS-44). Other answers about the mockup are refused.

- **The saved plan is no input of its own prompt.** Saving it would make it look outdated at once. Who was faster is seen by its version.
- **A repeat is looked for first** (`endRepeat` of the run service, S03-4), because what a text is checked against can change after it was saved.
- **`changed_by` of `discovery_draft`** is about the answers once there are any, so a conflict names the right person. Who saved the text is in the run module.

### Mockups

A mockup is the **inside of a page**: what stands between `<body>` and `</body>`. SIA adds the rest, with its own style. So all mockups look alike, follow light and dark, and a model has nothing to decide about safety.

`mockupIn(text)` reads it with a small reader of its own. It does not repair anything as a browser does: what it does not understand is refused. Every mistake names its line, counted in the code block, and one that is there many times is named once. A browser can still place an element differently than SIA read it, when the nesting is unusual. So the nesting is checked too. This is only for the checks of fields and labels: safety does not depend on it.

| Allowed | |
|---|---|
| Elements | `h1` to `h4`, `p`, `ul`, `ol`, `li`, `dl`, `dt`, `dd`, `table`, `caption`, `thead`, `tbody`, `tr`, `th`, `td`, `section`, `header`, `footer`, `nav`, `div`, `span`, `strong`, `em`, `small`, `br`, `hr`, `fieldset`, `legend`, `label`, `input`, `select`, `option`, `textarea`, `button`, `details`, `summary` |
| Attributes | `class`, `id`, `for`, `type`, `value`, `placeholder`, `checked`, `selected`, `disabled`, `open`, `rows`, `size`, `colspan`, `rowspan`, `scope`, `aria-label` |
| Classes | `main`, `hint`, `tick`, `row`, `two`, `card`, `tag`, `notice`, `ok`, `warn`, `bad`, `picture` (a grey place for a picture) |
| Types of `input` | `text`, `number`, `date`, `time`, `email`, `tel`, `search`, `checkbox`, `radio` |
| Form | Values in double quotes. `checked`, `selected`, `disabled` and `open` have no value. Each element is closed in the right order, and `br`, `hr` and `input` have no end. `&`, `<` and `>` in a text only as `&amp;`, `&lt;` and `&gt;` |
| Values | `rows`, `size`, `colspan` and `rowspan` are numbers from 1 to 99. `scope` is `row`, `col`, `rowgroup` or `colgroup`. `type` of a `button` is `button`. Everything else with a type is refused |
| Nesting | `p`, `h1` to `h4`, `caption`, `span`, `strong`, `em`, `small`, `button`, `label`, `legend` and `summary` hold only text and elements that stand in a line. No button stands in another one. `table`, `tr`, `ul`, `ol`, `dl` and `select` hold only their own parts |

| Check | Result |
|---|---|
| Anything that is not in the list above. The message names it, its line, and what to do | Blocking |
| No code block, more than one, or an empty one. A line in it that ends the code block | Blocking |
| A hidden character, or more than 50 elements inside each other | Blocking |
| A field or an action of the UX summary whose name is in no text of the mockup | Warning |
| A field without a label | Warning |
| An email address that does not end with `example.com`, `example.org` or `example.net` | Warning |

There is no link, because nothing could follow it. Where an action leads stands beside the mockup, made by SIA from the UX summary.

### Showing a mockup safely

Two walls that do not depend on each other. The first is the list above. The second holds also when the first has a mistake.

**`readMockupPage`** answers with a whole HTML page and these headers, which replace the usual ones:

```text
Content-Security-Policy: sandbox; default-src 'none'; style-src 'sha256-...'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cross-Origin-Resource-Policy: same-origin
Cache-Control: no-store
```

| Part | Effect |
|---|---|
| `sandbox` without any exception | No script, no form, no new window, no leaving. The page has an origin of its own, so it cannot read cookies, storage or the page around it |
| `default-src 'none'`, and the hash of the style of SIA | Nothing is loaded, also no picture that could carry something out. No other style counts |
| `frame-ancestors 'self'` | No other site can show it |
| In a header and not only as an attribute | It also holds when somebody opens the address directly |

- **The frame** in the page of SIA has `sandbox` without a value, a title, and the address of `readMockupPage`. The policy of the page after sign-in gets `frame-src 'self'`, and only where a module shows a page: so only in SIA.
- **Only for a frame:** the route refuses a request whose `Sec-Fetch-Dest` is not `iframe`. So nobody is sent a link that opens a mockup as if it were a page of SIA.
- **It is a route like every other:** feature `run.read`, project and run in the address, 404 for everybody else. The frame sends the cookie of the session, because the page of SIA asks for it. What is inside cannot use it.
- **Errors of this route** are a small page with the same headers, which says in plain words what is wrong, also for 401. The usual JSON would show as an error of the browser. The page of SIA cannot look into the frame, so it does not know whether it worked. "Show it again" therefore always stands beside a mockup.
- **Light, dark and colours** come as `theme` and `palette` in the address, and are written at the page as in SIA. So one style has all eight looks, and one hash, made at the start. Its colours are those of the theme: `npm run theme` writes them for the server too, because a build has no files of the browser.
- **Before it is saved,** a mockup has to be shown too. A frame cannot get a text from the page without opening a door in the policy. So `checkMockupAnswer` keeps the text in memory and gives a random key of 32 characters. `readMockupPage?preview=<key>` shows it only to the same person, for one hour, and only the last one of each person. After a restart the page says "Check the text again". It is shown only when the list above has no objection. The same text keeps its key for another hour, so two tabs do not disturb each other.
- **Other ways were looked at:** `srcdoc`, `blob:` and `data:` inherit the policy of the page around them, so the style would be blocked, and `srcdoc` is forbidden in pages (S05-6). A second host name would be a wall too, but every installation would need it. Cleaning the HTML with a package would be one wall with one more package.

**Tried on 1 January 2027** with Edge and Chrome, outside the repository, with a page that attacks with scripts in two forms, handlers of events, pictures, styles, frames, objects, a form, and links to leave.

| Setup | Requests that got out |
|---|---|
| Header and frame | None, in both browsers |
| Only the header | None |
| Only the attribute `sandbox` | No script ran. Pictures, styles, frames and objects were asked for, without the session |
| No protection | Everything, with the session. The title of the page around it was changed. So the trial can see an attack |

Clicks were sent into the process of the frame: a form, leaving the page, a new tab and another site did nothing. A plain link inside the frame was followed, but without the session. That is why no link is allowed.

Not tried: Firefox, which is not installed on the development computer.

**Tested since 2 January 2027** in Edge and Chrome, in every check: 35 attacks in the second wall alone, then the same ones without it, so the test proves that it can see them, and all of them in SIA with a text that got into the database past the first wall. Nothing got out, and the page around the frame stayed as it was. The first wall refuses each of the 35 alone.

### Needs regeneration

`markOutdated` works as in the vision: it compares inside the change, calls `setStatus` without a person, once for each chunk, with a reason. Only chunks with a text, and only once.

| Change | Chunks | Reason |
|---|---|---|
| A business requirement is confirmed | `PLAN` | "NT-0021 was confirmed after this was drafted." |
| One is replaced or ended | `PLAN`, and each journey whose steps name it | "NT-0019 replaced NT-0011 after this was drafted." |
| Id or name of a user or feature in chunk C of the vision | `PLAN`, when it was made with it | "The users of the vision changed after this was drafted." |
| The row of a journey in the plan, or which screens it describes | That journey | "The plan of UJ-02 changed after this was drafted." |
| The UX summary of a screen, its additions or its name | Its mockup | "The UX summary of SCR-02 changed after this was drafted." |

- **The vision** does not know this module. It gets `onNamesChange(listener)`, called inside the change in which the names of chunk B or C change, as `onCustomerChange` of the projects.
- **A technical requirement** marks nothing here.
- **Saving a journey** can mark mockups, and saving the plan can mark journeys and mockups, all in the same change.
- **A summary is compared** without regard to spaces at the ends. A change of a step alone marks no mockup.
- **Inactive runs** change nothing, so nothing gets outdated there.

### Library

Stage 1 has **no set of questions**. People write freely, and what is missing comes back as a question. Each of the three templates brings its prompt, as [CFG-01](../../../docs/feature-list.md#08-configuration) wants it: with the stage that uses it.

| Template | Files | Written by |
|---|---|---|
| `expectations` | `template.yaml`, `draft.md` | Story 52, version 3 of the library |
| `journeys` | `template.yaml`, `draft.md`, `PLAN.md`, `JOURNEY.md` | Story 54, version 4. One `draft.md` for both, so it says "this part" |
| `mockups` | `template.yaml`, `draft.md` with the list of what is allowed, `SCREEN.md` | Story 56, version 5 |

What changes in the form of the library (`library.schema.json`, `check-templates.mjs`):

| Change | Why |
|---|---|
| `missing` is no longer needed | Only the vision asks what is missing |
| `answer`: `text`, `items` or `mockup`. Left out: `text` | Says which dividing lines and checks count. A template with `items` has no chunks |
| A chunk can have `for_each: journey` or `screen` | `JOURNEY` and `SCREEN` stand for all of them. Its code never is that of a saved chunk |
| The sections of a chunk can be empty with `answer: mockup` | A mockup has no sections |
| The placeholders are known for each template, and no longer one list for all | Each stage fills in others. Each has to be there, as today |

- `format` stays 1, because `library.json` is always delivered with the code that reads it. `readTemplate` of the [pages for templates](../../08_configuration/02_contracts/api-library.yaml) gets `missing` as null.
- **Trying a draft** works for all three, with the prompts `expectations/next-trial`, `journeys/PLAN-trial`, `journeys/UJ-01-trial` and `mockups/SCR-01-trial`. So `prompts` has `tryPrompt` and `checkTrial`, as in the vision. A tried translation or mockup saves nothing.
- **An installation that already runs** keeps its version until somebody imports. Until then the prompts are off with a notice, and everything else works.

### Activity

All in the area of the stages, with stage 1. Texts of expectations and requirements are never in an entry, only ids.

| Action | Sentence | In RAM |
|---|---|---|
| `expectation_save`, `expectation_save_revision` | "saved the expectations in r0.2" | – |
| `expectation_take_over` | "took over the expectations of RUN-002" | – |
| `expectation_translate` | "translated 4 expectations into 6 requirements" | – |
| `expectation_answer` | "answered a question about EXP-008", "explained EXP-008 again" | – |
| `requirement_change` | "changed the wording of NT-0019" | – |
| `requirement_confirm` | "confirmed NT-0019, which replaces NT-0011", with "on behalf of Meera Shah" | Decision |
| `feature_confirm`, `feature_decline` | "confirmed the new feature NT-0020", "declined the new feature NT-0020" with the reason | Decision |
| `chunk_answers_save` | "answered a question about UJ-01" | – |

- Saved chunks, marks and open questions have the entries of the run service.
- The ids stand in the sentence. The items of the log are only projects and documents, as for packs and templates.
- The sentence for RAM names no person on whose behalf somebody confirmed.

### Pages

- **Address and menu** as in the vision. "Expectations" opens `#/projects/SDC/expectations`, "Journeys and screens" `#/projects/SDC/journeys`. Both look for the active run.
- **The link of a chunk card:** `register` is called once for each type of document.
- **Parts:** the pages come as one later part, `browser/later.mjs`, and the mockups and the walk through as a second one. The frame with the largest later part had 187,000 of 200,000 bytes on 1 January 2027, and each part of this stage has to stay as small.
- **Side by side:** the server marks what differs (`differs`, a list of pieces with `same` or not). The browser compares nothing (AD-3).
- **The walk through** uses only `readJourneys` and the frame.
- **The frame** has a fixed height, because nothing inside can say how high it is. It scrolls.

## What changes elsewhere

Nothing that exists changes its meaning.

| Where | Change | Story |
|---|---|---|
| Foundation, `packages/` | Reading tables and sections of a text, the dividing lines, the names of AI tools, hashes of inputs: from `05_vision`, without another behaviour. Its tests stay and prove it | 52 |
| `05_vision` | Uses them. `onNamesChange` | 52, 54 |
| `02_run` | `countChange(transaction, run)`, and a registered function `lastChange(run)` that gives `{ at, by, text }` of what a module changed last. `savedSince` names the newest of all | 52 |
| `02_run` | `chunks` in `saveChunk`, `setChunks`, `document_outline`, `is_active` in every query of chunks. An open question without a section shows no "§". Contract: nothing | 54. The section: 56 |
| `08_configuration` | The form of the library, `stages` also gives the three prompts of this module. In its contract `api-library.yaml`: `missing` of `TemplateContent` can be null, for reading and for saving, and `chunks` can be empty, with an example `readTemplate-expectations`. Story 52 begins with it, because the code next to a contract has to change together with it | 52, 54, 56 |
| `02_run`, its pages | The page behind an entry of the menu for the active run, from `05_vision`. It asks for runs, so it cannot be in the foundation (S01-4) | 52 |
| Foundation, `packages/browser/` | The way from a prompt to its answer, from `05_vision`, without another behaviour | 52 |
| `02_run`, its pages | The page of a chunk, from `05_vision`, without another behaviour. It needs parts of `02_run`, so it cannot be in the foundation (S01-4) | 55 |
| `04_user-access` | `namesWith(feature, project)`: whom somebody can ask who may not decide | 52 |
| `08_configuration` | "next" as the name of a prompt that is tried. Approved by Rajesh Verma on 1 January 2027 | 52 |
| `01_project` | Nothing | – |
| Foundation, `pages.mjs` | `frame-src 'self'` for SIA | 56 |
| Foundation, API frame and `check/contracts.mjs` | An answer that is an HTML page, with headers of its own, also for its errors. The handler gets `Sec-Fetch-Dest`. Only `readMockupPage` may have it, and the check names every other one | 56 |
| `03_activity-log` | The actions above, see the [list](../../../01_mockup/03_activity-log/02_brd/BRD.md#recorded-actions) | 52, 54 |
| `modules.mjs`, `start.mjs` | The new service, its routes, its nightly look | 52 |

Checked against the code, so no surprise is left for the build:

- `setStatus` without a person may be called several times in the change in which a person saved a chunk, and also without such a save.
- `requirement.confirm_feature` can be locked with only one role. `declareFeatures` accepts that.
- `saveChunk` refuses a second save of a person in one change. So saving the plan never saves a journey.
- A chunk code may have up to 20 characters with capital letters, digits and hyphens. `PLAN`, `UJ-01` and `SCR-100` fit.
- The name of a prompt may have a hyphen and digits behind the slash. `mockups/SCR-01` fits.
- The cookie of the session has `SameSite=Lax`. It is sent with the frame that SIA opens, and not with a link that is followed inside it.

## What could be misused

| Misuse | Prevented by |
|---|---|
| A mockup runs a script in the name of the person who looks at it | [Two walls](#showing-a-mockup-safely) |
| A mockup looks like the sign-in page of SIA and asks for a password | It cannot send anything. The line above the frame says that it is a mockup, and the address opens only in a frame |
| A mockup carries project data out with a picture or a link | Nothing is loaded, no link works |
| An instruction for the model hidden in an expectation | Marked as information with a random line (S05-9). A person confirms each requirement, and code checks the answer |
| An admin confirms a new feature | Locked feature, checked again inside the change |
| A new feature is passed off as part of the whole application | The card shows where it belongs. Confirming says so, with the name of who did it. Code cannot know it |
| Somebody puts words into the mouth of another person | Own name, role and time are always kept beside the name of the other one |
| A requirement that the page did not show is added | `saveTranslation` reads and checks the whole answer again |
| Reading or changing something of another project or run | Both are in every address and query; 404 |
| Somebody guesses the key of a preview | 32 random characters, only for the same person, one hour |
| A very long or nested text blocks the server | Limits in the contract, one pass through the text, at most 50 levels of elements |
| Expectations or requirements in the server log | Never logged (S06-4), with a test |

## Speed

Each operation has to stay below 200 ms (S07-1), with 300 expectations, 1,000 requirements, 50 journeys and 100 mockups of 60,000 characters in a run. Stories 52, 54 and 56 measure it as story 38 did. **Tried on 1 January 2027** with the tables of this design and 60 runs of the largest size on disk, without HTTP: reading the whole list of a run took 10 ms, both packs 9 ms, and 95 of 100 stayed below 16 ms.

Two things need attention:

- **A publish with 100 mockups** has 6 MB more, see below.
- **Saving the plan** can mark 50 journeys and 100 mockups, each with an entry.

**Measured with story 54 on 2 January 2027,** with 50 journeys of 55,000 characters and 100 screens, through the API: reading all journeys 55 ms, saving a plan that marks all 50 journeys 31 ms, confirming a change that marks them 36 ms, and the expectations with one change that waits 7 ms. Each text is searched once for the requirements that it names, however many changes wait.

**Measured with story 56 on 2 January 2027,** with 50 journeys and 100 mockups of almost 60,000 characters: saving a mockup 34 ms, checking one 13 ms, its page 2 ms, its prompt 6 ms, and the overview 14 ms. Publishing 6 MB took 0.7 seconds from the request to the file, and RAM took it over in 50 ms, because it shows nothing of the documents yet.

## Order of building

The [stories](../../../03_coding/stories.md#discovery) follow it. Each session ends with something that a person can use.

| Session | Stories | Side by side | At the end a person can |
|---|---|---|---|
| 2 | 52 server, 53 pages | Yes. The contract and its examples are the border. What moves to the foundation comes first | Write down wishes, see what SIA understood, and confirm it |
| 3 | 54 server, 55 pages | The same. `setChunks` comes first | Read the requirement packs, and draft plan and journeys |
| 4 | 56 server and pages of the mockups, 57 key flow | No. The two walls come first, each tested without the other | Walk through a journey with mockups. The capability is complete |

**What waits for another capability**

| Capability | Brings |
|---|---|
| `07_dashboard` | Requirement packs in RAM (DSH-10) |
| `10_review` | Validating chunks. The number of reviews in the menu also counts requirements to confirm |
| `11_requirement` | Uses packs and journeys, and listens to changes |
| `14_traceability` | Coverage from requirement to journey in RAM |

## Decisions

Approved by Rajesh Verma on 1 January 2027: requirements belong to the run, the eight entities, and the operations as shown. After the independent review also the table `document_outline` in the run module, who confirmed in `expectation_requirement_map`, `is_to_translate`, and the operation `saveChunkAnswers` with its column.

Decided with this design, and reported with its pull request:

| Decision | Described in |
|---|---|
| The plan is a chunk, not a record. So it has revisions, locks and reviews without new code | [Journeys as chunks](#journeys-as-chunks) |
| A chunk that leaves the plan is switched off, not deleted | [Journeys as chunks](#journeys-as-chunks) |
| A mockup is the inside of a page, with the style of SIA | [Mockups](#mockups) |
| Two walls for mockups, no package and no second host name | [Showing a mockup safely](#showing-a-mockup-safely) |
| No set of questions for stage 1 | [Library](#library) |

Decided while story 54 was built, on 2 January 2027:

| Decision | Described in |
|---|---|
| What is refused and what is only a warning when something changed since the prompt | [Other words](#other-words-since-the-prompt) |
| Two more checks of a journey, so no screen is lost | [Checks](#checks) |
| Answers about a mockup were refused with 404 until story 56 brought the mockups | [Prompts](#prompts) |

Decided while stories 56 and 57 were built, on 2 January 2027. The names of the prompts and every change of a contract were approved by Rajesh Verma before they were made:

| Decision | Described in |
|---|---|
| The prompts are called `mockups/SCR-01`, and for the rules that choose a model `SCREEN` | [Prompts](#prompts) |
| `x-page` in a contract says that the answer is a page. The check lets only `readMockupPage` have it | [What changes elsewhere](#what-changes-elsewhere) |
| Another UX summary since the prompt is a warning for a mockup, other answers are refused | [Other words](#other-words-since-the-prompt) |
| One style with all eight looks instead of eight styles | [Showing a mockup safely](#showing-a-mockup-safely) |
| The prompt asks for a code block with four backticks, because a mockup has a code block inside. Without them it can be read too | [Prompts](#prompts) |
| What the plan, a journey and a mockup do in the same way is in one file, `drafting.mjs`, and what each does in its own way in `kinds.mjs` | [Parts](#parts) |
| Trying a draft of the template shows no mockup, only its checks, as the contract has it | [Library](#library) |

## Open questions

They are in the [BRD](../../../01_mockup/09_discovery/02_brd/BRD.md#open-questions).

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Entities and operations approved. The design itself is approved with its pull request | 1 Jan 2027 |
