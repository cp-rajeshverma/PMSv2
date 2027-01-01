---
title: "Project setup UX"
capability: 01_project
status: final
created: 2026-12-25
updated: 2026-12-29
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../00_foundation/DESIGN.md
  - ../../../docs/feature-list.md
---

# Project setup UX

How a project is created, described, approved and changed in SIA. It covers PRJ-01 to PRJ-17.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md) and are not repeated here. This file wins over the mockup if they differ.

**See it:** open the [SIA mockup](../../00_foundation/mockups/sia/index.html#/setup) and choose Project setup. The screens are in [mockups/project.js](mockups/project.js).

## Screens

| Screen | Address | Purpose | Covers |
|---|---|---|---|
| Project list | `#/setup` | Every project with code, customer, domain, status, revision and last save; "New project". See [The list](#the-list) | PRJ-10, PRJ-12 |
| Project page | `#/setup/<code>` | One form for the whole project, its approval and the configuration in force | PRJ-01 to PRJ-09, PRJ-11 to PRJ-17 |
| New project | `#/setup/new` | The same form, empty | PRJ-10 |
| Revisions | `#/setup/<code>/revisions` | Every revision, newest first, with who saved it and when it was approved | PRJ-08 |
| Earlier revision | `#/setup/<code>/r0.1` | The form as it was, only to read | PRJ-08, PRJ-09 |
| Project selector | Left navigation | Approved projects only | PRJ-12 |

RAM has no screen for this capability. It shows an approved project after its first publish.

## The list

- It is the first page of SIA for project admins and platform admins. The menu shows it only to them. A project admin sees the projects in which they have a role.
- Archived projects are last. "Last saved" shows the time and the person.
- The filter by status is also in the address, for example `#/setup/status=draft`, so a filtered list can be linked. A status that does not exist is ignored.
- "New project" is above the list, and in the middle of the empty list, for those who may create one. A title is a link only when this person may open the project.
- A line counts the projects. The page shows up to 500. When there are more, a notice says so.
- Who may approve sees above the list how many projects wait, whatever the filter.
- Somebody without any role gets another first page: "You are not in a project yet. Ask a project admin or a platform admin."

## The form

| Part | Field | Rule |
|---|---|---|
| 1. Your idea | Title | Needed to save. Up to 80 characters. No two projects have the same title |
| | Short description | Up to 500 characters |
| | Customer | Used in the usage log |
| | Project code | Three to six letters. SIA suggests three from the title. Unique. Fixed after the first save, because every document id starts with it |
| 2. Business domain | Primary and secondary | Suggested, then chosen by a person. The secondary is optional, and the list does not offer the primary there. While the page is open, a secondary domain and ticked sub-domains come back when the person only passed over another domain |
| | Description of the domain | Only with the domain "Other", and then needed for the approval |
| | Sub-domains | Ticks for each chosen domain, and a field for others |
| 3. Regions, data and compliance | Regions, sensitive data | Any number. "None of these" clears the other data types |
| | Compliance packs | See [Suggestions](#suggestions) |
| | Compliance owner | Optional, up to 80 characters. A name and position, not an account. No approval step |
| 4. Folders | Application repository, SIA output folder | A default from the customer and the title, or chosen or typed, then checked. See [Default folders](#default-folders) and [Folder check](#folder-check) |

Only the title and code are needed to save, so an idea can be kept early.

- A code that the person typed is not replaced by a suggestion. A suggestion that arrives while the person is in that field is selected, so typing replaces it. Small letters become capital ones.
- An address with a project that does not exist, or that this person may not open, says the same for both.
- The page shows the status, the revision, who saved last and what is still missing.

## Suggestions

SIA suggests and a person decides. Every suggestion says why.

- **Domain:** SIA looks for known words in the title and description, on the server and without a model. It names the words it found. Nothing changes until the person selects "Use suggestion". When only one domain fits, a secondary domain that the person chose stays.
- **Pack:** suggested when a domain or a data type matches, and the region matches. If no region is chosen yet, the pack is marked "check the region".
- A suggested pack is ticked. If a person removes the tick, SIA does not set it again.
- A saved pack that no longer matches stays ticked, under "Chosen earlier, no longer suggested".
- ISO 27001, TOGAF and SAFe are offered to every project and are never ticked by SIA.
- **"Only this project":** the packs that belong to the project, with the reason that was written for them, and a link to the page where they are kept. SIA never ticks them, and no other project sees them. The part is there once the project is saved, because a pack needs its project.
- A notice names what no pack covers yet.
- **"Starter"** stands next to a pack that no expert has confirmed yet. A confirmed pack names the position of the expert and the date.
- **"No longer offered"** stands next to a domain, sub-domain, region, data type or pack that the project has and that nobody else can choose any more. It keeps counting for this project. Once it is removed and saved, it is gone from the page. Such a pack is always under "Chosen earlier, no longer suggested".
- **"not saved yet"** stands next to a pack that SIA has ticked since the last save, for example because the library has a new one. It counts once the project is saved. A tick that only SIA made is no unsaved text.
- When the suggestions cannot be loaded, the chosen packs are still there with their names, and the page offers "Try again". This also holds when an earlier suggestion worked: the list stays, with the message below it.
- While the form can only be read, the packs have the ticks that are saved.

## Configuration in force

The page of a project names the revision of the profile, each saved pack with its current revision, and the compliance owner. A pack counts in its current revision, also when it changed after the project was saved. Models and routing follow with `08_configuration`.

## Default folders

All project folders are on the server, inside one **workspace**, for example `D:\sdlcpipe\workspace`. In it, every customer has a folder, and every project has a folder inside that. A team does not work from folders on a person's own computer.

- SIA fills in both folders once the customer and the title are known: "Shop Orders" for the customer AISMITH gives `D:\sdlcpipe\workspace\aismith\shop-orders`, with the output folder `sia` inside it.
- The page names the workspace. While SIA cannot reach it, the path is left out.
- The folders follow the customer and the title until the project is saved with folders, or the person chooses or types another folder. A folder that the person chose stays, and the output folder follows it. A repository field that is emptied stays empty until the customer or the title changes.
- A default that nobody typed is no unsaved text.
- If SIA cannot reach the workspace, the page says why there is no default. The project can be saved without folders.
- If the repository folder does not exist, SIA creates it when the project is saved, with the standard folders `01_mockup`, `02_design`, `03_coding` and `docs`. The check says so before that. SIA adds nothing to a repository that already has content.
- The platform admin sets the workspace. That screen belongs to `08_configuration`.

## Choosing a folder

"Choose folder" beside each path opens a list of folders. A path can also be typed.

- The list comes from the server. The folder window of the browser is not used, because it shows only the person's own computer.
- The list opens at the current path, or at the nearest folder that exists. A person opens a folder, goes "Up one level", and selects "Use this folder".
- The list starts at the workspace and cannot leave it. The workspace itself cannot be used.
- Folders that hold only projects this person may not open are not in the list.
- The list shows up to 500 folders, and says when there are more.
- If the folders cannot be listed, the list says so and the path can still be typed.

## Folder check

"Check folders" gives one line for each folder:

| Blocked when | Why |
|---|---|
| The path is not complete | The server cannot guess the start |
| A name in the path cannot be used, for example `nul`, or it has a sign that nobody can see | Windows reserves some names, and two folders would look the same |
| A part of the path is a link that leads out of the workspace, or nowhere | What counts is where a path really leads |
| The repository is in the folder where the platform itself runs | An application never mixes with the running platform |
| The folder is outside the workspace | People reach only what the platform admin allows |
| Another project uses the folder, or one inside or above it | One application has one repository, and no project can reach the files of another |
| The output folder is the repository itself, or above it | SIA may only write in a folder of its own. A folder inside the repository is fine |
| The folder cannot be reached or read | Shown with what to check |
| SIA cannot write in the output folder | Shown with what to check. A folder that does not exist yet passes, and the line says that SIA will create it |

Changing a path clears the result.

**Saving.** The project can be saved without a passed check, but not sent for approval.

- SIA creates missing folders after the save and checks both. The page then shows the lines with "Checked when the project was saved."
- If that fails, the project stays saved and the line says why. "Save" tries it again, also without another change.
- A path that no project can use is refused at its field: it is not complete, outside the workspace, in the folder of the platform or of another project, or it leads through such a link. The same while SIA cannot reach the folder, because nobody knows then where the path leads.
- An approved project keeps its folders. Other folders are created and checked before they are saved.

## Approval

| Status | Who acts | What they can do |
|---|---|---|
| Draft | Project admin | Change, save, "Send for approval" once everything is filled in and saved |
| In review | Project admin | "Withdraw". The form is locked |
| In review | Platform admin | "Approve project", or "Send back" with a comment. Also "Withdraw", because a platform admin may do everything that a project admin does |
| Approved | Project admin | Change and save. The approved revision is locked, so the first save starts the next one |

- Needed before sending: description, customer, primary domain, with "Other" also its description, a region, the data types and a passed folder check. The page lists what is missing.
- A project that is sent back is a draft again and shows the comment, until it is sent again.
- Sending is possible only when the page shows exactly what is saved. A pack that is ticked and not saved yet counts as a difference too. Otherwise something else would be approved than what the person sees. The button also waits while SIA looks for packs that fit. A line above it always says what to do next.
- Sending, approving and sending back ask first. "Withdraw" does not, because sending again takes it back.
- The folders are checked again when the project is sent. If they do not pass any more, it stays a draft, and the page says what is wrong.
- The platform admin sees the number of waiting projects in the navigation. It is asked for when SIA is opened, when the person comes back to this tab, and after each step.
- When somebody else was faster, nothing happens, and the page then shows the project as it is now. The same after "Cancel" when the server did not answer.
- The comment of "Send back" stays while SIA is open in this tab, also when the dialog is closed.
- Typed text that is not saved yet stays when a step is taken. If the project can be changed after it, the text is in the form again.

## Earlier revisions

- "Revisions" stands next to the title once there is more than one. It leads to a list, and from there to each revision.
- An earlier revision shows the whole form, only to read, with the packs that were chosen. SIA suggests nothing there.
- Names of domains, regions and packs are those of today. Who approved the revision and when stands under the title.
- The address of the current revision leads to the page of the project.
- The list shows the newest 500 revisions. When there are more, a notice says so, and that an older one can be opened by its address.

## Archive

- "Archive project" is next to the title of a draft or approved project, for those who may archive. It asks first and says what happens: nobody can select or change the project any more, and its active run is deactivated.
- While a project is in review there is no such button. It is withdrawn or decided first.
- An archived project is last in the project list. Its page can be read, not changed. A notice above the form says when and by whom it was archived, and offers "Restore project". A link leads to its runs, which can be read.
- "Restore project" does not ask first, because archiving again takes it back. It returns the earlier status. The run stays inactive.
- Typed text that is not saved yet stays when a project is archived. The question says so, the page shows it next to the saved text, and after restoring it is in the form again.
- When somebody else was faster, or the server did not answer, the same happens as with a step of the [approval](#approval).
- A project is never deleted.

## States

The bar at the bottom of the mockup switches between them.

| State | What a person sees |
|---|---|
| Empty | "No projects yet", with "New project" |
| No project with the chosen status | The page names the status and offers "Show all projects" |
| Loading, load error | As in the foundation |
| No permission | A team member is told to ask a project admin |
| No approved project | The selector is off; Project setup still works |
| Folder problem | The list of folders does not open and offers "Try again", and the check says that the folder or the workspace cannot be reached |
| Save failed | A red notice. What was typed stays |
| Unsaved changes | Leaving the page or changing the project asks first. "Leave without saving" deletes the text. Signing out names what is not saved |
| Unsaved text is back | After a reload or a closed tab the typed text is there again, for 7 days, with a notice and "Discard" |
| Changed by someone else | The page shows which fields differ, with "Use the saved version" and "Keep my text". Until then the form cannot be changed |
| Somebody else is signed in in this browser, or this person signed out in another tab | The page shows nothing any more, and offers "Load again" |
| In review, archived | The form can only be read, and a notice says why. The keyboard still reaches the fields, so a long description can be read |

## Key flow: Rajesh sets up a new application

1. Rajesh, a project admin, selects "New project" and types a title. SIA suggests a code.
2. Rajesh writes one sentence. SIA suggests a domain and names the words it found. Rajesh accepts.
3. Rajesh ticks the region and the data types. The matching packs appear with their reasons.
4. Rajesh enters the customer, keeps the default folders and checks them.
5. Rajesh saves r0.1 and sends the project for approval.
6. Meera, a platform admin, opens it and approves it.
7. **Key moment:** the project appears in the project selector, and Rajesh starts its first run.

If it fails: Meera sends it back with a comment. Rajesh sees the comment at the top of the page, corrects the project and sends it again.

## Shared parts this capability added

| Part | Where |
|---|---|
| Question before leaving with unsaved changes | `theme/shell.js` |
| Tick lists, locked fields, folder path and folder list | `theme/layout.css` |
| Status "Archived" | `theme/shell.js` |
| The project selector changes the project | `theme/shell.js` |

## Decisions

Made by Rajesh Verma on 25 December 2026.

| Decision | Described in |
|---|---|
| A change to an approved project needs no new approval. The run warns that the configuration changed (RUN-05) | [Approval](#approval) |
| A platform admin may approve a project they created. The activity log shows it | [Approval](#approval) |
| The project code is a feature (PRJ-13) | [The form](#the-form) |
| A project is archived, never deleted (PRJ-14) | [Archive](#archive) |
| Both folders have a "Choose folder" button (PRJ-15) | [Choosing a folder](#choosing-a-folder) |
| All folders are on the server. A person's own computer is not used, and a default folder is filled in (PRJ-16) | [Default folders](#default-folders) |
| On 26 December 2026: one workspace with a folder for each customer and project, and the standard folders in a new repository (PRJ-16) | [Default folders](#default-folders) |
| On 26 December 2026: a project code has three to six letters (PRJ-13) | [The form](#the-form) |
| The project can name its compliance owner (PRJ-17) | [The form](#the-form) |
| A project admin and a platform admin may archive and restore | [Archive](#archive) |

Changed on 28 December 2026 with story 17 of the coding lane: [the list](#the-list) with its filter, and the sentence under the title. The filter was asked for by Rajesh Verma with the story.

Changed on 29 December 2026 with story 19 of the coding lane: when defaults follow, what the list leaves out, more cases of the check, and [what happens when saving](#folder-check).

Changed on 29 December 2026 with story 21 of the coding lane: "Starter" and "No longer offered", as approved by Rajesh Verma with the design of `08_configuration`. With them: "not saved yet", sub-domains under the name of their domain, because two domains can have one with the same name, the description of "Other", and the path of the workspace. See [suggestions](#suggestions).

Changed on 29 December 2026 with story 22 of the coding lane: [earlier revisions](#earlier-revisions), and when sending is possible, what asks first, and the number of waiting projects, see [approval](#approval).

Changed on 29 December 2026 with story 23 of the coding lane: [archive](#archive), where typed text now stays instead of being lost, and the limit of the list of [revisions](#earlier-revisions).

## Open questions

None.
