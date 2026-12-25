---
title: "Project setup UX"
capability: 01_project
status: draft
created: 2026-12-25
updated: 2026-12-25
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../../docs/feature-list.md
  - ../../../docs/reference/ref-notes/SIA-Page-Component-Reference.md
---

# Project setup UX

How a project is created, described, approved and changed in SIA. It covers PRJ-01 to PRJ-12.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/setup) and choose Project setup. The screens are in [mockups/project.js](mockups/project.js).

## Screens

| Screen | Address | Purpose | Covers |
|---|---|---|---|
| Project list | `#/setup` | Every project with code, customer, domain, status and revision; "New project" | PRJ-10, PRJ-12 |
| Project page | `#/setup/<code>` | One form for the whole project, its approval and the configuration in force | PRJ-01 to PRJ-09, PRJ-11, PRJ-12 |
| New project | `#/setup/new` | The same form, empty | PRJ-10 |
| Project selector | Left navigation | Approved projects only | PRJ-12 |

RAM has no screen for this capability. It shows an approved project after its first publish.

## The form

| Part | Field | Rule |
|---|---|---|
| 1. Your idea | Title | Needed to save. Up to 80 characters. No two projects have the same title |
| | Short description | Up to 500 characters |
| | Customer | Used in the usage log |
| | Project code | Three letters, suggested from the title. Unique. Fixed after the first save, because every document id starts with it |
| 2. Business domain | Primary and secondary | Suggested, then chosen by a person. The secondary is optional and differs from the primary |
| | Sub-domains | Ticks that belong to the chosen domains, and a field for others |
| 3. Regions, data and compliance | Regions, sensitive data | Any number. "None of these" clears the other data types |
| | Compliance packs | See [Suggestions](#suggestions) |
| 4. Folders | Application repository, SIA output folder | Entered once, then checked. See [Folder check](#folder-check) |

Only the title and code are needed to save, so an idea can be kept early.

## Suggestions

SIA suggests and a person decides. Every suggestion says why.

- **Domain:** SIA looks for known words in the title and description, on the server and without a model. It names the words it found. Nothing changes until the person selects "Use suggestion".
- **Pack:** suggested when a domain or a data type matches, and the region matches. If no region is chosen yet, the pack is marked "check the region".
- A suggested pack is ticked. If a person removes the tick, SIA does not set it again.
- A saved pack that no longer matches stays ticked, under "Chosen earlier, no longer suggested".
- ISO 27001, TOGAF and SAFe are offered to every project and are never ticked by SIA.
- A notice names what no pack covers yet.

## Folder check

The folders are on the computer where the SIA server runs, so a person enters the path. "Check folders" gives one line for each folder:

| Blocked when | Why |
|---|---|
| The path is not complete | The server cannot guess the start |
| The repository is the platform's own folder | An application never mixes with the platform |
| Another project uses the repository | One application has one repository |
| The output folder is the repository itself | SIA may only write in a folder of its own. A folder inside the repository is fine |
| The server cannot reach or read it | Shown with what to check |

Changing a path clears the result. The project can be saved without a passed check, but not sent for approval.

## Approval

| Status | Who acts | What they can do |
|---|---|---|
| Draft | Project admin | Change, save, "Send for approval" once everything is filled in and saved |
| In review | Project admin | "Withdraw". The form is locked |
| In review | Platform admin | "Approve project", or "Send back" with a comment |
| Approved | Project admin | Change and save. The approved revision is locked, so the first save starts the next one |

- Needed before sending: description, customer, primary domain, a region, the data types and a passed folder check. The page lists what is missing.
- A project that is sent back is a draft again and shows the comment.
- The platform admin sees the number of waiting projects in the navigation.

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Empty | "No projects yet", with "New project" |
| Loading, load error | As in the foundation |
| No permission | A team member is told to ask a project admin |
| No approved project | The selector is off; Project setup still works |
| Folder problem | The check says that the server cannot reach the folder |
| Save failed | A red notice. What was typed stays |
| Unsaved changes | Leaving the page or changing the project asks first |

## Key flow: Asha sets up a new application

1. Asha, a project admin, selects "New project" and types a title. SIA suggests a code.
2. Asha writes one sentence. SIA suggests a domain and names the words it found. Asha accepts.
3. Asha ticks the region and the data types. The matching packs appear with their reasons.
4. Asha enters the two folders and checks them. One path is already used by another project; Asha corrects it.
5. Asha saves r0.1 and sends the project for approval.
6. Meera, a platform admin, opens it and approves it.
7. **Key moment:** the project appears in the project selector, and Asha starts its first run.

If it fails: Meera sends it back with a comment. Asha sees the comment at the top of the page, corrects the project and sends it again.

## Shared parts this capability added

| Part | Where |
|---|---|
| Question before leaving with unsaved changes | `theme/shell.js` |
| Tick lists, locked fields | `theme/layout.css` |
| The project selector changes the project | `theme/shell.js` |

## Open questions

| No. | Question | Used for now | Owner | Needed before |
|---|---|---|---|---|
| 1 | Does a change to an approved project need a new approval? | No. The run warns that the configuration changed (RUN-05) | Rajesh Verma | The BRD |
| 2 | May a platform admin approve a project they created? | Yes. The activity log shows it | Rajesh Verma | The BRD |
| 3 | The project code was part of the old page but is not in the feature list. Add it? | It is in the mockup | Rajesh Verma | The BRD |
| 4 | Can a project be archived or deleted? It is not in the feature list. | No | Rajesh Verma | The BRD |
