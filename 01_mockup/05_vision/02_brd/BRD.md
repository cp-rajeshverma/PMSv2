---
title: "Vision BRD"
template: brd
capability: 05_vision
status: final
created: 2026-12-30
updated: 2026-12-30
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../00_foundation/EXPERIENCE.md
  - ../../02_run/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Vision BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-VIS-01 to BR-VIS-13
- [Business rules](#business-rules): RULE-VIS-01 to RULE-VIS-27
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

Every application starts with an idea in somebody's head. This capability gets it out in everyday words and turns it into a vision document that a sponsor can read and later stages can build on. A person answers 20 questions and gives figures. SIA asks for what is missing, checks a draft of 16 sections against the answers, and passes goals, users and features on to stage 1.

This document says what the business needs. What people see is in the [vision UX](../01_ux/EXPERIENCE.md). How it is built is in the [solution](../../../02_design/05_vision/01_solution/solution.md).

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | Anybody can describe an idea | A person without technical knowledge answers all needed questions without help |
| 2 | The vision says what the person said | Every figure in the document is one that a person typed or SIA calculated from it |
| 3 | Gaps are found early | What is not known is a question with an owner, not an invented sentence |
| 4 | Nobody types something twice | Stage 1 starts with goals, users, features and volumes from the vision |
| 5 | A change is followed through | After an answer changed, every chunk that used it says so |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Sponsor, product owner | The idea is understood correctly | Answer questions, read the vision, decide about open questions |
| Business analyst, team member | A clear start for the requirements | Answer, draft and correct |
| Project admin, platform admin | The work goes on in the right run | The same, and publish the run |
| Every other role in the project | Knows what is built and why | Reads |
| Reader of RAM | Sees the vision and what is still open | Reads what was published |

## Scope

| In | Out, and where it belongs |
|---|---|
| 20 questions, volume table, five-year view | Changing the questions or the template on a page: `08_configuration` |
| Asking for what is missing, with copy and paste | Calling a model with an API key, and the suggested model: `08_configuration`, after `06_usage` |
| Draft in 5 chunks, checks, corrections by hand | Validating and sending back: `10_review` |
| Open questions of all documents as records, and their publishing | The list of all open questions in RAM: `14_traceability`, `07_dashboard` |
| Goals, users, features, volumes and technical givens for stage 1 | Using them: `09_discovery` |
| | Tokens and cost: `06_usage` |

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| People without technical knowledge do not know what to write | One plain question at a time, each with an example |
| A model invents figures and requirements | SIA gives the figures, and compares the draft with them. What is missing becomes a question |
| A long document in one answer is hard to check | Five chunks, each with its own check |
| Half of an answer is pasted and nobody notices | Every answer has an agreed beginning and end |
| Open points disappear in the text | An open question is a record with owner, answer for now and what it blocks |
| An input changes and the document still says the old thing | The chunks that used it are marked, with the reason |

```mermaid
flowchart LR
  A[Answer the questions] --> B[Fill in the volumes]
  B --> C{Something missing?}
  C -- ask --> D[Up to 4 questions with recommended answers] --> C
  C -- no --> E[Draft one chunk]
  E --> F{Check}
  F -- blocking --> G[Correct it or ask again] --> F
  F -- fine --> H[Save] --> E
  H --> I[Context for stage 1]
  J[An answer changes] --> K[Chunks that used it need regeneration] --> E
```

## Business requirements

Priority: **Must** means stage 1 cannot start correctly without it. **Should** means the MVP includes it, but it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-VIS-01 | **Everyday words:** a person describes the idea by answering plain questions, in any order and over several days | Business analyst | VIS-01 | Must | All 20 questions can be answered, left and continued, and the progress equals a count by hand |
| BR-VIS-02 | **Size:** a person says how big the application will be, and sees what that means in five years | Business analyst | VIS-02 | Must | For given figures and growth, the five years equal a calculation by hand |
| BR-VIS-03 | **Nothing typed is lost:** answers and texts are saved in revisions, and unsaved text survives | Business analyst | VIS-01, GEN-06 | Must | After a failed save, a reload, a conflict or a deactivated run the text is still there |
| BR-VIS-04 | **No typing twice:** what the project or an earlier run already knows is offered | Business analyst | VIS-01 | Should | In a new run the answers of an earlier one can be taken over, and the earlier run is unchanged |
| BR-VIS-05 | **Finding gaps:** SIA helps to find what is missing before the draft | Business analyst | VIS-03, GEN-05 | Must | An answer with questions gives at most 4, each with a recommended answer. Used ones are in the next prompt |
| BR-VIS-06 | **Draft in parts:** the vision of 16 sections is written in 5 chunks | Business analyst | VIS-04, GEN-01, GEN-02 | Must | After saving five answers the document has all 16 sections, each once |
| BR-VIS-07 | **Checked before saving:** a draft that contradicts the input or is incomplete is not saved | Product owner | VIS-04, GEN-04 | Must | For each kind of blocking problem, saving is refused, also when the page is bypassed |
| BR-VIS-08 | **Prompt that can be judged:** a person sees what goes into a prompt before it leaves SIA | Business analyst | GEN-08, GEN-09 | Must | The prompt can be read, shows its size, and has the rules of the chosen packs for the vision |
| BR-VIS-09 | **Changes are followed through:** a changed input marks what was built with it | Business analyst | GEN-10 | Must | For each question, changing its answer marks exactly the chunks that use it |
| BR-VIS-10 | **Open questions stay visible:** what is not known has an owner, an answer for now and what it blocks | Product owner | TRC-05, DSH-17 | Must | An open question can be answered later, and is in the next publish with its state |
| BR-VIS-11 | **Start for stage 1:** the next stage gets goals, users, features, volumes and technical givens | Business analyst | VIS-05 | Must | What stage 1 gets equals the tables of the saved vision, also after a change |
| BR-VIS-12 | **Right people:** only the six writing roles change answers and drafts | Project admin | ACC-01 | Must | Another role is refused each action, also when the page is bypassed |
| BR-VIS-13 | **Accountability:** it is known who changed answers, chunks and open questions | Project admin | ACT-01 | Must | Each save has an entry with person, role, run and time |

If something has to wait, BR-VIS-04 goes first.

## Business rules

Owner: the platform admin for rules 17 and 27; the business analyst for the others. Source: the feature list, the UX and the decisions of 30 December 2026.

**Answers**

- **RULE-VIS-01 — Needed answers:** Q01, Q02, Q04, Q09, Q10, Q12 and Q13. They are needed for the draft, not for saving. "Registered users" with a normal figure also answers Q13.
- **RULE-VIS-02 — Does not apply:** possible for Q07, Q08 and Q15. It counts as an answer.
- **RULE-VIS-03 — Whose answers:** answers and volumes belong to one run. They are saved only while it is active.
- **RULE-VIS-04 — Two people at once:** a save based on an outdated state is not carried out. The person sees who saved and which answers differ.
- **RULE-VIS-05 — Suggested by the project:** SIA offers description, domain, regions and packs as answers. Only a person puts them in.
- **RULE-VIS-06 — Taking over:** possible while the run has no saved answers. It takes answers, volumes, growth and what was answered later from the newest earlier run that has any. No draft is copied, and the earlier run does not change.

**Volumes**

- **RULE-VIS-07 — Figures:** whole numbers from 0 to 1,000,000,000,000, exactly as typed. An empty field stays empty and is never shown as 0.
- **RULE-VIS-08 — Growth:** one whole percentage from 0 to 500 for all rows. It is 15 until a person changes it.
- **RULE-VIS-09 — Five years:** year n is the figure of the first year times (1 + growth) to the power of n − 1, rounded to a whole number at the end, half upwards. Only rows with a normal figure have it, and only for that figure.
- **RULE-VIS-10 — Rows:** at most 30. The id of a removed row is not used again in this run.

**What is missing**

- **RULE-VIS-11 — At most four:** an answer with more than 4 questions counts only the first 4, and says so.
- **RULE-VIS-12 — Recommended:** each question has a recommended answer that a person keeps, changes or skips. Nothing is added without the person. In a chunk each question is used, kept open or left out before the text is saved, so no answer gets lost.

**Draft**

- **RULE-VIS-13 — Order:** chunk C needs the text of B, and E needs the texts of B and C, because they name goals, users and features by their id. When only the validation of the chunk before is missing, a person can continue.
- **RULE-VIS-14 — Complete answer:** an answer without the agreed beginning and end is refused.
- **RULE-VIS-15 — Sections:** a chunk has exactly its own sections, each once and in order.
- **RULE-VIS-16 — Volumes:** the tables of §10.1 and §10.2 equal the volume table and its five years, cell by cell. Thousands separators make no difference.
- **RULE-VIS-17 — AI tool names:** always a warning, never blocking. It is left out when the person's own answers use the word.
- **RULE-VIS-18 — Ids:** goals, users, features and technical givens have each id once. An id that a chunk names has to exist.
- **RULE-VIS-19 — Checked again:** saving repeats every check. Only blocking problems stop it.
- **RULE-VIS-20 — Correction by hand:** a text can be corrected and saved without a new prompt. It keeps what it was built with.

**Changes**

- **RULE-VIS-21 — Used answers:** each question is assigned to the chunks that use it. A saved change of its answer, of an answer given later, of a volume or of the growth sets exactly these chunks to "Needs regeneration", when they have a text.
- **RULE-VIS-22 — Goals, users and features:** when an id or a name in the text of B or C changes, the later chunks that name them get the same status. The name of a goal is its objective, without measure, target and priority.
- **RULE-VIS-23 — The text stays:** marking changes no text. Saving the chunk again ends the mark.

**Open questions**

- **RULE-VIS-24 — Record:** an open question has a number, its text, the chunk that raised it, an answer used for now, what it blocks, an owner and a state. Number and text never change.
- **RULE-VIS-25 — Never hidden:** without an owner or without what it blocks it is shown as such. An answered one stays in the list.

**Context**

- **RULE-VIS-26 — Always of now:** stage 1 reads the saved vision each time. It is told which chunks are not validated, need regeneration or are missing. Volumes come from the answers, not from the text.

**Prompts**

- **RULE-VIS-27 — What leaves SIA:** SIA sends nothing. A person copies the prompt, and the page says so. A prompt has the latest saved answers, the latest configuration of the project and the packs, and marks what comes from people as information.

### Examples

| Situation | Result |
|---|---|
| 330 registered users, 15% growth | 330, 380, 436, 502, 577 |
| Q09 changes after all chunks are drafted | B and E need regeneration. A, C and D stay |
| Then B is drafted again with the same goals, and one gets another target | E keeps its mark because of Q09. C stays a draft |
| B is drafted again, and OBJ-02 has another name | C and E need regeneration |
| "Users at the same time" gets another busiest time | D needs regeneration |
| The text of D says 1,000 where 1000 was typed | Passed |

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Answers, volumes, growth, answers given later | Draft, stage 1 | With the run, in revisions, until it is deleted |
| Text of the vision | Reading, review, RAM | With the run, see [RULE-RUN-19](../../02_run/02_brd/BRD.md#business-rules) |
| What a chunk was built with: answers, template, configuration | Knowing the basis of the text | With the chunk |
| Open questions | Decisions, RAM | With the document, until the run is deleted |
| Who saved what and when | Accountability | In the activity log, also after deletion |

Personal data: names of owners of open questions, and whatever people write into their answers. Prompts and pasted answers are not kept.

## Constraints and assumptions

- The person has access to an assistant that the company allows. SIA cannot check which one it is.
- Questions and template are in English.
- An installation that already runs gets the questions with an [import of the library](../../08_configuration/02_brd/BRD.md#business-rules), after a platform admin decided so.
- Until `10_review` exists, no chunk of the vision can be validated. A published vision then has the status "Draft".

## Cost and benefit

No cost has been estimated. The expected benefit is a vision that a sponsor recognizes as their own words, and a stage 1 that starts with facts instead of a blank page.

## Traceability

All four stories are built, and every requirement and rule has a test that carries its id. `02_run` left three parts of its rules to this capability:

| Part of a rule of `02_run` | Kept by |
|---|---|
| RULE-RUN-07: the buttons for saving are off without an active run, and say why | BR-VIS-03, RULE-VIS-03, story 37 |
| RULE-RUN-08: the page keeps typed text in the browser | BR-VIS-03, story 37 |
| RULE-RUN-12: a new prompt uses the latest configuration | RULE-VIS-27, stories 37 and 38 |

It also left the first documents outside of tests, and the link from a chunk card to its page. Stories 38 and 39 built both.

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-VIS-01 | 01, 02 | VIS-01 | [Questions](../01_ux/EXPERIENCE.md#questions) | [Questions and template](../../../02_design/05_vision/01_solution/solution.md#questions-and-template) | [read](../../../03_coding/05_vision/01_tests/read.test.mjs), [pages](../../../03_coding/05_vision/01_tests/pages.mjs), [question-pages](../../../03_coding/05_vision/01_tests/question-pages.mjs), [key-flow](../../../03_coding/05_vision/01_tests/key-flow.mjs) | Stories 36, 37 |
| BR-VIS-02 | 07, 08, 09, 10 | VIS-02 | [Volumes](../01_ux/EXPERIENCE.md#volumes) | [Volumes](../../../02_design/05_vision/01_solution/solution.md#volumes) | [volumes](../../../03_coding/05_vision/01_tests/volumes.test.mjs), [volume-pages](../../../03_coding/05_vision/01_tests/volume-pages.mjs), [key-flow](../../../03_coding/05_vision/01_tests/key-flow.mjs) | Stories 36, 37 |
| BR-VIS-03 | 03, 04 | VIS-01, GEN-06 | [States](../01_ux/EXPERIENCE.md#states) | [Saving answers](../../../02_design/05_vision/01_solution/solution.md#saving-answers) | [save](../../../03_coding/05_vision/01_tests/save.test.mjs), [read](../../../03_coding/05_vision/01_tests/read.test.mjs), [typed](../../../03_coding/05_vision/01_tests/typed.test.mjs), [pages](../../../03_coding/05_vision/01_tests/pages.mjs), [question-pages](../../../03_coding/05_vision/01_tests/question-pages.mjs), [unsaved-pages](../../../03_coding/05_vision/01_tests/unsaved-pages.mjs), [drafted](../../../03_coding/05_vision/01_tests/drafted.test.mjs), [chunk-unsaved-pages](../../../03_coding/05_vision/01_tests/chunk-unsaved-pages.mjs) | Stories 36, 37. The text of a chunk: 39 |
| BR-VIS-04 | 05, 06 | VIS-01 | [A new run](../01_ux/EXPERIENCE.md#a-new-run) | [Saving answers](../../../02_design/05_vision/01_solution/solution.md#saving-answers) | [take-over](../../../03_coding/05_vision/01_tests/take-over.test.mjs), [read](../../../03_coding/05_vision/01_tests/read.test.mjs), [pages](../../../03_coding/05_vision/01_tests/pages.mjs), [question-pages](../../../03_coding/05_vision/01_tests/question-pages.mjs) | Stories 36, 37 |
| BR-VIS-05 | 11, 12, 14 | VIS-03, GEN-05 | [What is missing](../01_ux/EXPERIENCE.md#what-is-missing) | [Reading an answer](../../../02_design/05_vision/01_solution/solution.md#reading-an-answer) | [ask](../../../03_coding/05_vision/01_tests/ask.test.mjs), [later](../../../03_coding/05_vision/01_tests/later.test.mjs), [missing-pages](../../../03_coding/05_vision/01_tests/missing-pages.mjs), [question-pages](../../../03_coding/05_vision/01_tests/question-pages.mjs), [chunk-pages](../../../03_coding/05_vision/01_tests/chunk-pages.mjs), [key-flow](../../../03_coding/05_vision/01_tests/key-flow.mjs) | Stories 36, 37. In a chunk: 38, 39 |
| BR-VIS-06 | 13, 15, 20 | VIS-04, GEN-01, GEN-02 | [The draft](../01_ux/EXPERIENCE.md#the-draft) | [Saving a chunk](../../../02_design/05_vision/01_solution/solution.md#saving-a-chunk) | [chunk](../../../03_coding/05_vision/01_tests/chunk.test.mjs), [prompt](../../../03_coding/05_vision/01_tests/prompt.test.mjs), [drafted](../../../03_coding/05_vision/01_tests/drafted.test.mjs), [chunk-pages](../../../03_coding/05_vision/01_tests/chunk-pages.mjs), [key-flow](../../../03_coding/05_vision/01_tests/key-flow.mjs) | Stories 38, 39 |
| BR-VIS-07 | 14 to 19 | VIS-04, GEN-04, GEN-07 | [The draft](../01_ux/EXPERIENCE.md#the-draft) | [Checks](../../../02_design/05_vision/01_solution/solution.md#checks) | [checks](../../../03_coding/05_vision/01_tests/checks.test.mjs), [chunk](../../../03_coding/05_vision/01_tests/chunk.test.mjs), [chunk-pages](../../../03_coding/05_vision/01_tests/chunk-pages.mjs), [key-flow](../../../03_coding/05_vision/01_tests/key-flow.mjs) | Stories 38, 39 |
| BR-VIS-08 | 27 | GEN-08, GEN-09 | [The draft](../01_ux/EXPERIENCE.md#the-draft) | [Prompts](../../../02_design/05_vision/01_solution/solution.md#prompts) | [ask](../../../03_coding/05_vision/01_tests/ask.test.mjs), [missing-pages](../../../03_coding/05_vision/01_tests/missing-pages.mjs), [prompt](../../../03_coding/05_vision/01_tests/prompt.test.mjs), [chunk-pages](../../../03_coding/05_vision/01_tests/chunk-pages.mjs) | Stories 36 to 39 |
| BR-VIS-09 | 21, 22, 23 | GEN-10 | [When something changes](../01_ux/EXPERIENCE.md#when-something-changes) | [Needs regeneration](../../../02_design/05_vision/01_solution/solution.md#needs-regeneration) | [outdated](../../../03_coding/05_vision/01_tests/outdated.test.mjs), [save](../../../03_coding/05_vision/01_tests/save.test.mjs), [chunk-pages](../../../03_coding/05_vision/01_tests/chunk-pages.mjs), [key-flow](../../../03_coding/05_vision/01_tests/key-flow.mjs) | Stories 38, 39 |
| BR-VIS-10 | 24, 25 | TRC-05, DSH-17 | [Open questions](../01_ux/EXPERIENCE.md#open-questions) | [Open questions](../../../02_design/05_vision/01_solution/solution.md#open-questions-as-records) | [questions](../../../03_coding/02_run/01_tests/questions.test.mjs), [question-copies](../../../03_coding/02_run/01_tests/question-copies.test.mjs), [publish-parts](../../../03_coding/02_run/01_tests/publish-parts.test.mjs), [open-question-pages](../../../03_coding/05_vision/01_tests/open-question-pages.mjs), [key-flow](../../../03_coding/05_vision/01_tests/key-flow.mjs) | Stories 38, 39. The list in RAM: `07_dashboard`, `14_traceability` |
| BR-VIS-11 | 26 | VIS-05 | [Screens](../01_ux/EXPERIENCE.md#screens) | [Context](../../../02_design/05_vision/01_solution/solution.md#context-for-stage-1) | [context](../../../03_coding/05_vision/01_tests/context.test.mjs), [chunk-pages](../../../03_coding/05_vision/01_tests/chunk-pages.mjs) | Stories 38, 39. Using it: `09_discovery` |
| BR-VIS-12 | 03 | ACC-01 | [Who can do what](../01_ux/EXPERIENCE.md#who-can-do-what) | [Features](../../../02_design/05_vision/01_solution/solution.md#features) | [rights](../../../03_coding/05_vision/01_tests/rights.test.mjs), [read](../../../03_coding/05_vision/01_tests/read.test.mjs), [pages](../../../03_coding/05_vision/01_tests/pages.mjs), [unsaved-pages](../../../03_coding/05_vision/01_tests/unsaved-pages.mjs), [questions](../../../03_coding/02_run/01_tests/questions.test.mjs), [chunk-pages](../../../03_coding/05_vision/01_tests/chunk-pages.mjs) | Stories 36 to 39 |
| BR-VIS-13 | 04 | ACT-01 | [When something changes](../01_ux/EXPERIENCE.md#when-something-changes) | [Activity](../../../02_design/05_vision/01_solution/solution.md#activity) | [save](../../../03_coding/05_vision/01_tests/save.test.mjs), [rights](../../../03_coding/05_vision/01_tests/rights.test.mjs), [declared](../../../03_coding/05_vision/01_tests/declared.test.mjs), [chunk](../../../03_coding/05_vision/01_tests/chunk.test.mjs), [questions](../../../03_coding/02_run/01_tests/questions.test.mjs) | Stories 36, 38 |

## Open questions

| No. | Question | Used for now | Owner | Blocks |
|---|---|---|---|---|
| 1 | How does a team without its own API key get answers from a model inside SIA? | Answered on 31 December 2026: one key of the platform for all projects, with a monthly limit for each, see [configuration](../../08_configuration/02_brd/BRD.md#business-rules). Signing in with a subscription is not planned | Rajesh Verma | Nothing |
| 2 | Who reads the questions once as a person without technical knowledge, before the first customer does? | Rajesh Verma, in the key flow | Rajesh Verma | The first use by a customer |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The 12 decisions behind it approved. The document itself is approved with its pull request | 30 Dec 2026 |
