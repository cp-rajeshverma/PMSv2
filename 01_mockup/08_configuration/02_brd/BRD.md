---
title: "Configuration BRD"
template: brd
capability: 08_configuration
status: final
created: 2026-12-29
updated: 2027-01-01
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../05_vision/02_brd/BRD.md
  - ../../06_usage/02_brd/BRD.md
  - ../../01_project/02_brd/BRD.md
  - ../../02_run/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Configuration BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-CFG-01 to BR-CFG-23
- [Business rules](#business-rules): RULE-CFG-01 to RULE-CFG-54, and examples calculated by hand
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

This capability holds what all projects build on, in three parts:

| Part | What it is for | State |
|---|---|---|
| **Library** | Domains, regions, kinds of sensitive data and compliance packs, how they get into SIA, and what a new version means for projects | Built, stories 20 and 21 |
| **Models** | Which model is used for what, so that SIA can send a prompt itself. Keys stay secret, every call is measured, and no project spends more than its limit | Built, stories 45 and 46 |
| **Packs and templates** | Reading and changing them on pages, for the platform and for one project | Built, stories 47 to 49 |

What people see is in the [configuration UX](../01_ux/EXPERIENCE.md). How it is built is in the designs of the [library](../../../02_design/08_configuration/01_solution/solution.md), the [models](../../../02_design/08_configuration/01_solution/models.md), and the [packs and templates](../../../02_design/08_configuration/01_solution/packs-and-templates.md).

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | Every project chooses from the same checked lists | A new installation offers all lists without anybody entering them |
| 2 | A change of a pack or a template is deliberate and can be explained | For every revision it is known when it came and why |
| 3 | No project loses what it chose | After an import, every domain and pack of every project still has its name and its rules |
| 4 | Nobody relies on a pack more than it deserves | It is visible which packs an expert has confirmed |
| 5 | A draft needs no copying | A person gets the checked answer of a model without leaving SIA |
| 6 | Calls never cost more than somebody decided | In no month does a project spend more than its limit |
| 7 | A key is known only to the server | It is in no page, answer, log, entry, database or backup |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Platform admin | The lists are right for all customers. Calls cost what was decided | Decides when a new version is imported. Keeps models, rules, limits, packs and templates |
| Whoever runs the server | Clear steps | Runs the import. Enters and replaces the keys |
| [Compliance owner](../../01_project/02_brd/BRD.md#the-compliance-owner) | The right rules are applied | Confirms packs, says when one is out of date |
| Project admin | Suggestions that fit. Knows who receives the prompts of the project | Chooses packs, excludes models, keeps packs and templates of the project |
| Everybody who drafts | A draft with little work | Lets SIA send a prompt, or copies and pastes |
| Customer | Changes for others do not surprise them | Affected: all customers of an installation share one library |

## Scope

| In | Out, and where it belongs |
|---|---|
| Domains, sub-domains, regions, kinds of sensitive data, compliance packs, and what no pack covers yet | Rubrics and metrics as items of the library (CFG-11): `15_quality` and `16_metrics`, where their content is made |
| Loading at installation, and importing a new version | Suggesting and choosing in a project: `01_project` |
| Revisions, and what a change means for projects | Adding the rules of a pack to prompts (GEN-09): the stages |
| Models with their use, rules for choosing one, and trying a prompt against them | Prices of the models: `06_usage` |
| Calls by SIA, with limits and measured usage | Other providers than Anthropic: when a project needs one |
| Pages for packs with their certified PDF, and for templates | New templates for a stage that is not built: they come with that stage |
| Packs and templates of one project, and which models it allows | Keys of a customer's own account: see [open questions](#open-questions) |

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| Everybody starts with an empty list of laws and standards | A new installation has 12 domains and 12 starter packs |
| A checklist is changed, and nobody knows which text an earlier result was based on | Every change is a new revision, and a run records which one it used |
| A mistake in a file breaks the choice for everybody | The whole version is checked first. With one mistake nothing is loaded |
| Something is removed by accident while projects still use it | Nothing can go missing. An item is marked as no longer offered, and projects that have it keep it |
| A checklist looks like legal advice | A pack is a starter until an expert has confirmed it, and what no pack covers is said openly |
| Copying a prompt and pasting the answer costs time, and something gets lost on the way | SIA sends the prompt itself and reads the answer with the same checks |
| Nobody knows which model is right for which prompt | Rules decide it, everybody sees which one, and a prompt can be tried against them |
| A key in the wrong place costs money and trust | Only the server knows it. People see whether it is set |
| The bill comes at the end of the month | Each project has a limit. SIA sets the highest possible cost of a call aside before it starts |
| A provider does not answer | Another model, and then copy and paste. Work goes on |
| A changed prompt gives worse drafts, and nobody noticed when it changed | A change is tried as a draft first, needs a reason, and starts a new revision |

```mermaid
flowchart LR
  A[Expert or platform admin asks for a change] --> B[Change in the files, reviewed, version raised]
  B --> C[Delivered with the next build of SIA]
  C --> D[Preview: what would change]
  D --> E{Platform admin agrees}
  E -- yes --> F[Import with a reason] --> G[Projects use the new revisions at once]
  E -- no --> H[SIA goes on with the version it has]
```

A prompt that SIA sends itself:

```mermaid
flowchart LR
  P[Prompt of a chunk] --> R{A rule names a model that can be called}
  R -- no --> C[Copy and paste]
  R -- yes --> L{Fits into the limit of the month}
  L -- no --> C
  L -- yes --> S[Set the highest cost aside, call]
  S -- answer --> U[Measured entry] --> K[The same checks as for a pasted answer] --> V[A person reads and saves]
  S -- no answer --> N{Another model in the rule}
  N -- yes --> L
  N -- no --> C
```

## Business requirements

Priority: **Must** means the capability is wrong or unsafe without it. **Should** means the MVP includes it, but it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-CFG-01 | **Ready at once:** a new installation offers all lists and starter packs | Platform admin | CFG-03, PRJ-03 to PRJ-05 | Must | After the first person signs in, all domains, regions, kinds of data and packs of the library are there |
| BR-CFG-02 | **Only complete and correct content:** a version with a mistake changes nothing | Platform admin | CFG-03 | Must | For each kind of mistake, the import is refused, every mistake is named with its place, and nothing has changed |
| BR-CFG-03 | **Deliberate change:** a new version counts only after somebody decided it, knowing what changes | Platform admin | CFG-03 | Must | After an update of SIA nothing in the lists has changed. The preview names every new, changed and no longer offered item |
| BR-CFG-04 | **History:** every earlier wording stays | Compliance owner | CFG-03, RUN-05 | Must | After an import, the earlier revision of a changed pack can still be found |
| BR-CFG-05 | **Projects keep their choice:** no import takes anything away from a project | Project admin | PRJ-05 | Must | A project with an item that is no longer offered shows it with its name and can be saved |
| BR-CFG-06 | **Honest packs:** it is known which packs an expert confirmed, and what no pack covers | Compliance owner | CFG-03 | Must | Each pack is either a starter or names the position and the date. For each domain without a law pack there is a notice |
| BR-CFG-07 | **Accountability:** it is known when and why the library changed | Platform admin | ACT-01 | Must | Each import has one entry with its reason and every changed item with both revisions |
| BR-CFG-08 | **Room for more:** templates, models, rubrics and metrics can join later without starting again | Platform admin | CFG-01, CFG-07, CFG-11 | Should | The design shows where each of them fits |
| BR-CFG-09 | **Models with a use:** it is defined which model is used for what, how large a prompt may be and how long an answer | Platform admin | CFG-07 | Must | A model with a use can be added, changed and switched off, and calls follow it from then on |
| BR-CFG-10 | **Chosen by rules:** for every prompt it is clear which model is used, which comes next, and why another one is not | Platform admin | CFG-08, GEN-08 | Must | For the examples below the order is the one worked out by hand |
| BR-CFG-11 | **Try before saving:** a prompt can be tried against rules that are not saved yet | Platform admin | CFG-09 | Should | The answer names the rule, the order and what was skipped, and changes nothing |
| BR-CFG-12 | **SIA calls the model:** a person gets an answer without copying, with the same prompt and the same checks | Everybody who drafts | GEN-03 | Must | The same answer gives the same result, pasted or from a call |
| BR-CFG-13 | **Keys are secret:** nobody can read a key through SIA | Platform admin | CFG-07 | Must | A test key is looked for in every answer, the log, the entries, the database, a backup and the pages, and is found nowhere |
| BR-CFG-14 | **Every call is counted:** what it used is recorded as the provider reports it | Project admin | USE-01, USE-02 | Must | Tokens and cost of the entry equal the report of the provider |
| BR-CFG-15 | **A limit that holds:** no project spends more in a month than a platform admin decided | Platform admin | USE-02 | Must | No order of calls, also of several at once, leads above the limit |
| BR-CFG-16 | **Work goes on:** no failure of a provider stops the work | Everybody who drafts | CFG-08, GEN-02 | Must | For each kind of failure the page says what happened, and copy and paste works |
| BR-CFG-17 | **Known receiver:** before a call it is visible who receives the prompt, and a project can exclude a model | Project admin | CFG-10 | Must | The page names model and provider before the call. An excluded model is never called for this project |
| BR-CFG-18 | **Packs on a page:** packs can be read, added, changed and confirmed | Platform admin | CFG-03, CFG-06 | Must | Every part of a pack can be read, and a change starts a new revision |
| BR-CFG-19 | **Certified PDF:** the text that an expert certified is kept with the pack | Compliance owner | CFG-04 | Should | The file that comes back is the same as the one that was added |
| BR-CFG-20 | **Templates on a page:** questions, instructions, chunk texts and prompts can be read and changed | Platform admin | CFG-01 | Must | A changed instruction is in the next prompt |
| BR-CFG-21 | **Nothing unchecked counts:** a change is a draft until it was checked and somebody puts it into use with a reason | Platform admin | CFG-01, CFG-03 | Must | A draft with a mistake cannot be put into use, and no prompt contains it |
| BR-CFG-22 | **Page and files do not fight:** an import never overwrites what was changed on a page without a decision | Platform admin | CFG-01, CFG-03 | Must | When both changed, the import stops and names the item |
| BR-CFG-23 | **Own packs and templates:** a project can have its own, without changing those of others | Project admin | CFG-02, CFG-05 | Should | Another project sees and uses nothing of it |

If something has to wait, BR-CFG-23 goes first, then BR-CFG-19.

## Business rules

Owner: the compliance owner for rules 03 to 07, 46 and 48, the project admin for 51 to 54, the platform admin for the others. Source: the feature list, AD-14, the BRD of `01_project`, and the decisions of 30 and 31 December 2026.

**Content**

- **RULE-CFG-01 — Identity:** every item has a fixed id. An id is never changed and never used again for something else. The same holds for the ids of the rules in a pack.
- **RULE-CFG-02 — For all customers:** the library names no customer and no person.
- **RULE-CFG-03 — What points to a pack:** domains, kinds of data and regions, used as in [RULE-PRJ-06](../../01_project/02_brd/BRD.md#business-rules). A pack that is offered to any project names none of them and is never suggested.
- **RULE-CFG-04 — Always offered:** the domain "Other" and the answer "None of these" for sensitive data.
- **RULE-CFG-05 — Starter:** a pack is a starter until an expert confirms it. The confirmation names the position of the expert and the date. When the text changes, it ends and has to be given again.
- **RULE-CFG-06 — Own words:** a pack is a short checklist in our own words. It does not copy the text of a standard.
- **RULE-CFG-07 — Not covered:** what no pack covers is named for a domain or a kind of data, and where needed for a region. A notice for a region appears once that region is chosen.

**Loading**

- **RULE-CFG-08 — First loading:** a new installation loads the library by itself. After that, only an import changes it.
- **RULE-CFG-09 — All or nothing:** one mistake stops the whole import. All mistakes are named.
- **RULE-CFG-10 — Version:** the library has one version number. Only a higher one can be imported.
- **RULE-CFG-11 — Nothing goes missing:** an item that was loaded once stays in the library, and a sub-domain stays in its domain. What is not wanted any more is marked as no longer offered.
- **RULE-CFG-12 — Revisions:** a changed item gets its next revision. What did not change keeps its own.
- **RULE-CFG-13 — Preview:** what an import would change can be seen before, without changing anything, for a pack down to each rule.
- **RULE-CFG-14 — Decision and reason:** a platform admin decides about an import. The reason is recorded.

**Effect on projects**

- **RULE-CFG-15 — Current at once:** a project always uses the current revision of its items, also after its approval, and needs no new approval. This follows [RULE-RUN-12](../../02_run/02_brd/BRD.md#business-rules). A run shows when the text of a pack has changed since its start.
- **RULE-CFG-16 — No longer offered:** a project that has the item keeps it, and the last revision goes on counting there. No other project can choose it.
- **RULE-CFG-17 — A decision is kept:** a pack that a project removed stays removed, also after a new revision (RULE-PRJ-07).

**Models and rules**

- **RULE-CFG-18 — Model with a use:** it has a name, a model of the price list, what it is for, how thorough it works, the largest prompt in characters, the longest answer in tokens, the name of its key, and what the provider does with the data. The same model can be there several times, for different uses.
- **RULE-CFG-19 — Can be called:** only when it is offered here and in the price list, has a price, and its key is set. Without a price nobody could keep a limit.
- **RULE-CFG-20 — First match:** the rules are read from top to bottom. The first one that fits kind of prompt, stage, chunk and size counts. A size that is exactly the limit still fits.
- **RULE-CFG-21 — Order:** a rule names one to five models. The first one that can be called, takes a prompt of this size and is allowed in the project is used. The others are named with the reason.
- **RULE-CFG-22 — Copy and paste is always there:** also when no rule fits or no model is left. The page then says why SIA cannot send the prompt.
- **RULE-CFG-23 — Suggested model:** for copy and paste SIA suggests the first model of the rule that takes a prompt of this size and is allowed in the project, also without a key. It is only a suggestion.
- **RULE-CFG-24 — Revisions:** models and rules are saved together and have one revision. "Save" changes the current one, "Save as revision" starts the next. A revision that was used for a call never changes: the next save starts a new one.

**Keys**

- **RULE-CFG-25 — Where a key is:** only in the environment of the SIA server, in a variable whose name begins with `SIA_KEY_`. SIA has no field for a key.
- **RULE-CFG-26 — Never visible:** a key, also a part of it, is in no page, answer, message, log, activity entry, prompt, database or backup. People see "Set" or "Not set", and whether the provider accepts it. A text that looks like a key is refused in every field of the configuration.
- **RULE-CFG-27 — Who changes it:** whoever runs the server, with a restart. A platform admin only names the variable. No other variable can be named, so nobody can send another secret to a provider.
- **RULE-CFG-28 — Where it goes:** only to the address of the provider, which is fixed in SIA and can be changed by no setting.

**Calls**

- **RULE-CFG-29 — Who may call:** a person who may write at this place, in the active run of an approved project that is not archived and has a limit.
- **RULE-CFG-30 — One path:** SIA makes the prompt itself from what is saved. It is the one that could be copied. The answer goes through the same reading and the same checks. A model never saves anything: a person does.
- **RULE-CFG-31 — One at a time:** a person has one call at a time. SIA makes at most five at once, the others wait for their turn. A person can stop waiting at any time. What the model has done until then can cost something.
- **RULE-CFG-32 — When it fails:** as in the [table](#when-a-call-fails). At most two more attempts with the same model, then the next one of the rule. The page names the model that answered.
- **RULE-CFG-33 — Time limit:** 10 minutes for each model. A call that ran while the server was stopped has failed and is not repeated, because it can have cost something.
- **RULE-CFG-34 — How long an answer is kept:** until it is saved or discarded, at most 7 days. Only the person who asked can read it. A nightly backup can hold it for up to 30 days more. The copy of the prompt is deleted when the call ends.

**Counting and limit**

- **RULE-CFG-35 — Measured:** each model that reported tokens gives one entry in the usage, with the figures of the provider. When the connection broke in the middle of an answer, the entry has the tokens of the prompt and an estimate of what arrived, and is marked as estimated.
- **RULE-CFG-36 — Limit:** a platform admin sets a monthly limit for each project, in whole US dollars at list price, from 1 to 100,000. Without a limit SIA makes no calls for the project.
- **RULE-CFG-37 — What counts:** calls of SIA that ended in this month, on the clock of the server, and what is set aside. Pasted answers and the token log do not count.
- **RULE-CFG-38 — Highest cost:** before a model is called, SIA sets aside what it can cost at most: the prompt with one token for each byte and 1,000 more, and the longest answer. A price for long prompts counts when this number of tokens is above its limit.
- **RULE-CFG-39 — Never above:** a model is called only when used, set aside and its highest cost together are not more than the limit. This is checked again for each model of a call.
- **RULE-CFG-40 — Released:** when the provider has reported the tokens, the real cost replaces what was set aside. After a broken connection the rest stays set aside until the end of the month, because nobody knows what the provider charges.
- **RULE-CFG-41 — Warning:** from 80% of the limit on, everybody who may see cost sees it. The others only read when no more calls are possible.
- **RULE-CFG-42 — Changed limit:** counts at once. When it is below what was used, no further call starts. A running one ends normally.
- **RULE-CFG-43 — Who sees it:** limit and cost only people who may see cost (RULE-USE-19). Model and provider everybody who may call.

**Packs and templates on a page**

- **RULE-CFG-44 — Draft:** a change on a page is a draft. Each item has at most one, and everybody who may change the item works on the same. Nothing uses it.
- **RULE-CFG-45 — Put into use:** needs a draft without a mistake and a reason. It starts the next revision, which counts at once as in rule 15.
- **RULE-CFG-46 — Confirming:** names the position of the expert and the date. A changed text ends it, and the pack is a starter again.
- **RULE-CFG-47 — What stays fixed:** the id of an item, ids of rules as in rule 01, and in a template its chunks, sections, tables and which question belongs to which chunk. The code of the stage depends on them.
- **RULE-CFG-48 — Certified PDF:** one file of at most 10 MB for each revision of a pack. It stays with that revision. When the pack has a later one, the page says to which revision the file belongs.
- **RULE-CFG-49 — Import after a change on a page:** an import compares with the last content that came from a file. When only the page changed an item, it stays. When only the file changed it, it is imported. When both did, the import stops until somebody decides for each such item. The same counts for "no longer offered". Rule 11 holds only for items that came from a file.
- **RULE-CFG-50 — Trying a template:** the prompt of a draft can be made with the saved answers of a run of the own company, sent or copied, and its answer checked. Nothing is saved in the run, but a call counts for its project. Who puts a template into use without a trial is told so before.

**Of one project**

- **RULE-CFG-51 — Own pack:** its id is not one of the platform. Only this project sees it and can choose it. SIA never suggests it. It is a starter until somebody confirms it.
- **RULE-CFG-52 — Own template:** a project can change the texts of a template for itself, with the limits of rule 47. It begins as a draft with the text of the platform. Once it is in use, it counts instead of that of the platform until the project ends it. Its revisions stay, and a later own one goes on counting them.
- **RULE-CFG-53 — Newer platform template:** the page says when the platform has a later revision than the one that the own template began with. Nothing is mixed by itself.
- **RULE-CFG-54 — Belongs to the project:** own packs and templates, limit and excluded models stay with the project, also when it gets another customer. No other project is changed by them.

### When a call fails

| What happened | SIA does | Counts as cost |
|---|---|---|
| No connection, too many requests, provider overloaded or with an error, before the answer began | At most two more attempts, then the next model | No |
| The monthly amount at the provider is used up, or the bill there is not paid | The next model | No |
| The key is not accepted, the model does not exist or is not allowed for this account | The next model, and a line in the log for whoever runs the server | No |
| The provider refuses the request as wrong | The same | No |
| The connection breaks in the middle of the answer, or 10 minutes are over | The next model. When a person stopped it: ends | The estimate, and the rest stays set aside |
| The model declines to answer | The next model | As reported |
| The answer reached its longest length | Ends. The page says that the answer is not complete, and offers copy and paste | As reported |
| The answer came, but a check finds a blocking problem | Nothing. The person decides, as with a pasted answer | As reported |

### Examples

List prices for a million tokens: Claude Opus 5.6 $4 input and $20 output, Claude Sonnet 5.6 $2 and $10, Claude Haiku 5.5 $0.10 and $0.50, for a prompt with more than 100,000 tokens $0.50 and $2.50.

**Which model.** Models: *Drafting* (Opus 5.6), *Drafting, second choice* (Sonnet 5.6), *Questions* (Sonnet 5.6), each for prompts up to 400,000 characters. Rules: 1. Questions, any stage: *Questions*, then *Drafting*. 2. Draft, any stage, up to 400,000 characters: *Drafting*, then *Drafting, second choice*.

| Prompt | Project | Result |
|---|---|---|
| Questions, 6,900 characters | Allows all | Rule 1: *Questions*, then *Drafting* |
| Draft, chunk B, 9,400 characters | Allows all | Rule 2: *Drafting*, then *Drafting, second choice* |
| The same | Excludes Opus 5.6 | Rule 2: *Drafting, second choice*. Skipped: *Drafting*, not allowed in this project |
| Draft, 400,000 characters | Allows all | Rule 2, exactly the limit still fits |
| Draft, 400,001 characters | Allows all | No rule fits: copy and paste |
| Draft, chunk B, 9,400 characters, no key is set | Allows all | Copy and paste. Suggested model: Claude Opus 5.6 |

**Highest cost,** in millionths of a dollar:

| Model, prompt, longest answer | Calculation | Set aside |
|---|---|---|
| Opus 5.6, 9,400 bytes, 32,000 tokens | 10,400 × 4 + 32,000 × 20 | 681,600, **$0.68** |
| The same with 100 letters that need two bytes | 10,500 × 4 + 32,000 × 20 | 682,000, **$0.68** |
| Sonnet 5.6, 9,400 bytes, 32,000 tokens | 10,400 × 2 + 32,000 × 10 | 340,800, **$0.34** |
| Sonnet 5.6, 6,900 bytes, 16,000 tokens | 7,900 × 2 + 16,000 × 10 | 175,800, **$0.18** |
| Haiku 5.5, 99,000 bytes, 16,000 tokens | 100,000 × 0.10 + 16,000 × 0.50 | 18,000, **$0.02** |
| Haiku 5.5, 99,001 bytes, 16,000 tokens | 100,001 × 0.50 + 16,000 × 2.50 | 90,000.5, so 90,001, **$0.09** |

**What a call costs.** Opus 5.6 reports 3,480 tokens for the prompt and 6,250 for the answer: 3,480 × 4 + 6,250 × 20 = 138,920, **$0.14**. The 681,600 that were set aside are free again.

**A limit of $20 a month:**

| Used | Set aside | Next call | Result |
|---|---|---|---|
| $15.99 | – | – | No warning |
| $16.00 | – | – | Warning, 80% |
| $19.20 | – | Opus 5.6, $0.6816 | $19.8816: is called |
| $19.20 | $0.6816 for the call of a colleague | Opus 5.6, $0.6816 | $20.5632: Opus 5.6 is not called |
| The same | The same | Then Sonnet 5.6, $0.3408 | $20.2224: is not called either. "No more calls fit into the limit of this month" |
| $19.3184 | – | Opus 5.6, $0.6816 | Exactly $20: is called |

**A broken connection.** Opus 5.6 had reported 3,480 tokens for the prompt, and 2,700 characters had arrived: 2,700 ÷ 2.7 = 1,000 tokens. The entry has 3,480 × 4 + 1,000 × 20 = 33,920, **$0.03**, estimated. 681,600 − 33,920 = 647,680 stay set aside until the end of the month.

**The same, and then the next model.** With a limit of $20 and $19.30 used: Opus 5.6 needs $0.6816, together $19.9816, so it is called. Its connection breaks as above. Used is now $19.33392, and $0.64768 stay set aside. Sonnet 5.6 would need $0.3408, together $20.3224: it is not called. The page offers copy and paste.

**The month.** A call that begins on 31 January at 23:58 and ends on 1 February at 00:03, on the clock of the server, counts for February.

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Items with all revisions | Choosing, suggesting, prompts, knowing the basis of a run | As long as the platform exists |
| Versions that were imported, with date and reason | Explaining a change | As long as the platform exists |
| Models with their use, and rules, with all revisions | Knowing how a model was chosen | As long as the platform exists |
| Limits, and which models a project excludes | Keeping them | As long as the project |
| A call: who, for which prompt, its state, its answer | Showing the answer to the person who asked | Until it is saved or discarded, at most 7 days. After a broken connection without its text until the end of the month |
| What a call used | Sums and limits | In `06_usage`, as long as the project |
| Drafts of packs and templates | Working on a change | Until put into use or discarded |
| Certified PDFs | Reading what was certified | As long as the platform exists |

**Personal data:** who asked for a call, for at most 7 days or until the end of the month, and who saved a revision, a limit or a file. A confirmation names a position, not a person.

## Constraints and assumptions

- The library comes with SIA. An installation imports only what was delivered with it.
- All customers of an installation share the library. A customer with an installation of its own decides about its own imports ([ADR-006](../../../02_design/00_foundation/04_adr/ADR-006-one-database-for-all-projects.md)).
- Names and words are English. A description in another language gives no suggestion, and the person chooses.
- The first content is starter content. No expert has confirmed it.
- **A key can be used by whoever runs the server.** SIA cannot protect it from them.
- **Cost is the list price.** The bill of the provider can differ, for example with a discount. The limit in the console of the provider is a second protection that does not depend on SIA.
- **Data at the provider:** for Claude Opus 5.6 Anthropic requires that prompts and answers are kept for 30 days. Claude Sonnet 5.6 is not on that list. Checked on 31 December 2026 in the [documentation of the provider](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention). What holds for an account is in its contract.
- **What fails before an answer began costs nothing.** The provider does not say this in general. If it charges something, the limit in its console still holds.
- **No certified PDF exists yet.** All packs start without one.
- **Backups grow with the PDFs.** 12 files of 2 MB add 24 MB to each of the 30 nightly backups.

## Cost and benefit

No cost has been estimated. The expected benefit is that compliance rules are considered from the first day of a project, from one source for all projects.

## Traceability

| Requirement | Rules | Feature | Design | Test | Ticket |
|---|---|---|---|---|---|
| BR-CFG-01 | 04, 08 | CFG-03 | [Loading](../../../02_design/08_configuration/01_solution/solution.md#first-loading) | [start](../../../03_coding/08_configuration/01_tests/start.test.mjs), [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-02 | 01, 09, 10, 11 | CFG-03 | [Checks](../../../02_design/08_configuration/01_solution/solution.md#what-is-checked) | [check](../../../03_coding/08_configuration/01_tests/check.test.mjs), [library-file](../../../03_coding/08_configuration/01_tests/library-file.test.mjs), [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-03 | 08, 13, 14 | CFG-03 | [Import](../../../02_design/08_configuration/01_solution/solution.md#importing-a-new-version) | [start](../../../03_coding/08_configuration/01_tests/start.test.mjs), [import](../../../03_coding/08_configuration/01_tests/import.test.mjs), [preview](../../../03_coding/08_configuration/01_tests/preview.test.mjs) | Story 20 |
| BR-CFG-04 | 12 | CFG-03 | [Data](../../../02_design/08_configuration/01_solution/solution.md#data) | [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-05 | 11, 15, 16, 17 | PRJ-05 | [Projects](../../../02_design/08_configuration/01_solution/solution.md#what-a-change-means-for-projects) | [import](../../../03_coding/08_configuration/01_tests/import.test.mjs), [projects](../../../03_coding/08_configuration/01_tests/projects.test.mjs), [choices](../../../03_coding/01_project/01_tests/choices.test.mjs) | Stories 20, 21 |
| BR-CFG-06 | 02, 03, 05, 06, 07 | CFG-03 | [First content](../../../02_design/08_configuration/01_solution/solution.md#the-first-content) | [check](../../../03_coding/08_configuration/01_tests/check.test.mjs), [library-file](../../../03_coding/08_configuration/01_tests/library-file.test.mjs). For projects: [suggest](../../../03_coding/01_project/01_tests/suggest.test.mjs). Rules 02 and 06: a test for what code can see, and the reviewer of a change | Stories 20, 21 |
| BR-CFG-07 | 14 | ACT-01 | [Import](../../../02_design/08_configuration/01_solution/solution.md#importing-a-new-version) | [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-08 | 01, 12 | CFG-01, CFG-07, CFG-11 | [Later parts](../../../02_design/08_configuration/01_solution/solution.md#room-for-the-later-parts) | [stages](../../../03_coding/08_configuration/01_tests/stages.test.mjs), review of the design | Story 20 |
| BR-CFG-09 | 18, 19, 24 | CFG-07 | [Models and rules](../../../02_design/08_configuration/01_solution/models.md#models-and-rules) | [configuration](../../../03_coding/08_configuration/01_tests/configuration.test.mjs), [routing](../../../03_coding/08_configuration/01_tests/routing.test.mjs), [models-pages](../../../03_coding/08_configuration/01_tests/models-pages.mjs) | Stories 45, 46 |
| BR-CFG-10 | 20 to 23 | CFG-08, GEN-08 | [Choosing](../../../02_design/08_configuration/01_solution/models.md#choosing-a-model) | [choose](../../../03_coding/08_configuration/01_tests/choose.test.mjs), [calls](../../../03_coding/08_configuration/01_tests/calls.test.mjs) | Stories 45, 46 |
| BR-CFG-11 | 20, 21 | CFG-09 | [Choosing](../../../02_design/08_configuration/01_solution/models.md#choosing-a-model) | [configuration](../../../03_coding/08_configuration/01_tests/configuration.test.mjs), [models-pages](../../../03_coding/08_configuration/01_tests/models-pages.mjs) | Stories 45, 46 |
| BR-CFG-12 | 29 to 31, 34 | GEN-03 | [A call](../../../02_design/08_configuration/01_solution/models.md#a-call-from-beginning-to-end) | [calls](../../../03_coding/08_configuration/01_tests/calls.test.mjs), [answer-pages](../../../03_coding/08_configuration/01_tests/answer-pages.mjs) | Stories 45, 46 |
| BR-CFG-13 | 25 to 28 | CFG-07 | [Keys](../../../02_design/08_configuration/01_solution/models.md#keys) | [keys](../../../03_coding/08_configuration/01_tests/keys.test.mjs), [send](../../../03_coding/08_configuration/01_tests/send.test.mjs), [configuration](../../../03_coding/08_configuration/01_tests/configuration.test.mjs) | Stories 45, 46 |
| BR-CFG-14 | 35 | USE-01, USE-02 | [Counting](../../../02_design/08_configuration/01_solution/models.md#counting-and-limit) | [calls](../../../03_coding/08_configuration/01_tests/calls.test.mjs), [send](../../../03_coding/08_configuration/01_tests/send.test.mjs) | Story 45 |
| BR-CFG-15 | 36 to 42 | USE-02 | [Counting](../../../02_design/08_configuration/01_solution/models.md#counting-and-limit) | [limits](../../../03_coding/08_configuration/01_tests/limits.test.mjs), [calls](../../../03_coding/08_configuration/01_tests/calls.test.mjs), [models-pages](../../../03_coding/08_configuration/01_tests/models-pages.mjs) | Stories 45, 46 |
| BR-CFG-16 | 22, 32, 33 | CFG-08, GEN-02 | [Failures](../../../02_design/08_configuration/01_solution/models.md#failures) | [calls](../../../03_coding/08_configuration/01_tests/calls.test.mjs), [send](../../../03_coding/08_configuration/01_tests/send.test.mjs), [answer-pages](../../../03_coding/08_configuration/01_tests/answer-pages.mjs) | Stories 45, 46 |
| BR-CFG-17 | 21, 43, 54 | CFG-10 | [Projects](../../../02_design/08_configuration/01_solution/models.md#limit-and-models-of-a-project) | [limits](../../../03_coding/08_configuration/01_tests/limits.test.mjs), [calls](../../../03_coding/08_configuration/01_tests/calls.test.mjs), [answer-pages](../../../03_coding/08_configuration/01_tests/answer-pages.mjs) | Stories 45, 46 |
| BR-CFG-18 | 44 to 47 | CFG-03, CFG-06 | [Drafts](../../../02_design/08_configuration/01_solution/packs-and-templates.md#drafts-and-putting-into-use) | [packs](../../../03_coding/08_configuration/01_tests/packs.test.mjs), [packs-pages](../../../03_coding/08_configuration/01_tests/packs-pages.mjs) | Stories 47, 48 |
| BR-CFG-19 | 48 | CFG-04 | [PDF](../../../02_design/08_configuration/01_solution/packs-and-templates.md#certified-pdf) | [packs](../../../03_coding/08_configuration/01_tests/packs.test.mjs), [packs-pages](../../../03_coding/08_configuration/01_tests/packs-pages.mjs) | Stories 47, 48 |
| BR-CFG-20 | 47, 50 | CFG-01 | [Templates](../../../02_design/08_configuration/01_solution/packs-and-templates.md#templates) | [templates](../../../03_coding/08_configuration/01_tests/templates.test.mjs), [templates-pages](../../../03_coding/08_configuration/01_tests/templates-pages.mjs) | Stories 47, 48 |
| BR-CFG-21 | 44, 45, 50 | CFG-01, CFG-03 | [Drafts](../../../02_design/08_configuration/01_solution/packs-and-templates.md#drafts-and-putting-into-use) | [packs](../../../03_coding/08_configuration/01_tests/packs.test.mjs), [templates](../../../03_coding/08_configuration/01_tests/templates.test.mjs), [packs-pages](../../../03_coding/08_configuration/01_tests/packs-pages.mjs), [templates-pages](../../../03_coding/08_configuration/01_tests/templates-pages.mjs) | Stories 47, 48 |
| BR-CFG-22 | 49 | CFG-01, CFG-03 | [Import](../../../02_design/08_configuration/01_solution/packs-and-templates.md#an-import-after-a-change-on-a-page) | [import-pages](../../../03_coding/08_configuration/01_tests/import-pages.test.mjs) | Story 47 |
| BR-CFG-23 | 51 to 54 | CFG-02, CFG-05 | [Own items](../../../02_design/08_configuration/01_solution/packs-and-templates.md#packs-and-templates-of-one-project) | [own-packs](../../../03_coding/08_configuration/01_tests/own-packs.test.mjs), [own-templates](../../../03_coding/08_configuration/01_tests/own-templates.test.mjs), [own-pages](../../../03_coding/08_configuration/01_tests/own-pages.mjs) | Story 49 |

The coding lane fills in the test column. Over all of them: the [key flow](../../../03_coding/08_configuration/01_tests/key-flow.mjs) from a limit to a saved draft of a model, and from a changed prompt to the next draft, story 50.

## Open questions

| Question | Answer used for now | Owner | Blocks |
|---|---|---|---|
| Who confirms the starter packs? | Nobody yet. All are marked as starters | Rajesh Verma names the expert | The first project with personal, health, payment card or financial data of a real customer |
| How do projects learn that a new pack may concern them? Suggestions appear only when somebody opens Project setup | The platform admin tells the project admins after an import. The page of a pack says which projects have it, and Project setup shows a new suggestion as before | Rajesh Verma | Nothing. `24_notification` can tell people later |
| What does our contract with Anthropic say about keeping prompts and answers, and may prompts of a customer be sent there? | No project has a limit at first, so nothing is sent before a platform admin decided it. A project can exclude Opus 5.6 | Rajesh Verma, with the compliance owner | The first call with data of a real customer |
| May a customer use a key of its own account? | One key for each model with a use, for all projects | Rajesh Verma | Nothing. Another variable and another model with a use make it possible, but every project could use it |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Loading part approved | 29 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | The 11 decisions behind models, packs and templates approved. The document itself is approved with its pull request | 31 Dec 2026 |
