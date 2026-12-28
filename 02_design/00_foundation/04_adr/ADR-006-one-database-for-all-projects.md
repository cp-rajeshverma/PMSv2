# ADR-006: One shared database, and a dedicated one for a customer who asks

- **Status:** Accepted, 26 December 2026
- **Decides:** how the records of projects are kept apart
- **Owner:** Rajesh Verma

## Situation

Every project has its own folder in the workspace and in the runtime, so its files can be moved out at any time. The records that SIA keeps about a project (its information, runs, reviews, activity) need a place too. They should also be separable, without making the MVP complicated.

## Options

| | One database for all projects | One database for each project |
|---|---|---|
| Moving one project out | Needs an export | Copy one file |
| Project list, waiting approvals, usage across projects | One query | Open every file |
| Title and code used only once | One unique index | Needs a second, central database |
| Change and activity entry in one transaction (AD-8) | Yes | Not for people and roles, which are shared |
| Structure changes, backup, restore | Once | Once for each project |
| A mistake shows data of another customer | Prevented by the role check and its tests | Also prevented by the separate file |

## Decision

- **Shared, the normal case:** one SIA database for the projects of all customers, `runtime/softsmith/ai-sdlc-pipe-platform/database/sia/sia.db`.
- **Dedicated, for a customer who asks for it:** a second installation of the same build for that customer only, with its own database, exchange folder and workspace: `runtime/<customer>/ai-sdlc-pipe-platform/`.

## Why

Most screens of SIA and most of its guarantees go across projects. A database for each project would need a central one as well, and two kinds of everything. A second installation needs no extra code: only other settings.

## Consequences

- Every record that belongs to a project leads to exactly one project. The design of each capability says which id leads there, so an export of one project stays possible. All of them also name the customer in `org_id` (S04-4).
- The documents of a project are also files in its workspace (AD-5), so a moved folder takes them along. Moving the records needs an export, which is not in the MVP.
- Each installation still has exactly one database file (AD-4). The code never chooses between databases.
- A dedicated installation is updated, backed up and watched separately. A person who works in both has two accounts.
- A customer decides best before the first project. Moving existing projects from shared to dedicated needs the export, which is built when the first customer asks for it.
