---
title: "Vision UX"
capability: 05_vision
status: final
created: 2026-12-30
updated: 2026-12-30
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../02_run/01_ux/EXPERIENCE.md
  - ../../../docs/feature-list.md
---

# Vision UX

How a person describes an idea in everyday words, and how SIA turns it into a vision document. It covers VIS-01 to VIS-05.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/vision). The screens are in [mockups/vision.js](mockups/vision.js).

## Screens

Every address begins with `#/projects/<code>/runs/<run>`, because the answers and the draft belong to a run. The mockup has shorter addresses.

| Screen | Address | Purpose | Covers |
|---|---|---|---|
| Vision canvas | `/vision` | How far everything is, the next step, and the open questions | VIS-01, VIS-04 |
| Questions | `/vision/questions`, `/vision/questions/Q12`, `/vision/questions/volumes` or `/vision/questions/later` | One question at a time, the volume table, and what was answered later | VIS-01, VIS-02 |
| What is missing | `/vision/missing` | Prompt, answer, and up to 4 questions with recommended answers | VIS-03 |
| Chunk | `/vision/A` to `/vision/E` | Prompt, answer, check, questions, text, save | VIS-04 |
| For the next stage | `/vision/context` | What stage 1 gets from the vision | VIS-05 |

The navigation has "Vision canvas" under stage 0. It leads to the active run. Without one, the page says so and links to Runs.

## Who can do what

| Action | Sponsor, product owner, business analyst, team member, project admin, platform admin | Every other role in the project |
|---|---|---|
| Read answers, draft, open questions and context | Yes | Yes |
| Answer, ask what is missing, copy a prompt, save a chunk, change an open question | Yes | No |

The page says who can write when somebody cannot.

## The way through

1. **Questions.** 20 questions in 7 steps, in any order and over several days.
2. **Volumes.** A table after the last question about size.
3. **What is missing.** Optional, and as often as wanted.
4. **Draft.** Five chunks. Each is saved on its own.
5. **Open questions.** What nobody can answer yet, with the answer used for now.

The overview shows these steps from top to bottom, each with what is done and one button that leads on.

## Questions

- One question on the page, with an example. "Needed" stands at the seven that the draft cannot do without: Q01, Q02, Q04, Q09, Q10, Q12 and Q13.
- The steps are above, each with the number of its answers. They are folded, so the question comes first, also on a phone.
- "Back" and "Next" move through the questions without asking to save. All answers of the canvas are one text for the save pair, and typed text comes back after a reload.
- "Does not apply" is offered for Q07, Q08 and Q15. It counts as an answer.
- **What the project already says** stands under an empty field of Q01, Q04, Q05 and Q06, with "Use this". SIA never fills it in by itself.
- Nothing is needed for saving. What is still needed for the draft stands on the overview, each with a link.

## Volumes

- Seven rows are prepared. Each can be removed, and more can be added. The id of a removed row is not used again.
- Columns: what, who or which, normal in the first year, busiest, when is it busiest. Figures are whole numbers.
- One growth rate for all rows, 15% a year at first.
- **Five years** appear under the table while a person types, for each row with a normal figure. SIA calculates them from the figure of the first year.
- Q13 also counts as answered when "Registered users" has a normal figure.
- When the busiest figure is below the normal one, a line under the table says so. It can be saved.

## What is missing

1. Copy the prompt and run it in an assistant. The page says that this text leaves SIA.
2. Paste the whole answer and select "Read the answer".
3. Up to 4 questions appear, each with the section it belongs to and a recommended answer. Keep it, change it, or empty the field to skip.
4. "Use these answers" adds them to the answers of the canvas.

- "Nothing important is missing" is a result too, and leads to the draft.
- The prompt is made from the saved answers. With unsaved ones the page asks to save first.
- Earlier answers can be corrected or removed at the end of the questions, under "Answered later". Not drawn in the mockup.
- What was pasted and typed here stays in the browser until it is used or discarded. Leaving the page asks nothing, so a person can look something up in the answers and come back.

## The draft

A chunk page has the [steps of the foundation](../../00_foundation/EXPERIENCE.md#the-chunk-page), with these differences:

- **Copy and paste** is built. **SIA asks a model** and the suggested model come with story 46, see [configuration](../../08_configuration/01_ux/EXPERIENCE.md#the-answer-of-a-model). The mockup has them already.
- Until then there is no suggested model. The prompt shows its size and the compliance packs with a rule for the vision.
- **Which model gave the answer** can be chosen beside the pasted answer, on the page "What is missing" too, see [usage](../../06_usage/01_ux/EXPERIENCE.md#naming-the-model). It is built with story 41.
- **The text can be corrected by hand** before saving, also later without a new prompt. "Check the text" checks it at once, and saving checks it again. After a blocking problem the save pair stays off until a check has passed.

| Chunk | Sections | Needs first |
|---|---|---|
| A | §1 to §4: document control, introduction, vision statement, business domain and context | – |
| B | §5 to §7: objectives, products and services, market | – |
| C | §8 and §9: users, key features | Text of B |
| D | §10: volumes and growth | – |
| E | §11 to §16: expectations, constraints, scope, risks, forward traceability, open questions | Text of B and C |

**Checks**

| Result | Example |
|---|---|
| Blocking | A section is missing. A volume differs from the table. A feature names a goal that does not exist. The end of the answer is missing, so it was not copied completely |
| Warning | An AI tool is named. An answer changed after the prompt was made. Something from the template was not replaced |
| Passed | All 3 volumes and their five years are as typed |

**Questions that came back** have three choices: use the answer, keep it as an open question, or leave it out. "Add my answers and ask again" adds the used ones to the canvas and makes a new prompt. Open questions are kept when the chunk is saved, at most 4 in one save. When the assistant asks the same again, the first decision counts. While an answer is to be used and was not added yet, the save pair is off and says so.

**After saving** the next chunk opens. After the last one the overview opens.

## When something changes

- **An answer or a volume:** chunks that used it get "Needs regeneration". Before saving, the page names them: "Chunks B and E will need regeneration." This line is not drawn in the mockup. Their text stays.
- **Goals, users or features:** chunks that name them get the same status when an id or a name changed. Another wording around them changes nothing.
- The chunk page gives the reason, for example "The answer to Q09 changed after it was drafted."
- A person can draft the chunk again, or save the text as it is when it is still right. Both make it a draft again.

## Open questions

- The table stands on the overview: id, question, answer used for now, what it blocks, who answers.
- When somebody else changed the question meanwhile, the dialog stays open with the typed text and shows what is "Saved now". Saving again replaces it.
- "Change" opens a dialog. "This is the final answer" closes the question. It stays in the list with its answer.
- What has no owner or does not say what it blocks is shown as such.
- They also stand at the end of the document where it is read, in its file, and in RAM after the next publish.

## A new run

When an earlier run has answers and this one has none, the overview offers "Take over the answers of RUN-002". It copies answers, volumes and what was answered later, never the draft. The earlier run stays as it is.

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Empty | "No answers yet", with "Start with the questions", and the offer to take over earlier answers |
| Loading, load error, no approved project, no permission | As in the foundation |
| No active run | A notice with a link to Runs. Everything can be read, and the save pair is off and says why |
| The run was deactivated while somebody typed | The same notice. The typed text stays in the browser and can be saved when the run is active again |
| This run is not the active one, or the project is archived | The same as on the page of the run. Everything can be read. Not drawn in the mockup |
| Cannot save here | A role that only reads. The fields can be read, not changed |
| Nothing can be saved now, and nothing was typed | The same. Text that was typed before can be typed on |
| No vision template | An installation that has not imported the library yet. The page says who can do it |
| Some answers are still missing | A chunk page names them, each with a link |
| Chunk B or C has no text | Chunk C or E says which one comes first. Not drawn in the mockup |
| Blocking problem | Listed first, with how to correct it. The save pair is off |
| Needs regeneration | The reason above the steps |
| Locked revision | After a validation. The save pair says which revision it starts |
| Save failed | A red notice. The text stays |
| Unsaved text is back | A notice with its time and "Discard" |
| Changed by someone else | Nothing is saved. The page names person and the answers that differ, with "Use the saved version" and "Keep my text" |
| Somebody else saved another text of the chunk | Both texts side by side, with "Use the saved version" and "Keep my text". After a refused save the page names the person. After a reload it only says that the text was changed |
| Somebody else removed what was changed here | The page names it as "Removed". The typed text stays above the questions as "Text without a place", to be copied to another place, until the person removes it |

## Phone and keyboard

- SIA is mainly used on a desktop computer. Answering, reading and open questions work fully on a phone.
- The volume table scrolls sideways inside its card. Copying prompts is possible on a phone, but not the main use.
- Everything works with the keyboard. After "Next" the focus is on the title of the page, and the question is read out with its field. After "Read the answer" it is on the heading of the check.
- The progress says its figures in words too.

## Key flow: Rajesh describes an idea

1. Rajesh opens "Vision canvas" in a new run and takes over nothing, because it is the first one.
2. Rajesh answers the questions, uses what the project already says, and saves. Q08 stays empty.
3. In the volume table Rajesh enters 330 users and sees the five years: 330, 380, 436, 502, 577.
4. "Ask me what is missing" brings two questions. Rajesh corrects one recommended answer and uses both.
5. Rajesh drafts chunk A to E. In chunk D the check names a figure that differs from the table. Rajesh corrects it.
6. **Key moment:** the vision has 16 sections, and every figure in it is one that Rajesh typed.
7. Rajesh changes a goal. Chunks B and E say that they need regeneration, and why.
8. Rajesh publishes the run. RAM gets the vision with its open questions.

If it fails: the run was deactivated while Rajesh typed. The page says so, the text stays, and Rajesh saves it when the run is active again.

## Decisions

Made by Rajesh Verma on 30 December 2026.

| Decision | Described in |
|---|---|
| Only copy and paste until SIA can call a model | [The draft](#the-draft) |
| Answers belong to the run. A new run can take over the answers of an earlier one | [A new run](#a-new-run) |
| A changed answer marks the chunks that used it | [When something changes](#when-something-changes) |
| Nothing is validated before `10_review`. "Continue anyway" is there | [The draft](#the-draft) |
| AI tool names are always a warning and never block | [The draft](#the-draft) |
| Six roles write, everybody in the project reads | [Who can do what](#who-can-do-what) |
| SIA is mainly used on a desktop computer | [Phone and keyboard](#phone-and-keyboard) |

## Open questions

They are kept in the [BRD](../02_brd/BRD.md#open-questions).
