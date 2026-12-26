# Where each sdlcpipe feature comes from

Reference only. It records, on 26 December 2026, which features came from earlier pages and what changed. The scope in force is the [feature list](../../feature-list.md).

Every feature of the old SIA and SMD pages, sorted by capability, with the decision for each. It is the MVP scope.

- **Status:** Approved by Rajesh Verma, 25 December 2026, with the naming, save, run, publish, no-go, access and project changes of the same day
- **Names:** RAM (Review, Assurance & Monitoring) is the new name of SMD. SIA and RAM together are SIARAM
- **Sources:** [SIA page reference](SIA-Page-Component-Reference.md), [SMD dashboard reference](SMD-Dashboard-Component-Reference.md) and the old PMS repository

| Decision | Meaning |
|---|---|
| Keep | Same behaviour, built again cleanly |
| Change | Kept with a different behaviour, described in the row |
| New | Not in the old pages, asked for since |
| Drop | Not carried over, with the reason |

Everything not marked "Later" is MVP.

## Capabilities

| No. | Capability | Part | What it covers | Build order |
|---|---|---|---|---|
| 01 | `project` | SIA | Setup: title, description, domain, region, compliance choice, folders | 1 |
| 02 | `run` | SIA | Runs, active run, run history | 1 |
| 03 | `activity-log` | Shared | Every action, by whom, on what | 1 |
| 04 | `user-access` | Shared | Roles and what each may do | 1 (basic) |
| 05 | `vision` | SIA | Stage 0: vision canvas | 2 |
| 06 | `usage` | Shared | Tokens and cost per activity | 3 |
| 07 | `dashboard` | RAM | Overview, stage detail, SIA lane, trend, data checks | 3 |
| 08 | `configuration` | SIA | Templates, compliance packs, LLM models and routing | 4 |
| 09 | `discovery` | SIA | Stage 1: expectations, requirement packs, journeys and screens | 5 |
| 10 | `review` | SIA | Chunk review and sign-off | 6 |
| 11 | `requirement` | SIA | Stage 2: BRD | 7 |
| 12 | `solution` | SIA | Stage 3: architecture, principles, ADRs, solution design, data model, API contracts | 8 |
| 13 | `artifact` | RAM | Artifact register and repository browser | 9 |
| 14 | `traceability` | RAM | Coverage between stages, gaps, open items | 9 |
| 15 | `quality` | RAM | Quality score, gap score, go/no-go | 9 |
| 16 | `metrics` | RAM | SDLC delivery metrics | 9 |
| 17 | `decision-risk` | RAM | Decisions, ADR register, risks | 9 |
| 18 | `planning` | SIA | Stage 4 | 10 |
| 19 | `build` | SIA | Stage 5 | 10 |
| 20 | `testing` | SIA | Stage 6 | 10 |
| 21 | `release` | SIA | Stage 7 | 10 |
| 22 | `operation` | SIA | Stage 8 and change requests | 10 |
| 23 | `customer` | Shared | Customer record. In the MVP it is a field on the project | Later |
| 24 | `notification` | Shared | Alerts for reviews and failures | Later |
| 25 | `attachment` | Shared | Files attached to any item | Later |
| 26 | `feedback` | Shared | Survey and feedback | Later |

- **No.** is the fixed number of the capability. It is used in folder names in every lane, for example `02_design/01_project/`. It does not change, and a new capability takes the next free number.
- **Build order** says when it is built. Capabilities with the same build order are built together.
- `solution` and `build` are named that way because design and coding are already lane names.

## SIA and RAM are separate applications

- Each has its own files and can be deployed without the other.
- The layout and theme are one reusable package. Each application carries its own copy, so neither loads files from the other.
- SIA publishes its records in an agreed format (the contract). RAM reads only those, never SIA's code or internal data.
- Each keeps working when the other is not running. RAM then shows the last published data with its date.
- SIA reads one thing from RAM: the published go/no-go decisions (GEN-14).
- RAM never changes SIA's records. It keeps its own: scores, go/no-go confirmations and corrective actions.
- A capability marked "Shared" has a separate SIA part and RAM part.

## Rules for every SIA stage

| Id | Feature | Decision | Note |
|---|---|---|---|
| GEN-01 | Work is done one chunk at a time | Keep | |
| GEN-02 | Manual mode: copy the prompt, paste the whole answer, read and check it, save | Keep | |
| GEN-03 | API key mode: SIA calls the model itself | New | Same chunk definition and checks as manual mode |
| GEN-04 | Blocking problems, warnings and passes shown before saving | Keep | |
| GEN-05 | Questions come back with a recommended answer, then "ask again" | Keep | |
| GEN-06 | Two save buttons on every input and draft: "Save" (default) updates the current revision, "Save as revision" (optional) creates a new one | Change | The old version made a new revision on every save. A validated or scored revision is locked, so the next save starts a new one |
| GEN-07 | Check for AI tool names in customer-facing drafts | Change | Becomes a project setting |
| GEN-08 | Prompt shows its size and suggested model | Keep | |
| GEN-09 | Rules of the chosen compliance packs are added to the prompt | Keep | |
| GEN-10 | A changed input marks dependent chunks "Needs regeneration" | Change | The old version stopped at BRD; now it follows through every stage |
| GEN-11 | Gate: previous chunk not validated, with "continue anyway" | Keep | |
| GEN-12 | Same layout and theme in SIA and RAM: top bar, left navigation, breadcrumb, dark mode | Change | A reusable package used by two separate applications. The SIA/RAM switch is a link to the other application, hidden when its address is not set |
| GEN-13 | Colour themes: blue (default), teal, plum and slate, each in light and dark | New | Remembered separately in SIA and RAM |
| GEN-14 | A no-go in RAM stops the next stage in SIA. SIA can continue with a caveat statement | New | Only a project admin can do so. The caveat is kept with person, role and date, and shown in RAM |

## 01 project

| Id | Feature | Decision | Note |
|---|---|---|---|
| PRJ-01 | Title of the idea (up to 80 characters) | Keep | |
| PRJ-02 | Short description of the idea | New | |
| PRJ-03 | Primary and secondary business domain | Change | Suggested from title and description, then confirmed |
| PRJ-04 | Sub-domains, regions and sensitive data types | Keep | |
| PRJ-05 | Compliance packs suggested from domain, region and data types | Keep | |
| PRJ-06 | Folder setup | Change | Repository root and SIA output folder are chosen once; no reconnecting after a reload |
| PRJ-07 | Application in its own separate repository | New | For example `workspace\<customer>\<title>` |
| PRJ-08 | Project profile saved with "Save" or "Save as revision" | Change | Same rule as GEN-06 |
| PRJ-09 | Configuration in force shown | Keep | |
| PRJ-10 | More than one project | New | The old SIA was fixed to PMS |
| PRJ-11 | Customer name on the project | New | Used by the usage log |
| PRJ-12 | Project approval: draft, in review, approved | New | A platform admin approves. The project selector in SIA and RAM shows approved projects only. A later change needs no new approval, and a platform admin may approve their own project |
| PRJ-13 | Project code of three to six letters, suggested from the title | Keep | Every document id starts with it. Fixed after the first save |
| PRJ-14 | Archive and restore a project | New | A project is never deleted. Its records stay |
| PRJ-15 | "Choose folder" button for the repository and the output folder | Keep | Lists the folders of the server. A path can also be typed |
| PRJ-16 | Default folders on the server, from customer and title | New | Inside one workspace set by the platform admin: `workspace\<customer>\<title>` with `sia` inside it. A new repository gets the standard folders |
| PRJ-17 | Name of the compliance owner on the project | New | Optional. The person who answers for laws and standards; no account and no approval step |

## 02 run

| Id | Feature | Decision | Note |
|---|---|---|---|
| RUN-01 | New run, started with a purpose | Keep | Starts empty. RUN-01 and RUN-08 to RUN-11 need a project admin |
| RUN-02 | List of runs with status, documents and chunks validated | Keep | |
| RUN-03 | Only one active run per project | Change | The old SIA allowed two |
| RUN-04 | Run page with documents, chunk cards and recent events | Keep | |
| RUN-05 | Records the configuration in force and warns when it changed | Keep | A plain "Save" counts as a change too |
| RUN-06 | The active run is linked to RAM | Change | Happens when the run is published (RUN-11). The run page has a link that opens it in RAM |
| RUN-07 | Compare two runs | New | Mentioned as a reason for several runs, never built |
| RUN-08 | Activate a run | New | The run that was active is deactivated |
| RUN-09 | Deactivate a run | New | A project can have no active run |
| RUN-10 | Delete a run | New | Only when it is not active and RAM does not show it, after a confirmation. Its activity and usage records stay |
| RUN-11 | Publish the active run to RAM | New | A person selects "Publish". Saving or activating does not publish |

## 03 activity-log

| Id | Feature | Decision | Note |
|---|---|---|---|
| ACT-01 | One entry for every action, with person, role, stage and artifact | Keep | |
| ACT-02 | SIA event list with step and run filters, configuration changes marked | Keep | |
| ACT-03 | RAM activity screen with type filter: commits, decisions, status changes, sessions, reviews, gates | Keep | |

## 04 user-access

| Id | Feature | Decision | Note |
|---|---|---|---|
| ACC-01 | Roles: team member, project admin, platform admin | Change | The server enforces them; the old version only hid menus |
| ACC-02 | Reviewer roles: sponsor, product owner, business analyst, stakeholder, module SME, architects, dev lead, DBA | Keep | Experience designer and QA are added |
| ACC-03 | Company sign-in | Later | |
| ACC-04 | Initiator role: the company's primary contact, who can onboard any role and user before the company is onboarded | New | Any role except platform admin. A platform admin or project admin can make another user the initiator |
| ACC-05 | Invitation by email, sign-in with a password | New | Until company sign-in (ACC-03) exists |

## 05 vision (stage 0)

| Id | Feature | Decision | Note |
|---|---|---|---|
| VIS-01 | 20 plain-language questions in 7 steps with progress | Keep | |
| VIS-02 | Volume table with growth and five-year view | Keep | |
| VIS-03 | "Ask me what is missing" returns up to 4 questions | Keep | |
| VIS-04 | Vision draft of 16 sections, volumes checked against the input | Change | Written in 5 review chunks, not in one prompt |
| VIS-05 | Vision context passed to the next stage | Keep | |

## 06 usage

| Id | Feature | Decision | Note |
|---|---|---|---|
| USE-01 | Token log per activity: type, subtype, text, date, from, to, model, customer, application, use case | Change | The old log had stage and outcome only |
| USE-02 | Tokens consumed and cost per activity | New | |
| USE-03 | Price list per model | New | |
| USE-04 | Estimated rows for manual mode, clearly marked | New | A pasted answer carries no token count |
| USE-05 | Usage by stage and outcome in RAM | Keep | |
| USE-06 | Usage by session | Keep | |
| USE-07 | Usage visible to internal roles only | Change | The old cards were removed by hand before sharing |
| USE-08 | Token log of this project loaded once into SIA | New | `docs/usage/token-log.csv` becomes usage of the project SIARAM, so RAM shows it from the first activity on |

## 07 dashboard

| Id | Feature | Decision | Note |
|---|---|---|---|
| DSH-01 | Header with project, data date and health with its reason | Keep | |
| DSH-02 | Strip of 9 stages with status, quality score and dates | Keep | |
| DSH-03 | Gap score between stages on the strip | Keep | |
| DSH-04 | KPI tiles (11) | Keep | |
| DSH-05 | Done, Doing and Next board | Keep | |
| DSH-06 | What changed since the last update | Keep | |
| DSH-07 | Timeline of stages | Keep | Planned dates are added |
| DSH-08 | Refresh-due banner with commands to copy | Drop | RAM reads the records SIA publishes |
| DSH-09 | Stage page: status, exit gate, steps, milestones, artifacts, decisions, quality, metrics | Keep | |
| DSH-10 | SIA lane: runs, chunk strip, pending reviews by role, requirement packs, compliance packs | Change | SIA is now the source of official status, so it is no longer "not counted" |
| DSH-11 | Trend chart | Keep | |
| DSH-12 | Data and quality page: sources and warnings | Keep | |
| DSH-13 | Missing data is labelled, never shown as zero or red | Keep | |
| DSH-14 | Module filter and global search | Keep | |
| DSH-15 | Print one-page status report | Keep | |
| DSH-16 | Dashboard as one offline file with a "detached" banner | Later | Export for sharing |

## 08 configuration

| Id | Feature | Decision | Note |
|---|---|---|---|
| CFG-01 | Manage Template page: list and structure | Change | Add, edit and version; the old page was read only |
| CFG-02 | Project templates that override platform templates | New | |
| CFG-03 | Manage Compliance Pack page with 12 starter packs | Change | Add, edit and version; the old page was read only |
| CFG-04 | Certified PDF attached to each pack | New | |
| CFG-05 | Project-level compliance packs | New | |
| CFG-06 | Each rule names its stages and artifacts | Keep | |
| CFG-07 | LLM model profiles: provider, model, purpose, largest prompt, key variable name | Keep | Keys are never stored |
| CFG-08 | Routing rules by prompt type, stage, chunk and size, with fallback order | Change | Now used for real calls |
| CFG-09 | Try a prompt against the rules | Keep | |
| CFG-10 | Platform and project level for models | New | |
| CFG-11 | Rubrics and metric definitions managed as library items | New | |

## 09 discovery (stage 1)

| Id | Feature | Decision | Note |
|---|---|---|---|
| DIS-01 | Expectations in everyday words, with "raised by" | Keep | |
| DIS-02 | Translated into business and technical requirement items | Keep | |
| DIS-03 | Playback: "Is this what you meant?" with confirm or correct | Keep | |
| DIS-04 | Changes to confirmed items shown side by side | Keep | |
| DIS-05 | New features confirmed by the product owner only | Keep | |
| DIS-06 | Requirement packs | Keep | |
| DIS-07 | Journeys, screens and UX summaries, traced to requirements | Change | One journey per chunk |
| DIS-08 | HTML mockups for each screen | New | The old SIA produced none |

## 10 review

| Id | Feature | Decision | Note |
|---|---|---|---|
| REV-01 | Validate or send back each chunk, per role | Keep | |
| REV-02 | Review on behalf of a role, recorded as person and role | Keep | |
| REV-03 | Cannot validate while coverage fails | Keep | |
| REV-04 | Sending back needs a comment | Keep | |
| REV-05 | Count of waiting reviews in the navigation | Keep | |

## 11 requirement (stage 2)

| Id | Feature | Decision | Note |
|---|---|---|---|
| REQ-01 | BRD in chunks with input checklist | Change | Functional requirements one use case at a time |
| REQ-02 | Checks for ids, sections and unconfirmed items | Keep | |
| REQ-03 | Coverage of confirmed requirements | Keep | |
| REQ-04 | Shadow run against an approved BRD | Keep | Used to compare with the old LMS documents |
| REQ-05 | Application-level BRD and supporting-function BRD | New | The old SIA drafted module BRDs only |

## 12 solution (stage 3)

| Id | Feature | Decision | Note |
|---|---|---|---|
| SOL-01 | Architecture and design document (Part01), one section per chunk, once per application | New | Old template exists, SIA could not draft it |
| SOL-02 | Principles, patterns and best practices (Part01a), 330-item catalogue in 18 groups | New | Same |
| SOL-03 | ADRs in the Part01a format | New | Same |
| SOL-04 | Standards, 12 areas, tailored to the application | New | Old PMS standards are the starting point |
| SOL-05 | Solution design (Part02), one function per chunk | Keep | |
| SOL-06 | Data model (Part03) | New | Old template exists |
| SOL-07 | API and event contracts before code | New | |
| SOL-08 | Coverage of BRD items | Keep | |
| SOL-09 | Changes needed in shared documents are listed | Keep | |
| SOL-10 | Register a hand-written draft | Keep | |

## 13 artifact

| Id | Feature | Decision | Note |
|---|---|---|---|
| ART-01 | Artifact list with type, status and module filters | Keep | |
| ART-02 | Artifact page with versions, reviews, findings and upstream/downstream flow | Keep | |
| ART-03 | Repository browser with file kinds and links | Keep | |

## 14 traceability (Reviews & gaps)

| Id | Feature | Decision | Note |
|---|---|---|---|
| TRC-01 | Coverage between consecutive stages with missing items | Keep | |
| TRC-02 | Coverage between two artifacts | New | |
| TRC-03 | Open items and findings with severity, owner, due date and status | Keep | |
| TRC-04 | List of recorded reviews | Keep | |

## 15 quality

| Id | Feature | Decision | Note |
|---|---|---|---|
| QLT-01 | Quality score per stage | Keep | |
| QLT-02 | Quality score per artifact | New | Old scores covered document sets |
| QLT-03 | Gap score between two consecutive stages | Keep | |
| QLT-04 | Gap score between two consecutive artifacts | New | |
| QLT-05 | Go/no-go at stage and artifact level, for both scores | Change | A person confirms it; the old gates were mostly information only |
| QLT-06 | Pass, Conditional and Fail bands with knockout rules | Keep | |
| QLT-07 | Rubric library: 9 quality and 5 gap rubrics | Keep | Test plan and stories-to-tests rubrics still to be written |
| QLT-08 | Score detail with rule, evidence and points lost | Keep | |
| QLT-09 | Gap heatmap and score trend | Keep | |
| QLT-10 | Stale and unconfirmed scores flagged, scores recomputed | Keep | |
| QLT-11 | One scored review per revision, no repeat runs to raise a score | New | From the lessons learned |

## 16 metrics

| Id | Feature | Decision | Note |
|---|---|---|---|
| MET-01 | Catalogue of 34 delivery metrics in 7 groups | Keep | 23 were mandatory; to be confirmed per project |
| MET-02 | Target, actual, status, trend and history per metric | Keep | |
| MET-03 | Measured automatically where SIA has the data | Change | The old metrics needed CSV files and were never measured |
| MET-04 | Mandatory metrics without data listed | Keep | |
| MET-05 | Corrective actions with owner and due date | Keep | |

## 17 decision-risk

| Id | Feature | Decision | Note |
|---|---|---|---|
| DEC-01 | Decision list with area, stage and link to its record | Keep | |
| DEC-02 | ADR register | Keep | |
| DEC-03 | Risk list with likelihood, impact, owner and status | Keep | |
| DEC-04 | Decisions and risks recorded while working in SIA | New | The old ones were written by hand |

## 18 to 22: stages 4 to 8

SIA had no screens for these. The old SMD showed them as "Not started". The MVP has a basic version of each.

| Id | Feature | Decision | Note |
|---|---|---|---|
| PLN-01 | Epics and stories from the approved BRD and design | New | Stage 4 |
| PLN-02 | Stage 4 gate: coverage of BRD, design and stories | Keep | Shown in RAM |
| BLD-01 | One story at a time, failing test first | New | Stage 5 |
| BLD-02 | Build matrix: story by step | Keep | Shown in RAM |
| TST-01 | Test design, test results and defects | New | Stage 6 |
| TST-02 | Trace from requirement to test | New | |
| REL-01 | Release checklist and go/no-go | New | Stage 7: recorded in SIA, deployment runs outside |
| OPS-01 | Go-live and hypercare checklist | New | Stage 8 |
| OPS-02 | Change requests with the 10-step lifecycle | Keep | |

## Old features not carried over

| Id | Feature | Reason |
|---|---|---|
| DRP-01 | SIA as one file with built-in data | Replaced by a local server |
| DRP-02 | Browser folder access, Chrome or Edge only | Replaced by a local server |
| DRP-03 | SMD refresh prompts and build scripts | RAM reads the records SIA publishes |
| DRP-04 | PMS modules fixed in the configuration | Modules come from the project |
| DRP-05 | Rule against using git from SIA | To be decided in the build stage |
| DRP-06 | Project folders on a person's own computer | Folders are on the server only |

## Old library content to bring over

| Content | Count | Goes to | Decision |
|---|---|---|---|
| UX, BRD, HLD and standard templates | 14 | `library/templates/` | Change: remove PMS wording, split into chunks |
| Vision template | 1 | `library/templates/` | Keep |
| Prompt templates | 28 | `library/templates/` | Change: one prompt per chunk instead of session and execute pairs |
| SIA prompts and vision questions | 12 | `library/templates/` | Change: review each one, drop the build prompts |
| Compliance packs | 12 | `library/compliance-packs/` | Keep: add the certified PDFs |
| Rubrics | 14 | `library/rubrics/` | Keep |
| Metric catalogue | 1 | `library/metrics/` | Keep |
| PMS standards | 12 | `02_design/00_foundation/03_standards/` and `library/templates/` | Change: make generic |
| PMS ADRs, BRDs, HLDs and mockups | – | Stay in `docs/reference/` | Reference only |
