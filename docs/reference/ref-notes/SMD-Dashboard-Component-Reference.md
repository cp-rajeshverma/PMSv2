# SMD Dashboard – Component Reference

**Page:** `smd/web/PMS_SMD_Dashboard.html` (SMD v1.4)
**Data in the file:** generated 21 Dec 2026 23:27 IST, repo commit `b0e475f`, previous snapshot `snapshots/2026-12-19_2356.json`
**Purpose of this note:** every piece of the page, so the pieces can be read as the functional components of SMD (SDLC Monitoring & Dashboard).

---

## 0. What the page is

- A **single self-contained HTML file** of about 1.08 MB: inline CSS, inline JavaScript and two embedded JSON blocks. It needs no server and no network, and it opens by double-click.
- It is a **read-only** view of the repository. It never writes anything.
- It is built from three sources:
  1. `smd-template.html`: the renderer, i.e. layout, styles, views.
  2. `smd-data.json`: the condensed data. It sits in the file as `<script type="application/json" id="smd-data">` (about 862 KB).
  3. The token log: a second JSON block `id="smd-tokens"`, wrapped in `TK-START` / `TK-END` markers.
- `node smd/build.mjs` injects the data into the template and writes the page, plus `.smd-anchor.png` (a 1×1 marker image).
- It is a **single-page app with hash routing** (`#/…`). Every screen is deep-linkable and works with the browser back button.

### The data block, 22 top-level keys

| Key | What it holds | Count in this build |
|---|---|---|
| `meta` | version, timestamps, commit, remote URL, audience, trend series, quality settings | – |
| `app` | PMS name, modules, health, target go-live | – |
| `people` | named roles | 5 |
| `pipelines` | the transformation pipeline with its 9 stages | 1 |
| `cr_template` | change-request lifecycle names | 10 |
| `artifacts` | every governed document | 74 |
| `stories` | agile stories | 0 |
| `reviews` | recorded reviews | 45 |
| `findings` | open items / gaps | 352 |
| `coverage` | traceability between consecutive stages | 3 |
| `decisions` | decision log and ADRs | 242 |
| `activity` | commits, sessions, decisions, status changes | 367 |
| `change_requests` | live CRs | 0 |
| `risks` | risks from the BRD | 9 |
| `next_actions` | what is next | 12 |
| `repo_files` | linked repository files | 308 |
| `changes_since_last` | delta since the last refresh | 2 |
| `data_quality` | counts, warnings, recompute checks | – |
| `quality_rubrics` | rubric catalogue | 14 |
| `quality_scores` | Quality Review Scores and Gap Scores | 15 |
| `metrics` | delivery metrics | 34 items |
| `sia` | the SIA lane | – |

---

## 1. The page frame (present on every screen)

### 1.1 Top tool bar (sticky, 45 px, hidden when printing)

| Piece | Detail |
|---|---|
| **☰ Navigation toggle** | Shows or hides the left nav. Its state is saved in the browser (`pms-nav-collapsed`). It has `aria-expanded` and a changing tooltip ("Hide navigation" / "Show navigation"). |
| **SIA link** | Shown only if the data has SIA present and a page path. It goes to `sia/web/index.html`. Beside it is a `|` separator. |
| **SMD (current tool)** | The current tool, in bold accent colour (`aria-current="page"`). |
| **Right-hand label** | "SMD · SDLC Monitoring & Dashboard · PMS – Payroll Management System". |

The `SMD | SIA` pair is the switch between the two tools. SMD stays read-only, and SIA is the authoring and review tool.

### 1.2 Left navigation (230 px, sticky)

| Group | Items (route) |
|---|---|
| (top) | ▣ Overview (`#/`) |
| **Lifecycle** | Nine stage links, `0. Initiation & Governance` to `8. Go-Live & Hypercare` (`#/stage/N`). Each has a status mark: ✓ Completed, ◐ In Progress, ○ otherwise. Below them: ▦ Build matrix (`#/build`) |
| **Evidence** | ▤ Artifacts · 🗀 Repository · ⚑ Reviews & gaps · ◎ Quality · ▥ Delivery metrics · ⧉ SIA lane · ✔ Decisions · △ Risks · ↻ Activity |
| **After go-live** | ⇄ Change requests |
| **About** | 📈 Trend · ⓘ Data & quality |

The active item is highlighted. Below 900 px the nav becomes a stacked block instead of a side column.

### 1.3 Main-area header (above the screen content)

| Piece | Detail |
|---|---|
| **Detached-mode banner** | Amber banner, dismissible with ✕. It appears when the page is opened **outside** a checkout (e.g. as an email attachment). Detection: the page tries to load `../../smd/web/.smd-anchor.png` through a hidden `<img>`, and shows the banner if that fails. Text: full artifact and code links work only when opened from `smd/web/` inside a PMS checkout, while "Open on remote" links work from anywhere. |
| **Breadcrumb** | `PMS › Overview › Stage 3 – Solution Design (HLD) › …`. Intermediate crumbs are links, and the last is bold. |
| **Global search box** | Placeholder "Search artifacts, decisions, files…". It matches case-insensitively against code, name, summary, type and path. If you type while on a screen that has no searchable list, it jumps to `#/artifacts`. It filters Artifacts, Repository, Decisions, Activity and Gaps, and also the stage artifact tables and SIA documents. |
| **◐ Dark-mode toggle** | Switches `data-theme` between light and dark. The choice is saved (`smd-theme`) and defaults to the OS preference. |
| **⎙ Print button** | Goes to the Overview and then opens the print dialog (about 150 ms later). The print stylesheet hides nav, toolbar, chips and banners, uses white and 11 px type, and avoids page breaks inside cards and KPI tiles. |
| **Module filter chips** | `All modules`, `EIMS – Employee Information`, `AMS – Attendance`, `LMS – Leave`, `SMS – Salary`. Toggle buttons (`aria-pressed`). The filter applies across screens: artifact lists, stage tables, repo tree, build matrix, SIA documents, gap heatmap rows, and the "Artifacts approved" KPI. |

### 1.4 Footer

`SMD 1.4 · PMS · generated 21 Dec 2026 · read-only view of the repository`.

### 1.5 Cross-cutting behaviours

- **Sortable tables.** Every `table.sortable` sorts by clicking a column header (ascending, then descending, with natural number ordering).
- **File links** (`flink`). Each file link is built from three parts:
  1. A **file-type icon**: 🖼 image, 🌐 html, 📄 md, ⌨ code or data, 📕 pdf, 📎 office, 📄 default.
  2. A **local link**, relative to the checkout (`../../path`). It opens in a new tab.
  3. A **↗ link** to the remote GitHub copy (`https://github.com/cp-rajeshverma/PMS/blob/main/…`), plus a **⧉ copy-path button** (clipboard, with a prompt fallback).
  A missing path shows "not yet in repo".
- **Status badges** (`badge`). A fixed vocabulary, each with colour and icon:
  - Green ✓: Completed, Approved, Passed, Accepted, Resolved.
  - Amber: In Progress ◐, Draft ✎, In-progress ◐.
  - Violet: In Review ◔, Approved-with-comments ✓.
  - Red: Rework ↺, Open !, Blocked ⛔, Failed ✕.
  - Grey: Pending …, Planned ○, Not Started ○, Superseded ⊘, Skipped –.
- **Severity badges.** Critical and High are red ▲, Medium is amber ◆, Low is grey ▽.
- **Source badges** (`src`). The label shows how a fact was derived: `declared` (document control, decision log, front-matter), `git` (commit history), `config` (SMD configuration) or `inferred` (dotted border: derived from content or file names).
- **Cross-reference links** (`alink`). An artifact code links to `#/artifact/CODE`, and a decision id (D-nn) links to `#/decisions/D-nn`.
- **Reference links** (`refl`). A `#/…` link shows as "open", a 7-hex commit shows as a commit link to the remote, and anything else is treated as an artifact or decision id.
- **Date format.** `21 Dec 2026`.
- **Accessibility.** Focus outlines, `aria-label`s on buttons and chevrons, role attributes on tabs, chips and the strip, and a `tabindex="-1"` view container.
- **Colour system.** CSS variables for `ok / warn / bad / info / none / accent`, in light and dark sets.

---

## 2. Overview (`#/`)

The Overview is the 10-second answer page. From top to bottom:

### 2.1 Hero card

- **Title:** `Payroll Management System (PMS)`.
- **Subline:** "Proof of concept · PMS transformation (POC) · Data as of 21 Dec 2026 23:27 IST · commit b0e475f".
- **Health pill:** `● Health: Green` (G / A / R). The tooltip and a line beneath hold the **health reason**. In this build the reason says:
  - Stage 3 was signed off on 9 Dec 2026 (D-216).
  - The BRD baseline is v1.6 and the HLD baseline is v1.4.
  - No Critical or High finding is open and nothing is overdue.
  - Stage 4 is next and not yet started.
  - A summary of the quality scores.

### 2.2 Refresh-due banner (v1.2)

An amber banner with "Refresh due (n):". For each due item it shows the reason (first sentence) and a **ready-to-paste command** with a ⧉ copy button, then "Details →" to `#/metrics`. It has a **Dismiss** button that hides it for the session. Here n = 6:
- 1 metrics setup (`refresh --period 2026-11-15..2026-12-16`).
- 5 stale quality re-reviews (`review RUB-TEMPLATE`, `review RUB-BRD`, `review RUB-HLD`, `gap GAP-UX-BRD --gate`, `gap GAP-BRD-HLD --gate`).

SMD never runs these itself. It only reports them.

### 2.3 Pipeline card – "current stage"

**What the card is.** The lifecycle at a glance: the heading names the current stage (here `Stage 4 – Agile Planning`, with its status badge and percent complete), and below it a strip of **9 clickable chevrons**, one per stage, in lifecycle order. Clicking a chevron opens that stage's detail page (`#/stage/n`). The current stage has an accent outline.

**What each chevron contains, top to bottom** (shown with the Stage 3 chevron as the example: `Stage 3 · Step 4 / Solution Design (HLD) / Completed / Fail 80 / done 9 Dec 2026`):

| # | Field | Where it comes from | What it means | How to read it |
|---|---|---|---|---|
| 1 | **Stage number** ("Stage 3") | `stage.seq` | The position of the stage in the 9-stage delivery lifecycle, numbered **0 to 8**. It is the main identity of a stage and is used everywhere (nav, breadcrumbs, gates, quality rubrics, metrics). | Stages 0–3 are template-driven and manual; 4–8 follow agile delivery. |
| 2 | **Step number** ("Step 4") | `stage.repo_step` | The step of the **six-step repository workflow** that the stage belongs to: Step 1 structure and templates, Step 2 UX, Step 3 BRD, Step 4 HLD, Step 5 agile delivery, Step 6 deployment and hypercare. | It is **not** the same number as the stage, and it is not unique to a stage. Stage 0→Step 1, 1→2, 2→3, 3→4, **4, 5 and 6→Step 5**, **7 and 8→Step 6**. Several stages can sit in one step, so repeated step numbers are expected. |
| 3 | **Stage name** ("Solution Design (HLD)") | `stage.name` | The plain name of the phase: Initiation & Governance, Discovery & UX, Business Requirements, Solution Design (HLD), Agile Planning, Build, Testing, Release & Deployment, Go-Live & Hypercare. | The same name appears in the left nav and breadcrumbs. |
| 4 | **Stage status** (badge) | `stage.status` | **Completed** (green ✓): the stage's work is done and its exit gate decided. **In Progress** (amber ◐): work has started. **Not Started** (grey ○): nothing has begun. The chevron background follows it (green, amber or grey). | The percent complete and the gate decision are shown on the stage's own page, not on the chevron. Here Stages 0–3 are Completed and 4–8 are Not Started. |
| 5 | **Quality score** (small badge under the status) | the stage's `quality` block, from the scored quality reviews | The **Quality Review Score** of the stage's document set(s), from 0 to 100, with its **band**: **Pass** (at or above the rubric threshold, here 75, with no knockout), **Conditional** (up to 15 points below), **Fail** (below that, or any knockout). Flags: **🕒 stale** means a reviewed document has changed since the review, so re-review is due; **unconfirmed** means no person has confirmed the score yet. Other labels: **Not reviewed** (a rubric exists but no review has run) and **Not applicable** (no rubric covers the stage yet, e.g. Build and later). | A score counts towards a gate only when it is Pass and confirmed by a person. Stages 0–3 were signed off **before** quality scoring started, so their scores are information only. That is why Stage 3 can show **Fail 80** while its gate is **Passed**. This build: Stage 0 Pass 78.8, Stage 1 Pass 81.3, Stage 2 Pass 77.5, Stage 3 Fail 80, Stage 4 Not reviewed, Stages 5–8 Not applicable. |
| 6 | **Dates** (bottom line) | `stage.actual_start`, `stage.actual_end` | **Actual** dates only, never planned ones. "**done 9 Dec 2026**" is the actual end date of a completed stage. "**since 18 Nov 2026**" is the actual start date of a stage still in progress. A blank line means the stage has not started. | Planned dates appear on the stage's own page ("to be set based on progress" until set). In this build: Stage 0 done 18 Nov, Stage 1 done 15 Nov, Stage 2 done 21 Nov, Stage 3 done 9 Dec; Stages 4–8 blank. |

**Extra items on the strip, outside the chevrons**

- **Gap Score pills** between chevrons: a small pill (band icon and score) for each pair of consecutive document sets that is checked at that gate, e.g. BRD→HLD at Stage 3. Each links to the score detail. A pill appears only when a Gap Score exists.
- **"Ready for agile delivery" marker:** a dashed vertical label placed before Stage 4. It marks the point where Mockups, BRD and HLD are baselined and the work moves from template-driven stages to agile delivery.
- **Caption under the strip:** "Click a stage for its gate, steps, milestones and artifacts. Stages 0–3 are template-driven; stages 4–8 follow agile delivery."

**Reading the card in one sentence:** for each stage you see *which stage it is, which workflow step it belongs to, what it is called, whether it is done, how good its output scored, and when it actually started or finished.*

### 2.4 SIA lane card

Marked "(not part of official status)". It shows:
- SIA runs (count and how many are active).
- Review chunks validated, as x/y.
- Pending reviews by role.
- Chunks needing regeneration.
- Compliance packs in force.
- Requirement-pack counts: non-tech and tech, confirmed / proposed.
- The standing note: "SIA documents are drafts in a sandbox and are not counted in official status."
- A link to the SIA lane.

It shows "No SIA runs yet" if there are none. Here: 2 runs (both active), 19 chunks, 9 reviews pending, 0 needing regeneration, non-tech 50 confirmed, tech 1 confirmed.

### 2.5 KPI tiles (9 tiles, 11 when delivery metrics exist, as here)

| Tile | How it is computed |
|---|---|
| **Stages completed** | count of Completed stages / 9 |
| **Overall lifecycle progress** | average of the 9 stage percentages, with a progress bar |
| **Artifacts approved** | Approved artifacts / all artifacts, respecting the module filter |
| **Stories done** | Done stories / all stories (0/0 now) |
| **Open High / Critical items** | open findings with High or Critical severity, in red, linking to `#/gaps` |
| **Decisions recorded** | count of `D-` decisions (ADRs excluded), linking to `#/decisions` |
| **Avg Quality Review Score – completed stages** | mean of scored completed stages. Shows "not reviewed yet" if none. |
| **Lowest Gap Score** | the lowest current Gap Score, with its pair name. Shows "no gap score yet" if none. |
| **Delivery metrics** | the overall RAG (Red / Amber / Green) with the count of mandatory Red and no-data. Shows "not measured yet" when there is no record. |
| **Refresh due** | the number of due items |
| **To go-live** | days until the target go-live (29 Jan 2027), or "not set" |

### 2.6 Three-column board

- **✓ Done** shows the latest 7 completed milestones, newest first. Each has the stage link and the stage owner.
- **◐ Doing** shows artifacts in Draft or In Review. Each has its version, last update and author. It is empty now ("Nothing in progress").
- **→ Next** shows the `next_actions` list (12 items). Each has an owner, a "when" and a reference link. Items now:
  - Take the first metrics measurement.
  - Start Stage 4 and plan the dates.
  - Settle QF-004 and carry the deferred QR-015 findings into the Stage 4 gap checks.
  - Handle BRD wording at the next change (NFR-02, BR-AUTH-06 and others).
  - Re-run stale quality reviews.
  - Decide the owner, due date and status of QF-101 to QF-109.
  - Approve the eight Stage 4 rubrics.
  - Decide the 11 open standards items.
  - Write the API and event contracts (80 operations).
  - Confirm the identity-provider sign-in messages.
  - Move to PostgreSQL 19 when RDS offers it.
  - And a final item.

### 2.7 Two-column lower row

- **What changed since the last update.** Entries from `changes_since_last` with from → to text. Here: the SIA lane read (2 runs, 6 sandbox documents, 19 chunks, packs, 97 events, compliance: 12 packs read, none in force) and "186 SIA files indexed".
- **Timeline (actual).** An inline SVG Gantt of stages that have started: a bar from actual start to actual end (or today), green for Completed and amber for in-progress. It has day tick labels, a tooltip with the date range, and a caption "Planned dates will be added once set".

### 2.8 Token cards (internal view)

Both sit between `TK-START` / `TK-END` markers and are meant to be **removed manually before the page goes to the customer** (D-96, PR-04).
- **Token utilization – stage › outcome.** The summary line gives total tokens, effective tokens (input×1 + cache write×2 + cache read×0.1 + output×5), measured and not-recorded row counts, the source file `memory/usage/token-log.csv` and the build time. The table has a grey stage row (total, effective, requests, share bar) followed by an indented row per outcome or artifact (module, tokens, effective, requests, source, row count, last date). Unlogged outcomes show "not recorded". In this build:

  | Stage | Total tokens | Effective | Requests |
  |---|---|---|---|
  | 0 | 1.89M | 0.34M | 10 |
  | 1 | 56.2M | 8.04M | 196 |
  | 2 | 153.5M | 24.9M | 560 |
  | 3 | 493.6M | 73.8M | 1,627 |
  | X (cross-stage governance and tooling) | 332.6M | 50.2M | 993 |
  | **All** | **1.038B** | **157.3M** | – |

  180 rows are measured and 13 are not recorded.
- **Token readings – whole session.** One block per working session (40 sessions here). A bold header carries the latest cumulative reading (requests, tokens, effective, context split: instructions / files and commands / documents / conversation / other, flagged as an estimate). Indented rows are the individual readings, with date, checkpoint, ref, input / cache write / cache read / output and any note.

---

## 3. Stage detail (`#/stage/0` … `#/stage/8`)

One screen per lifecycle stage.

### 3.1 Header card

- Stage name, repo step, owner (all stages: Rajesh Verma), and a **driven-by label**: `Manual` (template-driven) or `Agile` (agile delivery).
- Status badge, percent, and a progress bar.
- Key–value block: actual start / end, planned start / end ("to be set based on progress" when empty), data source badge.
- Previous / next stage links.

### 3.2 Exit gate card

- Gate decision badge (Passed / Pending), plus "Decided by … on …" once decided.
- The **criteria table**: a ✓ or ○ per criterion, a tag for score-based criteria (`Quality Review Score` or `Gap Score`), the text, and an evidence file link.
- **Open items affecting this stage.** Open findings whose source or target artifact belongs to the stage.

### 3.3 Steps and milestones card

- Steps table: id, name (with the artifact link), role or agent, status, date.
- Milestones table: name, status, date.

### 3.4 Other cards on a stage

- **Addendum.** Lists addendum artifacts "listed only – does not change this stage's status, percent or gate" (none today).
- **Quality panel.** The stage score, a "knockout" badge if any, the information-only note for gates signed off before scoring, a rubric table (rubric and version, document set, weight, score badge, **sparkline trend**), and the Gap Scores at this gate.
- **Delivery metrics panel.** The metrics mapped to the stage (target, actual, status, trend). It is labelled "information only – no effect on health or this gate".
- **Artifacts table.** Code, name, stage, status, version, author, date, file.
- **Decisions in this stage.** A decision table.

### 3.5 The nine stages in this build

| # | Stage | Repo step | Status | Gate | Quality | Criteria | Steps | Milestones |
|---|---|---|---|---|---|---|---|---|
| 0 | Initiation & Governance | Step 1 | Completed 100% (15–18 Nov) | Passed | Pass 78.8 | 4 | 6 (S0.1–S0.6) | 3 |
| 1 | Discovery & UX | Step 2 | Completed (15 Nov) | Passed | Pass 81.3 | 5 | 7 | 2 |
| 2 | Business Requirements | Step 3 | Completed (18–21 Nov) | Passed | Pass 77.5 | 8 | 10 | 9 |
| 3 | Solution Design (HLD) | Step 4 | Completed (21 Nov – 9 Dec) | Passed | Fail 80 (information only) | 8 | 6 | 22 |
| 4 | Agile Planning | Step 5 | Not Started | Pending | Not reviewed | 7 | 6 (S4.1–S4.6: Product brief, PRD, UX spec, Architecture, PO validation and sharding, Epics and stories) | 0 |
| 5 | Build | Step 5 | Not Started | Pending | Not applicable | 3 | 10 (S5.1–S5.10, story drafted … Done) | 0 |
| 6 | Testing | Step 5 | Not Started | Pending | Not applicable | 3 | 5 | 0 |
| 7 | Release & Deployment | Step 6 | Not Started | Pending | Not applicable | 1 | 4 | 0 |
| 8 | Go-Live & Hypercare | Step 6 | Not Started | Pending | Not applicable | 2 | 3 | 0 |

Stage 4 gate criteria: PRD ↔ BRD coverage ≥ 95%, Architecture consistent with HLD, Stories ↔ PRD coverage = 100%, a Quality Review Score criterion, and three Gap Score criteria (HLD→Architecture, BRD→PRD, PRD→Stories). Stage 5 gate criteria: all stories Done, code-review and unit-test evidence present, CI green on main.

`data.app.target_go_live` is 29 Jan 2027, and `P.current_stage` is 4.

---

## 4. Build matrix (`#/build`)

- A story × coding-step matrix. Columns are the Stage 5 steps (Story drafted … Done), with the role as the header tooltip. A ✓ badge is shown per completed step (tooltip carries the value) and ○ for the rest. The module filter applies.
- Empty state: "No stories yet – Build (Stage 5) has not started." There are 0 stories now.

---

## 5. Artifacts

### 5.1 List (`#/artifacts`)

- Heading with "n of N artifacts" (74 total).
- **Type filter** (10 types: Mockup + UX summary 17, HLD 16, Template 13, Standard 12, ADR 6, BRD 6, Governance 1, Decision log 1, UX journey index 1, Tooling 1) and **Status filter** (72 Approved, 2 Superseded).
- Table columns: Code, Name, Module, Stage, Status, Version, Completed / updated, Source, File. Counts by stage: Stage 0: 16, Stage 1: 19, Stage 2: 6, Stage 3: 33. By module: EIMS 7, AMS 6, LMS 6, SMS 5, ALL 50. By source: declared 70, git 2, config 2 (the About screen reports 4 for config; the two figures come from different counts and I did not trace the difference).

### 5.2 Artifact detail (`#/artifact/CODE`)

- Title, code, type, stage link.
- Key–value block: status, version, author, reviewers, module, step, started, completed, last updated, data-source badge, **Quality Review Score** (the specific score, or per-rubric badges for the stage, or "not applicable").
- Files list (labelled files with links) and an "inferred screenshot mapping" note where it applies. Then the summary.
- **Upstream → this → downstream** flow diagram built from `depends_on` and the reverse lookup.
- **Reviews** on the artifact (verdict badge, title, date, reviewers, decision-log link) and **Findings / open items** raised against it.

---

## 6. Repository (`#/repo`, optional `#/repo/folder`)

- Heading with the file count (308 files in the data). The text explains the three controls: link opens the file, ↗ opens on the remote, ⧉ copies the path.
- **Kind filter** (doc 154, artifact 79, code 28, image 15, template 14, sia-run 10, review 4, config 2, test 1, page 1).
- A **collapsible folder tree** (first two levels open). Each folder shows its file count. Each file row has: link, kind, last updated, and linked artifact codes. Each record also carries size, created date, last author and module.
- The module filter and global search apply.

---

## 7. Reviews & gaps (`#/gaps`, `#/gaps/FINDING-ID`)

### 7.1 Coverage between consecutive stages

| Pair | Covered | Detail |
|---|---|---|
| Mockups (SCR) → BRD set | 15 of 17 covered, 2 partial (SCR-SH-03, SCR-SMS-01) | declared 17, inferred 0 |
| UX journeys (UJ) → BRD set | 30 of 30 | declared 30 |
| BRD (FR / BR / VR / NFR) → HLD Part02 | 303 of 310 covered, 7 partial | declared 305, inferred 5 |

Each row shows the covered count, a percent bar (green at 100%, amber otherwise), the missing items, the **declared / inferred** split, the matching **Gap Score badge**, and a note with the source badge.

### 7.2 Open items and findings

- Heading shows how many are open (65 now).
- **Severity filter** and sortable table: Id (with an "inferred" tag where relevant), Severity, Category, Summary, Between (source → target links), Owner, Due, Status. A deep link highlights and scrolls to one finding.
- Data: 352 findings. By status: Resolved 202, Deferred-to-CR 82, Open 65, Accepted-risk 2, Closed 1. By category: Inconsistent 131, Missing 83, Ambiguous 61, Open item 41, NFR-gap 30, Out-of-scope 6. No open High or Critical item exists, which is why that KPI reads 0.

### 7.3 Reviews table

- 45 reviews, with Id, Type (peer 23, quality-review 13, stage-exit 5, gap 2, quality-gap 2), review title with artifact links, date, verdict, and a decision-log link.

---

## 8. Quality (`#/quality`) and score detail (`#/score/QR-nnn`)

### 8.1 Quality screen

- **Stage scores table:** stage, document-set rubrics, score badge, knockouts, "Confirmed" (yes or –), stale 🕒, and an "information only" note.
- **Gap heatmap:** modules × pairs in lifecycle order. Rows are EIMS, AMS, LMS, SMS, SUP and All (or the selected module plus All). Columns are the six gap pairs:

  | Pair | Rubric | Gate |
  |---|---|---|
  | UX→BRD | GAP-UX-BRD | 2 |
  | BRD→HLD | GAP-BRD-HLD | 3 |
  | HLD→Architecture | GAP-HLD-ARCH | 4 |
  | BRD→PRD | GAP-BRD-PRD | 4 |
  | PRD→Stories | GAP-PRD-STORIES | 4 |
  | Stories→Tests | GAP-STORIES-TESTS | 6 |

  Cells are green, amber or red (Pass / Conditional / Fail) and link to the score. Pairs with no rubric or no review are **hatched** and labelled "No rubric yet" or "Not reviewed". They are never shown as 0. Stale and unconfirmed flags appear in the cell.
- **Score trend:** per rubric, a sparkline plus the dated score history. A history entry from an earlier rubric version is annotated.
- **Rubrics table:** 14 rubrics with id, version, kind (Quality Review Score or Gap Score), unit or pair, stage, pass threshold, rule count (and how many are critical), and the rubric file link.

  | Group | Rubrics |
  |---|---|
  | Stages 0–3 (active) | RUB-TEMPLATE, RUB-UX, RUB-BRD, RUB-HLD, GAP-UX-BRD, GAP-BRD-HLD |
  | Stage 4 (draft, awaiting approval) | RUB-BRIEF, RUB-PRD, RUB-UXSPEC, RUB-ARCH, RUB-STORY, GAP-HLD-ARCH, GAP-BRD-PRD, GAP-PRD-STORIES |

  Set thresholds are 75 and gap thresholds are 85.

### 8.2 Score detail

- Title (Quality Review Score or Gap Score id), rubric and version, pair, stage, date.
- Band badge, "confirmed by …" or "unconfirmed", "🕒 stale – re-review".
- A **recompute notice** if SMD's recomputed score differs from the recorded one.
- Documents reviewed with versions and revisions, runs and variance, and knockouts.
- **Rules table**, sorted by points lost: rule id (with a "critical" badge), criterion, weight, score 0–4, contribution, lost, evidence, rationale, confidence.
- For gap scores: **components** (coverage, orphans, consistency, findings, with weights) and the **coverage table** (source, targets, status, trace, note) with orphans listed.
- **Findings raised** by that review.

### 8.3 The scores in this build (15 records)

- Current scores in the stage chevrons: Stage 0 Pass 78.8, Stage 1 Pass 81.3, Stage 2 Pass 77.5, Stage 3 Fail 80.
- Records QR-001 to QR-015. All but QR-009 are stale (a reviewed document moved on). QR-007, QR-010, QR-012 and QR-014 are unconfirmed.
- **Recompute check:** 15 recomputed, 3 mismatched. SMD keeps the recomputed value:

  | Record | Recorded | Recomputed |
  |---|---|---|
  | QR-006 | 92 | 93.3 |
  | QR-014 | 80.1 | 91 |
  | QR-015 | 83.3 | 92 |

  QR-014 and QR-015 are Fail only through the knockout `nfr_coverage < 100`.
- **Rules:** Quality Review Score = Σ(rule score ÷ 4 × weight) ÷ Σ weight (excluding N/A) × 100; a critical rule below 2 caps the score at threshold − 16 (Fail). Gap score = (C×w_cov + O×w_orph + K×w_cons + P×w_find) ÷ 100. Bands: Pass ≥ threshold with no knockout; Conditional within 15 below; Fail below that or on any knockout.
- **Gate rule:** a score counts towards a gate only when it is Pass (or Conditional with recorded conditions) **and confirmed by a person**. Stages 0–3 were signed off before scoring began, so their scores are information only.

---

## 9. Delivery metrics (`#/metrics`, `#/metrics/TAB`, `#/metric/MET-id`)

### 9.1 Metrics screen

- **Header card.** If there is no measurement it reads "Not measured yet", states the catalogue version (1.0, approved), the number of metrics that apply to PMS, and the 14-day refresh cadence. Once a record exists it shows the **overall RAG** (Red if any mandatory metric is Red; Amber if a mandatory metric is Amber or two or more good-to-have metrics are Red; otherwise Green), the period, who confirmed it, and counts (Green, Amber, Red, No data, N/A, Target not set, Stale).
- **Tab bar by stage.** Executive (X), 1 Initiation & Planning, 2 Requirements & Design, 3 Development & Build, 4 Testing & QA (SIT / UAT), 5 Deployment & Release, 6 Operations & Maintenance.
- **Metric table per tab:** Metric (link and id), Priority, Target (≥ / ≤ / ±), Actual, Status, Trend, sparkline, Note. A metric whose applicable-from stage is still ahead shows "N/A until Stage n". A tab not yet applicable shows "Not applicable until Stage n".
- **Mandatory metrics without data** card.
- **Risks, deviations & corrective actions** with status and owner filters (id, metric, root cause, corrective action, owner and role, due, status). There are none now.
- **Refresh due** list with the commands and the copy buttons.
- **Status vocabulary:** Green ✔, Amber ◐, Red ✖, No data ∅, N/A ·, Target not set ◌, Stale 🕒, Not measured yet —, and "check – status mismatch" (!). "No data", "N/A" and "Target not set" are never shown as 0 or Red.

### 9.2 Metric detail

Name and id; stage; priority (with the reference priority if tailored); status, trend and value; formula; unit and direction; target; Green-when and Amber-when conditions; PMS tailoring note; **reused score** (link to the Quality Review Score it reuses); note; by-module table; history (period, actual, status, catalogue version, flagged "not like-for-like" across catalogue versions); the metric's actions.

### 9.3 The catalogue in this build

- 34 metrics: 23 mandatory, 8 good-to-have, 2 optional, plus 1 not applicable (MET-1-04 is "N/A" and shown separately).
- By stage tab: X 5, 1 4, 2 4, 3 6, 4 7, 5 4, 6 4.
- No measurement exists yet (`latest_record` is null), so all 33 applicable metrics show "Not measured yet".
- `affects_health` is **false**: metrics never change health or a gate.

---

## 10. SIA lane (`#/sia`, `#/sia/run/RUN-id`)

The SIA lane is read-only and **never part of official status**. It changes no stage, gate, health, score or metric.

### 10.1 SIA screen

- **Compliance packs card** (12 packs). Grouped Industry or IT. Each pack is a collapsible block with applied tick, name, id, status, owner, rule count, "in force" or "not chosen", the standard and scope, and a rule table (rule and title, what the reviewer looks for, stages, artifacts). The card also shows the profile file, who saved it and when, and a note that the packs are starter checklists that the owner confirms. Packs here:
  - AMLKYC, DPDP, FERPA, GDPR, HIPAA, PCIDSS, SOX, TMF (industry).
  - ISO27001, SAFe, TOGAF, WCAG (IT).
  - None is applied yet.
- **SIA runs table:** Run, Status, Started, Documents, Chunks validated, Coverage, Configuration, "Open in SIA". Runs now:
  - RUN-001: active, started 17 Dec 2026, 5 documents, coverage 47/47 with 0 orphans.
  - RUN-002: active, started 17 Dec 2026, 1 document.
  - Configuration shows `platform … · project …` revisions, or "—" if none.
- **Per-run document cards:** document code, type, revision, chunks validated, **review-chunk strip**, sandbox draft link, and for shadow runs the master link.
- **Pending reviews by role** (table and waiting list: run, document, chunk, role). 9 pending.
- **Requirement packs:** Non-tech and Tech rows (confirmed / proposed / changed), revision label "non-tech r0.30, tech r0.1", chunks needing regeneration, SIA events (97) and configuration changes (3).
- **Chunk statuses:** Not started ○, Draft ✎, In review ◔, Validated ✓, Rework ↺, Needs regeneration ⟳.
- Each chunk card shows id and sections, status, revision, reviewers, "Validated … by … · date" (including "on behalf of"), and any regeneration reason.

### 10.2 SIA run detail

Header with status, start date, chunks validated, coverage; run-file link; "Configuration when started" and **Open in SIA**; document cards; pending reviews for the run; the run's events from the activity feed (`sia-session` type).

---

## 11. Decisions (`#/decisions`, `#/decisions/D-nn`)

- Heading: "242 decisions and ADRs, newest first. Approver: Rajesh Verma (product owner)."
- Table: Id, Date, Area, Decision text, plus a decision-log or ADR file link, and Stage link. A deep link scrolls to and outlines the decision.
- Areas include Architecture (100), BRD (36), Templates (18), Process (16), Standards (13), Business (9), UX (8), EIMS (5), SMS (4), Gate (3), Governance (3), LMS (3), and others.
- Decisions that mention token usage show neutral wording (see §14).

---

## 12. Risks (`#/risks`)

Nine risks recorded in BRD §10. Table: Id, Risk text (with a "BRD §10" link), Likelihood, Impact (severity badges), Owner, Status. For example R-01: an attendance-approved hand-over to SMS is lost, so no salary record is created (Low likelihood, High impact, owner Enterprise Architect, Open).

---

## 13. Activity (`#/activity`)

- 367 events, newest first, with a **Type filter**: commit 240, decision 43, status-change 26, session 26, sia-session 15, quality-review 14, gate 2, review 1.
- Each row shows date, type badge, summary, actor (human or agent), and a reference link (commit hash, decision, or `#/` link).

---

## 14. Change requests (`#/crs`)

- Empty state until go-live ("No change requests yet – PMS is not live").
- The **CR lifecycle template** is shown as a chevron strip, in 10 steps: Intake & Triage → Impact Analysis & CAB → Delta UX → Delta BRD → Delta HLD → Agile Planning → Build → Testing (incl. regression) → Release → Close & Re-baseline.
- After go-live each CR (or bundle) runs its own pipeline, separate from the transformation pipeline. CRs are recorded as `crs/CR-YYYY-NNN_*.md`.

---

## 15. Trend (`#/trend`)

- An SVG line chart of cumulative values per refresh date, from `meta.trend`: **decisions** (accent colour), **commits** (violet) and **artifacts done / drafted** (green).
- It has a y-axis with 0, half and max labels, circle markers with tooltips, and date labels. There are 23 points, from 15 Nov to 17 Dec 2026 (decisions 25 → 242, commits 21 → 415, artifacts done 21 → 72). Each SMD refresh adds a point. With fewer than 2 points it says "Not enough history yet".

---

## 16. Data & quality (`#/about`)

- **Provenance card:** generated date and time and generator, repository root and commit, working-tree note, remote URL, audience ("customer-facing (rule PR-03 applied)"), artifact sources (70 declared, 2 git, 4 config, 0 inferred), and the count of linked repository files.
- **Warnings card:** the list of data-quality warnings, for example:
  - No artifact carries an `smd:` front-matter block yet.
  - Screenshot mapping is inferred from file names (SCR-EIMS-02 and SCR-SH-02 have none).
  - Internal tooling, working memory and session notes are excluded.
  - FR numbering gaps are by design.
  - BRD reviewer names are POC sample names.
  - Stage 7 step S7.2 still names the former cloud target.
  - The `docs/05-contracts` folder is not yet mapped.
  - Plus others.
- **Quality scoring card:** rubrics loaded, scores recomputed and mismatched, the three formula lines, and the gate rule.
- **Delivery metrics card:** catalogue version and status, metric count, latest measurement, statuses checked and mismatched, the status rule, the overall-RAG rule, and the refresh note.
- **SIA lane card:** runs read (2), chunks read (19), configuration revisions read (0), and the rule.
- **How to refresh:** run `smd/prompt/smd-update-prompt.md`. It also explains the four source-badge meanings.

---

## 17. Behaviours that apply across the whole page

1. **Source precedence:** declared > config > git > inferred. Every derived value carries a badge so a reader knows how firm it is.
2. **No hidden zeros:** not-reviewed, no-rubric, no-data, N/A and target-not-set are always labelled, never shown as 0 or Red.
3. **Recompute, don't trust:** SMD recomputes every quality score and checks every metric status, and keeps the recomputed value while listing mismatches as warnings.
4. **Neutral wording (PR-03):** in the customer-facing view, items naming AI tools or the delivery framework are shown with neutral text (44 items neutralised). The two token cards are the only exception, and are internal.
5. **Stale and unconfirmed flags:** a score is stale when a reviewed document moved to a newer version. A score counts for a gate only when it is confirmed by a person.
6. **Read-only and sandboxed:** SMD writes nothing outside `smd/`. SIA content, metrics and compliance packs never alter official status.
7. **Offline and portable:** works from any folder. Links to repo files need the checkout, and remote links work anywhere.
8. **Acceptance targets** (from the generate prompt): the file stays under 2 MB, the Overview prints on one page, `build.mjs` reports 0 broken links, and the same data rebuilds an identical file.

---

## 18. Observations from reading this build

- **Stale figure in the health text.** The Overview health reason still quotes QR-015 as "83.3", but SMD recomputed it to **92** (Fail only through the NFR-coverage knockout). The About screen counts it as one of the 3 mismatches. The text should be refreshed at the next update.
- **Health is Green while quality shows Fail.** This is by design: stages 0–3 were signed off before scoring, so the Stage 3 Fail band is information only. It may still surprise a first-time reader.
- **Metrics are empty.** All 33 applicable metrics are "Not measured yet". Delivery metrics will stay empty until the first refresh is run (`refresh --period 2026-11-15..2026-12-16`).
- **Almost every quality record is stale.** 14 of the 15 score records are stale (only QR-009 is current). The Overview's refresh-due list lists five re-reviews as due (the latest score of each rubric).
- **The token cards must be removed before sharing.** They sit between the `TK-START` / `TK-END` markers.
