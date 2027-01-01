---
title: "Configuration UX"
capability: 08_configuration
status: final
created: 2026-12-31
updated: 2027-01-01
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../05_vision/01_ux/EXPERIENCE.md
  - ../../06_usage/01_ux/EXPERIENCE.md
  - ../../../docs/feature-list.md
---

# Configuration UX

How people let SIA ask a model, decide what that may cost, and keep compliance packs and templates. It covers CFG-01 to CFG-10, GEN-03 and GEN-08.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/models) and choose "As platform admin" in the bar at the bottom. The screens are in [mockups/configuration.js](mockups/configuration.js).

## Screens

| Screen | Address | Purpose | Covers |
|---|---|---|---|
| Answer of a model | On every page with a prompt, today those of the [vision](../../05_vision/01_ux/EXPERIENCE.md#the-draft) | SIA sends the prompt itself | GEN-03, GEN-08 |
| Calls by SIA | `#/projects/<code>/calls` | Limit of the month, and which models the project allows | CFG-10 |
| All projects | `#/calls` | The limits of all projects, for platform admins | CFG-10 |
| Models and routing | `#/models` | Which model is used for what, the rules, and trying a prompt | CFG-07, CFG-08, CFG-09 |
| Compliance packs | `#/packs`, `#/projects/<code>/packs` | All packs, and those of the project | CFG-03, CFG-05 |
| Pack, and changing it | `.../packs/<id>`, `.../packs/<id>/edit` | Rules, confirmation, certified PDF | CFG-03, CFG-04, CFG-06 |
| Templates | `#/templates`, `#/projects/<code>/templates` | One line for each template | CFG-01, CFG-02 |
| Template | `.../templates/<id>` | Questions, chunks and prompts, changing and trying them | CFG-01, CFG-02 |

The mockup has shorter addresses, and one page for the platform and the project. They are different pages in the product: with a project in the address, only what belongs to it can be changed. "This project" and "All projects" above both lists lead from one to the other. Not drawn in the mockup.

## Who sees what

| | Everybody with a role in the project | Project admin | Platform admin |
|---|---|---|---|
| Let SIA ask a model | Who may write there | Yes | Yes |
| Calls by SIA | Which models are allowed. People of the own company also limit and use | Also excludes models | Also sets the limit. Sees all projects |
| Models and routing | No | No | Yes |
| Compliance packs | Reads all, and those of the project | Also keeps those of the project | Also changes those of the platform |
| Templates | No | Reads, and keeps an own one for the project | Also changes those of the platform |

- People of a customer never see limit, use or cost. When no more calls are possible, they read that, without an amount.
- Everybody who may call sees which model and which provider gets the prompt.

## The answer of a model

"2. Answer" on the page of a prompt has two ways: **Copy and paste** and **SIA asks a model**. The browser remembers the last choice. Everything after it is the same: reading, checks, questions, saving.

1. Before the call the page says which model answers, who receives the prompt, and what the provider does with the data. It also names the model that is asked when the first one does not answer. When this changed since the page was opened, nothing is sent, and the page shows the new one. People who may see cost also read what the call costs at most.
2. "Send the prompt" starts it. The page says that the model is writing and that people can leave. Nothing else on the page is blocked. "Stop" ends it, and says that what was written until then can cost something.
3. When the answer is there, it is read at once and the checks appear. Who left the page finds the answer when they come back, for 7 days.
4. "The last answer came from Claude Sonnet 5.6" names the model, also when it was not the first one of the rule.

- "Copy prompt" stays possible in both ways, but only the button of the chosen way is the main one.
- With unsaved answers the page asks to save first, as for copying.
- When the answers changed after the call, the check warns, as for a pasted answer.
- "Discard" removes an answer that nobody wants. A new call replaces it too. Not drawn in the mockup.
- A second call of the same person has to wait: "One of your calls is still running, for chunk B of the vision", with a link. Not drawn in the mockup.
- The choice "Which model gave the answer?" is only with copy and paste. For a call SIA knows it.
- An answer never replaces what somebody typed meanwhile. The page then says "The answer is there", with "Read the answer" and "Discard". Not drawn in the mockup.
- The tag **Suggested model** stands beside the size of the prompt, for both ways.

## Calls by SIA

1. **Notice:** calls are off, 80% are used, or no more calls fit into the month.
2. **Limit of the month:** used, set aside, limit, and a bar. "Set aside" is explained: SIA reserves what a call can cost at most, so the limit is never exceeded, and it can stop a little below it.
3. **Models of this project:** one tick for each, in the first column, so that it is visible on a phone. It counts from the next call on. There is no save button, because each tick is one decision.

"Change limit" opens a dialog with one field. Left empty, calls are off.

## Models and routing

- **Models** says for each use which model, how large a prompt may be, how long the answer, and the state of the key: "Set", "Not set" or "Not accepted".
- **Check key** asks the provider whether it accepts the key and has the model. Nothing of a project is sent. The state "Not accepted" comes from this check or from a call.
- **A key is never entered here.** The field asks for the name of the variable on the server. Who pastes a key by mistake is told to replace it at the provider, and nothing is saved.
- **Rules** are read from top to bottom. "Up" changes the order, "Remove" takes a rule away. A model that was never saved can be removed too, a saved one is switched off with "Can be used". Not drawn in the mockup.
- **Try a prompt** uses what is on the page, also unsaved. It names the rule, the order, and why a model is skipped. With a project, which is optional and not drawn in the mockup, the models that it excludes are skipped. The last line is always "Copy and paste".
- The save pair is that of the foundation. A revision that was used for a call is locked, so "Save" starts the next one. A rule that can never be reached, and a kind of prompt without any rule, are named above the save pair as warnings. Not drawn in the mockup.

## Compliance packs

- The list says for each pack: starter or confirmed, whether a change waits, number of rules, whether a certified PDF is there, revision, and in how many projects it is used.
- The page of a pack shows its rules with stages and documents, for whom it is, what suggests it, who confirmed it, and the file.
- **Fields:** short name, name, standard, for whom, reason of a suggestion, domains, kinds of data, regions, and the rules. The mockup draws only some of them.
- **Changing:** the page edits a draft. "Save draft" is always possible, also with mistakes, which are listed on top. "Put into use" needs a draft without a mistake and a reason. When an import brought a newer text meanwhile, the page shows both, and "Go on from the new one" is a decision of the person. The dialog names the projects that have the pack.
- **Confirming** asks for the position of the expert and the date, never for a name.
- **Certified PDF:** one file for a revision. It is saved on the computer and not opened inside SIA. When the pack has a later revision, the line says to which one the file belongs.
- Who may not change a pack sees no buttons for it.
- **Of one project:** "Packs of this project" in Project setup leads to them, also before the project is approved. Nobody is asked for whom such a pack is, because it is never suggested. Its reason stands beside it in Project setup, where it is chosen. When the platform has brought a rule with the same id, the page says so.
- **Not drawn in the mockup:** adding a PDF asks first, because it cannot be exchanged. The id of a rule is fixed once it is in use. "For any project" takes the place of domains, data and regions. An earlier revision can be opened and read.

## Templates

- A platform admin changes texts: questions with their examples, what is asked in particular for a chunk, the text of a chunk, and the two prompts. Chunks, sections and tables stay, because SIA reads them. The dialog says so.
- Everything that is saved goes into one draft of the whole template, because its parts have to fit together.
- **Try the draft** makes the prompt with the saved answers of a run, sends it or lets people copy it, and shows the checks. Nothing is saved in that run.
- "Put into use" says when the draft was not tried.
- **Not drawn in the mockup:** a text that was typed in a dialog comes back after a reload, until it is saved or cancelled. When a colleague saved the draft meanwhile, the dialog stays open, and shows the text of the colleague where it is the same one.
- Only projects of the own company can be chosen for a trial. The page says so, and the server refuses others.
- **Own template of a project:** "Make an own one" copies nothing visible at first. From then on its texts can be changed. The page always says from which revision of the platform it began, and which one the platform has now. "Use that of the platform again" ends it, and says when a change that waits is lost.
- Until an own one is in use, prompts are made with that of the platform, and the page says so. Discarding its first draft takes it away. Not drawn in the mockup.
- It is tried only with the answers of its project, so nobody chooses one. Not drawn in the mockup.
- After it began or ended, a saved text and an answer that was copied before get the warning "The template changed". Both can be saved.

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Empty | No packs or templates are loaded yet, and who can do it |
| Loading, load error, no permission | As in the foundation |
| No key | Models: a notice with what to do. Page of a prompt: "SIA cannot send this prompt now", with "Copy and paste" |
| Key not accepted | Models: a red notice, and "Not accepted" beside the key |
| No limit set | Calls are off, for a platform admin with "Set a limit" |
| Limit nearly used | From 80% on, a notice on "Calls by SIA" |
| Limit reached | No call is possible. When the next month begins, and that copy and paste works |
| Call running | Which model is writing. People can leave the page |
| Call failed | What each model did, "Try again" and "Copy and paste" |
| Answer too long | The answer is not complete, and what helps |
| Draft with a mistake | The mistakes on top, "Put into use" is off |
| File too large | The size, and the largest one that is possible |
| Save failed | A red notice. What was changed stays on the page |
| Changed by someone else | Who and when, and "See what differs" |
| SIA was started again during a call | "SIA was stopped while the model was writing. It was not sent again, because it can have cost something." Not drawn in the mockup |
| No active run, archived project, a role that only reads | As on the pages of the vision: no call is possible |

## Phone and keyboard

- Tables scroll sideways inside their card. SIA is mainly used on a desktop computer.
- After "Send the prompt" the focus goes to the line that says who is writing, and when the answer is there to the heading of the checks. A screen reader hears both.
- After switching between the two ways the focus stays on the switch.

## Key flow: Rajesh drafts a chunk without copying

1. Meera, platform admin, opens "Calls by SIA" and sets a limit of $20 for the project.
2. Rajesh opens chunk B of the vision and chooses "SIA asks a model".
3. The page says: Claude Opus 5.6, Anthropic receives the prompt and keeps it for 30 days, costs at most $0.68.
4. Rajesh sends the prompt, goes to the questions, and comes back after two minutes.
5. **Key moment:** the answer is there and already checked. One warning, nothing blocking.
6. Rajesh reads the text, corrects a word and saves.
7. Usage has a new entry, "Measured", with $0.14. "Calls by SIA" says 0% of the limit is used.

If it fails: Opus does not answer. SIA asks Claude Sonnet 5.6, and the page says so. When that fails too, Rajesh copies the prompt. The answers are saved in any case.

## Decisions

Made by Rajesh Verma on 31 December 2026.

| Decision | Described in |
|---|---|
| Keys only on the server. The page names the variable | [Models and routing](#models-and-routing) |
| Calls are off until a platform admin sets a limit. Then everybody who may write can use them | [Calls by SIA](#calls-by-sia) |
| The limit is never exceeded | [Calls by SIA](#calls-by-sia) |
| Another model by itself when one fails. The page names it | [The answer of a model](#the-answer-of-a-model) |
| An unsaved answer stays for 7 days, for the person who asked | [The answer of a model](#the-answer-of-a-model) |
| Packs and templates are changed on pages, first as a draft | [Compliance packs](#compliance-packs), [Templates](#templates) |
| A project can exclude models | [Calls by SIA](#calls-by-sia) |

The button is called "SIA asks a model" and not "API key", because nobody who uses it has to know about keys.

## Open questions

They are kept in the [BRD](../02_brd/BRD.md#open-questions).
