---
title: "Review BRD"
template: brd
capability: 10_review
status: final
created: 2027-01-02
updated: 2027-01-02
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../00_foundation/EXPERIENCE.md
  - ../../02_run/02_brd/BRD.md
  - ../../04_user-access/02_brd/BRD.md
  - ../../09_discovery/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Review BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-REV-01 to BR-REV-12
- [Business rules](#business-rules): RULE-REV-01 to RULE-REV-24
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

A draft counts only after people have read it. Somebody sends a chunk for review. Each role that has to decide validates it, or sends it back with a comment. When the last role has validated it, the text is locked, and it is certain who agreed to which text. Everybody sees what waits, and for whom.

This document says what the business needs. What people see is in the [review UX](../01_ux/EXPERIENCE.md). How it is built is in the [solution](../../../02_design/10_review/01_solution/solution.md).

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | Nothing counts that nobody read | Every validated chunk has a decision of each role that had to decide, with person and time |
| 2 | It is certain which text was meant | The text of a validated chunk can be read later exactly as it was validated |
| 3 | Nobody has to ask what waits | A person sees after signing in how many decisions wait for them |
| 4 | Who writes learns what to change | Every chunk that was sent back has a comment, and it stands where the text is written |
| 5 | No incomplete text is agreed to | No chunk was validated while a check of SIA failed |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Product owner | The application becomes what was wanted | Decides about vision, journeys and mockups |
| Experience designer, and the reviewer roles of later stages | Their knowledge gets in before something is built | Decide about the chunks that name their role |
| Business analyst, team member | Know at once what to correct | Write, send for review, correct |
| Somebody without an account | Is heard too | Decides outside of SIA. A reviewer enters it with both names |
| Project admin | The work does not stand still | Sees for whom a chunk waits, and gives the role to somebody |
| Auditor of a customer | Proof | Reads who validated what and when |
| Reader of RAM | Knows what is agreed and what is not | Reads what was published |

## Scope

| In | Out, and where it belongs |
|---|---|
| Sending for review, validating, sending back | Writing and correcting the text: each stage |
| Which roles decide, and decisions for another role | Giving somebody a role: `04_user-access` |
| The list of what waits, with its number in the navigation | Messages by email: `24_notification` |
| No validation while a check fails | The checks themselves: each stage. Coverage of requirements by a BRD: `11_requirement` |
| Decisions in a publish | Showing them in RAM: `07_dashboard`, `14_traceability` |
| | Scores, go and no-go: `15_quality` |

Not in the MVP: remarks at single places of a text, showing what differs from the text that was sent back, a date by which a review is due, and choosing the deciding roles on a page.

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| "I thought you had read it" | Each role that has to decide is named, and its decision has a person and a time |
| A text changes after somebody agreed to it | The last validation locks it. The next save is another revision, and has to be decided again |
| A review waits for weeks, because nobody knows of it | The number in the navigation and one list say what waits, and for whom |
| A chunk comes back without a reason | Sending back needs a comment |
| A decision waits for somebody who has no account | Another reviewer enters it, and both names are kept |
| People agree to a text that leaves something out | SIA checks it again, and does not let anybody validate it while a check fails |

```mermaid
flowchart LR
  A[Draft is saved] --> B[Send for review]
  B -- a check fails --> A
  B --> C{Each role that has to decide}
  C -- sends it back, with a comment --> D[Rework] --> A
  C -- validates --> E{All of them?}
  E -- not yet --> C
  E -- yes --> F[Validated, text is locked]
  F -- a mistake is found --> D
  F -- an input changes --> G[Needs regeneration] --> A
  C -- an input changes --> G
```

## Business requirements

Priority: **Must** means no document can be agreed on without it. **Should** means the MVP includes it, but it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-REV-01 | **Send for review:** whoever wrote a draft says that it is ready to be read | Business analyst | REV-01 | Must | After sending, the chunk is in the list of each role that has to decide, and in no other state |
| BR-REV-02 | **Decision by role:** each role that has to decide validates the chunk or sends it back | Product owner | REV-01 | Must | A chunk with two roles is validated after the second one, and not before |
| BR-REV-03 | **For somebody else:** a reviewer can enter the decision of another role | Product owner | REV-02 | Must | The decision shows who decided, in which role, and who entered it, everywhere where it is shown |
| BR-REV-04 | **Only what is complete:** a text that fails a check cannot be validated | Product owner | REV-03 | Must | For each kind of blocking problem of a stage, validating is refused, also when the page is bypassed |
| BR-REV-05 | **With a reason:** who writes learns what has to change | Business analyst | REV-04 | Must | Sending back without a comment is refused. With one, the page of the chunk shows it |
| BR-REV-06 | **Exactly this text:** a decision belongs to the text that the person read | Product owner | REV-01, GEN-06 | Must | When the text was saved in between, the decision is refused. After the last validation the text never changes |
| BR-REV-07 | **Readable:** somebody without technical knowledge can read what they decide about | Product owner | REV-01 | Must | Every heading, list and table of a saved text is shown as one, also on a phone, and nothing in it can do harm |
| BR-REV-08 | **Nothing waits unseen:** each person sees what waits for them, and what for others | Project admin | REV-05 | Must | The number in the navigation and the list equal a count by hand, for a person with no, one and two roles |
| BR-REV-09 | **Decisions stay:** it can be read later who decided what, also about an earlier text | Platform admin | REV-02 | Must | After a chunk was sent back, corrected and validated, both decisions are there with person, role, time and revision |
| BR-REV-10 | **Right people:** only a reviewer decides, and being an admin is not enough | Platform admin | ACC-01, ACC-02 | Must | A person without a reviewer role is refused each decision, also an admin, and also when the page is bypassed |
| BR-REV-11 | **Accountability:** every sending and every decision is in the activity log | Platform admin | ACT-01 | Must | Each gives one entry with person, role, run and time |
| BR-REV-12 | **In RAM:** readers see what was decided, and for which roles a chunk waits | Product owner | DSH-10, TRC-04 | Should | A publish has every decision of the run, and the roles that still have to decide |

If something has to wait, BR-REV-12 goes first.

## Business rules

Owner: the product owner for rules 04 to 15; the platform admin for rules 08, 19, 20 and 24; the business analyst for the others. Source: the feature list, the UX and the decisions of 2 January 2027.

**Sending**

- **RULE-REV-01 — What can be sent:** a chunk with the status Draft, in the active run.
- **RULE-REV-02 — Checked before:** SIA repeats the checks of the stage. While one fails, the chunk cannot be sent. Warnings stop nothing.
- **RULE-REV-03 — Who sends:** everybody who writes drafts in the project.

**Who decides**

- **RULE-REV-04 — Deciding roles:** the stage names for each chunk the roles that have to decide, at least one of the ten [reviewer roles](../../04_user-access/02_brd/BRD.md#business-rules). Vision, plan and journeys: product owner. Mockups: product owner and experience designer. The roles of the moment in which the chunk was sent count until it was decided.
- **RULE-REV-05 — All, or one:** the chunk is validated when every deciding role has validated it. It is sent back as soon as one of them does so.
- **RULE-REV-06 — Own role:** a person decides in a role that they have in this project at that moment.
- **RULE-REV-07 — For another role:** whoever has at least one reviewer role in the project can enter the decision of another deciding role, and names the person who decided, never themselves. Both names, the role and the time are kept and always shown together.
- **RULE-REV-08 — Admins:** project admin and platform admin are no reviewer roles. Without one, an admin decides nothing and enters nothing.
- **RULE-REV-09 — Own text:** a person may decide about a text that they wrote. It is shown with the decision.

**Deciding**

- **RULE-REV-10 — When:** only a chunk in review can be validated. In review or validated, it can be sent back for a deciding role, also one that has validated it.
- **RULE-REV-11 — What the person saw:** a decision based on an outdated state is not carried out. The person sees who changed the chunk or decided for the same role meanwhile, and when. The comment is not lost.
- **RULE-REV-12 — Comment:** needed for sending back, possible for validating, up to 1,000 characters.
- **RULE-REV-13 — No validation while a check fails:** SIA repeats the checks of the stage with every decision, against what is saved and confirmed at that moment. When they cannot be made, nothing is validated. Sending back is possible in both cases.
- **RULE-REV-14 — Once for each role:** a role decides once about a text that was sent. Only a validation can be followed by sending back.
- **RULE-REV-15 — One after the other:** nobody decides about several chunks with one action.

**Afterwards**

- **RULE-REV-16 — Locked:** the last validation locks the text. The next save starts a new revision.
- **RULE-REV-17 — Another text:** a save makes the chunk a draft again, in every status. Earlier decisions do not count for it, and every deciding role decides anew.
- **RULE-REV-18 — The same text again:** a text that was sent back or needs regeneration can be saved as it is when it is still right, and then sent.
- **RULE-REV-19 — Nothing is taken out:** nobody changes or deletes a decision. It goes only with its run ([RULE-RUN-19](../../02_run/02_brd/BRD.md#business-rules)). Its entry in the activity log stays.
- **RULE-REV-20 — Role taken away:** what a person decided stays valid ([RULE-ACC-10](../../04_user-access/02_brd/BRD.md#business-rules)).
- **RULE-REV-21 — An input changes:** a chunk that gets "Needs regeneration" is no longer in review. Decisions that it had do not count any more.

**Seeing it**

- **RULE-REV-22 — What waits:** each role that still has to decide about a chunk in review, and each requirement to confirm. For me: those of my own roles, and the requirements that I may confirm. Only the active run counts.
- **RULE-REV-23 — Status of a document:** Approved when all its chunks are validated, In review when at least one is in review, otherwise Draft. Nobody sets it.
- **RULE-REV-24 — In RAM:** a publish has all decisions of the run with role, both names, time and revision, and the roles for which a chunk waits. A comment is only in it when a chunk was sent back.

### Examples

| Situation | Result |
|---|---|
| A mockup needs product owner and experience designer. The product owner validates it | It stays in review, and waits for the experience designer |
| The experience designer then sends it back | Rework. The validation of the product owner stays readable, and does not count for the next text |
| Rajesh is business analyst and project admin, and enters the decision of Ravi, the product owner | Accepted. Everybody reads "Ravi Menon, product owner, entered by Rajesh V" |
| Meera is platform admin without a reviewer role, and wants to enter the same | Refused |
| Nobody has the role experience designer | The page says so. A reviewer can enter the decision of somebody who is not in the project |
| A business analyst saves the text while the product owner reads it | The decision of the product owner is refused. The chunk is a draft again |
| A requirement is replaced while the journey that names it is in review | The journey needs regeneration, and nobody can validate it |
| Two product owners decide at the same moment | The first one counts. The second one reads who was faster |
| A validated chunk of the vision is sent back, and is still right | Somebody saves it as it is. It is another revision with the same text, and is decided again |

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Who sent which chunk and revision, when, and which roles had to decide | Knowing what waits, and for whom | With the run, until it is deleted |
| Decision with role, who decided, who entered it, comment and time | Proof, and learning what to change | With the run, until it is deleted |
| Who sent and who decided | Accountability | In the activity log, also after deletion |
| The validated text | Knowing what was agreed to | With the chunk, see [GEN-06](../../../docs/feature-list.md#rules-for-every-sia-stage) |

Personal data: names of people who send and decide, also of people without an account, and what they write into a comment.

## Constraints and assumptions

- SIA cannot prove what somebody without an account decided. So it keeps who entered it.
- The checks of the stages are made by code. They find what is missing or contradicts an input, and not whether a text is right.
- SIA sends no message. Who does not open it does not learn that something waits, until `24_notification` exists.
- Vision, journeys and mockups can be reviewed from the beginning. Later stages name their roles when they are built.

## Cost and benefit

No cost has been estimated. A review uses no model and no tokens. The expected benefit is that a misunderstanding costs one comment and not a finished part of an application, and that an approval can be shown to an auditor.

## Traceability

The coding lane fills in tests and tickets. This capability also brings the parts of other rules that waited for it: reviews in [RULE-RUN-07 and RULE-RUN-19](../../02_run/02_brd/BRD.md#traceability), and [BR-ACC-04](../../04_user-access/02_brd/BRD.md#business-requirements).

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-REV-01 | 01 to 03 | REV-01 | [The card](../01_ux/EXPERIENCE.md#the-card-on-the-page-of-a-chunk) | [Sending](../../../02_design/10_review/01_solution/solution.md#sending) | | |
| BR-REV-02 | 04, 05, 10, 14 | REV-01 | [Which roles decide](../01_ux/EXPERIENCE.md#which-roles-decide) | [Deciding](../../../02_design/10_review/01_solution/solution.md#deciding) | | |
| BR-REV-03 | 07, 09 | REV-02 | [The form](../01_ux/EXPERIENCE.md#the-form) | [Deciding](../../../02_design/10_review/01_solution/solution.md#deciding) | | |
| BR-REV-04 | 02, 13 | REV-03 | [Review of a chunk](../01_ux/EXPERIENCE.md#review-of-a-chunk) | [Checks](../../../02_design/10_review/01_solution/solution.md#checks) | | |
| BR-REV-05 | 12 | REV-04 | [After a decision](../01_ux/EXPERIENCE.md#after-a-decision) | [Deciding](../../../02_design/10_review/01_solution/solution.md#deciding) | | |
| BR-REV-06 | 11, 15 to 18, 21 | REV-01, GEN-06 | [When something changes](../01_ux/EXPERIENCE.md#when-something-changes-meanwhile) | [Which decisions count](../../../02_design/10_review/01_solution/solution.md#which-decisions-count) | | |
| BR-REV-07 | 15 | REV-01 | [Review of a chunk](../01_ux/EXPERIENCE.md#review-of-a-chunk) | [Showing a text as a document](../../../02_design/10_review/01_solution/solution.md#showing-a-text-as-a-document) | | |
| BR-REV-08 | 22, 23 | REV-05 | [Section review](../01_ux/EXPERIENCE.md#section-review) | [What waits](../../../02_design/10_review/01_solution/solution.md#what-waits) | | |
| BR-REV-09 | 17, 19, 20 | REV-02 | [Section review](../01_ux/EXPERIENCE.md#section-review) | [Data](../../../02_design/10_review/01_solution/solution.md#data) | | |
| BR-REV-10 | 03, 06, 08 | ACC-01, ACC-02 | [Who can do what](../01_ux/EXPERIENCE.md#who-can-do-what) | [Features](../../../02_design/10_review/01_solution/solution.md#features) | | |
| BR-REV-11 | 07, 19 | ACT-01 | [Section review](../01_ux/EXPERIENCE.md#section-review) | [Activity](../../../02_design/10_review/01_solution/solution.md#activity) | | |
| BR-REV-12 | 24 | DSH-10, TRC-04 | – | [In a publish](../../../02_design/10_review/01_solution/solution.md#in-a-publish) | | |

## Open questions

| No. | Question | Used for now | Owner | Blocks |
|---|---|---|---|---|
| 1 | Are these the right roles for the documents that exist: product owner for vision, plan and journeys, product owner and experience designer for mockups? | As in RULE-REV-04 | Rajesh Verma | Nothing. The stage names them in one place |
| 2 | Does somebody sign a whole document in addition, for example the sponsor for the vision? | No. A document is approved when all its chunks are validated | Rajesh Verma, with the design of `15_quality` | The gate of a stage |
| 3 | When does [step 2 of user access](../../../02_design/04_user-access/01_solution/solution.md#order-of-building) come, with the pages for inviting people and giving roles? Until then nobody can get a reviewer role on a page | After `10_review`. Everything is built and tested, and a real team can only use it then | Rajesh Verma | The first real review |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | RULE-REV-07 and RULE-REV-08: a reviewer may enter the decision of another role, an admin without a reviewer role may not. The document itself is approved with its pull request | 2 Jan 2027 |
