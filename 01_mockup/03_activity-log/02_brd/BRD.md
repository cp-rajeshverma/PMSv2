---
title: "Activity log BRD"
template: brd
capability: 03_activity-log
status: final
created: 2026-12-26
updated: 2026-12-26
sources:
  - ../01_ux/EXPERIENCE.md
  - ../../00_foundation/EXPERIENCE.md
  - ../../01_project/02_brd/BRD.md
  - ../../02_run/02_brd/BRD.md
  - ../../04_user-access/02_brd/BRD.md
  - ../../../docs/feature-list.md
  - ../../../02_design/00_foundation/01_architecture/architecture.md
---

# Activity log BRD

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-ACT-01 to BR-ACT-12
- [Business rules](#business-rules): RULE-ACT-01 to RULE-ACT-22, and the list of recorded actions
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

Many people work on one project, over months, and their decisions build on each other. sdlcpipe records every change with the person, the role and the time. SIA shows the complete record to the team. RAM shows the part that matters for the result to those who follow the project and decide.

This document says what the business needs. What people see, and how the two pages differ, is in the [activity log UX](../01_ux/EXPERIENCE.md#two-pages-two-readers). How it is built is decided in `02_design/03_activity-log/`.

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | Every change can be explained | For any change in SIA or RAM there is an entry with person, role and time |
| 2 | The record can be trusted | Nobody can change or delete an entry, whatever their role |
| 3 | An answer is found quickly | "Who changed this, and what was it before?" is answered on one page, without asking anyone |
| 4 | Those who decide see the history of the result | A reader of RAM sees decisions, reviews and gates without access to SIA |
| 5 | People see only what is meant for them | No entry of a project, a run or a person's access reaches someone who may not know it |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Project admin | Knows what happened in the project | Reads all entries of the project |
| Team member, reviewer | Finds out why something changed | Reads the entries about work, runs and setup |
| Platform admin | Order across projects, traces of misuse | Reads the entries of the whole platform |
| Sponsor, product owner, customer | Follows progress and decisions | Reads the history in RAM |
| Compliance owner | Can show who approved what | Relies on entries that nobody can change |

## Scope

| In | Out, and where it belongs |
|---|---|
| Writing an entry for every change | The changes themselves: each capability |
| Finding and reading entries in SIA | Tokens and cost: `06_usage` |
| The history of a project in RAM | Pages for decisions, reviews and gates: `17_decision-risk`, `14_traceability`, `15_quality` |
| Reading commits from the project's repository, for this history | Browsing files of the repository: `13_artifact` |

Not in the MVP: exporting the log (an auditor gets a role in the project and reads it on the page), sending messages about new entries, and statistics about activity.

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| Nobody remembers why a value changed | The entry keeps the value before and after, and a reason if one was given |
| It is unclear in which role a person approved something | The entry keeps the role as it was at that moment |
| A record that can be edited proves nothing | Entries cannot be changed or deleted, and are written by the application only |
| An important change is lost between hundreds of small ones | Filters in SIA, and only six types of entries in RAM |
| A changed setting silently changes results | Configuration changes are marked and have their own filter |
| Readers outside the team do not know what was decided | RAM shows decisions, reviews and gates with names |

One change makes one entry, and publishing decides what RAM shows.

```mermaid
flowchart LR
  A[Person changes something in SIA] --> B{Change and entry both saved?}
  B -- no --> C[Nothing is changed, and the person is told]
  B -- yes --> D[Entry is in SIA at once]
  D --> E{Does it matter for the result?}
  E -- no --> F[Stays in SIA]
  E -- yes --> G[Waits for the next publish] --> H[RAM shows it]
  I[Person decides go or no-go in RAM] --> H
```

## Business requirements

Priority: **Must** means the first change of a project cannot be recorded or explained without it. **Should** means the MVP includes it, but it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-ACT-01 | **Every change:** each action in the [list of recorded actions](#recorded-actions) has an entry | Platform admin | ACT-01 | Must | Each action, carried out once, gives one entry, and one more for each other run it affects |
| BR-ACT-02 | **No change without an entry:** either both exist or neither | Platform admin | ACT-01 | Must | When the entry cannot be written, the change is not made either |
| BR-ACT-03 | **Complete entry:** who, in which role, what, when, and for which project, run and item | Platform admin | ACT-01 | Must | Each entry has these parts. After a role changes, earlier entries still show the earlier one |
| BR-ACT-04 | **Before and after:** a changed value can be compared with the earlier one | Project admin | ACT-01, ACT-02 | Must | After a change to a project or a role, the entry shows both values |
| BR-ACT-05 | **Cannot be altered:** an entry stays as written | Platform admin | ACT-01 | Must | No role finds a way to change or delete an entry, also when the page is bypassed |
| BR-ACT-06 | **Survives deletion:** the history of a run stays when the run is deleted | Platform admin | ACT-01, RUN-10 | Must | After deleting a run, its entries are complete, and the deletion is one of them |
| BR-ACT-07 | **Finding:** a person narrows the list by words, area, run and date | Project admin | ACT-02 | Should | For a known entry, each filter keeps it, and a filter that does not fit removes it |
| BR-ACT-08 | **Configuration stands out:** changes that can alter later results are easy to find | Project admin | ACT-02, RUN-05 | Should | The filter shows all changes to project, templates, packs and models, and nothing else |
| BR-ACT-09 | **Right readers:** each person sees only entries they may see | Platform admin | ACT-02, ACC-01 | Must | A team member gets no entry about people, and nobody gets entries of a project without a role in it |
| BR-ACT-10 | **History in RAM:** commits, decisions, status changes, working sessions, reviews and gates in one list | Product owner | ACT-03 | Should | After publishing, a known event of each type is in RAM, with the right type, person and time |
| BR-ACT-11 | **Only what was published:** RAM shows nothing that no project admin published | Project admin | ACT-03, RUN-11 | Must | A new entry in SIA is not in RAM before the next publish. A run that was never published does not appear |
| BR-ACT-12 | **Nothing confidential:** entries contain no password, no document text and no cost | Platform admin | ACT-01, USE-07 | Must | A search through all entries after a full test run finds none |

If something has to wait, the "Should" rows go first: BR-ACT-10, then BR-ACT-07, then BR-ACT-08. Writing the entries can never wait.

## Business rules

Owner: the product owner for rules 17 to 22; the platform admin for the others. Source: the feature list, the UX, AD-8 of the architecture and the decisions of 26 December 2026.

**Writing**

- **RULE-ACT-01 — One action, one entry:** an action that a person carries out gives one entry, however many values changed. If it also affects another run, project or person, each of them gets its own entry. Examples: starting a run deactivates the active one; naming an initiator ends the role of the earlier one.
- **RULE-ACT-02 — Together:** the change and its entry are saved together, or not at all.
- **RULE-ACT-03 — Written by the application:** nobody can add an entry by hand, change it or delete it. A mistake is corrected by a new action.
- **RULE-ACT-04 — Role of the moment:** the entry names the role that allowed the action. If more than one did, a reviewer role goes before project admin, and project admin before platform admin.
- **RULE-ACT-05 — Without a person:** when the application acts by itself, the entry says so and gives the reason.
- **RULE-ACT-06 — Values:** the entry keeps the value before and after for statuses, roles and settings. For texts of documents it names only the revision.
- **RULE-ACT-07 — Reasons:** a reason that a person must give is kept with the entry, for example when sending back or deciding no-go.
- **RULE-ACT-08 — Not recorded:** reading, filtering, a normal sign-in or sign-out, and unsaved text.
- **RULE-ACT-09 — Refused actions:** they change nothing and have no entry. One exception: the wait after five wrong passwords.
- **RULE-ACT-10 — Never in an entry:** passwords, links from emails, keys, prompts, answers of models, tokens and cost.

**Keeping**

- **RULE-ACT-11 — How long:** entries stay as long as the project exists. Projects are archived, never deleted, so there is no end date. The compliance owner confirms that this is allowed for names of people.
- **RULE-ACT-12 — Deleted run:** its entries stay, with its number. Links to it become plain text.
- **RULE-ACT-13 — Name of a person:** it stays, also when the account is blocked or its email address is removed (RULE-ACC-23).

**Reading in SIA**

- **RULE-ACT-14 — Who sees what:** entries about work, runs and setup are for every role of the project. Entries about people and roles are for project admins and platform admins.
- **RULE-ACT-15 — Whole platform:** entries of all projects, accounts and platform configuration are for platform admins only.
- **RULE-ACT-16 — Order and time:** newest first, in the time zone of the reader. Entries of the same minute keep the order in which they were made.

**History in RAM**

- **RULE-ACT-17 — When:** entries from SIA appear with a publish. Entries made in RAM appear at once.
- **RULE-ACT-18 — Which runs:** a publish brings the entries of the project and of the published run. Entries of a run that was never published stay in SIA. Entries that RAM once showed stay there, also when another run is published.
- **RULE-ACT-19 — Six types:** each entry has exactly one type. Validating or sending back is a review, not also a status change.
- **RULE-ACT-20 — Commits:** SIA reads them from the project's repository at publish. If the email of a commit belongs to an account, RAM shows that person's name. Otherwise it shows the name from the repository, without a role. The email itself is never shown.
- **RULE-ACT-21 — Working sessions:** taken from the usage log, with document, start and end, without tokens and cost. The text does not name AI tools.
- **RULE-ACT-22 — Never in RAM:** single saves, people and roles, and configuration.

### Recorded actions

This list grows with each capability. A capability is finished only when its actions are in it.

| Area in SIA | Actions | Type in RAM |
|---|---|---|
| Project setup | Create, save, save as revision | – |
| | Load the token log | – |
| | Set, change or switch off the monthly limit for calls; exclude or allow a model for the project | – |
| | Everything about a pack or template that belongs only to this project | – |
| | Send for approval, withdraw, approve, send back, archive, restore | Status change |
| Runs | Start, activate, deactivate, publish | Status change |
| | Delete | – (a run that RAM shows cannot be deleted) |
| | Publishing failed, set by SIA | – |
| Stages | Save a chunk, save as revision | – |
| | Vision: save answers, start a new revision of them, take over those of an earlier run, answer what was missing | – |
| | Discovery: save expectations, start a new revision of them, take over those of an earlier run, translate, answer a question or explain again, change the wording of a requirement, answer a question about the plan, a journey or a mockup | – |
| | Discovery: confirm requirements, confirm or decline a new feature | Decision |
| | Ask a model for a draft or for what is missing | – |
| | Raise or change an open question | – |
| | Answer an open question | Status change |
| | Send for review, complete a stage; "Needs regeneration", set by SIA | Status change |
| | Validate or send back a chunk, one entry for the decision of each role, also when a reviewer enters it for somebody else | Review |
| | Record a decision or ADR, continue with a caveat | Decision |
| People and roles | Become project admin by creating a project, invite, accept, send again, change a role, take away access, send a password link, set a new password, block, unblock, name or remove a platform admin or an initiator, finish onboarding, wait after wrong passwords | – |
| Templates, packs and models | Create, save, save as revision, switch on or off | – |
| | What roles may do changed with a new version, set by SIA | – |
| | Load the library, set by SIA; import a new version of it | – |
| | Load the first models, set by SIA; add a model, change a model or its prices | – |
| | Load the first models with their use, set by SIA; change models and routing | – |
| | Save a pack or template as a draft, discard it, put it into use, record a confirmation, no longer offer or offer again, add a certified PDF | – |
| Not an action in SIA | Commit in the repository | Commit |
| | Period of work in the usage log | Working session |

RAM keeps its own log:

| Action in RAM | Type in RAM |
|---|---|
| Record or change go or no-go | Gate |
| Enter, change or close a corrective action | Decision |
| Changes to people and roles in RAM | Not on the activity page. Project admins and platform admins see them on the page of the person |

### Examples

| Situation | Result |
|---|---|
| A project admin changes the title and one compliance pack, and saves | One entry, with both values before and after, marked as configuration |
| Two entries in the same minute | The later one is above the earlier one |
| A person validated a chunk as product owner and is a dev lead today | The entry still says product owner |
| RUN-002 was never published. RUN-003 is published | RAM shows nothing about RUN-002 |
| Then RUN-004 is published | RAM shows the entries of RUN-003 and RUN-004 |
| A project admin saves BRD chunk B five times | SIA has five entries. RAM has none, but may show a working session |

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Person, role, time | Accountability | As long as the project |
| Action, item, project, run, area | Finding the entry | As long as the project |
| Values before and after, reason | Understanding the change | As long as the project |
| Type in RAM | Filter in RAM | With the published history |
| Number, text, author and time of a commit | History in RAM | With the published history |

**Personal data:** names and roles of people, and what they did when. It is used for accountability only, not to measure or compare people. Customers see names in RAM, because a decision without a name is worth little.

## Constraints and assumptions

- SIA and RAM each have their own log. RAM receives entries from SIA only by publishing.
- The rule "together or not at all" is AD-8 in the [architecture](../../../02_design/00_foundation/01_architecture/architecture.md). The writing part is needed by the first change in `01_project`, so it is built with the foundation.
- Someone with direct access to the server's database could still alter it. This is limited by access to the server, not by sdlcpipe.
- A project without a repository has no commits in RAM. The other types still work.
- If the repository cannot be read, publishing goes on without new commits, and the person is told.

## Cost and benefit

No cost has been estimated. The expected benefit is that a question about a change is answered in a minute by the person who has it, and that approvals can be shown to an auditor.

## Traceability

The design lane fills in the design column. The test and ticket columns follow with the coding lane.

| Requirement | Rules | Feature | UX | Design | Test | Ticket |
|---|---|---|---|---|---|---|
| BR-ACT-01 | 01, 05, 08, 09 | ACT-01 | [One entry](../01_ux/EXPERIENCE.md#one-entry) | [Writing](../../../02_design/03_activity-log/01_solution/solution.md#writing) | | |
| BR-ACT-02 | 02 | ACT-01 | [What the log is for](../01_ux/EXPERIENCE.md#what-the-log-is-for) | [Writing](../../../02_design/03_activity-log/01_solution/solution.md#writing) | | |
| BR-ACT-03 | 04, 05, 16 | ACT-01 | [One entry](../01_ux/EXPERIENCE.md#one-entry) | [Data](../../../02_design/03_activity-log/01_solution/solution.md#data) | | |
| BR-ACT-04 | 06, 07 | ACT-01, ACT-02 | [One entry](../01_ux/EXPERIENCE.md#one-entry) | [Data](../../../02_design/03_activity-log/01_solution/solution.md#data) | | |
| BR-ACT-05 | 03, 11, 13 | ACT-01 | [What the log is for](../01_ux/EXPERIENCE.md#what-the-log-is-for) | [Rules](../../../02_design/03_activity-log/01_solution/solution.md#how-each-rule-is-kept) | | |
| BR-ACT-06 | 11, 12 | ACT-01, RUN-10 | [One entry](../01_ux/EXPERIENCE.md#one-entry) | [Data](../../../02_design/03_activity-log/01_solution/solution.md#data) | | |
| BR-ACT-07 | 16 | ACT-02 | [Activity in SIA](../01_ux/EXPERIENCE.md#activity-in-sia) | [Reading in SIA](../../../02_design/03_activity-log/01_solution/solution.md#reading-in-sia) | | |
| BR-ACT-08 | 06 | ACT-02, RUN-05 | [Activity in SIA](../01_ux/EXPERIENCE.md#activity-in-sia) | [Data](../../../02_design/03_activity-log/01_solution/solution.md#data) | | |
| BR-ACT-09 | 14, 15 | ACT-02, ACC-01 | [Activity in SIA](../01_ux/EXPERIENCE.md#activity-in-sia) | [Misuse](../../../02_design/03_activity-log/01_solution/solution.md#what-could-be-misused) | | |
| BR-ACT-10 | 19, 20, 21 | ACT-03 | [Activity in RAM](../01_ux/EXPERIENCE.md#activity-in-ram) | [Publishing](../../../02_design/03_activity-log/01_solution/solution.md#publishing) | | |
| BR-ACT-11 | 17, 18, 22 | ACT-03, RUN-11 | [Activity in RAM](../01_ux/EXPERIENCE.md#activity-in-ram) | [Publishing](../../../02_design/03_activity-log/01_solution/solution.md#publishing) | | |
| BR-ACT-12 | 10, 20, 21 | ACT-01, USE-07 | [What the log is for](../01_ux/EXPERIENCE.md#what-the-log-is-for) | [Rules](../../../02_design/03_activity-log/01_solution/solution.md#how-each-rule-is-kept) | | |

## Open questions

None.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Recorded actions: withdraw a project, become project admin by creating one | 28 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Recorded actions: load and import the library | 29 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Recorded actions of `06_usage`, approved with its pull request | 30 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Recorded actions of `09_discovery`, approved with its pull request | 1 Jan 2027 |
| Owner of the MVP scope | Rajesh Verma | Recorded actions of `10_review`, approved with its pull request | 2 Jan 2027 |
