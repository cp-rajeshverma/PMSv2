---
title: "Configuration BRD, loading part"
template: brd
capability: 08_configuration
status: final
created: 2026-12-29
updated: 2026-12-29
sources:
  - ../../01_project/02_brd/BRD.md
  - ../../02_run/02_brd/BRD.md
  - ../../../docs/feature-list.md
---

# Configuration BRD, loading part

## Table of Contents

- [Summary](#summary): what changes and why
- [Objectives](#objectives)
- [Stakeholders](#stakeholders)
- [Scope](#scope): in, out and later
- [Problems and process](#problems-and-process)
- [Business requirements](#business-requirements): BR-CFG-01 to BR-CFG-08
- [Business rules](#business-rules): RULE-CFG-01 to RULE-CFG-17
- [Information the business needs](#information-the-business-needs)
- [Constraints and assumptions](#constraints-and-assumptions)
- [Cost and benefit](#cost-and-benefit)
- [Traceability](#traceability)
- [Open questions](#open-questions)
- [Approval](#approval)

## Summary

SIA suggests a business domain and compliance packs for each project. For this it needs a **library**: the domains, regions, kinds of sensitive data and packs that can be chosen, and what points to each of them. This document says how the library gets into SIA, how a new version replaces an earlier one, and what that means for projects that already use it.

It is the first part of the capability. Pages for editing templates and packs, certified PDFs, packs of one project, models, rubrics and metrics follow and will be added here.

Approved on 29 December 2026.

How it is built is decided in `02_design/08_configuration/`. There is no page in this part, so there is no UX document.

## Objectives

| No. | Objective | Measure |
|---|---|---|
| 1 | Every project chooses from the same checked lists | A new installation offers all lists without anybody entering them |
| 2 | A change of a pack is deliberate and can be explained | For every revision it is known when it came and why |
| 3 | No project loses what it chose | After an import, every domain and pack of every project still has its name and its rules |
| 4 | Nobody relies on a pack more than it deserves | It is visible which packs an expert has confirmed |

## Stakeholders

| Who | Interest | Part |
|---|---|---|
| Rajesh Verma | Owner of the MVP scope | Approves this document |
| Platform admin | The lists are right for all customers | Decides when a new version is imported |
| Whoever runs the server | Clear steps | Runs the import |
| [Compliance owner](../../01_project/02_brd/BRD.md#the-compliance-owner) | The right rules are applied | Confirms packs, says when one is out of date |
| Project admin | Suggestions that fit | Chooses for the project |
| Customer | Changes for others do not surprise them | Affected: all customers of an installation share one library |

## Scope

| In | Out, and where it belongs |
|---|---|
| Domains, sub-domains, regions, kinds of sensitive data, compliance packs, and what no pack covers yet | Templates, models, routing, rubrics, metrics: later parts of this capability |
| Loading at installation, and importing a new version | Pages for reading and editing (CFG-01 to CFG-04): later |
| Revisions, and what a change means for projects | Packs and templates of one project (CFG-02, CFG-05): later |
| The first content, as starter content | Suggesting and choosing in a project: `01_project` |
| | Adding the rules of a pack to prompts (GEN-09): the stages |

## Problems and process

| Problem | How sdlcpipe solves it |
|---|---|
| Everybody starts with an empty list of laws and standards | A new installation has 12 domains and 12 starter packs |
| A checklist is changed, and nobody knows which text an earlier result was based on | Every change is a new revision, and a run records which one it used |
| A mistake in a file breaks the choice for everybody | The whole version is checked first. With one mistake nothing is loaded |
| Something is removed by accident while projects still use it | Nothing can go missing. An item is marked as no longer offered, and projects that have it keep it |
| A checklist looks like legal advice | A pack is a starter until an expert has confirmed it, and what no pack covers is said openly |

```mermaid
flowchart LR
  A[Expert or platform admin asks for a change] --> B[Change in the files, reviewed, version raised]
  B --> C[Delivered with the next build of SIA]
  C --> D[Preview: what would change]
  D --> E{Platform admin agrees}
  E -- yes --> F[Import with a reason] --> G[Projects use the new revisions at once]
  E -- no --> H[SIA goes on with the version it has]
```

## Business requirements

Priority: **Must** means domains and packs cannot be chosen correctly without it. **Should** means it can follow.

| Id | Requirement | Owner | Source | Priority | How it is verified |
|---|---|---|---|---|---|
| BR-CFG-01 | **Ready at once:** a new installation offers all lists and starter packs | Platform admin | CFG-03, PRJ-03 to PRJ-05 | Must | After the first person signs in, all domains, regions, kinds of data and packs of the library are there |
| BR-CFG-02 | **Only complete and correct content:** a version with a mistake changes nothing | Platform admin | CFG-03 | Must | For each kind of mistake, the import is refused, every mistake is named with its place, and nothing has changed |
| BR-CFG-03 | **Deliberate change:** a new version counts only after somebody decided it, knowing what changes | Platform admin | CFG-03 | Must | After an update of SIA nothing in the lists has changed. The preview names every new, changed and no longer offered item |
| BR-CFG-04 | **History:** every earlier wording stays | Compliance owner | CFG-03, RUN-05 | Must | After an import, the earlier revision of a changed pack can still be found |
| BR-CFG-05 | **Projects keep their choice:** no import takes anything away from a project | Project admin | PRJ-05 | Must | A project with an item that is no longer offered shows it with its name and can be saved |
| BR-CFG-06 | **Honest packs:** it is known which packs an expert confirmed, and what no pack covers | Compliance owner | CFG-03 | Must | Each pack is either a starter or names the position and the date. For each domain without a law pack there is a notice |
| BR-CFG-07 | **Accountability:** it is known when and why the library changed | Platform admin | ACT-01 | Must | Each import has one entry with its reason and every changed item with both revisions |
| BR-CFG-08 | **Room for more:** templates, models, rubrics and metrics can join later without starting again | Platform admin | CFG-01, CFG-07, CFG-11 | Should | The design shows where each of them fits |

## Business rules

Owner: the compliance owner for rules 03 to 07, the platform admin for the others. Source: the feature list, AD-14 and the BRD of `01_project`.

**Content**

- **RULE-CFG-01 — Identity:** every item has a fixed id. An id is never changed and never used again for something else. The same holds for the ids of the rules in a pack.
- **RULE-CFG-02 — For all customers:** the library names no customer and no person.
- **RULE-CFG-03 — What points to a pack:** domains, kinds of data and regions, used as in [RULE-PRJ-06](../../01_project/02_brd/BRD.md#business-rules). A pack that is offered to any project names none of them and is never suggested.
- **RULE-CFG-04 — Always offered:** the domain "Other" and the answer "None of these" for sensitive data.
- **RULE-CFG-05 — Starter:** a pack is a starter until an expert confirms it. The confirmation names the position of the expert and the date. When the text changes, it ends and has to be given again.
- **RULE-CFG-06 — Own words:** a pack is a short checklist in our own words. It does not copy the text of a standard.
- **RULE-CFG-07 — Not covered:** what no pack covers is named for a domain or a kind of data, and where needed for a region. A notice for a region appears once that region is chosen.

**Loading**

- **RULE-CFG-08 — First loading:** a new installation loads the library by itself. After that, only an import changes it.
- **RULE-CFG-09 — All or nothing:** one mistake stops the whole import. All mistakes are named.
- **RULE-CFG-10 — Version:** the library has one version number. Only a higher one can be imported.
- **RULE-CFG-11 — Nothing goes missing:** an item that was loaded once stays in the library, and a sub-domain stays in its domain. What is not wanted any more is marked as no longer offered.
- **RULE-CFG-12 — Revisions:** a changed item gets its next revision. What did not change keeps its own.
- **RULE-CFG-13 — Preview:** what an import would change can be seen before, without changing anything, for a pack down to each rule.
- **RULE-CFG-14 — Decision and reason:** a platform admin decides about an import. The reason is recorded.

**Effect on projects**

- **RULE-CFG-15 — Current at once:** a project always uses the current revision of its items, also after its approval, and needs no new approval. This follows [RULE-RUN-12](../../02_run/02_brd/BRD.md#business-rules). A run shows when the text of a pack has changed since its start.
- **RULE-CFG-16 — No longer offered:** a project that has the item keeps it, and the last revision goes on counting there. No other project can choose it.
- **RULE-CFG-17 — A decision is kept:** a pack that a project removed stays removed, also after a new revision (RULE-PRJ-07).

## Information the business needs

| Information | Needed for | Kept |
|---|---|---|
| Items with all revisions | Choosing, suggesting, prompts, knowing the basis of a run | As long as the platform exists |
| Versions that were imported, with date and reason | Explaining a change | As long as the platform exists |

No personal data.

## Constraints and assumptions

- The library comes with SIA. An installation imports only what was delivered with it.
- All customers of an installation share the library. A customer with an installation of its own decides about its own imports ([ADR-006](../../../02_design/00_foundation/04_adr/ADR-006-one-database-for-all-projects.md)).
- Names and words are English. A description in another language gives no suggestion, and the person chooses.
- The first content is starter content. No expert has confirmed it.

## Cost and benefit

No cost has been estimated. The expected benefit is that compliance rules are considered from the first day of a project, from one source for all projects.

## Traceability

| Requirement | Rules | Feature | Design | Test | Ticket |
|---|---|---|---|---|---|
| BR-CFG-01 | 04, 08 | CFG-03 | [Loading](../../../02_design/08_configuration/01_solution/solution.md#first-loading) | [start](../../../03_coding/08_configuration/01_tests/start.test.mjs), [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-02 | 01, 09, 10, 11 | CFG-03 | [Checks](../../../02_design/08_configuration/01_solution/solution.md#what-is-checked) | [check](../../../03_coding/08_configuration/01_tests/check.test.mjs), [library-file](../../../03_coding/08_configuration/01_tests/library-file.test.mjs), [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-03 | 08, 13, 14 | CFG-03 | [Import](../../../02_design/08_configuration/01_solution/solution.md#importing-a-new-version) | [start](../../../03_coding/08_configuration/01_tests/start.test.mjs), [import](../../../03_coding/08_configuration/01_tests/import.test.mjs), [preview](../../../03_coding/08_configuration/01_tests/preview.test.mjs) | Story 20 |
| BR-CFG-04 | 12 | CFG-03 | [Data](../../../02_design/08_configuration/01_solution/solution.md#data) | [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-05 | 11, 15, 16, 17 | PRJ-05 | [Projects](../../../02_design/08_configuration/01_solution/solution.md#what-a-change-means-for-projects) | [import](../../../03_coding/08_configuration/01_tests/import.test.mjs), [projects](../../../03_coding/08_configuration/01_tests/projects.test.mjs), [choices](../../../03_coding/01_project/01_tests/choices.test.mjs) | Stories 20, 21 |
| BR-CFG-06 | 02, 03, 05, 06, 07 | CFG-03 | [First content](../../../02_design/08_configuration/01_solution/solution.md#the-first-content) | [check](../../../03_coding/08_configuration/01_tests/check.test.mjs), [library-file](../../../03_coding/08_configuration/01_tests/library-file.test.mjs). For projects: [suggest](../../../03_coding/01_project/01_tests/suggest.test.mjs). Rules 02 and 06: the reviewer of a change | Stories 20, 21 |
| BR-CFG-07 | 14 | ACT-01 | [Import](../../../02_design/08_configuration/01_solution/solution.md#importing-a-new-version) | [import](../../../03_coding/08_configuration/01_tests/import.test.mjs) | Story 20 |
| BR-CFG-08 | 01, 12 | CFG-01, CFG-07, CFG-11 | [Later parts](../../../02_design/08_configuration/01_solution/solution.md#room-for-the-later-parts) | Review of the design | Story 20 |

## Open questions

| Question | Answer used for now | Owner | Blocks |
|---|---|---|---|
| Who confirms the starter packs? | Nobody yet. All are marked as starters | Rajesh Verma names the expert | The first project with personal, health, payment card or financial data of a real customer |
| How do projects learn that a new pack may concern them? Suggestions appear only when somebody opens Project setup | The platform admin tells the project admins after an import | Rajesh Verma | Nothing now. Decide with the page for packs (CFG-03) |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 29 Dec 2026 |
