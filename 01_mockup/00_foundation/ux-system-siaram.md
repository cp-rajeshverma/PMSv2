---
title: "SIA and RAM UX foundation"
template: ux-system
version: 1.0.0
companions: [DESIGN.md, EXPERIENCE.md]
sources:
  - ../../docs/feature-list.md
  - ../../README.md
status: final
created: 2026-12-25
updated: 2026-12-25
---

# SIA and RAM UX foundation

What every SIA and RAM screen shares. Screens of a single capability are designed later, in `01_mockup/<capability>/01_ux/`.

## Table of Contents

- [Design brief and foundation](#design-brief-and-foundation): what is here and how to use it
- [Visual identity and tokens](#visual-identity-and-tokens): look, colours, type
- [Information architecture](#information-architecture): pages and navigation
- [Component and state patterns](#component-and-state-patterns): saving, chunks, statuses, errors
- [Interaction and accessibility](#interaction-and-accessibility): keyboard, contrast, wording
- [Key system flows](#key-system-flows): three journeys
- [Artifacts and handoffs](#artifacts-and-handoffs): mockups, theme and who uses what
- [Decisions](#decisions): what has been settled
- [Open questions](#open-questions): decisions still needed

## Design brief and foundation

SIA and RAM are two web applications that can be deployed separately. They share a layout and theme, never pages or data files. The scope is the approved [feature list](../../docs/feature-list.md).

| File | Holds |
|---|---|
| [DESIGN.md](DESIGN.md) | How it looks: colours, type, spacing, components |
| [EXPERIENCE.md](EXPERIENCE.md) | How it behaves: pages, statuses, saving, states, flows |
| [theme/](theme/) | The reusable layout and theme package |
| [mockups/sia/](mockups/sia/) and [mockups/ram/](mockups/ram/) | One clickable mockup for each application, each with its own copy of the theme |

## Visual identity and tokens

SIA and RAM share one palette, with light and dark modes and four colour themes to choose from. Details are in [DESIGN.md](DESIGN.md#colors).

## Information architecture

SIA is organised by work, stages and configuration. RAM is organised by overview, lifecycle and evidence. Every capability in the MVP has a place in [the page lists](EXPERIENCE.md#information-architecture).

## Component and state patterns

- [Two save buttons](EXPERIENCE.md#save-and-revisions), with a line that says which revision will be written
- [One chunk page](EXPERIENCE.md#the-chunk-page) for every SIA stage, in both model modes
- [One status list](EXPERIENCE.md#status-vocabulary) for both applications
- [One set of states](EXPERIENCE.md#state-patterns), including what RAM shows when SIA has published nothing new

## Interaction and accessibility

Keyboard use, visible focus and readable contrast are built in. See [the accessibility floor](EXPERIENCE.md#accessibility-floor) and [the wording rules](EXPERIENCE.md#voice-and-tone).

## Key system flows

1. [Rajesh drafts one BRD chunk in SIA](EXPERIENCE.md#flow-1-rajesh-drafts-one-brd-chunk-in-sia)
2. [Ravi decides on a gate in RAM](EXPERIENCE.md#flow-2-ravi-decides-on-a-gate-in-ram)
3. [Rajesh starts a new run and shows it in RAM](EXPERIENCE.md#flow-3-rajesh-starts-a-new-run-and-shows-it-in-ram)

## Artifacts and handoffs

| Mockup | Designed screens | States in the bar at the bottom |
|---|---|---|
| [SIA](mockups/sia/index.html) | One chunk page. Project setup and runs come from their own capability | Populated, empty, loading, error, no permission, blocking problem, locked revision, no-go in RAM, no approved project, as team member, as platform admin, folder problem, save failed, publish failed, as initiator, session ended, email not sent, wrong password, too many attempts, link expired, no active run, cannot save here, no vision template |
| [RAM](mockups/ram/index.html) | Overview, stage page with the gate | Populated, nothing published, loading, refresh failed, unreadable records, no-go with caveat, no approved project, as project admin, as platform admin, session ended, email not sent, wrong password, too many attempts, link expired |

- Open them directly in a browser; no server is needed. All data is invented.
- Other menu entries open a page that names the capability folder where they will be designed.
- Screens of a capability live in its own folder and open inside the frame of SIA, or of both. So far: [project setup](../01_project/01_ux/EXPERIENCE.md), [runs](../02_run/01_ux/EXPERIENCE.md) and the [vision](../05_vision/01_ux/EXPERIENCE.md) in SIA, and [user access](../04_user-access/01_ux/EXPERIENCE.md) in both.
- The search box is shown but does nothing yet.
- Pages with the mark "Early idea" are first ideas for workshops and approve nothing. `07_dashboard` still designs the timeline, the list of changes, the module filter and the SIA card. See the [guided paths](workshop-path.md) and the [open questions](open-questions.md).
- To see one application without the other, empty the `url` near the top of its `app.js`.

**Changing the theme:** edit the files in `theme/`, then run `node 01_mockup/00_foundation/theme/sync.mjs`. With `--check` it reports copies that differ.

**For the design lane:** the rules in [Separation of SIA and RAM](EXPERIENCE.md#separation-of-sia-and-ram) need the publishing contract to carry the run id, the publishing time and a format version. A second, small contract carries the go/no-go decisions from RAM to SIA. The mockup code shows behaviour only.

**Code sent to the browser:** a browser has to receive any script it runs, so such a script can always be read. These rules keep everything of value on the server:

- Prompts, checks, scoring, role rules and keys stay on the server and are never in a browser script.
- Browser scripts hold display behaviour only. They are minified, without source maps, and are sent only after sign-in.
- No page offers a script file for download. This includes the repository browser in RAM.
- The mockup folders are for the project team and are not deployed.

## Decisions

Made by Rajesh Verma on 25 December 2026.

| Decision | Described in |
|---|---|
| A no-go in RAM stops the next stage in SIA. SIA can continue with a caveat | [Go or no-go](EXPERIENCE.md#go-or-no-go) |
| The company's primary contact is the initiator until the company is onboarded. A platform admin or project admin can name another | [People and first access](EXPERIENCE.md#people-and-first-access) |
| SIA publishes when a person selects "Publish" | [Publishing to RAM](EXPERIENCE.md#publishing-to-ram) |
| The project selector shows approved projects only | [Navigation rules](EXPERIENCE.md#navigation-rules) |
| SIA and RAM keep the same place in the top bar, and each has its own icon | [Components](DESIGN.md#components) |
| A platform admin approves a project | [People and first access](EXPERIENCE.md#people-and-first-access) |
| An initiator can create any role inside their own company, but not a platform admin | [People and first access](EXPERIENCE.md#people-and-first-access) |
| A project admin may continue with a caveat after a no-go | [Go or no-go](EXPERIENCE.md#go-or-no-go) |
| Until company sign-in exists, a person is invited by email and signs in with a password | [People and first access](EXPERIENCE.md#people-and-first-access) |
| Technology: HTML, CSS and JavaScript in the browser, Node.js on the server. Database: SQLite on the server for everything that counts. LowDB in the browser for settings and text that is typed but not saved | For `02_design/00_foundation/` |
| A change to an approved project needs no new approval, and a platform admin may approve their own project | [Project setup](../01_project/01_ux/EXPERIENCE.md#approval) |
| A project is archived, never deleted | [Project setup](../01_project/01_ux/EXPERIENCE.md#archive) |
| Project folders are on the server only, with a default from the title | [Project setup](../01_project/01_ux/EXPERIENCE.md#default-folders) |
| Only a project admin or platform admin starts, activates, publishes and deletes runs | [Runs](../02_run/01_ux/EXPERIENCE.md#who-can-do-what) |
| On 30 December 2026: SIA is mainly used on a desktop computer. A phone is for reading and short actions | [Vision](../05_vision/01_ux/EXPERIENCE.md#phone-and-keyboard) |
| Scripts of value stay on the server | [Artifacts and handoffs](#artifacts-and-handoffs) |

## Open questions

| No. | Question | Used for now | Owner | Needed before |
|---|---|---|---|---|
| 1 | Is the release go/no-go recorded in SIA (REL-01) or in RAM (QLT-05)? | SIA holds the release checklist and its decision; RAM shows it | Rajesh Verma | `21_release` |
| 2 | Is a formal accessibility target needed, such as WCAG 2.2 AA? | Good practice, not a claim of conformity | Rajesh Verma | The first customer use |
