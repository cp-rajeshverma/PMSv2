---
title: "Dashboard UX, first part"
capability: 07_dashboard
status: final
created: 2026-12-30
updated: 2026-12-30
sources:
  - ../../00_foundation/EXPERIENCE.md
  - ../../04_user-access/01_ux/EXPERIENCE.md
  - ../../06_usage/01_ux/EXPERIENCE.md
---

# Dashboard UX, first part

What RAM shows as soon as somebody can sign in to it. It covers DSH-01 without the health, and DSH-13. The complete overview is drawn in the [RAM mockup](../../00_foundation/mockups/ram/index.html#/) and gets its document with the rest of the capability.

The look and shared behaviour come from the [foundation](../../00_foundation/EXPERIENCE.md). Signing in and "Your account" are as in [user access](../../04_user-access/01_ux/EXPERIENCE.md), with the name RAM.

**See it:** open the [RAM mockup](../../00_foundation/mockups/ram/index.html#/) and choose the state "First version".

## Overview

- Address `#/projects/<code>`. It is the first page of RAM.
- Title and customer of the project, the run with its purpose and start, and when SIA published it and by whom.
- "Open usage" for those who may [see it](../../06_usage/01_ux/EXPERIENCE.md#who-sees-what).
- The menu has only what works: Overview, Usage, Your account. Everything else comes with its capability.
- The project selector lists the approved projects that this person may see.

RAM shows a new publish after about 10 seconds. An open page does not change by itself: the person loads it again.

## States

| State | What a person sees |
|---|---|
| No project | "No approved project yet. RAM shows a project once it is approved in SIA." A person without a role reads whom to ask |
| No project, and RAM cannot look for newer records | The notice, and not that no project is approved |
| Nothing published | "Nothing published yet", with how to publish |
| Newer records cannot be read | A notice above what was published before, with the reason. With another format it names both versions |
| Loading, load error | As in the foundation |
| Archived project, or one without a role | "This project does not exist, or you cannot open it" |

## Decisions

Made by Rajesh Verma on 30 December 2026: this first part comes together with `06_usage`, and the other features of the dashboard follow.

## Open questions

None.
