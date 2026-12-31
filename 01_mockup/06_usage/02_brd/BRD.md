---
title: "Usage BRD"
template: brd
capability: 06_usage
status: final
created: 2026-12-30
updated: 2026-12-31
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../02_run/02_brd/BRD.md
  - ../../04_user-access/02_brd/BRD.md
  - ../../05_vision/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Usage BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-USE-01 to BR-USE-14
- [Business rules](#business-rules): RULE-USE-01 to RULE-USE-26, and examples calculated by hand
- [Decided for later](#decided-for-later): spending limits
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

Work with AI models costs money, and nobody sees it while working. This capability records what each activity used and what that costs at list price. It works also when people copy a prompt and paste the answer: then SIA estimates, and says so. SIA shows every entry to the team. RAM shows the published sums to those who decide. People of a customer see neither.

What people see is in the [usage UX](../01_ux/EXPERIENCE.md). How it is built is in the [solution](../../../02_design/06_usage/01_solution/solution.md).

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | It is known what each attempt used | Every run with an answer that was read has a sum |
| 2 | A figure can be trusted | Everybody can calculate each estimate and each cost again with what the page shows |
| 3 | What is not known is said | No page shows 0 for something without a price or a measurement |
| 4 | Tokens and cost stay inside | No answer of the server to a person of a customer contains them |
| 5 | The work on this platform is visible from its first day | The sums in SIA equal those of the token log |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Platform admin | What all projects cost, and a right price list | Changes prices, sees all projects, loads the token log |
| Project admin | Which attempt was worth it | Compares runs, publishes |
| Sponsor, product owner of the own company | Where the money goes | Read stages, outcomes and sessions in RAM |
| Everybody who pastes an answer | No additional work | Can name the model |
| Customer | – | Sees nothing of it |

## Scope

| In | Out, and where it belongs |
|---|---|
| Entries for pasted answers, estimated | Measured entries of calls that SIA makes itself: models part of `08_configuration`, with the same table |
| Price list of the models | Which model is used for what, and keys: `08_configuration` |
| Sums of a run, a project, and all projects | Budgets and [spending limits](#decided-for-later) |
| Usage by stage, outcome and session in RAM | The rest of the dashboard: `07_dashboard` |
| Loading the token log of this project | Importing usage from other tools |
| | Working sessions in the activity of RAM: step 3 of `03_activity-log` |

What RAM needs before it can show usage is the [first part of the dashboard](../../07_dashboard/02_brd/BRD.md).

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| A pasted answer has no token count | SIA estimates it from the length of prompt and answer, and marks it |
| Prices change, and earlier sums change with them | An entry keeps its cost. A new price counts from now on |
| A missing price makes an attempt look cheap | "No price", and the sum says how many entries are missing in it |
| Deleting an attempt hides what it cost | Its entries stay |
| Figures about cost reach a customer | The server refuses, the menu does not show them |

```mermaid
flowchart LR
  A[Copy the prompt] --> B[Run it in an assistant] --> C[Paste the answer, name the model]
  C --> D{Can SIA read it?}
  D -- no --> C
  D -- yes, first time --> E[Entry with estimated tokens]
  E --> F{Price known?}
  F -- yes --> G[Cost at list price]
  F -- no --> H[No price]
  G --> I[Sums in SIA]
  H --> I
  L[Token log of this project] -- command --> I
  I -- publish --> J[Stages, outcomes and sessions in RAM]
```

## Business requirements

Priority: **Must** means the figures are missing or wrong without it. **Should** means the MVP includes it, but it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-USE-01 | **Every answer counts:** what an activity used is recorded with what it was, when, by whom, for which stage, outcome, run, project and customer | Project admin | USE-01 | Must | After reading an answer there is one entry with all these parts |
| BR-USE-02 | **Tokens and cost:** each entry has its tokens and, when a price is known, its cost | Project admin | USE-02 | Must | For the examples below, tokens and cost equal the calculation by hand |
| BR-USE-03 | **Copy and paste too:** an answer without a token count is estimated, and this is visible wherever the figure is shown | Project admin | USE-04 | Must | Every page, sum and published file says what is estimated |
| BR-USE-04 | **Price list:** a platform admin keeps the prices of the models | Platform admin | USE-03 | Must | A model can be added and changed, and earlier prices can be read |
| BR-USE-05 | **Recorded cost stays:** a later price changes no earlier figure | Platform admin | USE-03 | Must | After a price changed, all sums of before are the same |
| BR-USE-06 | **Where it went:** a person finds the entries of a run and a stage, and sees how each was counted | Project admin | USE-01, USE-02 | Must | For a known entry each filter keeps it, one that does not fit removes it, and the sums follow |
| BR-USE-07 | **Attempts can be compared:** the page of a run and the comparison show what each used | Project admin | RUN-07, USE-02 | Must | The sum of a run equals the sum of its entries, on every page |
| BR-USE-08 | **Nothing disappears:** the usage of a deleted run stays and counts for the project | Platform admin | RUN-10 | Must | After deleting a run, the sum of the project is unchanged |
| BR-USE-09 | **Only the right people:** tokens and cost are for people of the own company in their projects, and for platform admins | Platform admin | USE-07 | Must | A person of a customer is refused on every route, and no other answer contains them |
| BR-USE-10 | **For each customer:** a platform admin sees the sum of every project with its customer | Platform admin | USE-02, PRJ-11 | Should | The sums of all projects add up to the total |
| BR-USE-11 | **By stage and outcome in RAM:** those who decide see where it went | Product owner | USE-05 | Must | Stages, and runs that were never published, add up to the sum of the project in SIA at the publish |
| BR-USE-12 | **By session in RAM:** they see when it was used | Product owner | USE-06 | Should | The sessions of a known list of entries equal those found by hand |
| BR-USE-13 | **From the first activity on:** the token log of this project becomes its usage | Platform admin | USE-08 | Must | After loading, entries, tokens and cost equal those of the file. Loading again changes nothing |
| BR-USE-14 | **Only what was published:** RAM shows nothing about a run that nobody published, except that it is in the sum | Project admin | RUN-11 | Must | The published file has neither number nor text of such a run |

If something has to wait, BR-USE-10 goes first, then BR-USE-12.

## Business rules

Owner: the platform admin for rules 08 to 17 and 22 to 26; the project admin for the others. Source: the feature list, the UX and the decisions of 30 December 2026.

**Recording**

- **RULE-USE-01 — What counts:** reading a pasted answer gives one entry, whoever does it, and also when its text is never saved.
- **RULE-USE-02 — Once:** the same answer to the same prompt counts once in a run.
- **RULE-USE-03 — What does not count:** an answer that is not complete or belongs to another prompt, one whose prompt cannot be made any more because the answers changed, a text that was corrected by hand, and anything in an archived project.
- **RULE-USE-04 — What an entry holds:** what was done, stage, outcome, times, person, run, model, tokens and cost. Never the prompt or the answer.
- **RULE-USE-05 — Whose run:** the entry belongs to the run of the page, also when it is not active any more. A deleted run keeps its entries.
- **RULE-USE-06 — From and to:** an entry begins when SIA made the prompt and ends when the answer was read. When more than 60 minutes are between them, it begins when it ends, because nobody knows what happened meanwhile.
- **RULE-USE-07 — Never changed:** nobody changes or deletes an entry. When a project gets another customer, its usage goes with it.

**Estimating**

- **RULE-USE-08 — Tokens:** characters divided by the characters for one token, rounded up, once for the prompt and once for the answer.
- **RULE-USE-09 — Characters for one token:** a figure of the model, from 1 to 20 with at most one decimal place. 3 when the model is not stated.
- **RULE-USE-10 — Marked:** an estimated figure is marked wherever it is shown, also inside a sum. The page says that what the assistant thought, and what else was in its chat, is not included.

**Models and prices**

- **RULE-USE-11 — Naming the model:** optional, one of the models that are offered. The name of a model in the price list is there once and never changes. A model is switched off, never deleted.
- **RULE-USE-12 — List price:** cost is the list price of the provider in US dollars, also with a subscription.
- **RULE-USE-13 — Calculating:** tokens of each kind times their price for a million tokens, added up, divided by a million, and rounded once to a millionth of a dollar, half upwards.
- **RULE-USE-14 — Long prompts:** a model can have other prices for a prompt with more tokens than a limit. They then count for the whole entry. A prompt with exactly this number has the normal price.
- **RULE-USE-15 — New price:** counts from the moment it is saved. A cost that was recorded never changes, and earlier prices can be read.
- **RULE-USE-16 — No price:** without a model or a price the cost is "No price", never 0. A sum says how many entries are missing in it.
- **RULE-USE-17 — Shown:** two decimal places, half upwards. More than 0 and less than one cent is "less than $0.01".

**Sessions**

- **RULE-USE-18 — Session:** entries of the same person, run and outcome, with at most 60 minutes between the end of one and the beginning of the next. Entries of the token log keep their session.

**Readers**

- **RULE-USE-19 — Who sees it:** people of the own company in their projects, and platform admins in all. Only platform admins see all projects together and change prices.
- **RULE-USE-20 — People:** SIA shows who caused an entry. Nothing adds up what one person used. RAM gets no person. A text of the token log stays as it was written.

**Publishing**

- **RULE-USE-21 — What is published:** all usage of the project up to the publish, each time. Entries of the published run, of runs that were published before, and those without a run are published one by one. All other runs are one sum with their number.
- **RULE-USE-22 — No reason to publish:** new usage alone does not make a run publishable. It goes along with the next publish (RULE-RUN-15).

**Token log**

- **RULE-USE-23 — Loading:** a platform admin decides, and a command does it while SIA is stopped. First it shows what would be added. With one wrong line, nothing is loaded.
- **RULE-USE-24 — Again:** only lines that are not there yet are added. A line is the same with the same session, times and model. One that is there with other content stays as it is, and is named.
- **RULE-USE-25 — Whose usage:** that of the named project and its customer, whatever the file says. The entries belong to no run and to no person.
- **RULE-USE-26 — Stage:** follows from the type of the activity. A type that is not in this table is a mistake.

| Type in the token log | Stage |
|---|---|
| Setup, Planning, Communication | 0 Initiation & Governance |
| Mockup, subtype BRD | 2 Business Requirements |
| Mockup, any other subtype | 1 Discovery & UX |
| Design | 3 Solution Design |
| Coding | 5 Build |

### Examples

Prices for a million tokens: Claude Opus 5.6 $4 input, $20 output. Claude Haiku 5.5 $0.10 and $0.50, for a prompt with more than 100,000 tokens $0.50 and $2.50. Both have 2.7 characters for one token.

**One entry**

| Situation | Tokens | Cost |
|---|---|---|
| Opus 5.6, prompt 3,424 characters, answer 2,700 | 3,424 ÷ 2.7 = 1,268.1, so 1,269. 2,700 ÷ 2.7 = 1,000. Together **2,269** | 1,269 × 4 + 1,000 × 20 = 25,076 millionths, **$0.03** |
| The same, model not stated | 3,424 ÷ 3 = 1,141.3, so 1,142. 2,700 ÷ 3 = 900. Together **2,042** | **No price** |
| Opus 5.6, prompt 4,774, answer 600 | 1,769 + 223 = **1,992** | 7,076 + 4,460 = 11,536 millionths, **$0.01** |
| Haiku 5.5, prompt of 100,000 tokens, answer of 1,000 | 101,000 | 100,000 × 0.10 + 1,000 × 0.50 = 10,500 millionths, **$0.01** |
| Haiku 5.5, prompt of 100,001 tokens, answer of 1,000 | 101,001 | 100,001 × 0.50 + 1,000 × 2.50 = 52,500.5, so 52,501 millionths, **$0.05** |
| Haiku 5.5, prompt of 4 tokens, answer of 1 | 5 | 0.4 + 0.5 = 0.9, so 1 millionth, **less than $0.01** |

**Sessions and sums:** one person, RUN-003, outcome Vision.

| Entry | From, to | Tokens | Cost in millionths | Session |
|---|---|---|---|---|
| What is missing | 09:05, 09:12 | 1,992 | 11,536 | First |
| Chunk A, model not stated | 10:10, 10:15 | 2,042 | – | First: 58 minutes after 09:12 |
| Chunk B, answer 5,400 characters | 11:20, 11:25 | 1,269 + 2,000 = 3,269 | 5,076 + 40,000 = 45,076 | Second: 65 minutes after 10:15 |
| **RUN-003** | | **7,303** | 56,612 | "7,303 tokens, $0.06, estimated. 1 entry has no price" |

- The first session goes from 09:05 to 10:15 and has 4,034 tokens.
- A prompt made at 08:00 and an answer read at 09:12 give an entry from 09:12 to 09:12.

**Publishing**

| Situation | In RAM |
|---|---|
| RUN-001 was never published, RUN-002 was published and deleted later, RUN-003 is published now | Entries of RUN-002 and RUN-003. "1 run that was not published" with one sum |
| Then the price of a model changes, and the run is published again | The same cost for the same entries |

**Token log of this project,** its first 95 lines, up to the end of `05_vision`, 639,130,367 tokens, $461.02:

| Stage | Entries | Tokens | Cost |
|---|---|---|---|
| 0 | 16 | 24,906,616 | $18.43 |
| 1 | 9 | 14,463,194 | $14.95 |
| 2 | 4 | 5,332,553 | $4.64 |
| 3 | 13 | 35,989,712 | $42.56 |
| 5 | 53 | 558,438,292 | $380.45 |

The rounded costs add up to $461.03. The page adds the exact amounts and shows $461.02.

## Decided for later

**Spending limits,** decided on 30 December 2026. They come with the first calls that SIA makes itself. Their rules are RULE-CFG-36 to 43 of the [configuration BRD](../../08_configuration/02_brd/BRD.md#business-rules).

- One monthly limit in US dollars for each project, set by a platform admin.
- A warning at 80%. At 100% SIA makes no more calls for this project until the next month or a higher limit.
- Copy and paste is never stopped.

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Activity, stage, outcome, times, session | Knowing what was done | As long as the project |
| Person | Asking somebody about an entry | As long as the project, only in SIA |
| Run, project, customer | Comparison, sums | As long as the project, also when the run is deleted |
| Tokens, characters, model, cost and its price | Sums, and calculating them again | As long as the project |
| Prices with their time | The same | Always |

**Personal data:** who caused an entry and when. It is used to ask about an entry, never to measure or compare people.

## Constraints and assumptions

- **2.7 characters for one token** was measured on 30 December 2026: 76 requests with English text to Claude Opus 5.6 while this platform was built. The middle value was 2.62, and 2.72 over all of them. Code has fewer characters for one token. The other three Claude models have the same figure until somebody measures them.
- An estimate is lower than what was really used, because the assistant also thinks, and reads earlier messages of its chat.
- SIA cannot check which model a person really used.
- The first prices are those of 25 December 2026. Nobody tells SIA when a provider changes them.
- RAM shows usage after the next publish. A run can be published once it has a saved document.

## Cost and benefit

No cost has been estimated. The expected benefit is that an attempt that is too expensive is seen while it is still running, and that nobody has to collect figures by hand.

## Traceability

The coding lane fills in the test column. Four parts were left to this capability by others:

| Left by | Part | Kept by |
|---|---|---|
| `02_run` | RULE-RUN-19: usage stays when a run is deleted | BR-USE-08, story 40 |
| `02_run` | RULE-RUN-21: tokens and cost in the comparison, only for internal roles | BR-USE-07, BR-USE-09, stories 40 and 41 |
| `04_user-access` | BR-ACC-14, RULE-ACC-11: customers never see tokens and cost | BR-USE-09, stories 40 to 43 |
| `01_project` | BR-PRJ-04: usage can be reported for the customer | BR-USE-10, stories 40 and 41 |

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-USE-01 | 01 to 07 | USE-01 | [Naming the model](../01_ux/EXPERIENCE.md#naming-the-model) | [Counting an answer](../../../02_design/06_usage/01_solution/solution.md#counting-an-answer) | [drafted](../../../03_coding/05_vision/01_tests/drafted.test.mjs), [count](../../../03_coding/06_usage/01_tests/count.test.mjs), [model-pages](../../../03_coding/06_usage/01_tests/model-pages.mjs), [pages](../../../03_coding/06_usage/01_tests/pages.mjs), [key-flow](../../../03_coding/06_usage/01_tests/key-flow.mjs) | Stories 40, 41 |
| BR-USE-02 | 08, 13, 14, 17 | USE-02 | [Usage in SIA](../01_ux/EXPERIENCE.md#usage-in-sia) | [Calculating](../../../02_design/06_usage/01_solution/solution.md#calculating) | [calculate](../../../03_coding/06_usage/01_tests/calculate.test.mjs), [count](../../../03_coding/06_usage/01_tests/count.test.mjs), [pages](../../../03_coding/06_usage/01_tests/pages.mjs), [key-flow](../../../03_coding/06_usage/01_tests/key-flow.mjs) | Stories 40, 41 |
| BR-USE-03 | 08, 09, 10 | USE-04 | [Words](../01_ux/EXPERIENCE.md#words) | [Calculating](../../../02_design/06_usage/01_solution/solution.md#calculating) | [calculate](../../../03_coding/06_usage/01_tests/calculate.test.mjs), [model-pages](../../../03_coding/06_usage/01_tests/model-pages.mjs), [pages](../../../03_coding/06_usage/01_tests/pages.mjs), [ram-read](../../../03_coding/06_usage/01_tests/ram-read.test.mjs), [ram-pages](../../../03_coding/06_usage/01_tests/ram-pages.mjs) | Stories 40 to 43 |
| BR-USE-04 | 11, 12 | USE-03 | [Model prices](../01_ux/EXPERIENCE.md#model-prices) | [Models and prices](../../../02_design/06_usage/01_solution/solution.md#models-and-prices) | [calculate](../../../03_coding/06_usage/01_tests/calculate.test.mjs), [count](../../../03_coding/06_usage/01_tests/count.test.mjs), [models](../../../03_coding/06_usage/01_tests/models.test.mjs), [price-pages](../../../03_coding/06_usage/01_tests/price-pages.mjs), [start-of-sia](../../../03_coding/06_usage/01_tests/start-of-sia.test.mjs), [update](../../../03_coding/06_usage/01_tests/update.test.mjs), [words](../../../03_coding/06_usage/01_tests/words.test.mjs) | Stories 40, 41 |
| BR-USE-05 | 15 | USE-03 | [Model prices](../01_ux/EXPERIENCE.md#model-prices) | [Models and prices](../../../02_design/06_usage/01_solution/solution.md#models-and-prices) | [models](../../../03_coding/06_usage/01_tests/models.test.mjs), [price-pages](../../../03_coding/06_usage/01_tests/price-pages.mjs) | Stories 40, 41 |
| BR-USE-06 | 10, 16, 17, 20 | USE-01, USE-02 | [Usage in SIA](../01_ux/EXPERIENCE.md#usage-in-sia) | [Reading](../../../02_design/06_usage/01_solution/solution.md#reading) | [pages](../../../03_coding/06_usage/01_tests/pages.mjs), [read](../../../03_coding/06_usage/01_tests/read.test.mjs), [token-log](../../../03_coding/06_usage/01_tests/token-log.test.mjs), [words](../../../03_coding/06_usage/01_tests/words.test.mjs) | Stories 40, 41 |
| BR-USE-07 | 16, 19 | RUN-07 | [Words](../01_ux/EXPERIENCE.md#words) | [Usage of a run](../../../02_design/06_usage/01_solution/solution.md#usage-of-a-run) | [read](../../../03_coding/06_usage/01_tests/read.test.mjs), [reader-pages](../../../03_coding/06_usage/01_tests/reader-pages.mjs), [key-flow](../../../03_coding/06_usage/01_tests/key-flow.mjs) | Stories 40, 41 |
| BR-USE-08 | 05, 07 | RUN-10 | [Usage in SIA](../01_ux/EXPERIENCE.md#usage-in-sia) | [Data](../../../02_design/06_usage/01_solution/solution.md#data) | [pages](../../../03_coding/06_usage/01_tests/pages.mjs), [read](../../../03_coding/06_usage/01_tests/read.test.mjs) | Stories 40, 41 |
| BR-USE-09 | 19, 20 | USE-07 | [Who sees what](../01_ux/EXPERIENCE.md#who-sees-what) | [Who may see it](../../../02_design/06_usage/01_solution/solution.md#who-may-see-it) | [reader-pages](../../../03_coding/06_usage/01_tests/reader-pages.mjs), [rights](../../../03_coding/06_usage/01_tests/rights.test.mjs), [rights](../../../03_coding/07_dashboard/01_tests/rights.test.mjs), [ram-pages](../../../03_coding/06_usage/01_tests/ram-pages.mjs), [key-flow](../../../03_coding/06_usage/01_tests/key-flow.mjs) | Stories 40 to 43 |
| BR-USE-10 | 07, 19 | PRJ-11 | [Screens](../01_ux/EXPERIENCE.md#screens) | [Reading](../../../02_design/06_usage/01_solution/solution.md#reading) | [pages](../../../03_coding/06_usage/01_tests/pages.mjs), [read](../../../03_coding/06_usage/01_tests/read.test.mjs) | Stories 40, 41 |
| BR-USE-11 | 21 | USE-05 | [Usage in RAM](../01_ux/EXPERIENCE.md#usage-in-ram) | [In RAM](../../../02_design/06_usage/01_solution/solution.md#in-ram) | The published part: [publish](../../../03_coding/06_usage/01_tests/publish.test.mjs), [ram-read](../../../03_coding/06_usage/01_tests/ram-read.test.mjs), [ram-pages](../../../03_coding/06_usage/01_tests/ram-pages.mjs), [key-flow](../../../03_coding/06_usage/01_tests/key-flow.mjs) | Stories 42, 43 |
| BR-USE-12 | 18 | USE-06 | [Usage in RAM](../01_ux/EXPERIENCE.md#usage-in-ram) | [In RAM](../../../02_design/06_usage/01_solution/solution.md#in-ram) | [publish](../../../03_coding/06_usage/01_tests/publish.test.mjs), [read](../../../03_coding/06_usage/01_tests/read.test.mjs), [ram-read](../../../03_coding/06_usage/01_tests/ram-read.test.mjs), [ram-pages](../../../03_coding/06_usage/01_tests/ram-pages.mjs) | Stories 40, 42, 43 |
| BR-USE-13 | 23 to 26 | USE-08 | [Screens](../01_ux/EXPERIENCE.md#screens) | [Loading the token log](../../../02_design/06_usage/01_solution/solution.md#loading-the-token-log) | [token-log](../../../03_coding/06_usage/01_tests/token-log.test.mjs) | Story 40 |
| BR-USE-14 | 21, 22 | RUN-11 | [Usage in RAM](../01_ux/EXPERIENCE.md#usage-in-ram) | [Publishing](../../../02_design/06_usage/01_solution/solution.md#publishing) | [publish](../../../03_coding/06_usage/01_tests/publish.test.mjs), [ram-read](../../../03_coding/06_usage/01_tests/ram-read.test.mjs) | Stories 40, 42 |

## Open questions

| No. | Question | Used for now | Owner | Blocks |
|---|---|---|---|---|
| 1 | Who looks regularly whether the providers changed their prices? | Rajesh Verma, before each quarter | Rajesh Verma | Nothing. The page says since when each price counts |
| 2 | How many characters has one token of other models? | 2.7 for all Claude models | Rajesh Verma | Nothing. The figure can be changed for each model |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | The 15 decisions behind it approved. The document itself is approved with its pull request | 30 Dec 2026 |
