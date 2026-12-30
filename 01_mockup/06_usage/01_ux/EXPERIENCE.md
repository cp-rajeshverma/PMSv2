---
title: "Usage UX"
capability: 06_usage
status: final
created: 2026-12-30
updated: 2026-12-30
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../02_run/01_ux/EXPERIENCE.md
  - ../../05_vision/01_ux/EXPERIENCE.md
  - ../../../docs/feature-list.md
---

# Usage UX

How people see what the work with AI models used, and what it would cost. It covers USE-01 to USE-08.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/usage) and the [RAM mockup](../../00_foundation/mockups/ram/index.html#/usage). The screens are in [mockups/usage.js](mockups/usage.js).

## Screens

| Screen | In | Address | Purpose | Covers |
|---|---|---|---|---|
| Usage | SIA | `#/projects/<code>/usage` | Sums, runs, and every entry | USE-01, USE-02, USE-04 |
| All projects | SIA | `#/usage` | One line for each project, for platform admins | USE-02 |
| Model prices | SIA | `#/prices` | What each model costs | USE-03 |
| Which model gave the answer? | SIA | On the pages of the [vision](../../05_vision/01_ux/EXPERIENCE.md#the-draft), beside the pasted answer | Makes an estimate with a cost possible | USE-04 |
| "Usage" on the page of a run and in the comparison | SIA | As in [runs](../../02_run/01_ux/EXPERIENCE.md) | The sum of one run | USE-02 |
| Usage | RAM | `#/projects/<code>/usage` | By stage and outcome, and by session | USE-05, USE-06 |

The mockup has shorter addresses. The token log of this project (USE-08) is loaded with a command, so it has no page.

## Who sees what

| | People of the own company with a role in the project | Platform admin | People of a customer |
|---|---|---|---|
| Usage of the project, usage of a run | Yes | Yes | No |
| Model prices | Yes, to read | Yes, and changes them | No |
| All projects | No | Yes | No |
| Name the model beside an answer | Yes | Yes | Yes |

- For people of a customer the menu has no "Usage" and no "Model prices", and the page of a run and the comparison have no line about it. With the address, the page says that tokens and cost are shown only to people of the company that runs this platform.
- The page of a prompt shows its size in characters, not in tokens, because everybody who writes sees it.

## Words

| Word | Means |
|---|---|
| Measured | The provider reported the tokens |
| Estimated | SIA calculated them from the length of prompt and answer |
| Cost at list price | What the tokens cost with the price list of the provider, in US dollars. It is not a bill, also when somebody has a subscription |
| No price | SIA does not know what the model costs, or which one it was. Never shown as $0.00 |
| Not measured yet | A run without any entry |
| Session | Work of one person on one outcome, without a break of more than 60 minutes. One from the token log is as it was logged |

- Dollars have two decimal places. An amount below one cent is "less than $0.01".
- One sentence says all of a run: "66,262 tokens, $0.58, estimated. 2 entries have no price".
- A sum says how much of it is estimated, and how many entries are missing in its cost.

## Usage in SIA

From top to bottom:

1. **Three tiles:** tokens, cost at list price, entries. They follow the filters.
2. **By run:** the newest run first, then what is not from a run. A deleted run has the tag "Deleted" and is no link. This table does not follow the filters.
3. **Filters:** run, stage, and measured or estimated. They work at once and are in the address.
4. **Entries:** the newest first, 50 on a page, with page buttons above and below. Each says when, what, in which stage and for which outcome, by whom, the run, the model, tokens and cost.

**How it was counted** opens under an entry. For an estimate it shows characters, the divisor and the price that counted then, so that everybody can calculate it again. For a measured one it shows the four kinds of tokens.

There are no sums for a person, on no page.

## Naming the model

- "Which model gave the answer? (optional)" is a list between the pasted answer and "Read the answer". It begins with "Not stated", and then has the models that are offered.
- The last choice is remembered in the browser, for all pages with a pasted answer.
- Nothing is asked again and nothing stops when it is "Not stated". The tokens are then estimated, without a cost.
- An answer counts when "Read the answer" could read it, also when its text is never saved. The same answer counts once. The page does not say that it was counted: this is not something the person has to decide.

## Model prices

- One line for each model: five prices for a million tokens, the characters for one token, and since when. A second line has the prices for long prompts, if there are any. Earlier prices stay below.
- "Change" and "Add a model" open one dialog. The two prices for input and output are needed, those for the cache are optional.
- A new price counts from the moment it is saved. The page says so above the table and in the dialog.
- A model that is not used any more is switched off with "Offered when an answer is pasted". Nothing is deleted.

## Usage in RAM

- The line under the title says which run was published last, and when.
- **Three tiles:** tokens, cost at list price, sessions.
- **By stage and outcome:** each stage in bold with its sum, and below it its outcomes, the largest first. "Outcome not stated" stands where the log has none. The last line is the sum of runs that were never published, without anything about them.
- **Sessions:** the newest first, 20 on a page, with what was done in them.
- No page names a person. Names of models are shown, because only people of the own company see this page.

## States

The bar at the bottom of the mockup switches between them.

| State | SIA | RAM |
|---|---|---|
| Empty | "No usage yet", with a link to the vision canvas | "No usage published yet", also when the last publish has no usage in it |
| No match | "No entry matches these filters", with the number that is hidden and "Show all entries" | – |
| Nothing published, records that cannot be read | – | As in the foundation |
| Loading, load error, no approved project | As in the foundation | Same |
| A person of a customer | "Usage is not shown to you", with the reason | Same |
| Archived project | Everything can be read. Not drawn in the mockup | The project is not in RAM |
| Wrong price | The mistake stands at its field, and nothing is saved | – |
| Somebody else changed the model | Nothing is saved. The dialog says who, and shows the values of now beside what was typed. Not drawn in the mockup | – |
| The chosen model is not offered any more | The mistake stands at the list. The pasted answer stays. Not drawn in the mockup | – |

## Phone and keyboard

- Tables scroll sideways inside their card. Dates, run numbers and amounts are never broken over two lines.
- After a page button the focus is on the line that counts the entries. After a filter it stays in the filter.
- SIA is mainly used on a desktop computer. RAM is read on a phone too.

## Key flow: Rajesh finds out what an attempt cost

1. Rajesh copies the prompt of vision chunk B, runs it, pastes the answer, and chooses "Claude Opus 5.6".
2. "Read the answer" checks it as always. Rajesh saves the chunk.
3. The page of RUN-003 has a new line: "66,262 tokens, $0.58, estimated. 2 entries have no price".
4. Rajesh opens Usage, chooses RUN-003, and opens "How it was counted" at vision chunk B.
5. **Key moment:** the page shows 3,424 characters ÷ 2.7 = 1,269 tokens, and the price. Rajesh can check it with a calculator.
6. Rajesh publishes the run. In RAM the usage page has the same sums, by stage and outcome.
7. Elena, of the customer, opens the same project in RAM and finds nothing about tokens or cost.

If it fails: nobody chose a model. The entry says "No price", the sum says how many entries are missing in it, and nothing looks cheaper than it was.

## Decisions

Made by Rajesh Verma on 30 December 2026.

| Decision | Described in |
|---|---|
| An answer counts when it is read, once, also when it is not saved | [Naming the model](#naming-the-model) |
| Tokens are estimated from the length, with 2.7 characters for a Claude model and 3 when the model is not known | [Usage in SIA](#usage-in-sia) |
| The model is an optional choice | [Naming the model](#naming-the-model) |
| Cost is always the list price in US dollars | [Words](#words) |
| Only platform admins change prices. A new price counts from now on | [Model prices](#model-prices) |
| SIA shows entries, RAM shows stages, outcomes and sessions | [Screens](#screens) |
| No sums for people, and no names in RAM | [Usage in RAM](#usage-in-ram) |

## Open questions

They are kept in the [BRD](../02_brd/BRD.md#open-questions).
