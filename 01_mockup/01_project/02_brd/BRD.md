---
title: "Project setup BRD"
template: brd
capability: 01_project
status: final
created: 2026-12-25
updated: 2026-12-29
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../00_foundation/ux-system-siaram.md
  - ../../../docs/feature-list.md
---

# Project setup BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-PRJ-01 to BR-PRJ-15
- [Business rules](#business-rules): RULE-PRJ-01 to RULE-PRJ-22, and the project statuses
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

SIA runs the software lifecycle for an application. Before any work starts, it must know what the application is, which rules apply to it, where its files are and who agreed to it. A project admin describes each application once, with suggestions from SIA. A platform admin approves it. Any number of applications can be set up side by side.

This document says what the business needs. What people see is in the [project setup UX](../01_ux/EXPERIENCE.md). How it is built is decided in `02_design/01_project/`.

Approved on 25 December 2026. The name of the compliance owner was added the same day. The workspace and the longer project code were added on 26 December 2026.

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | One platform serves many applications | At least two approved projects are worked on without affecting each other |
| 2 | No work starts on an unapproved application | No run exists for a project that was never approved |
| 3 | The right compliance rules are considered from the start | Every approved project has its regions and sensitive data recorded, and a person's decision on each suggested pack |
| 4 | Folders are chosen once | A person does not choose a folder again after a reload or a new sign-in |
| 5 | Setup is quick | A project admin can send a project for approval without entering a folder |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Project admin | Describes the project and keeps it correct | Owns the project's information |
| Platform admin | Decides which applications the platform serves | Approves, sends back |
| Team member | Works on an approved project | Uses the folders set for the project |
| Compliance owner | The right rules are applied | Named for each customer. See [The compliance owner](#the-compliance-owner) |
| Customer | Their application, data and cost are kept apart from others | Affected |

### The compliance owner

The person who answers for the laws, standards and contracts an application must follow. SIA suggests packs; it cannot know whether they are enough.

| | |
|---|---|
| Who it usually is | The customer's data protection officer, compliance manager or information security manager. For an internal application, the same person in your own company |
| What they do for a project | Confirm that the chosen packs fit; say what to do when a rule has no pack; answer questions of reviewers about a rule |
| What they do for the platform | Say when a pack is out of date or a new one is needed |
| What they do not do | Approve the project (platform admin) or sign off documents (reviewers) |
| When they are needed | Before the first project that holds personal, health, payment card or financial data of a real customer |

They are not a role in SIA and need no sign-in. The project can record their name (RULE-PRJ-21).

## Scope

| In | Out, and where it belongs |
|---|---|
| Creating, describing, changing, approving, archiving and restoring a project | Runs of a project: `02_run` |
| Suggesting the business domain and compliance packs | Writing the packs and the domain list: `08_configuration` |
| Choosing and checking the folders, on the server | Putting the application's code into the folder, version control and backups. Folders on a person's own computer |
| Which statuses a project has, and who may change them | Roles, invitations and sign-in: `04_user-access` |
| The customer's name on the project | A full customer record: `23_customer`, later |
| Which projects RAM may show | RAM's own pages: `07_dashboard` |

Deleting a project is not possible. Archiving takes its place.

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| Work starts before anyone agreed what the application is | Work starts only after a platform admin approves the project |
| Compliance rules are discovered late, when changes are expensive | The packs that may apply are suggested during setup, and missing coverage is named |
| Everyone describes the application in their own words | One description, kept in revisions, is used in every prompt and document |
| Files of different applications get mixed | Each application has its own repository, and SIA writes only in its output folder |
| Setup is repeated by every person and in every session | Folders are filled in by default, set once and shared by the team |

The setup is done once, and approval comes before the work.

```mermaid
flowchart LR
  A[Project admin describes the application] --> B[SIA suggests domain and packs, the admin decides]
  B --> C[Admin keeps or changes the default folders and checks them]
  C --> D[Admin saves and sends for approval] --> E{Platform admin}
  E -- approves --> F[Project can be selected, first run can start]
  E -- sends back with a comment --> A
```

## Business requirements

Priority: **Must** means the first run cannot start correctly without it. **Should** means the MVP includes it, but it can follow the first run.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-PRJ-01 | **Many projects:** the platform holds any number of projects, and each stays separate from the others | Platform admin | PRJ-10 | Must | A change to one project leaves the information, runs and files of another unchanged |
| BR-PRJ-02 | **Early idea:** a project can be kept with only a title and a code, and completed later | Project admin | PRJ-01, PRJ-02 | Must | A project with only a title and a code is saved as a draft and found again after signing in again |
| BR-PRJ-03 | **Identity:** every project has a title and a code that nobody confuses with another | Project admin | PRJ-01, PRJ-13 | Must | A title or a code that is already used is refused, also when the other project is archived |
| BR-PRJ-04 | **Customer:** usage and cost of a project can be reported for its customer | Project admin | PRJ-11 | Must | The usage of a project carries the customer's name |
| BR-PRJ-05 | **Domain:** the project's business domain is suggested from its title and description, and a person decides | Project admin | PRJ-03, PRJ-04 | Should | A description with known words gives a suggestion with its reason. Nothing changes before a person accepts it |
| BR-PRJ-06 | **Compliance:** the packs that may apply are suggested with reasons, and missing coverage is named | Compliance owner | PRJ-04, PRJ-05 | Must | For each row in [suggestion examples](#suggestion-examples) the expected packs are suggested |
| BR-PRJ-07 | **Default folders:** a project gets its folders on the server without anyone entering them | Project admin | PRJ-16 | Must | A new project with a customer and a title has both folders filled in, and they pass the check |
| BR-PRJ-08 | **Choosing a folder:** a person can choose a folder from a list, or enter its path | Project admin | PRJ-06, PRJ-15 | Must | Both ways give the same folder. The list shows only folders of the server |
| BR-PRJ-09 | **Chosen once:** a folder stays connected after a reload or a new sign-in | Project admin | PRJ-06 | Must | After signing out and in, work continues without choosing a folder |
| BR-PRJ-10 | **Safe folders:** SIA never changes an application's files outside the agreed output folder | Project admin | PRJ-06, PRJ-07 | Must | After a full run, nothing outside the output folder has changed |
| BR-PRJ-11 | **Approval:** only a project approved by a platform admin can be worked on | Platform admin | PRJ-12 | Must | A draft, a project in review and an archived project cannot be selected, and no run can start in them |
| BR-PRJ-12 | **Sent back with a reason:** the project admin knows what to correct | Platform admin | PRJ-12 | Must | Sending back without a comment is refused. The comment reaches the project admin |
| BR-PRJ-13 | **History:** earlier versions of the project's information are kept | Project admin | PRJ-08, PRJ-09 | Must | After a new revision, the previous one can still be read, and a run shows which one it started with |
| BR-PRJ-14 | **Archive:** a finished or stopped project leaves daily work, and all its records stay | Project admin | PRJ-14 | Should | An archived project cannot be selected or changed. Its records can be read, and it can be restored |
| BR-PRJ-15 | **Accountability:** it is always known who created, changed, approved, sent back, archived or restored a project | Platform admin | PRJ-12, ACT-01 | Must | Each of these actions has an entry with person, role and time |

If something has to wait, the "Should" rows go first, BR-PRJ-05 before BR-PRJ-14.

## Business rules

Owner: the platform admin for rules 01 to 04, 11 and 14 to 20; the compliance owner for 05 to 08 and 21; the project admin for 09, 10, 12, 13 and 22. Source: the feature list, the UX and the decisions of 25 and 26 December 2026.

**Identity**

- **RULE-PRJ-01 — Title:** up to 80 characters. No two projects share a title, whatever the capital letters.
- **RULE-PRJ-02 — Code:** three to six letters. SIA suggests three from the title. No two projects share a code.
- **RULE-PRJ-03 — Code is fixed:** the code does not change after the first save, because every document id starts with it.
- **RULE-PRJ-04 — Description:** up to 500 characters.

**Suggestions**

- **RULE-PRJ-05 — A person decides:** SIA gives the reason for each suggestion. It never replaces a domain by itself. It preselects a suggested pack, and a person can remove it.
- **RULE-PRJ-06 — When a pack is suggested:** the domain or a sensitive data type matches, and the region matches if the pack is bound to regions. Before a region is chosen, the pack is suggested with a request to check the region.
- **RULE-PRJ-07 — A decision is kept:** a pack that a person removed is not preselected again. A saved pack that no longer matches stays until a person removes it.
- **RULE-PRJ-08 — Packs are checklists:** they are not legal advice. Rules without a pack are named and go to the compliance owner.
- **RULE-PRJ-21 — Compliance owner:** the project can name this person. The name is optional and adds no approval step.

**Folders**

- **RULE-PRJ-09 — Default folder:** the repository folder is `<customer>/<title>` inside the workspace, both written as folder names. The output folder is `sia` inside it. Both can be changed.
- **RULE-PRJ-10 — One repository each:** no project uses a folder of another project, or one inside or above it. No project uses the folder where the platform itself runs.
- **RULE-PRJ-11 — Folders on the server:** only folders inside the workspace, which the platform admin sets, can be listed or used.
- **RULE-PRJ-12 — Folders of the server only:** the whole team uses the same folders on the server. Folders on a person's own computer are not used.
- **RULE-PRJ-13 — Output folder:** it differs from the repository folder, but may be inside it. SIA only reads the repository and only writes in the output folder. The one exception: it creates either folder when it does not exist.
- **RULE-PRJ-22 — Standard folders:** a repository folder that SIA creates, or that is empty, gets the folders `01_mockup`, `02_design`, `03_coding` and `docs`. If it holds only some of these, all empty, the others are added. SIA adds nothing to a repository that already has content.

**Approval and change**

- **RULE-PRJ-14 — Complete before sending:** description, customer, primary domain, at least one region, the sensitive data (or "none") and a passed folder check.
- **RULE-PRJ-15 — Locked while in review:** nobody changes the project until it is approved, sent back or withdrawn.
- **RULE-PRJ-16 — Own project:** a platform admin may approve a project they created. The activity log shows it.
- **RULE-PRJ-17 — Change after approval:** no new approval is needed. The approved revision is locked, so the change starts a new one. A run that started before the change shows a warning.
- **RULE-PRJ-18 — Two ways to save:** "save" updates the current revision, "save as revision" starts a new one.

**Archive**

- **RULE-PRJ-19 — Who archives:** a project admin or a platform admin archives and restores. A project in review is withdrawn or decided first.
- **RULE-PRJ-20 — What archiving does:** the active run is deactivated. The project leaves the selection in SIA and RAM. Records, files, title and code stay. A restored project returns to the status it had, and its run stays inactive until a person activates it.

### Project statuses

| From | Action | By | To |
|---|---|---|---|
| – | Create | Project admin | Draft |
| Draft | Send for approval | Project admin | In review |
| In review | Withdraw | Project admin | Draft |
| In review | Send back with a comment | Platform admin | Draft |
| In review | Approve | Platform admin | Approved |
| Draft or Approved | Archive | Project admin or platform admin | Archived |
| Archived | Restore | Project admin or platform admin | Draft or Approved, as before |

A platform admin may also do everything a project admin does.

### Suggestion examples

| Domain | Region | Sensitive data | Packs suggested |
|---|---|---|---|
| Healthcare | United States | Health | HIPAA, WCAG |
| Healthcare | India | Personal, health | DPDP, WCAG |
| Retail | United Kingdom | Personal, payment cards | PCI DSS, GDPR, WCAG |
| Banking | United States | Financial | SOX, AML and KYC, WCAG |
| HR and payroll | Not chosen | Personal | GDPR and DPDP, both with "check the region" |
| Manufacturing | India | None | None |

ISO 27001, TOGAF and SAFe can be chosen for every project and are never suggested.

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Title, code, description, customer | Identity, prompts, usage and cost | With the project, in revisions |
| Domains, sub-domains, regions, sensitive data, chosen and removed packs, compliance owner | Compliance rules in the prompts | With the project, in revisions |
| The two folders | Reading and writing the application's files | With the project, in revisions |
| Status, who approved which revision and when, comment when sent back | Approval | With the project, never overwritten |

Personal data here is limited to names of people and to folder paths, which can contain a user name.

## Constraints and assumptions

- Technology: HTML, CSS and JavaScript in the browser and Node.js on the server. The database on the server is SQLite, and LowDB is used in the browser. Nothing in this document depends on them.
- SIA and RAM are separate applications. RAM learns about a project only from what SIA publishes.
- Information about a project, its runs and its reviews is kept on the SIA server and shared by the team.

## Cost and benefit

No business case exists and no cost has been estimated. The expected benefit is one platform for many applications instead of one copy for each, and compliance rules considered before the work starts.

## Traceability

The design lane filled in the design column. The coding lane fills in tests and tickets with each story.

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-PRJ-01 | 10 | PRJ-10 | [Screens](../01_ux/EXPERIENCE.md#screens) | [Data](../../../02_design/01_project/01_solution/solution.md#data) | [list](../../../03_coding/01_project/01_tests/list.test.mjs), [routes](../../../03_coding/01_project/01_tests/routes.test.mjs), [pages](../../../03_coding/01_project/01_tests/pages.mjs) | Stories 15 to 17 |
| BR-PRJ-02 | 01, 02, 04 | PRJ-01, PRJ-02 | [The form](../01_ux/EXPERIENCE.md#the-form) | [Data](../../../02_design/01_project/01_solution/solution.md#data) | [create](../../../03_coding/01_project/01_tests/create.test.mjs), [project-pages](../../../03_coding/01_project/01_tests/project-pages.mjs) | Stories 15, 18 |
| BR-PRJ-03 | 01, 02, 03 | PRJ-01, PRJ-13 | [The form](../01_ux/EXPERIENCE.md#the-form) | [Rules](../../../02_design/01_project/01_solution/solution.md#how-each-rule-is-kept) | [create](../../../03_coding/01_project/01_tests/create.test.mjs), [save](../../../03_coding/01_project/01_tests/save.test.mjs), [suggest](../../../03_coding/01_project/01_tests/suggest.test.mjs), [rules](../../../03_coding/01_project/01_tests/rules.test.mjs) | Stories 15, 16, 18, 24 |
| BR-PRJ-04 | 14 | PRJ-11 | [The form](../01_ux/EXPERIENCE.md#the-form) | [Data](../../../02_design/01_project/01_solution/solution.md#data) | [rules](../../../03_coding/01_project/01_tests/rules.test.mjs), [save](../../../03_coding/01_project/01_tests/save.test.mjs), [for-runs](../../../03_coding/01_project/01_tests/for-runs.test.mjs) | Story 24: the customer of everything in a project. Story 25: of its runs too. That usage carries it: `06_usage` |
| BR-PRJ-05 | 05 | PRJ-03, PRJ-04 | [Suggestions](../01_ux/EXPERIENCE.md#suggestions) | [Suggestions](../../../02_design/01_project/01_solution/solution.md#suggesting-domains-and-packs) | [suggest](../../../03_coding/01_project/01_tests/suggest.test.mjs), [choices](../../../03_coding/01_project/01_tests/choices.test.mjs), [choice-pages](../../../03_coding/01_project/01_tests/choice-pages.mjs) | Story 21 |
| BR-PRJ-06 | 05, 06, 07, 08, 21 | PRJ-04, PRJ-05, PRJ-17 | [Suggestions](../01_ux/EXPERIENCE.md#suggestions) | [Suggestions](../../../02_design/01_project/01_solution/solution.md#suggesting-domains-and-packs) | [suggest](../../../03_coding/01_project/01_tests/suggest.test.mjs), [choices](../../../03_coding/01_project/01_tests/choices.test.mjs), [choice-pages](../../../03_coding/01_project/01_tests/choice-pages.mjs), [projects](../../../03_coding/08_configuration/01_tests/projects.test.mjs), [rules](../../../03_coding/01_project/01_tests/rules.test.mjs) | Stories 21, 24 |
| BR-PRJ-07 | 09, 11, 12, 22 | PRJ-16 | [Default folders](../01_ux/EXPERIENCE.md#default-folders) | [Default folders](../../../02_design/01_project/01_solution/solution.md#default-folders) | [folders](../../../03_coding/01_project/01_tests/folders.test.mjs), [folder-pages](../../../03_coding/01_project/01_tests/folder-pages.mjs) | Story 19 |
| BR-PRJ-08 | 11, 12 | PRJ-06, PRJ-15 | [Choosing a folder](../01_ux/EXPERIENCE.md#choosing-a-folder) | [Misuse, API](../../../02_design/01_project/01_solution/solution.md#what-could-be-misused) | [folders](../../../03_coding/01_project/01_tests/folders.test.mjs), [folder-pages](../../../03_coding/01_project/01_tests/folder-pages.mjs) | Story 19 |
| BR-PRJ-09 | 12 | PRJ-06 | [Default folders](../01_ux/EXPERIENCE.md#default-folders) | [Data](../../../02_design/01_project/01_solution/solution.md#data) | [folders](../../../03_coding/01_project/01_tests/folders.test.mjs), [folder-pages](../../../03_coding/01_project/01_tests/folder-pages.mjs), [key-flow](../../../03_coding/01_project/01_tests/key-flow.mjs) | Stories 19, 24 |
| BR-PRJ-10 | 10, 11, 13 | PRJ-06, PRJ-07 | [Folder check](../01_ux/EXPERIENCE.md#folder-check) | [Rules](../../../02_design/01_project/01_solution/solution.md#how-each-rule-is-kept) | [rules](../../../03_coding/01_project/01_tests/rules.test.mjs), [folders](../../../03_coding/01_project/01_tests/folders.test.mjs), [files](../../../03_coding/02_run/01_tests/files.test.mjs) | Stories 19, 24: setup changes nothing outside. Story 29: the files of a run do not either |
| BR-PRJ-11 | 14, 15, 16, 17 | PRJ-12 | [Approval](../01_ux/EXPERIENCE.md#approval) | [Rules](../../../02_design/01_project/01_solution/solution.md#how-each-rule-is-kept) | [approval](../../../03_coding/01_project/01_tests/approval.test.mjs), [approval-pages](../../../03_coding/01_project/01_tests/approval-pages.mjs), [key-flow](../../../03_coding/01_project/01_tests/key-flow.mjs), [for-runs](../../../03_coding/01_project/01_tests/for-runs.test.mjs), [run pages](../../../03_coding/02_run/01_tests/pages.mjs) | Stories 22, 24. Story 25: no run starts without it. Story 27: the project selector |
| BR-PRJ-12 | 15 | PRJ-12 | [Approval](../01_ux/EXPERIENCE.md#approval) | [Data](../../../02_design/01_project/01_solution/solution.md#data) | [approval](../../../03_coding/01_project/01_tests/approval.test.mjs), [approval-pages](../../../03_coding/01_project/01_tests/approval-pages.mjs), [key-flow](../../../03_coding/01_project/01_tests/key-flow.mjs) | Stories 22, 24 |
| BR-PRJ-13 | 17, 18 | PRJ-08, PRJ-09 | [Approval](../01_ux/EXPERIENCE.md#approval) | [Data](../../../02_design/01_project/01_solution/solution.md#data) | [save](../../../03_coding/01_project/01_tests/save.test.mjs), [choices](../../../03_coding/01_project/01_tests/choices.test.mjs), [approval](../../../03_coding/01_project/01_tests/approval.test.mjs), [approval-pages](../../../03_coding/01_project/01_tests/approval-pages.mjs), [key-flow](../../../03_coding/01_project/01_tests/key-flow.mjs), [for-runs](../../../03_coding/01_project/01_tests/for-runs.test.mjs), [run-pages](../../../03_coding/02_run/01_tests/run-pages.mjs) | Stories 16, 21, 22, 24. Story 25: a run records its revision. Story 30: its page shows it |
| BR-PRJ-14 | 19, 20 | PRJ-14 | [Archive](../01_ux/EXPERIENCE.md#archive) | [Archive and restore](../../../02_design/01_project/01_solution/solution.md#archive-and-restore) | [archive](../../../03_coding/01_project/01_tests/archive.test.mjs), [project-list](../../../03_coding/01_project/01_tests/project-list.test.mjs), [archive-pages](../../../03_coding/01_project/01_tests/archive-pages.mjs), [key-flow](../../../03_coding/01_project/01_tests/key-flow.mjs), [for-runs](../../../03_coding/01_project/01_tests/for-runs.test.mjs), [run archive](../../../03_coding/02_run/01_tests/archive.test.mjs) | Stories 23, 24. Story 26: the active run is deactivated |
| BR-PRJ-15 | 16 | PRJ-12, ACT-01 | [Approval](../01_ux/EXPERIENCE.md#approval) | [Foundation parts](../../../02_design/01_project/01_solution/solution.md#what-it-needs-from-the-foundation) | [create](../../../03_coding/01_project/01_tests/create.test.mjs), [save](../../../03_coding/01_project/01_tests/save.test.mjs), [approval](../../../03_coding/01_project/01_tests/approval.test.mjs), [archive](../../../03_coding/01_project/01_tests/archive.test.mjs), [key-flow](../../../03_coding/01_project/01_tests/key-flow.mjs) | Stories 15, 16, 22 to 24 |

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 25 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | RULE-PRJ-22 changed: also an empty repository | 27 Dec 2026 |
