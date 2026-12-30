---
title: "Run UX"
capability: 02_run
status: final
created: 2026-12-25
updated: 2026-12-30
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../01_project/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Run UX

How a run is started, followed, compared, published and deleted in SIA. It covers RUN-01 to RUN-11.

A run is one attempt at turning the idea of a project into documents. The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/runs). The screens are in [mockups/run.js](mockups/run.js).

## Screens

| Screen | Address | Purpose | Covers |
|---|---|---|---|
| Runs | `#/projects/<code>/runs` | First page of a project: every run, newest first, with its actions | RUN-01, RUN-02, RUN-03, RUN-08, RUN-09, RUN-10 |
| Run page | `#/projects/<code>/runs/<run>` | Documents, chunk cards, configuration and recent activity of one run | RUN-04, RUN-05, RUN-06, RUN-08 to RUN-11 |
| Read a document | `#/projects/<code>/runs/<run>/read/<document>` | The whole text of one document, chunk by chunk with status. Read only, also in an inactive run | RUN-04 |
| Compare | `#/projects/<code>/runs/compare/<run>/<run>` | Two runs side by side | RUN-07 |

The code of the project is in every address, because each project has a RUN-003. The mockup has shorter addresses, because it shows one project at a time.

How RAM shows a published run is designed in `07_dashboard`.

## Who can do what

| Action | Team member | Project admin |
|---|---|---|
| See, open and compare runs | Yes | Yes |
| Work on documents of the active run | Yes, as their role allows | Yes, as their role allows |
| Start, activate, deactivate | No | Yes |
| Publish | No | Yes |
| Delete | No | Yes |

Starting, activating and publishing change what the whole team or the readers of RAM see, so they need a project admin. Buttons a person cannot use are not shown. A line under the list says who can. A platform admin can do what a project admin can.

## Run rules

- A project has one active run or none. Starting or activating a run deactivates the other one. Nothing in it is lost.
- A new run needs a purpose of up to 200 characters. It starts empty, with the configuration in force at that moment.
- Numbers go up from RUN-001 in each project. The number of a deleted run is not used again, so an earlier record never points to another run.
- Drafts are saved into the active run only. Without an active run the save pair is off and says why.
- Documents of an inactive run can be read, not changed.
- When a project is archived, its active run is deactivated. Its runs can still be read, from the page of the project. None can be started, activated, published or deleted until it is restored.

## Runs

- Columns: run, purpose, status, started, documents, chunks validated.
- The run that RAM shows has the tag "In RAM". It is not always the active run.
- Actions at the end of the row: "Deactivate" for the active run, "Activate" and "Delete" for the others.
- "Compare" turns on when two runs are ticked. The other boxes are then off.

## Run page

From top to bottom:

1. **Actions.** Active run: "Open in RAM" if RAM shows it, "Deactivate" and "Publish". Inactive run: "Delete run" and "Activate".
2. **Notices** that apply: archived project, no active run or this one not active, no-go in RAM, not published, configuration changed.
3. **Summary:** status, who started it and when, chunks validated, last published with the number of changes since. Otherwise "Not published yet", or that this run is not in RAM when an earlier publish of it can have been replaced, and what RAM shows.
4. **Documents:** one card each with id, revision and its chunks. A chunk of the active run opens its page, as soon as its stage has one. "Read" opens the whole document, in every run. A line on the card says when its file is not in the output folder yet, could not be written, or was changed by hand and is left alone. The open questions of a document stand at its end. They are not drawn in the mockup.
5. **Configuration:** project profile, compliance packs, models and routing, each when the run started and now, marked "Changed" or "Same". Models and routing are there once they can be configured. A plain save of the project counts as a change, so the date is shown too. A line explains "Same" with two revisions, and "Changed" with the same date twice.
6. **Recent activity:** the latest eight entries, and a link to all entries of this run in [Activity](../../03_activity-log/01_ux/EXPERIENCE.md#activity-in-sia).

What needs another capability comes with it, for example "Open in RAM", the notice about a no-go and the link to all activity: see [what waits](../../../02_design/02_run/01_solution/solution.md#order-of-building).

## Publishing

- "Publish" asks first. It lists the documents, and says how many chunks are validated, how many are not, how many have no text yet, and which run it replaces in RAM.
- It is off when there is nothing to publish: no document yet, or no change since the last time. The summary says which.
- RAM shows one run of a project at a time: the one published last.
- While another run of the project is being published, "Publish" is off and says which one.
- If publishing fails, a red notice on that run says what RAM still shows, also when the run is not active any more. "Try again" is there for whoever can publish the run now. Nothing is published in part.

## Deleting

- Deletes the documents and reviews of the run, also in the output folder. The dialog gives the number of documents, says what stays, and that it cannot be undone. Afterwards comes the list of runs.
- Files of an earlier publish of this run are removed from the exchange folder too. Backups keep the text for up to 30 days.
- A file that someone changed by hand stays, and the page names it. When SIA cannot look at the files, the page says that instead.
- Activity and usage records stay.
- An active run cannot be deleted. Neither can a run that RAM shows: another run is published first. While a run is being published, none can be deleted. Such a run has no button, and a line under the list or the summary says why.

## Comparing

- The lower number is always on the left.
- **At a glance:** purpose, status, start, documents, chunks validated, tokens and cost, and the configuration each run started with. Tokens and cost are there once they are measured, and shown to internal roles only (USE-07).
- **Chunks:** by document, each marked "Same text", "Different text", "Text only in RUN-003" or "No text to compare". Opening one shows both texts and statuses side by side.
- "Hide chunks with the same text" leaves the differences. A document without any then says "Every chunk has the same text."
- A part of the configuration that a run does not have says "Not recorded".
- With the same run twice in the address the page says "Nothing to compare".
- "Usage" reads as on the page of the run, for example "7,303 tokens, $0.06, estimated", see [usage](../../06_usage/01_ux/EXPERIENCE.md#words).
- Scores are not here. They belong to RAM.
- Nothing can be changed or copied from one run to the other on this page.

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Empty | "No runs yet", with "New run". A team member reads that a project admin starts it |
| Loading, load error, no approved project | As in the foundation |
| No active run | A notice on Runs and on every run; the save pair on every draft is off |
| Run or document not found | "This run does not exist, or you cannot open it", with a link to the runs. Not drawn in the mockup |
| Project not approved yet | Only with its address: a notice that its first run can start after the approval. Not drawn in the mockup |
| No-go in RAM | A notice on the active run |
| Publish failed | A red notice on the run that was not published, active or not |
| RAM may show a later publish than SIA knows, after a restore | A notice on Runs and on every run: "Publish again." Not while the project is archived. Until then no run of the project can be deleted, and neither the summary nor the question of "Publish" says what RAM shows. Not drawn in the mockup |
| Archived project | A notice that the project is archived. Everything can be read and compared, and nothing can be changed. Not drawn in the mockup |
| As team member | No run actions and no Configuration menu |
| Someone else changed the run | The action is not carried out. A notice says who did what and when, and the page shows the new status. When the run was deleted, its page says "not found". Not drawn in the mockup |

## Key flow: Rajesh tries a second approach

1. Rajesh, a project admin, selects "New run". The dialog says RUN-003 will be deactivated and nothing in it is lost.
2. Rajesh writes the purpose and starts RUN-004. The team now saves into it. RAM still shows RUN-003.
3. After some days Rajesh ticks both runs and selects "Compare".
4. **Key moment:** Rajesh hides the chunks with the same text and reads only what differs, side by side.
5. RUN-004 is better. Rajesh opens it and publishes. The dialog says that it replaces RUN-003 in RAM.

If it fails: RUN-003 was better. Rajesh activates it again, and the team goes on where it stopped.

## Decisions

Made by Rajesh Verma on 25 December 2026.

| Decision | Described in |
|---|---|
| Only a project admin or a platform admin starts, activates, deactivates, publishes and deletes runs | [Who can do what](#who-can-do-what) |
| A run that RAM shows cannot be deleted. Another run is published first | [Deleting](#deleting) |
| A new run starts empty | [Run rules](#run-rules) |
| On 26 December 2026: every document has a "Read" link, also in an inactive run | [Run page](#run-page) |
| On 29 December 2026: the address of a page has the code of its project | [Screens](#screens) |
| On 29 December 2026: older published files go with the run, and after a restore a run is published again before anything is deleted | [Deleting](#deleting), [States](#states) |
| On 30 December 2026: a stage may offer to take over earlier answers in a new run, never a document | [Vision](../../05_vision/01_ux/EXPERIENCE.md#a-new-run) |

## Open questions

They are kept in the [BRD](../02_brd/BRD.md#open-questions).
