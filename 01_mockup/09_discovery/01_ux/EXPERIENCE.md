---
title: "Discovery UX"
capability: 09_discovery
status: final
created: 2027-01-01
updated: 2027-01-01
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../05_vision/01_ux/EXPERIENCE.md
  - ../../02_run/01_ux/EXPERIENCE.md
  - ../../../docs/feature-list.md
---

# Discovery UX

How people say what they expect, how SIA shows what it understood, and how confirmed requirements become journeys, screens and mockups. It covers DIS-01 to DIS-08.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md), the page of a chunk from the [vision](../../05_vision/01_ux/EXPERIENCE.md#the-draft). They are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/expectations). The screens are in [mockups/discovery.js](mockups/discovery.js).

## Screens

Every address begins with `#/projects/<code>/runs/<run>`, because everything here belongs to a run. The mockup has shorter addresses.

| Screen | Address | Purpose | Covers |
|---|---|---|---|
| Expectations | `/expectations` | What people want, and "Is this what you meant?" | DIS-01, DIS-03 to DIS-05 |
| Translate | `/expectations/translate` | Prompt, answer, check, questions | DIS-02 |
| Requirement packs | `/expectations/packs` | All requirements, and what the next stages get | DIS-06 |
| Journeys and screens | `/journeys` | How far everything is, what is not covered, and the next step | DIS-07, DIS-08 |
| Plan | `/journeys/PLAN` | Which journeys and screens there are | DIS-07 |
| Journey | `/journeys/UJ-01` | One journey with its steps and the UX summary of its screens | DIS-07 |
| Walk through | `/journeys/UJ-01/walk` | The steps of a journey beside the mockups | DIS-07, DIS-08 |
| Mockup | `/journeys/SCR-01` | One screen as people will see it | DIS-08 |

The navigation has "Expectations" and "Journeys and screens" under stage 1. Both lead to the active run. Without one, the page says so and links to Runs.

## Who can do what

| Action | Who |
|---|---|
| Read everything | Every role in the project |
| Add, change and remove expectations, translate, confirm, correct | Sponsor, product owner, business analyst, stakeholder, module SME, team member, project admin, platform admin |
| Confirm or decline a **new feature** | Product owner only. Being an admin is not enough |
| Draft the plan, journeys and mockups | Product owner, business analyst, experience designer, team member, project admin, platform admin |

## The way through

1. **Expectations.** Everybody says what they want, in their own words.
2. **Translate.** SIA turns up to 10 of them into requirements.
3. **Is this what you meant?** A person confirms, or corrects it.
4. **Plan.** SIA proposes journeys and screens for all confirmed business requirements.
5. **Journeys.** One after the other, each with its screens.
6. **Mockups.** One for each screen. People walk through a journey before anything is built.

## Expectations

- **One wish in each entry**, up to 2,000 characters, with "Raised by". It is a name, because that person does not need an account. The name of the person who types is filled in.
- What is typed stays as it is. SIA never changes it, and shows it beside everything that came from it.
- **The save pair** saves all added, changed and removed entries together. Typed text comes back after a reload.
- **Status:** Draft, To confirm, Confirmed, Declined. The words can be changed or removed until a requirement came from them. Afterwards they can be explained again, also after a declined feature. When everything is confirmed, a new wish says what is different, so nobody has to guess what was agreed.
- Each entry names its requirements. They lead to their card, or to the requirement packs.
- **Long lists** show 50 entries on a page, with a filter for the status.

## Translate

The page has the steps of a chunk: prompt, answer, check, questions.

1. The prompt takes the 10 oldest drafts. The page names them, and says how many wait for the next round.
2. After "Read the answer" the check says what SIA would take over: for each expectation its requirements, their kind, and which feature of the vision they belong to.
3. Up to 4 questions come back, each with a recommended answer that the requirements already assume. "Add my answers and ask again" makes a new prompt.
4. "Show them for confirmation" takes the requirements over as **To confirm**. Nothing counts yet. An expectation that brought only a question stays a draft and shows the question in the list, with "Answer". Until then the next prompt leaves it out.

| Result | Example |
|---|---|
| Blocking | An expectation has neither a requirement nor a question. A requirement names a feature that the vision does not have. It changes a requirement that is not in force. The end of the answer is missing. An expectation changed after the prompt was made |
| Warning | An AI tool is named. The vision or a confirmed requirement changed after the prompt was made. A new feature is among them |
| Passed | All 4 expectations are answered. 5 of 6 requirements belong to a feature of the vision |

**Before the first translation** the vision needs its users and features, chunk C. Without it nobody could say what is new. The page names the chunk and links to it.

## Is this what you meant?

Every translated expectation has a card on the page of the expectations. The cards stand above the list, because somebody is waiting for an answer.

- **On top** the words of the person, with the name. Under them one or two plain sentences that say what SIA understood. Then the requirements.
- A **business** requirement says what people get. A **technical** one says what has to hold for the technology, for example "Folders are on the server". Both are marked with a word.
- **"Yes, confirm"** confirms all requirements of the card that this person may confirm. The dialog lists them and asks on whose behalf, with the name of the one who raised it filled in. Everybody later reads both names.
- **"Change the wording"** corrects one requirement by hand. It stays To confirm.
- **"No, explain it again"** asks for the person's own words. The requirements of this card are dropped, the expectation is a draft again, and the next prompt has the explanation.
- **Already there:** when an earlier requirement says the same, the card says "Already covered by NT-0009". Confirming only connects the two.

### A change to something confirmed

- The card shows **Today** and **Proposed** side by side, with who confirmed today's text and when. What differs is marked, not only by colour.
- Below it stands what follows: "Journey UJ-01 names NT-0011. It will need regeneration."
- "No longer wanted" is a change too. The right side then says so.
- After confirming, the earlier one is **Replaced** and names the new one. It is never deleted, and its text never changes.
- When somebody else confirmed another change of the same requirement first, this one cannot be confirmed any more. The card says who and when, and offers "Translate again".

### A new feature

- A requirement that fits no feature of the vision is marked **New feature**, with the sentence "It is not in the vision."
- Only the product owner sees "Confirm the new feature" and "Decline". Everybody else reads who can decide.
- It is confirmed alone, and without "on whose behalf". The other requirements of the card do not wait for it.
- Declining needs a reason. The expectation shows it to the person who raised it.
- After confirming, the page offers a link to the vision, because its text does not know the feature yet. Nothing there changes by itself.

## Requirement packs

- Two cards: **Business requirements** for journeys and BRD, **Technical requirements** for the solution design. Each says how many are confirmed, and how many are still to confirm.
- The table has id, text, feature, user, who confirmed it, and the expectation it came from.
- "Show replaced and declined ones" adds those that do not count any more, each with the reason or what replaced it.
- **Features of the vision without a requirement** stand below, each with "Write an expectation". It is only a hint.
- It is never a copy. The next stages always read what is confirmed now.

## Journeys and screens

The overview shows the plan, the journeys, the screens and what is not covered, each with one button that leads on.

### The plan

The first chunk of the document. It has three tables: journeys, screens, and requirements without a journey with the reason.

- It is drafted like every chunk, and can be corrected by hand. A person can rename, add, join or remove journeys before any of them is written.
- **Saving it makes the chunks.** Each journey of the plan gets one. The page names what the save changes: "UJ-03 is new. UJ-02 will need regeneration."
- A journey that is no longer in the plan disappears with its chunk. When it has a text, the dialog says so. The text comes back with the same id, and earlier revisions keep it. When something is validated, the page says that saving starts a new revision.
- Every confirmed business requirement is either in a journey, or in the third table with a reason, such as "Happens in the background". Otherwise the plan cannot be saved.

### A journey

One journey is one chunk, with four sections:

| Section | Says |
|---|---|
| The journey | Who, what they want to reach, when it starts and ends |
| Steps | What the person does, what the application does, on which screen, and which requirement it serves |
| When something goes wrong | The situation and what the person sees |
| Screens | The **UX summary** of each screen: purpose, fields, actions and where they lead, states |

- A screen that several journeys use is described in the first of them. The others say only what they need in addition.
- The check looks at the steps and not only at ids: a requirement that the plan gives to this journey, and that no step names, is a blocking problem.

### Mockups

- Each screen of the plan gets one, as soon as the journey that describes it has a text.
- After "Read the answer" the mockup appears above its text, before it is saved. "Wide" and "Phone" change its width, and it follows light and dark.
- It is a picture to try, not an application: fields can be filled in and parts unfolded, nothing is saved or sent. A line above it says "Mockup with invented data".
- **Where an action leads** stands beside the mockup, as links of SIA. Links inside a mockup do nothing.
- "Show the code" opens the text for a correction by hand. It is open already when something in it has to be corrected. After a change the page says that the mockup above is the earlier one, until the text is checked again.

| Result | Example |
|---|---|
| Blocking | It has a script. It loads something from another address. It has a style of its own. It has more than one page. Anything else that is not on the list of what a mockup can have |
| Warning | The field "Customer" of the UX summary is not there. A field has no label. It has an email address that is not an example |
| Passed | All 5 fields and 3 actions are there |

### Walk through

The steps of a journey stand on the left, the mockup of the current step on the right. On a phone the step stands above the mockup. "Next step" and "Back" move on. A step in the background, or a screen without a mockup, shows its text instead. It is for showing the idea to others, and changes nothing. "Walk through" stands beside each journey of the overview that has steps.

## When something changes

- **A requirement is confirmed, replaced, or no longer wanted:** the plan needs regeneration, and every journey that names the earlier one. The card says so before confirming.
- **The plan:** journeys whose title, person, requirements or screens changed.
- **A user or feature of the vision** gets another name or is gone: the plan, when it names it. Requirements stay confirmed, and say "This feature is not in the vision any more".
- **The UX summary of a screen:** its mockup.

Every chunk page gives the reason. The text stays until a person saves another one, or the same one again when it is still right.

## A new run

When an earlier run has expectations and this one has none, the page offers "Take over the expectations of RUN-002". It copies expectations, requirements and who confirmed them, so nobody confirms twice. Journeys and mockups are not copied. The earlier run stays as it is. What was decided keeps its id, and what still waits gets a new one. The offer ends with the first save of an expectation in this run.

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Empty | "No expectations yet", with an example, and the offer to take over those of an earlier run. Journeys: "Nothing to plan yet", with a link to the expectations |
| Loading, load error, no approved project, no permission | As in the foundation |
| No active run, an inactive run, an archived project | As on the vision canvas. Everything can be read, the save pair and all decisions are off and say why |
| Cannot save here | A role that only reads |
| No template | An installation that has not imported the library yet. Expectations can be written, and the prompts are off. Not drawn in the mockup |
| The vision has no features yet | The page of the translation names chunk C |
| Nothing to translate | "Every expectation is translated", with a link back |
| Waiting for the product owner | The card of a new feature says who can decide. Without a product owner in the project it says that a project admin can name one |
| Somebody else confirmed a change first | See [a change to something confirmed](#a-change-to-something-confirmed) |
| Blocking problem | Listed first, with how to correct it. Nothing can be taken over or saved |
| Needs regeneration | The reason above the steps |
| Locked revision | After a validation. The save pair says which revision it starts |
| Save failed, unsaved text is back, changed by someone else | As on the vision canvas. A conflict names only the entries that differ |
| A mockup cannot be shown | Its frame says why in plain words, for example "Check the text again". "Show it again" always stands beside a mockup, because the page cannot see into the frame. Not drawn in the mockup |
| The plan is outdated for a journey | "Draft the plan first", with a link. NT-0011, which the plan gives to this journey, was replaced. Not drawn in the mockup |

## Phone and keyboard

- Adding an expectation, confirming, reading and walking through work fully on a phone. Drafting is possible there, but not the main use.
- Side by side becomes one above the other, always Today first.
- After "Yes, confirm" the focus is on the next card, or on the heading of the list when nothing waits.
- The frame of a mockup has a title. The keyboard goes through its fields and out again, and "Skip the mockup" stands before it.

## Key flow: Rajesh gets from a wish to a mockup

1. Rajesh opens "Expectations", writes three wishes of colleagues, with their names, and saves.
2. Rajesh copies the prompt, pastes the answer, and reads six requirements. One question comes back. Rajesh corrects the recommended answer and asks again.
3. Rajesh confirms the first card on behalf of Meera. The second card changes NT-0011: today's and the proposed text stand side by side.
4. The third is a new feature. Rajesh cannot confirm it. Ravi, the product owner, signs in and does.
5. Rajesh drafts the plan. The check names NT-0018, which is in no journey. Rajesh adds it with the reason "Happens in the background".
6. Rajesh drafts UJ-01 and then the mockup of SCR-02. The first answer has a script and is refused. The second is shown.
7. **Key moment:** Rajesh walks through the journey with Meera, who sees the wish as a page before anything is built.
8. Meera wants something else. The new requirement replaces the earlier one, and the plan and UJ-01 say that they need regeneration, and why.
9. Rajesh publishes the run. RAM gets journeys, mockups and both requirement packs.

If it fails: Ravi declines the new feature with a reason. The expectation shows it, and everything else goes on.

## Decisions

Approved by Rajesh Verma on 1 January 2027.

| Decision | Described in |
|---|---|
| Expectations and requirements belong to a run. A new run can take them over with their confirmations | [A new run](#a-new-run) |
| Entities and operations of the capability | [Solution](../../../02_design/09_discovery/01_solution/solution.md#data) |

Decided with this design, and reported with its pull request:

| Decision | Described in |
|---|---|
| A confirmed requirement never changes. A change is a new one that replaces it | [A change](#a-change-to-something-confirmed) |
| Somebody can confirm on behalf of the person who asked. A new feature nobody confirms for the product owner | [Is this what you meant?](#is-this-what-you-meant) |
| The plan is the first chunk, and makes the chunks of the journeys | [The plan](#the-plan) |
| A mockup has no script, no style of its own and no link that works | [Mockups](#mockups) |
| No questions of its own for stage 1: people write freely, and what is missing comes back as a question | [Translate](#translate) |

## Open questions

They are kept in the [BRD](../02_brd/BRD.md#open-questions).
