# sdlcpipe feature list

Every feature of SIA and RAM, sorted by capability. It is the MVP scope, except rows and capabilities marked "Later".

- **Status:** Approved by Rajesh Verma, 25 December 2026, with the naming, save, run, publish, no-go, access and project changes of the same day
- **Names:** SIA (SDLC In Action) and RAM (Review, Assurance & Monitoring), together SIARAM

Ids are never used again. A missing number belongs to a feature that was withdrawn.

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

| Id | Feature | Note |
|---|---|---|
| GEN-01 | Work is done one chunk at a time | |
| GEN-02 | Manual mode: copy the prompt, paste the whole answer, read and check it, save | |
| GEN-03 | API key mode: SIA calls the model itself | Same chunk definition and checks as manual mode |
| GEN-04 | Blocking problems, warnings and passes shown before saving | |
| GEN-05 | Questions come back with a recommended answer, then "ask again" | |
| GEN-06 | Two save buttons on every input and draft: "Save" (default) updates the current revision, "Save as revision" (optional) creates a new one | A validated or scored revision is locked, so the next save starts a new one. Small corrections do not pile up revisions |
| GEN-07 | Check for AI tool names in customer-facing drafts | Always a warning. A setting of the project follows when a project needs it |
| GEN-08 | Prompt shows its size and suggested model | |
| GEN-09 | Rules of the chosen compliance packs are added to the prompt | |
| GEN-10 | A changed input marks dependent chunks "Needs regeneration" | Follows through every stage |
| GEN-11 | Gate: previous chunk not validated, with "continue anyway" | |
| GEN-12 | Same layout and theme in SIA and RAM: top bar, left navigation, breadcrumb, dark mode | A reusable package used by two separate applications. The SIA/RAM switch is a link to the other application, hidden when its address is not set |
| GEN-13 | Colour themes: blue (default), teal, plum and slate, each in light and dark | Remembered separately in SIA and RAM |
| GEN-14 | A no-go in RAM stops the next stage in SIA. SIA can continue with a caveat statement | Only a project admin can do so. The caveat is kept with person, role and date, and shown in RAM |

## 01 project

| Id | Feature | Note |
|---|---|---|
| PRJ-01 | Title of the idea (up to 80 characters) | |
| PRJ-02 | Short description of the idea | |
| PRJ-03 | Primary and secondary business domain | Suggested from title and description, then confirmed |
| PRJ-04 | Sub-domains, regions and sensitive data types | |
| PRJ-05 | Compliance packs suggested from domain, region and data types | |
| PRJ-06 | Folder setup | Repository root and SIA output folder are chosen once; no reconnecting after a reload |
| PRJ-07 | Application in its own separate repository | For example `workspace\<customer>\<title>` |
| PRJ-08 | Project profile saved with "Save" or "Save as revision" | Same rule as GEN-06 |
| PRJ-09 | Configuration in force shown | |
| PRJ-10 | More than one project | Each project stays separate from the others |
| PRJ-11 | Customer name on the project | Used by the usage log |
| PRJ-12 | Project approval: draft, in review, approved | A platform admin approves. The project selector in SIA and RAM shows approved projects only. A later change needs no new approval, and a platform admin may approve their own project |
| PRJ-13 | Project code of three to six letters, suggested from the title | Every document id starts with it. Fixed after the first save |
| PRJ-14 | Archive and restore a project | A project is never deleted. Its records stay |
| PRJ-15 | "Choose folder" button for the repository and the output folder | Lists the folders of the server. A path can also be typed |
| PRJ-16 | Default folders on the server, from customer and title | Inside one workspace set by the platform admin: `workspace\<customer>\<title>` with `sia` inside it. A new repository gets the standard folders |
| PRJ-17 | Name of the compliance owner on the project | Optional. The person who answers for laws and standards; no account and no approval step |

## 02 run

| Id | Feature | Note |
|---|---|---|
| RUN-01 | New run, started with a purpose | Starts empty. RUN-01 and RUN-08 to RUN-11 need a project admin |
| RUN-02 | List of runs with status, documents and chunks validated | |
| RUN-03 | Only one active run per project | Everyone works in the same attempt |
| RUN-04 | Run page with documents, chunk cards and recent events | |
| RUN-05 | Records the configuration in force and warns when it changed | A plain "Save" counts as a change too |
| RUN-06 | The active run is linked to RAM | Happens when the run is published (RUN-11). The run page has a link that opens it in RAM |
| RUN-07 | Compare two runs | Shows on facts which attempt is better |
| RUN-08 | Activate a run | The run that was active is deactivated |
| RUN-09 | Deactivate a run | A project can have no active run |
| RUN-10 | Delete a run | Only when it is not active and RAM does not show it, after a confirmation. Its activity and usage records stay |
| RUN-11 | Publish the active run to RAM | A person selects "Publish". Saving or activating does not publish |

## 03 activity-log

| Id | Feature | Note |
|---|---|---|
| ACT-01 | One entry for every action, with person, role, stage and artifact | |
| ACT-02 | SIA event list with step and run filters, configuration changes marked | |
| ACT-03 | RAM activity screen with type filter: commits, decisions, status changes, sessions, reviews, gates | |

## 04 user-access

| Id | Feature | Note |
|---|---|---|
| ACC-01 | Roles: team member, project admin, platform admin | The server enforces them. Hiding a menu is not enough |
| ACC-02 | Reviewer roles: sponsor, product owner, business analyst, stakeholder, module SME, architects, dev lead, DBA, experience designer, QA | |
| ACC-03 | Company sign-in | Later. |
| ACC-04 | Initiator role: the company's primary contact, who can onboard any role and user before the company is onboarded | Any role except platform admin. A platform admin or project admin can make another user the initiator |
| ACC-05 | Invitation by email, sign-in with a password | Until company sign-in (ACC-03) exists |

## 05 vision (stage 0)

| Id | Feature | Note |
|---|---|---|
| VIS-01 | 20 plain-language questions in 7 steps with progress | |
| VIS-02 | Volume table with growth and five-year view | |
| VIS-03 | "Ask me what is missing" returns up to 4 questions | |
| VIS-04 | Vision draft of 16 sections, volumes checked against the input | Written in 5 review chunks, not in one prompt |
| VIS-05 | Vision context passed to the next stage | |

## 06 usage

| Id | Feature | Note |
|---|---|---|
| USE-01 | Token log per activity: type, subtype, text, date, from, to, model, customer, application, use case | |
| USE-02 | Tokens consumed and cost per activity | |
| USE-03 | Price list per model | |
| USE-04 | Estimated rows for manual mode, clearly marked | A pasted answer carries no token count |
| USE-05 | Usage by stage and outcome in RAM | |
| USE-06 | Usage by session | |
| USE-07 | Usage visible to internal roles only | |
| USE-08 | Token log of this project loaded once into SIA | `docs/usage/token-log.csv` becomes usage of the project SIARAM, so RAM shows it from the first activity on. Later lines can be added in the same way |

## 07 dashboard

| Id | Feature | Note |
|---|---|---|
| DSH-01 | Header with project, data date and health with its reason | |
| DSH-02 | Strip of 9 stages with status, quality score and dates | |
| DSH-03 | Gap score between stages on the strip | |
| DSH-04 | KPI tiles (11) | |
| DSH-05 | Done, Doing and Next board | |
| DSH-06 | What changed since the last update | |
| DSH-07 | Timeline of stages, with planned dates | |
| DSH-09 | Stage page: status, exit gate, steps, milestones, artifacts, decisions, quality, metrics | |
| DSH-10 | SIA lane: runs, chunk strip, pending reviews by role, requirement packs, compliance packs | SIA is the source of the official status |
| DSH-11 | Trend chart | |
| DSH-12 | Data and quality page: sources and warnings | |
| DSH-13 | Missing data is labelled, never shown as zero or red | |
| DSH-14 | Module filter and global search | |
| DSH-15 | Print one-page status report | |
| DSH-16 | Dashboard as one offline file with a "detached" banner | Later. Export for sharing |
| DSH-17 | Open questions and open items of all documents together on the overview | The ones that block work soonest come first. The full list is TRC-05 |

## 08 configuration

| Id | Feature | Note |
|---|---|---|
| CFG-01 | Manage Template page: list and structure | Change the texts, try them and version. A new template comes with the stage that uses it |
| CFG-02 | Project templates that override platform templates | |
| CFG-03 | Manage Compliance Pack page with 12 starter packs | Add, edit and version |
| CFG-04 | Certified PDF attached to each pack | |
| CFG-05 | Project-level compliance packs | |
| CFG-06 | Each rule names its stages and artifacts | |
| CFG-07 | LLM model profiles: provider, model, purpose, largest prompt, key variable name | Keys are never stored |
| CFG-08 | Routing rules by prompt type, stage, chunk and size, with fallback order | Used for every call in API key mode |
| CFG-09 | Try a prompt against the rules | |
| CFG-10 | Platform and project level for models | Models and rules for the platform. A project has a monthly limit and can exclude models |
| CFG-11 | Rubrics and metric definitions managed as library items | Built with `15_quality` and `16_metrics`, where their content is made |

## 09 discovery (stage 1)

| Id | Feature | Note |
|---|---|---|
| DIS-01 | Expectations in everyday words, with "raised by" | |
| DIS-02 | Translated into business and technical requirement items | |
| DIS-03 | Playback: "Is this what you meant?" with confirm or correct | |
| DIS-04 | Changes to confirmed items shown side by side | |
| DIS-05 | New features confirmed by the product owner only | |
| DIS-06 | Requirement packs | |
| DIS-07 | Journeys, screens and UX summaries, traced to requirements | One journey per chunk |
| DIS-08 | HTML mockups for each screen | |

## 10 review

| Id | Feature | Note |
|---|---|---|
| REV-01 | Validate or send back each chunk, per role | |
| REV-02 | Review on behalf of a role, recorded as person and role | |
| REV-03 | Cannot validate while coverage fails | |
| REV-04 | Sending back needs a comment | |
| REV-05 | Count of waiting reviews in the navigation | |

## 11 requirement (stage 2)

| Id | Feature | Note |
|---|---|---|
| REQ-01 | BRD in chunks with input checklist | Functional requirements one use case at a time |
| REQ-02 | Checks for ids, sections and unconfirmed items | |
| REQ-03 | Coverage of confirmed requirements | |
| REQ-04 | Shadow run against an approved BRD | Checks the result of SIA against a BRD that people already approved |
| REQ-05 | Application-level BRD and supporting-function BRD | |

## 12 solution (stage 3)

| Id | Feature | Note |
|---|---|---|
| SOL-01 | Architecture and design document (Part01), one section per chunk, once per application | Follows a library template |
| SOL-02 | Principles, patterns and best practices (Part01a), 330-item catalogue in 18 groups | Follows a library template |
| SOL-03 | ADRs in the Part01a format | |
| SOL-04 | Standards, 12 areas, tailored to the application | |
| SOL-05 | Solution design (Part02), one function per chunk | |
| SOL-06 | Data model (Part03) | Follows a library template |
| SOL-07 | API and event contracts before code | |
| SOL-08 | Coverage of BRD items | |
| SOL-09 | Changes needed in shared documents are listed | |
| SOL-10 | Register a hand-written draft | |

## 13 artifact

| Id | Feature | Note |
|---|---|---|
| ART-01 | Artifact list with type, status and module filters | |
| ART-02 | Artifact page with versions, reviews, findings and upstream/downstream flow | |
| ART-03 | Repository browser with file kinds and links | |

## 14 traceability (Reviews & gaps)

| Id | Feature | Note |
|---|---|---|
| TRC-01 | Coverage between consecutive stages with missing items | |
| TRC-02 | Coverage between two artifacts | |
| TRC-03 | Open items and findings with severity, owner, due date and status | |
| TRC-04 | List of recorded reviews | |
| TRC-05 | One list of the open questions of every document and decision | Collected from the documents, never typed twice. Each has an owner, the answer used for now and what it blocks |

## 15 quality

| Id | Feature | Note |
|---|---|---|
| QLT-01 | Quality score per stage | |
| QLT-02 | Quality score per artifact | In addition to the score per stage |
| QLT-03 | Gap score between two consecutive stages | |
| QLT-04 | Gap score between two consecutive artifacts | |
| QLT-05 | Go/no-go at stage and artifact level, for both scores | A person confirms it |
| QLT-06 | Pass, Conditional and Fail bands with knockout rules | |
| QLT-07 | Rubric library: 9 quality and 5 gap rubrics | Test plan and stories-to-tests rubrics still to be written |
| QLT-08 | Score detail with rule, evidence and points lost | |
| QLT-09 | Gap heatmap and score trend | |
| QLT-10 | Stale and unconfirmed scores flagged, scores recomputed | |
| QLT-11 | One scored review per revision, no repeat runs to raise a score | |

## 16 metrics

| Id | Feature | Note |
|---|---|---|
| MET-01 | Catalogue of 34 delivery metrics in 7 groups | 23 are proposed as mandatory; confirmed for each project |
| MET-02 | Target, actual, status, trend and history per metric | |
| MET-03 | Measured automatically where SIA has the data | No files to prepare by hand |
| MET-04 | Mandatory metrics without data listed | |
| MET-05 | Corrective actions with owner and due date | |

## 17 decision-risk

| Id | Feature | Note |
|---|---|---|
| DEC-01 | Decision list with area, stage and link to its record | |
| DEC-02 | ADR register | |
| DEC-03 | Risk list with likelihood, impact, owner and status | |
| DEC-04 | Decisions and risks recorded while working in SIA | |

## 18 to 22: stages 4 to 8

The MVP has a basic version of each.

| Id | Feature | Note |
|---|---|---|
| PLN-01 | Epics and stories from the approved BRD and design | Stage 4 |
| PLN-02 | Stage 4 gate: coverage of BRD, design and stories | Shown in RAM |
| BLD-01 | One story at a time, failing test first | Stage 5 |
| BLD-02 | Build matrix: story by step | Shown in RAM |
| TST-01 | Test design, test results and defects | Stage 6 |
| TST-02 | Trace from requirement to test | |
| REL-01 | Release checklist and go/no-go | Stage 7: recorded in SIA, deployment runs outside |
| OPS-01 | Go-live and hypercare checklist | Stage 8 |
| OPS-02 | Change requests with the 10-step lifecycle | |

## Library content at the start

| Content | Count | Kept in |
|---|---|---|
| UX, BRD, architecture, design and standard templates, split into chunks | 14 | `library/templates/` |
| Vision template | 1 | `library/templates/` |
| Prompt templates, one for each chunk | from 28 drafts | `library/templates/` |
| Stage prompts and vision questions | up to 12 | `library/templates/` |
| Compliance packs, each with its certified PDF | 12 | `library/compliance-packs/` |
| Domains, regions, sensitive data types, and notices about what no pack covers | 12, 7, 6 and 14 | `library/` |
| Rubrics | 14 | `library/rubrics/` |
| Metric catalogue | 1 | `library/metrics/` |
| Standards of the platform | 12 areas | `02_design/00_foundation/03_standards/` |
