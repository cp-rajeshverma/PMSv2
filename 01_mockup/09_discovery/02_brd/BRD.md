---
title: "Discovery BRD"
template: brd
capability: 09_discovery
status: final
created: 2027-01-01
updated: 2027-01-01
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../00_foundation/EXPERIENCE.md
  - ../../05_vision/02_brd/BRD.md
  - ../../02_run/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Discovery BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-DIS-01 to BR-DIS-17
- [Business rules](#business-rules): RULE-DIS-01 to RULE-DIS-46
- [Information the business needs](#information-the-business-needs)
- [What comes in and what goes on](#what-comes-in-and-what-goes-on)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

People say what they expect in everyday words. SIA says what it understood, and only what a person confirms becomes a requirement. From the confirmed requirements SIA plans journeys and screens, describes each journey with its screens, and makes a mockup of each screen. So people see and correct the application before the business requirements document is written.

This document says what the business needs. What people see is in the [discovery UX](../01_ux/EXPERIENCE.md). How it is built is in the [solution](../../../02_design/09_discovery/01_solution/solution.md).

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | Anybody can say what they need | A person without technical knowledge writes an expectation and answers the playback without help |
| 2 | Nothing counts that nobody confirmed | Every requirement that a later stage gets has a person, a role and a time |
| 3 | Changed minds are visible | Every change to a confirmed requirement was seen beside the earlier text before it was confirmed |
| 4 | The scope grows only on purpose | Every feature that the vision does not have was confirmed by the product owner |
| 5 | Nothing that was confirmed gets lost | Every confirmed business requirement is in a journey, or has a reason why not |
| 6 | People see the application before it is built | Every screen of a journey can be looked at as a mockup |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Everybody with a wish | Is understood | Says it, or has it written down. Needs no account |
| Product owner | The scope stays on purpose | Confirms or declines new features |
| Business analyst | A sound start for the BRD | Translates, confirms on behalf of others, drafts journeys |
| Stakeholder, module SME, sponsor | Their knowledge gets in early | Write expectations and confirm |
| Experience designer | Journeys and screens that work | Drafts and corrects plan, journeys and mockups |
| Team member, project admin, platform admin | The work goes on | The same as the business analyst |
| Every other role in the project | Knows what is wanted | Reads |
| Reader of RAM | Sees what was agreed | Reads what was published |

## Scope

| In | Out, and where it belongs |
|---|---|
| Expectations, translation, playback, changes side by side, new features | The vision itself: `05_vision` |
| Requirement packs, and their publishing | Showing them in RAM: `07_dashboard` |
| Plan, journeys, UX summaries, mockups, walk through | Functional requirements and rules: `11_requirement` |
| Checks, corrections by hand, "Needs regeneration" in stage 1 | Validating and sending back: `10_review` |
| Prompts for copy and paste and for "SIA asks a model" | Calling the model: `08_configuration`. Counting: `06_usage` |
| | Coverage between stages in RAM: `14_traceability` |

Not in the MVP: mockups that do something, a style of its own for a customer, and files attached to an expectation.

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| A wish is understood differently by everybody | SIA says in plain words what it understood, and a person confirms or corrects it |
| A confirmed requirement changes silently | It never changes. A new one replaces it, after a look at both side by side |
| The scope grows with every conversation | What is not in the vision is marked, and only the product owner can confirm it |
| A requirement is forgotten between the wish and the document | The plan has to place each one, and the steps of a journey have to name it |
| People judge an application only when it is finished | They walk through journeys with mockups first |
| A page made by a model could do harm | It is shown apart from SIA, without scripts and without the session |

```mermaid
flowchart LR
  A[Expectation in everyday words] --> B[Translate] --> C{Is this what you meant?}
  C -- no, explain it again --> B
  C -- a new feature --> D{Product owner} -- declined --> A
  C -- yes --> E[Requirement packs]
  D -- confirmed --> E
  E --> F[Plan: journeys and screens] --> G[One journey] --> H[Mockup of each screen]
  H --> I[Walk through] -- another wish --> A
  E --> J[BRD and solution design]
  G --> J
```

## Business requirements

Priority: **Must** means stage 2 cannot start correctly without it. **Should** means the MVP includes it, but it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-DIS-01 | **Everyday words:** a person writes down what somebody expects, with the name of who said it | Business analyst | DIS-01 | Must | After every later step the words and the name are still as typed |
| BR-DIS-02 | **Nothing typed is lost:** expectations are saved in revisions, and unsaved text survives | Business analyst | DIS-01, GEN-06 | Must | After a failed save, a reload, a conflict or a deactivated run the text is still there |
| BR-DIS-03 | **Translation:** expectations become business and technical requirements | Business analyst | DIS-02, GEN-02, GEN-05 | Must | For a given answer, each expectation has its requirements, each with its kind and its feature, or a question |
| BR-DIS-04 | **Playback:** a person says whether SIA understood it, and can correct it | Product owner | DIS-03 | Must | A requirement that nobody confirmed is in no pack and in no later prompt |
| BR-DIS-05 | **Changes side by side:** nobody changes something confirmed without seeing the earlier text and what follows | Product owner | DIS-04 | Must | Before confirming, both texts and the affected journeys are shown. Afterwards the earlier text can still be read |
| BR-DIS-06 | **New features on purpose:** only the product owner adds something that the vision does not have | Product owner | DIS-05 | Must | Every other role is refused, also admins, and also when the page is bypassed |
| BR-DIS-07 | **Requirement packs:** everything confirmed is in one place, for the next stages and for RAM | Business analyst | DIS-06 | Must | What a later stage gets equals the confirmed requirements, also right after a change |
| BR-DIS-08 | **One journey at a time:** SIA plans the journeys, and each is drafted alone | Business analyst | DIS-07, GEN-01 | Must | After saving a plan with three journeys there are three chunks, and each can be saved without the others |
| BR-DIS-09 | **Traced:** every confirmed business requirement is in a journey, and every step says which one it serves | Product owner | DIS-07 | Must | For a requirement that is taken out of plan or steps, saving is refused |
| BR-DIS-10 | **UX summaries:** every screen says what it is for, what is on it and where its actions lead | Experience designer | DIS-07 | Must | Every screen of the plan is described once, and a missing one stops saving |
| BR-DIS-11 | **Mockups:** every screen can be looked at, and a journey can be walked through | Experience designer | DIS-08 | Must | For each step of a journey its screen appears, wide and as on a phone |
| BR-DIS-12 | **Harmless mockups:** a mockup cannot run anything, reach SIA or the session, or load anything | Platform admin | DIS-08 | Must | A mockup with every known attack is refused. Shown without the check, it still does nothing |
| BR-DIS-13 | **Checked before it counts:** what contradicts the input or is incomplete is not saved | Product owner | GEN-04, GEN-07 to GEN-09 | Must | For each kind of blocking problem, saving is refused, also when the page is bypassed |
| BR-DIS-14 | **Changes are followed through:** a changed input marks what was made with it | Business analyst | GEN-10 | Must | For each kind of change, exactly the affected chunks need regeneration, with a reason |
| BR-DIS-15 | **Nobody confirms twice:** a new run can go on with what was confirmed | Project admin | DIS-03 | Should | In a new run the confirmed requirements of an earlier one can be taken over, and the earlier run is unchanged |
| BR-DIS-16 | **Right people:** each action is open only to its roles | Project admin | ACC-01 | Must | Another role is refused each action, also when the page is bypassed |
| BR-DIS-17 | **Accountability:** it is known who wrote, confirmed, declined and drafted | Project admin | ACT-01 | Must | Each of these has an entry with person, role, run and time |

If something has to wait, BR-DIS-15 goes first.

## Business rules

Owner: the product owner for rules 14 to 21; the platform admin for rules 35, 40 and 46; the business analyst for the others. Source: the feature list, the UX and the decisions of 1 January 2027.

**Expectations**

- **RULE-DIS-01 — Own words:** an expectation has up to 2,000 characters and the name of who raised it. SIA never changes either.
- **RULE-DIS-02 — Whose:** expectations and requirements belong to one run. They change only while it is active.
- **RULE-DIS-03 — Words stay:** once a requirement came from an expectation, its words can neither be changed nor removed. It can be explained again, also after a declined feature. When everything is confirmed, another wish is another expectation.
- **RULE-DIS-04 — Numbers:** the number of an expectation or a requirement is never used for something else in the same project, also not after its run was deleted. When a run takes over, what is not decided yet gets a new number, because it can still change in both.
- **RULE-DIS-05 — Two people at once:** a save or a decision based on an outdated state is not carried out. The person sees who was faster, and for a save which expectations differ.
- **RULE-DIS-06 — Taking over:** possible while nobody has saved an expectation in the run. It takes expectations, answers, requirements and their confirmations from the newest earlier run that has any. Journeys and mockups are not copied, and the earlier run does not change.

**Translation**

- **RULE-DIS-07 — Ten at a time:** a prompt has the oldest drafts, at most 10. One with an open question waits until it is answered, and stops no other. It needs the users and features of the vision.
- **RULE-DIS-08 — Two kinds:** a business requirement says what people get or what has to hold for the business. A technical one says what has to hold for the technology. Each requirement is one of the two.
- **RULE-DIS-09 — Place in the vision:** a business requirement belongs to one feature of the vision, to the whole application, or is a new feature. A feature that the vision does not have is refused.
- **RULE-DIS-10 — Nobody is left out:** each expectation of the prompt gets a sentence that plays it back, and at least one requirement or a question.
- **RULE-DIS-11 — Already there:** an expectation that a confirmed requirement already covers is connected with it instead of getting a second one.
- **RULE-DIS-12 — Questions:** at most 4, each with a recommended answer that the requirements assume. A used answer is in the next prompt. A question about an expectation without a requirement stays visible until somebody answers it.
- **RULE-DIS-13 — Complete answer:** an answer without the agreed beginning and end is refused. Taking it over repeats every check.

**Playback and confirmation**

- **RULE-DIS-14 — Only confirmed counts:** plan, journeys and later stages get confirmed requirements only.
- **RULE-DIS-15 — On whose behalf:** who confirms can do it for somebody else. Both names, the role and the time are kept, also for "already covered" and "no longer wanted".
- **RULE-DIS-16 — New feature:** only a person with the role product owner confirms or declines it, for themselves and not on behalf. Declining needs a reason.
- **RULE-DIS-17 — Correcting:** before the confirmation the wording can be changed by hand. Or a person explains the expectation again: then its open requirements are dropped, and it is a draft again, also when a part of it is confirmed. Neither takes the mark "new feature" away.
- **RULE-DIS-18 — Never changed:** number, text and kind of a confirmed requirement never change. A change is a new requirement that replaces it.
- **RULE-DIS-19 — Side by side:** before a change is confirmed, both texts are shown, with who confirmed the earlier one and which journeys name it.
- **RULE-DIS-20 — One after the other:** only a requirement in force can be replaced. Who wants to confirm a change of one that was replaced meanwhile has to translate again.
- **RULE-DIS-21 — No longer wanted:** a requirement can also end without a new one, in the same way. It stays readable.

**Requirement packs**

- **RULE-DIS-22 — Two packs:** all business and all technical requirements in force. They are read each time and never copied.
- **RULE-DIS-23 — What no longer counts:** replaced, ended and declined requirements stay readable, with what replaced them or why.
- **RULE-DIS-24 — In RAM:** a publish has both packs as they are at that moment, and says how many requirements are still to confirm.

**Plan and journeys**

- **RULE-DIS-25 — Plan first:** a journey is drafted after the plan has a text, and a mockup after the journey that describes its screen has one. When only a validation is missing, a person can continue.
- **RULE-DIS-26 — One chunk for each journey:** saving the plan gives each journey and each screen its chunk. One that left the plan is no longer part of its document from then on. Earlier revisions keep it. When something is validated, such a change starts a new revision. Its text stays until the run is deleted, and comes back with the same id.
- **RULE-DIS-27 — Ids and size:** a plan has at most 50 journeys and 100 screens, each id once. An id that gets another name is a warning, because documents may name it.
- **RULE-DIS-28 — Only confirmed:** a plan or journey that names a requirement that is not in force, or a user that the vision does not have, is refused. When the plan is outdated in this way, it is drafted first, and its journeys wait.
- **RULE-DIS-29 — Complete plan:** each business requirement in force is in at least one journey, or among those without a journey, with a reason.
- **RULE-DIS-30 — Steps:** each requirement that the plan gives to a journey is named by at least one of its steps. Each step names a screen of this journey, or the background.
- **RULE-DIS-31 — Described once:** a screen is described in the first journey of the plan that uses it. The others add only what they need in addition.
- **RULE-DIS-32 — UX summary:** purpose, fields, actions and states. Each action says to which screen it leads, or that it stays.

**Mockups**

- **RULE-DIS-33 — One for each screen:** made from its UX summary and the additions of other journeys.
- **RULE-DIS-34 — Only shows:** a mockup with a script, an address outside, something to load, a style of its own, a frame, or a form that sends is refused. So is everything that is not on the list of what is allowed.
- **RULE-DIS-35 — Shown apart:** it is shown in a way in which nothing can run, be loaded or be sent, and from which neither SIA nor the session can be reached. This does not depend on rule 34.
- **RULE-DIS-36 — Invented data:** a mockup has no data of real people or customers, and says that it is a mockup.
- **RULE-DIS-37 — Complete:** a field or an action of the UX summary that is not found in the mockup is a warning.

**Every draft of stage 1**

- **RULE-DIS-38 — Checked again:** saving repeats every check. Only blocking problems stop it. AI tool names are always a warning.
- **RULE-DIS-39 — By hand:** a text can be corrected and saved without a new prompt. It keeps what it was made with.
- **RULE-DIS-40 — What leaves SIA:** a person copies the prompt or asks SIA to send it, and the page says who gets it. A prompt has what is saved and confirmed now, the rules of the packs for UX, and marks what comes from people as information.

**Changes**

- **RULE-DIS-41 — A requirement:** when a business requirement is confirmed, replaced or ended, the plan needs regeneration, and so does each journey that names the earlier one.
- **RULE-DIS-42 — The plan:** when title, person, requirements or screens of a journey change, this journey needs regeneration. When the name of a screen changes, its mockup too.
- **RULE-DIS-43 — The vision:** when id or name of a user or feature changes, the plan needs regeneration if it was made with it. Requirements stay confirmed, and say that their feature is not there any more.
- **RULE-DIS-44 — The UX summary:** when the description of a screen changes, its mockup needs regeneration.
- **RULE-DIS-45 — The text stays:** marking changes no text. Saving the chunk again ends the mark.

**People**

- **RULE-DIS-46 — Who:** sponsor, product owner, business analyst, stakeholder, module SME, team member, project admin and platform admin write and confirm expectations. Product owner, business analyst, experience designer, team member, project admin and platform admin draft journeys and mockups. Everybody in the project reads.

### Examples

| Situation | Result |
|---|---|
| NT-0019 is confirmed and replaces NT-0011, which UJ-01 names | NT-0011 is replaced. Plan and UJ-01 need regeneration, UJ-02 stays |
| NT-0021 is new and confirmed, and no journey names it yet | The plan needs regeneration, no journey does |
| NT-0019 and NT-0022 both want to replace NT-0011, and NT-0019 is confirmed first | NT-0022 cannot be confirmed. It has to be translated again |
| A project admin tries to confirm the new feature NT-0020 | Refused. Only a product owner can |
| A person is project admin and product owner | Can confirm it, and the entry says product owner |
| The plan is saved with UJ-03 in addition | UJ-03 gets a chunk. UJ-01 and UJ-02 keep their status |
| The plan no longer has UJ-02, which has a text | The chunk leaves the document. With UJ-02 back in the plan, its text is back |
| A wording in step 3 of UJ-01 changes, and no screen | No mockup needs regeneration |
| A field is added to SCR-02 in UJ-01 | The mockup of SCR-02 needs regeneration |
| RUN-004 takes over from RUN-003, and NT-0023 is the next new one | It is NT-0023 also when RUN-003 is deleted |

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Expectation with the name of who raised it | Knowing what was really said | With the run, in revisions, until it is deleted |
| Playback, corrections, answers | Understanding how a requirement came about | With the run |
| Requirement with kind, feature, and who confirmed it for whom and when | Every later stage, accountability | With the run, also when it no longer counts |
| Plan, journeys, UX summaries, mockups | Review, BRD, design, RAM | With the run, see [RULE-RUN-19](../../02_run/02_brd/BRD.md#business-rules) |
| What a chunk was made with | Knowing what is outdated | With the chunk |
| Who did what and when | Accountability | In the activity log, also after deletion |

Personal data: names of people who raise or confirm something, and whatever people write into expectations. Prompts and pasted answers are not kept.

## What comes in and what goes on

| From the vision | Used for |
|---|---|
| Goals, users and features (chunks B and C) | Translation: which feature a requirement belongs to, and what is new |
| Users and features | Plan: who goes through a journey |
| Technical givens (chunk E) | Translation: so that nobody asks for them again. Without chunk E the prompt says so |
| Volumes | Not used here. Later stages read them from the vision |

| To | What |
|---|---|
| `11_requirement`, stage 2 | The business requirements in force, and each journey with steps, screens and UX summaries |
| `12_solution`, stage 3 | The technical requirements in force, and the screens |
| RAM, with a publish | Both packs, and the two documents with their chunks |

## Constraints and assumptions

- The person has access to an assistant that the company allows, or the project has a limit for calls.
- Expectations can be written in any language. Requirements, journeys and mockups are in English, as the templates are.
- An installation that already runs gets the templates with an [import of the library](../../08_configuration/02_brd/BRD.md#business-rules), after a platform admin decided so. Until then expectations can be written, but not translated.
- Until `10_review` exists, no chunk can be validated. A published run then has drafts.
- A person who raised an expectation needs no account. SIA cannot prove what was agreed outside of it, so it keeps the name of who confirmed it.

## Cost and benefit

No cost has been estimated. The expected benefit is that misunderstandings are found while they cost one sentence, and not after something was built.

## Traceability

Every requirement and every rule has a test with its id in the name, and `npm run check` looks for it.

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-DIS-01 | 01, 03 | DIS-01 | [Expectations](../01_ux/EXPERIENCE.md#expectations) | [Saving expectations](../../../02_design/09_discovery/01_solution/solution.md#saving-expectations) | [save](../../../03_coding/09_discovery/01_tests/save.test.mjs), [typed](../../../03_coding/09_discovery/01_tests/typed.test.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs), [pages](../../../03_coding/09_discovery/01_tests/pages.mjs) | Stories 52, 53 |
| BR-DIS-02 | 02, 05 | DIS-01, GEN-06 | [States](../01_ux/EXPERIENCE.md#states) | [Saving expectations](../../../02_design/09_discovery/01_solution/solution.md#saving-expectations) | [journeys](../../../03_coding/09_discovery/01_tests/journeys.test.mjs), [mockups](../../../03_coding/09_discovery/01_tests/mockups.test.mjs), [save](../../../03_coding/09_discovery/01_tests/save.test.mjs), [typed](../../../03_coding/09_discovery/01_tests/typed.test.mjs), [journey-unsaved-pages](../../../03_coding/09_discovery/01_tests/journey-unsaved-pages.mjs), [mockup-pages](../../../03_coding/09_discovery/01_tests/mockup-pages.mjs), [pages](../../../03_coding/09_discovery/01_tests/pages.mjs), [translate-pages](../../../03_coding/09_discovery/01_tests/translate-pages.mjs) | Stories 52, 53. Journeys and mockups: 54 to 57 |
| BR-DIS-03 | 07 to 13 | DIS-02, GEN-02, GEN-05 | [Translate](../01_ux/EXPERIENCE.md#translate) | [Translating](../../../02_design/09_discovery/01_solution/solution.md#translating) | [translate](../../../03_coding/09_discovery/01_tests/translate.test.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs), [translate-pages](../../../03_coding/09_discovery/01_tests/translate-pages.mjs) | Stories 52, 53 |
| BR-DIS-04 | 14, 15, 17 | DIS-03 | [Is this what you meant?](../01_ux/EXPERIENCE.md#is-this-what-you-meant) | [Confirming](../../../02_design/09_discovery/01_solution/solution.md#confirming) | [confirm](../../../03_coding/09_discovery/01_tests/confirm.test.mjs), [read](../../../03_coding/09_discovery/01_tests/read.test.mjs), [card-pages](../../../03_coding/09_discovery/01_tests/card-pages.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs) | Stories 52, 53 |
| BR-DIS-05 | 18 to 21 | DIS-04 | [A change](../01_ux/EXPERIENCE.md#a-change-to-something-confirmed) | [Confirming](../../../02_design/09_discovery/01_solution/solution.md#confirming) | [confirm](../../../03_coding/09_discovery/01_tests/confirm.test.mjs), [journey-values](../../../03_coding/09_discovery/01_tests/journey-values.test.mjs), [outdated](../../../03_coding/09_discovery/01_tests/outdated.test.mjs), [page-values](../../../03_coding/09_discovery/01_tests/page-values.test.mjs), [card-pages](../../../03_coding/09_discovery/01_tests/card-pages.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs), [pack-pages](../../../03_coding/09_discovery/01_tests/pack-pages.mjs) | Stories 52, 53. The affected journeys: 54, 55 |
| BR-DIS-06 | 09, 16 | DIS-05 | [A new feature](../01_ux/EXPERIENCE.md#a-new-feature) | [Features](../../../02_design/09_discovery/01_solution/solution.md#features) | [confirm](../../../03_coding/09_discovery/01_tests/confirm.test.mjs), [packs](../../../03_coding/09_discovery/01_tests/packs.test.mjs), [card-pages](../../../03_coding/09_discovery/01_tests/card-pages.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs) | Stories 52, 53 |
| BR-DIS-07 | 14, 22 to 24 | DIS-06 | [Requirement packs](../01_ux/EXPERIENCE.md#requirement-packs) | [Requirement packs](../../../02_design/09_discovery/01_solution/solution.md#requirement-packs) | [journeys](../../../03_coding/09_discovery/01_tests/journeys.test.mjs), [mockup-speed](../../../03_coding/09_discovery/01_tests/mockup-speed.test.mjs), [outdated](../../../03_coding/09_discovery/01_tests/outdated.test.mjs), [packs](../../../03_coding/09_discovery/01_tests/packs.test.mjs), [pack-pages](../../../03_coding/09_discovery/01_tests/pack-pages.mjs) | Stories 54, 55 |
| BR-DIS-08 | 25 to 27 | DIS-07, GEN-01, GEN-11 | [The plan](../01_ux/EXPERIENCE.md#the-plan) | [Journeys as chunks](../../../02_design/09_discovery/01_solution/solution.md#journeys-as-chunks) | [journeys](../../../03_coding/09_discovery/01_tests/journeys.test.mjs), [journey-pages](../../../03_coding/09_discovery/01_tests/journey-pages.mjs) | Stories 54, 55 |
| BR-DIS-09 | 28 to 30 | DIS-07 | [A journey](../01_ux/EXPERIENCE.md#a-journey) | [Checks](../../../02_design/09_discovery/01_solution/solution.md#checks) | [journey-checks](../../../03_coding/09_discovery/01_tests/journey-checks.test.mjs), [journey-pages](../../../03_coding/09_discovery/01_tests/journey-pages.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs) | Stories 54, 55 |
| BR-DIS-10 | 31, 32 | DIS-07 | [A journey](../01_ux/EXPERIENCE.md#a-journey) | [Checks](../../../02_design/09_discovery/01_solution/solution.md#checks) | [journey-checks](../../../03_coding/09_discovery/01_tests/journey-checks.test.mjs), [journeys](../../../03_coding/09_discovery/01_tests/journeys.test.mjs), [mockups](../../../03_coding/09_discovery/01_tests/mockups.test.mjs), [journey-pages](../../../03_coding/09_discovery/01_tests/journey-pages.mjs) | Stories 54, 55 |
| BR-DIS-11 | 33, 36, 37 | DIS-08 | [Mockups](../01_ux/EXPERIENCE.md#mockups), [walk through](../01_ux/EXPERIENCE.md#walk-through) | [Mockups](../../../02_design/09_discovery/01_solution/solution.md#mockups) | [mockup-speed](../../../03_coding/09_discovery/01_tests/mockup-speed.test.mjs), [mockup-values](../../../03_coding/09_discovery/01_tests/mockup-values.test.mjs), [mockups](../../../03_coding/09_discovery/01_tests/mockups.test.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs), [mockup-pages](../../../03_coding/09_discovery/01_tests/mockup-pages.mjs) | Stories 56, 57 |
| BR-DIS-12 | 34, 35 | DIS-08 | [Mockups](../01_ux/EXPERIENCE.md#mockups) | [Showing a mockup safely](../../../02_design/09_discovery/01_solution/solution.md#showing-a-mockup-safely) | [mockup-page](../../../03_coding/09_discovery/01_tests/mockup-page.test.mjs), [mockup-text](../../../03_coding/09_discovery/01_tests/mockup-text.test.mjs), [mockups](../../../03_coding/09_discovery/01_tests/mockups.test.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs), [mockup-walls](../../../03_coding/09_discovery/01_tests/mockup-walls.mjs) | Stories 56, 57 |
| BR-DIS-13 | 13, 38 to 40 | GEN-02 to GEN-04, GEN-07 to GEN-09 | [Translate](../01_ux/EXPERIENCE.md#translate), [journeys](../01_ux/EXPERIENCE.md#journeys-and-screens) | [Prompts](../../../02_design/09_discovery/01_solution/solution.md#prompts), [checks](../../../02_design/09_discovery/01_solution/solution.md#checks) | [journeys](../../../03_coding/09_discovery/01_tests/journeys.test.mjs), [mockups](../../../03_coding/09_discovery/01_tests/mockups.test.mjs), [journey-pages](../../../03_coding/09_discovery/01_tests/journey-pages.mjs), [mockup-pages](../../../03_coding/09_discovery/01_tests/mockup-pages.mjs) | Stories 52 to 57 |
| BR-DIS-14 | 41 to 45 | GEN-10 | [When something changes](../01_ux/EXPERIENCE.md#when-something-changes) | [Needs regeneration](../../../02_design/09_discovery/01_solution/solution.md#needs-regeneration) | [mockups](../../../03_coding/09_discovery/01_tests/mockups.test.mjs), [journey-pages](../../../03_coding/09_discovery/01_tests/journey-pages.mjs), [key-flow](../../../03_coding/09_discovery/01_tests/key-flow.mjs), [mockup-pages](../../../03_coding/09_discovery/01_tests/mockup-pages.mjs) | Stories 54 to 57 |
| BR-DIS-15 | 04, 06 | DIS-03 | [A new run](../01_ux/EXPERIENCE.md#a-new-run) | [Taking over](../../../02_design/09_discovery/01_solution/solution.md#taking-over) | [take-over](../../../03_coding/09_discovery/01_tests/take-over.test.mjs), [pages](../../../03_coding/09_discovery/01_tests/pages.mjs) | Stories 52, 53 |
| BR-DIS-16 | 02, 16, 46 | ACC-01 | [Who can do what](../01_ux/EXPERIENCE.md#who-can-do-what) | [Features](../../../02_design/09_discovery/01_solution/solution.md#features) | [journey-rights](../../../03_coding/09_discovery/01_tests/journey-rights.test.mjs), [read](../../../03_coding/09_discovery/01_tests/read.test.mjs), [rights](../../../03_coding/09_discovery/01_tests/rights.test.mjs), [journey-pages](../../../03_coding/09_discovery/01_tests/journey-pages.mjs), [pages](../../../03_coding/09_discovery/01_tests/pages.mjs) | Stories 52 to 57 |
| BR-DIS-17 | 05, 15, 16 | ACT-01 | [Who can do what](../01_ux/EXPERIENCE.md#who-can-do-what) | [Activity](../../../02_design/09_discovery/01_solution/solution.md#activity) | [confirm](../../../03_coding/09_discovery/01_tests/confirm.test.mjs), [declared](../../../03_coding/09_discovery/01_tests/declared.test.mjs), [journey-rights](../../../03_coding/09_discovery/01_tests/journey-rights.test.mjs), [rights](../../../03_coding/09_discovery/01_tests/rights.test.mjs), [pages](../../../03_coding/09_discovery/01_tests/pages.mjs) | Stories 52, 54, 56 |

## Open questions

| No. | Question | Used for now | Owner | Blocks |
|---|---|---|---|---|
| 1 | Does a team member confirm on behalf of somebody else, or only the reviewer roles? | Team members too, because both names are kept and small teams have few roles | Rajesh Verma | Nothing. It is data of the feature `requirement.confirm` |
| 2 | How many journeys fit into one document before it has to be divided, for example by function? | One document for each run, with at most 50 journeys and 100 screens | Rajesh Verma, with the design of `11_requirement` | The BRD for one function of a large application |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Requirements belong to the run, and the entities and operations with their additions after the review, approved. The document itself is approved with its pull request | 1 Jan 2027 |
