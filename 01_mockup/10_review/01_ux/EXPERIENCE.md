---
title: "Review UX"
capability: 10_review
status: final
created: 2027-01-02
updated: 2027-01-02
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../02_run/01_ux/EXPERIENCE.md
  - ../../04_user-access/01_ux/EXPERIENCE.md
  - ../../09_discovery/01_ux/EXPERIENCE.md
  - ../../../docs/feature-list.md
---

# Review UX

How a draft gets to the people who have to read it, how they validate it or send it back, and how everybody sees what waits. It covers REV-01 to REV-05.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md), the page of a chunk from the [vision](../../05_vision/01_ux/EXPERIENCE.md#the-draft). They are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/review). The screens are in [mockups/review.js](mockups/review.js). The review of a chunk of the BRD stands for every stage.

## Screens

| Screen | Address | Purpose | Covers |
|---|---|---|---|
| Section review | `#/projects/<code>/runs/<run>/review` | What waits for me, for others, what is not ready, and what was decided | REV-05 |
| Review of a chunk | `#/projects/<code>/runs/<run>/review/<document>/<chunk>` | Read the text, see what SIA checked, decide | REV-01 to REV-04 |
| The card "Review" | On the page of every chunk | Send for review, and see how far it is | REV-01, REV-03 |

"Section review" is in the navigation under Work and leads to the active run. Without one, the page says so and links to Runs. The mockup has shorter addresses.

## Who can do what

| Action | Who |
|---|---|
| Read every review | Every role in the project |
| Send a chunk for review | Sponsor, product owner, business analyst, experience designer, team member, project admin, platform admin |
| Validate or send back in the own role | Whoever has a role that has to decide about this chunk |
| Enter what somebody else decided | Everybody with at least one reviewer role in the project. An admin without one cannot |

## Which roles decide

Each chunk names the roles that have to validate it. It is validated when all of them did.

| Document | Roles |
|---|---|
| Vision | Product owner |
| Plan and journeys | Product owner |
| Mockups | Product owner and experience designer |
| Later stages | The stage names them, also different ones for its chunks. In the mockup: chunk A of the BRD product owner and business analyst, chunk C business analyst and dev lead |

Who has the role stands beside it. When nobody has it, the page says "Nobody has this role".

## The way through

1. **Draft.** Somebody saves a text. At the end of its page the card "Review" has the button "Send for review".
2. **In review.** The chunk is in Section review, for each role that has to decide.
3. **Read and decide.** Each role validates it, or sends it back with a comment.
4. **Validated** after the last role. The text is locked. Or **Rework** as soon as one role sent it back.
5. Somebody saves a new text, or the same one again when it is still right, and sends it once more. Then **all** roles decide again, because it is another text.

## The card on the page of a chunk

It stands between the text and the save pair.

| Status | What the card says |
|---|---|
| Not started | It can be sent for review once it has a text |
| Draft | Who has to validate it, and "Send for review" |
| In review | For whom it waits, and that a new save makes it a draft again. "Open the review" |
| Validated | By whom, and "See who decided" |
| Rework | That it was sent back, with "See what was said". The comment itself stands above the steps |
| Needs regeneration | It can be sent after it was saved again |

- "Send for review" asks nothing first. A new save takes it back.
- **It is off** with its reason while a typed text is not saved, a check fails, no run is active, or the person only reads.
- There is no button to take a chunk back. Whoever wants to change the text saves it, and that is enough.

## Section review

From top to bottom:

1. **Three figures:** what waits for me, all that waits, and how many chunks of the run are validated. The first two count reviews and requirements to confirm.
2. **Waiting for you:** chunks that one of my own roles still has to decide.
3. **Waiting for others:** the same for every other role, with who has it. A reviewer can open them too and enter a decision.
4. **Requirements to confirm,** the first 20, from the [expectations](../../09_discovery/01_ux/EXPERIENCE.md#is-this-what-you-meant). They are decided there, so each line only leads to them.
5. **Not ready for a review:** drafts, chunks that were sent back, with the comment, and those that need regeneration, with the reason.
6. **Documents** with their status, which follows from their chunks.
7. **Decided so far,** the newest first, 50 on a page. Nothing is ever taken out of it.

A chunk that has no text yet is not listed. The page of the [run](../../02_run/01_ux/EXPERIENCE.md#run-page) has it.

**The number in the navigation** reads "2 of 4": two decisions wait for me, four in all. Each role of a chunk counts once, and each requirement to confirm. "0 of 4" means that nothing waits for me. When nothing waits at all there is no number.

## Review of a chunk

Three parts, in the order in which they are needed.

1. **Read it.** Who wrote the text and who sent it, both with the time. Then the text as a document, with headings, lists and tables, so nobody has to read signs such as `|`. "Show the text as it was saved" has exactly the saved one. A mockup stands in its [frame](../../09_discovery/01_ux/EXPERIENCE.md#mockups), with the links of its actions beside it. Open questions of this chunk stand below the text.
2. **What SIA checked.** The checks of the stage, made again when the page opens: blocking problems first, then warnings, then what passed.
3. **Decide.** Each role with its decision, or "Waits". Then the form.

Below stand the earlier decisions about this chunk, also those about an earlier text. So whoever sent it back can see whether the comment was followed.

### The form

- **"Decide as"** has all deciding roles. My own role is chosen, if it has not decided yet. A role that has validated can only send back, and the page says so.
- **Another role:** the field "Who decided?" appears, filled in with the person who has the role. It can be changed, because that person does not need an account. It is needed, and the own name is refused.
- **The comment** is needed for "Send back" and optional for "Validate".
- **"You also wrote this text"** stands there when it is so. The person can decide, and everybody can see it.
- **"Validate" is off** while a check fails. The problem stands above, and "Send back" works.
- There is no button that validates several chunks at once. Each text is opened before somebody decides about it.

A typed comment comes back after a reload, as every typed text in SIA.

### After a decision

- **Validated, and another role still has to:** the chunk stays In review. The message names who is left.
- **Validated by all:** the status is Validated, and the text is locked. The next save starts a new revision.
- **Sent back:** the status is Rework at once. Nobody else has to decide any more. The comment stands on the page of the chunk.
- **A validated chunk can be sent back too,** with the same form without "Validate", also for another role. Its text stays as it was validated until somebody saves.

## When something changes meanwhile

- **Somebody saves a new text** while a chunk is in review: it is a draft again. Decisions about the earlier text stay in the list and no longer count.
- **An input changes:** the chunk gets "Needs regeneration", as in every stage. It leaves the lists that wait and stands under "Not ready for a review" with the reason.
- **A check fails now** although it passed when the chunk was sent: it stays in review, and cannot be validated.
- **The run is deactivated, or the project archived:** everything can be read, and nothing decided.
- **A person loses a role:** what they decided stays.

## Words

| Say | Not |
|---|---|
| Validate, send back | Approve, reject. "Approved" is for documents and projects |
| Sent back | Rejected |
| Waits for the product owner | Pending |
| Entered by Rajesh V | On behalf of, in a list. It leaves open who of the two decided |

**A document** is "Approved" when all its chunks are validated, and "In review" when at least one is in review. There is no second signature for it. See the [open questions](../02_brd/BRD.md#open-questions).

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Empty | "Nothing waits for a review", with how a chunk gets here. Earlier decisions stand below when there are any |
| Loading, load error, no approved project | As in the foundation |
| No active run, an inactive run, an archived project | Everything can be read. There is no form, and a notice says why |
| Cannot save here | A person without a reviewer role reads who can give one |
| A check fails now | The problem first. "Validate" is off, "Send back" is on |
| Nobody has the role | It says so beside the role. Another reviewer can enter the decision and has to name who decided |
| Changed by someone else | "Ravi Menon saved this chunk in the meantime, so nothing was done." The typed comment stays |
| The same role was decided meanwhile | "Ravi Menon validated this as product owner in the meantime." The page shows the new state. Not drawn in the mockup |
| Not in review | The text and the decisions, and why nobody can decide now, with a link to the page of the chunk |
| The chunk left its document, or does not exist | "This chunk does not exist, or you cannot open it", with a link to Section review. It also happens when a journey left the plan. Its decisions stay in the list |
| The checks cannot be made | For example because the library is not loaded. The notice says it, and "Validate" is off. Not drawn in the mockup |

## Phone and keyboard

- Reading and deciding work fully on a phone. A reviewer often has nothing else at hand.
- Tables scroll inside the page. The form stands below the text and is never in front of it.
- After a decision the focus is on the title, and the message is read out.
- A field with a mistake gets the focus and says what is missing.

## Key flow: a chunk gets validated

1. Rajesh, a business analyst, saves chunk C of the vision and selects "Send for review". The card says that the product owner has to decide.
2. Ravi, the product owner, opens SIA. The navigation says "1 of 1".
3. Ravi opens the chunk, reads the features as a table, and misses one. Ravi writes what has to change and sends it back.
4. Rajesh reads the comment on the page of the chunk, corrects the text, saves it and sends it again.
5. Ravi opens it. Below the form stands the own comment of before.
6. **Key moment:** Ravi validates. From now on it is certain which text was meant: it is locked, with name, role and time.
7. Later Rajesh saves chunk D. The notice "Chunk C is not validated yet" is gone.
8. The mockup of a screen needs the experience designer, who has no account. Ravi enters the decision and names Nina Park. Everybody can read both names.

If it fails: a requirement that a journey names is replaced while the journey waits for its review. The journey gets "Needs regeneration" and leaves the list, with the reason. Nobody validates an outdated text.

## Decisions

Made by Rajesh Verma on 2 January 2027.

| Decision | Described in |
|---|---|
| Whoever has at least one reviewer role in the project may enter the decision of another role, and names who decided. An admin without a reviewer role cannot | [Who can do what](#who-can-do-what) |

Decided with this design, and reported with its pull request. They answer questions 4 to 7 of the [foundation](../../00_foundation/open-questions.md):

| Decision | Described in |
|---|---|
| "Send for review" stands on the page of every chunk. Only a chunk in review can be validated | [The card](#the-card-on-the-page-of-a-chunk) |
| A person may validate a text of their own. Everybody sees it | [The form](#the-form) |
| The number in the navigation has mine first, and all behind it | [Section review](#section-review) |
| A new text needs all decisions again | [The way through](#the-way-through) |
| The text is shown as a document, not with the signs of Markdown | [Review of a chunk](#review-of-a-chunk) |
| No tick box "I have read this": it proves nothing. The form stands below the text instead | [The form](#the-form) |

## Open questions

They are kept in the [BRD](../02_brd/BRD.md#open-questions).
