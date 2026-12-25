# SIA Page – Component Reference

**Page:** `sia/web/index.html` (SIA – SDLC in Action, first slice, POC)
**Read from:** `index.html` (9 KB shell), its 8 script files in `sia/web/js/` (about 232 KB), `sia-config.yaml`, `README.md`, `USER-GUIDE.md`, `admin/`, the run files, `events.log` and the build script for the single-file version.
**Purpose of this note:** every piece of the page, so the pieces can be read as the functional components of SIA. It is the companion of the SMD Dashboard Component Reference.

---

## 0. What the page is

- SIA is the **producer** half of the PMS delivery tooling. It turns a person's plain-language description into requirements, and drafts each document section by section for the right person to check. SMD is the **observer**: it reads what SIA writes and shows it in its own SIA lane, never in official status.
- `index.html` itself is only a **shell**: styles, the top bar, an empty left navigation (`<nav id="nav">`), an empty main area (`<main>`, with `#crumb` and `#view`) and 8 `<script>` tags. Everything you see is drawn by the scripts. Script URLs carry a cache-buster (`?v=20261221a`), and the user guide says to reload with Ctrl+F5 after SIA is updated.
- **No server, no network, no build step for the live page.** The page reads and writes real folders on your computer through the browser's **File System Access API**. That is why it needs **Chrome or Edge** on a computer.
- **Manual mode** is the only mode today. At each step SIA builds a prompt, you run it in an assistant of your choice, and you paste the whole answer back. SIA reads it, checks it and saves it. SIA never calls a model itself.

### Two ways to open it

| File | What it is | Folders | Saved work |
|---|---|---|---|
| `sia/web/index.html` | The live page. | You connect two folders (the repository, read only, and the `sia` folder, read and write). The browser forgets the permission on reload, so you reconnect after every reload or reopen. | Written to the `sia` folder on disk. |
| `sia/web/PMS_SIA.html` (3.6 MB, generated, "do not edit") | The same page as **one file** with a built-in copy of the data (any browser, nothing to connect). | None. The built-in snapshot (templates, BRDs, HLD anchors, UX index, SMD stage names, and the sia folder contents) is exposed through a fake folder layer. The repository is read only. | Kept **in the browser** (localStorage) on top of the snapshot. A **Saved files** button in the top bar downloads them so they can be put in the sia folder by hand. |

`node sia/web/embed/build-single.mjs` builds the single file. It inlines every script, adds `embed/embed-fs.js` (the built-in folder layer), and embeds a JSON snapshot (`id="sia-data"`) taken at build time. It must be rebuilt after any change to the page, the scripts, or the files they read. Prompt: `sia/prompt/sia-build-single-prompt.md`. In the single file, the "Connect your folders" card is replaced by a built-in-data card with the **Saved files (n)** button, and the unsupported-browser banner is removed.

### The 8 script files

| Script | Size | Role |
|---|---|---|
| `core.js` | 67 KB | Pure functions, no screen. Own YAML reader and writer, prompt filling, id and revision numbering, chunk splitting and merging, answer parsing, coverage checks, review rules, stale-marking, model routing, compliance text, access roles, configuration revisions. Covered by `test/core.test.mjs`. |
| `app.js` | 39 KB | The frame: folder access, remembered folders, left navigation, routing, Setup, Runs, Events. |
| `vision.js` | 19 KB | Screen 1, Vision canvas. |
| `translator.js` | 20 KB | Screen 2, Expectations and translator. |
| `journeys.js` | 17 KB | Screen 3, Journeys. |
| `factory.js` | 47 KB | Screens 4 and 5, Artifact factory (BRD and HLD). |
| `review.js` | 9 KB | Screen 6, Section review. |
| `admin.js` | 15 KB | Admin: Templates, Compliance packs, Models and routing. |

Each screen registers itself in `SIA.views` and gets its container, the route argument and a shared context (`state`, file helpers, `esc`, `badge`, `refresh`, `render`, `domainText`).

### Routes (hash based)

`#/setup` · `#/runs` · `#/runs/RUN-nnn` · `#/events` · `#/vision/canvas|build` · `#/expectations/list|playback|packs` · `#/journeys/inputs|prompt|draft` · `#/factory/inputs|A|B|C|D|coverage|shadow` (BRD) · `#/factory/hld|F-A|F-B|F-C|coverage` (HLD) · `#/review` · `#/admin/templates|compliance|llm`. With no route, the page opens **Runs** if both folders are connected and a config is read, otherwise **Setup**.

---

## 1. The page frame (present on every screen)

### 1.1 Top bar (sticky, 45 px, hidden when printing)

| Piece | Detail |
|---|---|
| **☰ Navigation toggle** | Shows or hides the left navigation. The state is saved (`pms-nav-collapsed`), the same key SMD uses. It has `aria-expanded` and a changing tooltip. |
| **SIA (current tool)** | Bold, accent colour, `aria-current="page"`. |
| **SMD link** | `../../smd/web/PMS_SMD_Dashboard.html`. This is the `SIA \| SMD` switch. |
| **Right-hand label** | "SIA · SDLC in Action · PMS – Payroll Management System". The app name updates from the project title once the config is read (`<code> – <project title>`). |
| **Saved files** (single file only) | Pushed to the right. Opens a dialog to download what was saved in the browser. |

### 1.2 Unsupported-browser banner

An amber alert, hidden unless the browser has no folder picker: *"This page needs Chrome or Edge on a computer: it uses the browser's folder access…"*. The view is cleared when it shows.

### 1.3 Left navigation (264 px, sticky; hidden when ☰ is off; stacked below 820 px)

Built by `renderNav()`. From top to bottom:

| Block | Content |
|---|---|
| **Work** (group label) | **▷ Runs** with a count badge (the number of runs). When open it shows sub-links "All runs" and "RUN-nnn (active)". **≡ Events**. |
| **Active run** | A drop-down of the runs whose status is Active. It is disabled and reads "No active run" if there are none. The choice is remembered for the browser session (`sia-run`). |
| **Stage groups** | Steps grouped by SDLC stage, each group labelled `S0 · Initiation & Governance`, `S1 · Discovery & UX`, `S2 · Business Requirements`, `S3 · Solution Design (HLD)`. Stage names are read from `smd/smd-data.json` when the repository is connected, so SIA and SMD agree, and fall back to a built-in list otherwise. |
| | **S0:** 1 Vision canvas (sub-links: Questions, Review and build). |
| | **S1:** 2 Expectations (Expectations, Playback, Requirement packs) and 3 Journeys (Inputs, Prompt and answer, Draft and save). |
| | **S2:** 4 Artifact factory (Module and inputs, Chunk A · §1–§6, Chunk B · §7, Chunk C · §8–§9, Chunk D · §10–§17, Coverage, Shadow run). |
| | **S3:** 5 Artifact factory (Module and inputs, Chunk F-A · §1–§2, §3.1, Chunk F-B · §3.2, Chunk F-C · §4–§5, Coverage). |
| **All stages** | 6 Section review, with an amber badge showing how many chunks in the active run are still Draft, In review or Rework. |
| **Later stages** (collapsed list) | S4 Agile Planning, S5 Build, S6 Testing, S7 Release & Deployment, S8 Go-Live & Hypercare. Shown dimmed and not clickable: they are not built yet. |
| **Configuration** (pinned to the bottom) | **⚙ Admin** (tag "all projects") with sub-links Templates, Compliance packs, Models and routing, and **⌂ Setup** (tag shows the project code). Each is shown only if the chosen role may see it. |
| **Working as** | A role drop-down: Team member, Project admin or Platform admin. Saved in the browser (`sia-role`). |

Details of the nav items:
- Each step has its number (1, 2, 3, 4, 5, 6). The two factory entries are both "Artifact factory": numbered 4 under S2 (BRD) and 5 under S3 (HLD). The nav shows the sub-links only for the open item.
- A small green **draft** badge appears next to a step when the active run already holds a document of that type (Vision, Other for UX, BRD, HLD).
- The active item is highlighted, and the matching sub-link is bold.

### 1.4 Breadcrumb

Plain text above the view, for example `Work › Runs`, `Configuration › Admin`, `S2 · Business Requirements › 4. Artifact factory`, or `All stages › 6. Section review`.

### 1.5 Role guide ("Working as")

Declared in `sia-config.yaml` under `access`:

| Role | Sees |
|---|---|
| Team member | Work only |
| Project admin | Work and Setup |
| Platform admin (default) | Work, Setup and Admin |

If a role opens an area it may not see, the page shows "<Admin|Setup> is for platform administrators / project administrators…". **This is a guide to the layout, not access control.** There is no sign-in in the POC (D-240). Real enforcement comes later.

### 1.6 Shared behaviours on every screen

- **Prompt → answer pattern.** *Copy prompt* (clipboard, with a fallback), run it elsewhere, paste the **whole** answer, *Read the answer*. Results show red blocking lines, grey warnings and ✓ lines. *Save* is disabled until blocking problems are gone.
- **Errors** appear in a red box with `role="alert"`, notices in grey with `role="status"`.
- **Never overwrites.** Every save is a new revision file (`…-r0.N`). The one exception is `runs/RUN-nnn/run.yaml`, which is rewritten as chunk statuses change (git history is the record).
- **Status badges** for review chunks: Not started ○, Draft ✎ (amber), In review ◔ (violet), Validated ✓ (green), Rework ↺ (red), Needs regeneration ⟳ (red).
- **Tool-word check (PR-03).** Customer-facing drafts must not name AI tools. A pattern looks for words such as AI, LLM, ChatGPT, Claude, GPT, Copilot, Gemini, "language model", and phrases like "the prompt" or "your assistant". A hit shows a red notice with the surrounding words, and you decide whether it is an ordinary business word.
- **Dark mode** follows the operating system (no toggle on this page).
- **Event log.** Every action appends one line to `sia/events.log` in the SMD conventions format: `Session: <date> · Agent: SIA-<name> · Stage: <n> · Story/Artifact: <id> · Outcome: <text>`.

---

## 2. Setup (`#/setup`) – "Configuration" area, this project only

Opens by default when no folder is connected. Introduction: Setup applies to this project only; name the project, say what kind of business it is, connect the folders once.

| # | Card | Detail |
|---|---|---|
| 1 | **Give a title to your idea** | A text box (max 80 characters), **Save title** (also Enter). The title appears in the page header and in every prompt. Shows the document code (`PMS`, set in `sia-config.yaml`, it starts every document id). Saving writes a new `admin/project-profile-r0.N.yaml` and an event; "This title is already saved" if unchanged. |
| 2 | **Business domain and compliance** | Primary domain (Healthcare, Education, Retail and e-commerce, Banking and financial services, Insurance, Public sector and government, Telecom, Manufacturing, Travel and hospitality, HR and payroll, Other, with a free-text box for Other). **Sub-domains** as ticks, plus a free-text "other sub-domains" box. **Where will it be used?** (India, EU and EEA, UK, US, Middle East, other Asia-Pacific, other regions). **Which sensitive data?** (personal, health, payment card, children, financial). Then **Suggested compliance packs** with the reasons, a "check the region" tag, "Chosen earlier, not matched…", **General packs**, and **No pack yet** gaps. **Save domain and packs** writes a new profile revision and an event. A "Saved: …" line shows the saved domain context. |
| 3 | **Connect your folders** | Two rows. **Project repository (read only)** and **sia folder (read and write)**. Each shows *Choose folder*, *Change folder*, and *Reconnect "<name>"* when a remembered folder needs permission again. Checks: the repository folder must hold `docs` and `templates`; the sia folder must hold `sia-config.yaml`. The repository row lists the templates found. In the single file, this card is replaced by the built-in-data card. |
| – | **Configuration in force** | The project revision (title, domain, packs) and the platform revision (model routing) now in force. Every new run records them. |
| – | **Status** | "Both folders are connected. n run(s), n active · n event(s)", or a hint to connect both. |

**How the suggestion works** (`admin/domains.yaml`, read by Setup only): a pack is suggested when the project's domain **or** one of its sensitive data types matches, **and** (the pack names no region **or** one of its regions is chosen). Without a chosen region, a region-bound pack is still suggested but marked "check the region". Suggestions in the file today:

| Pack | Suggested when |
|---|---|
| HIPAA | Healthcare, US, health data |
| PCIDSS | Payment card data |
| TMF | Telecom |
| GDPR | EU or UK, personal data |
| DPDP | India, personal data |
| FERPA | Education, US |
| SOX | Banking or insurance, US, financial data |
| AMLKYC | Banking |
| WCAG | Public, education, retail, travel, banking, insurance, healthcare |

The packs are starter checklists, not legal advice, and the compliance owner decides.

---

## 3. Runs (`#/runs`, `#/runs/RUN-nnn`)

### 3.1 Runs page

- **What a run is for** card (open by default). A run is one sandbox workspace for one attempt at turning an idea into documents: drafts, packs, review chunks and the activity trail. Reasons to use more than one run: try another approach, compare drafts, start again from changed inputs, keep work apart, rehearse. One run is active at a time. A run is not a version of a document, and SMD does not count its documents in official status.
- **All runs** table: Run (link, with an *active* badge), Purpose, Status, Started, Documents (count), Chunks validated (x/y).
- **What is this run for?** (one line, max 200 characters) and **Start a new run**. It writes `runs/RUN-nnn/run.yaml` with: app, purpose, status Active, start date, `config_rev` (platform and project revisions), empty documents, and `coverage: {total 0, covered 0, orphans 0}`. The id is the next free `RUN-nnn`. An event is logged.

### 3.2 Run page

- Header: id, status, start date, chunks validated (x/y), and any read error.
- Purpose line, and the line **Configuration when started: platform …, project …**. It shows "unchanged", or an amber **Changed since: …**, with the note that later prompts use the latest configuration while drafted documents keep what they were built with. A run started before revisions were recorded shows "not recorded".
- "Sandbox draft. These documents are not counted in official status", and **See this run in SMD** (deep link to `#/sia/run/RUN-nnn`).
- One card per document: code, type (and "shadow run of <master>"), path, and **review-chunk cards** (chunk id and sections, status badge, reviewers, "Validated on behalf of … by …", or "Needs regeneration: reason").
- **Events for RUN-nnn**: the latest 8 events that mention it, and a link to all events.

### 3.3 Current state of the two runs

| | RUN-001 | RUN-002 |
|---|---|---|
| Started | 17 Dec 2026 | 17 Dec 2026 |
| Documents | 5: Vision, UX journey index (LMS), UX summaries (LMS), BRD M3-LMS, HLD Part02 M3-LMS Functional | 1: Vision (r0.1) |
| Chunks | 14, all Validated | 5, all Draft (9 reviews still due across the roles) |
| Coverage | 47 of 47 covered, 0 orphans | 0 of 0 |
| `config_rev` | not recorded (started before) | not recorded |
| Shadow reviews | SR-001 (RUB-BRD, LMS, 18 Dec) and SR-002 (RUB-HLD, LMS, 20 Dec) in `runs/RUN-001/reviews/` | – |

---

## 4. Events (`#/events`)

- Heading: newest first. It is the same `events.log` that SMD reads for its activity list.
- **Step filter** (built from the agents found in the log: today Expectations, Factory, Journeys, Review, Setup, Translator and Vision; Admin and Run appear once those have logged something).
- **Only lines that mention <active run>** tick box (disabled if no run is active).
- A count "n of N line(s)".
- Each line is monospace. Lines from **Admin** and **Setup** carry a violet scope tag, so configuration changes are easy to see.
- Today: 97 lines, starting 17 Dec 2026. By agent: Review 32, Translator 30, Factory 20, Vision 8, Setup 3, Journeys 3, Expectations 1.

---

## 5. Screen 1 – Vision canvas (S0) `#/vision/canvas` and `#/vision/build`

Turns plain answers into a **Vision & Objective** draft (a Stage 0 addendum) and a **context pack**.

### 5.1 Questions phase

- Header "1. Vision canvas – Answer in your own words. No technical knowledge needed." A note shows when earlier answers were loaded (the latest `01-vision-answers-r0.N.yaml`).
- Run line: "Saving into RUN-nnn", or a red notice if there is no active run (you can still answer).
- **Stepper** of 7 steps (pills with numbers, a ✓ once a step has an answer, current step highlighted, clickable): 1 Your idea · 2 Your business · 3 What you want to achieve · 4 Who will use it · 5 What it must do · 6 How big · 7 Limits and givens.
- Progress text "Step n of 7 · title · q of total" and a **progress bar**.
- One question at a time, with an example, a default where relevant, and a text box (5 lines for repeatable questions: "One item per line is fine").

The **20 questions**:

| Step | Questions |
|---|---|
| 1 Your idea | Q01 what to build (needed) · Q02 how it is done today and what goes wrong (needed) · Q03 why now |
| 2 Your business | Q04 kind of business (needed) · Q05 countries or regions · Q06 laws or rules · Q07 products or services sold (can be Not applicable) · Q08 customers, market, competitors (can be N/A) |
| 3 Goals | Q09 up to five goals with numbers (needed, repeatable) |
| 4 Users | Q10 who uses it (needed, repeatable) · Q11 technology comfort and devices |
| 5 Must do | Q12 main things it must do, marking must-haves (needed, repeatable) |
| 6 How big | Q13 users in year one (needed, numeric; also satisfied by a Year-1 normal in VOL-01) · Q14 busiest concurrent use · Q15 customers and products (can be N/A) · Q16 actions per day, week, month · Q17 growth other than 15% (default "15% per year, no jumps") |
| 7 Limits | Q18 budget, deadline, organisational limits · Q19 technology that must or must not be used (tech pack) · Q20 what is not in the first version |

Each question maps to a section of the Vision template. Buttons: **Back**, **Not applicable** (only where allowed), **Next** (the last one reads **Review my answers**), **Go to review**.
- **Volume table** appears after Q17: 7 rows (VOL-01 Registered users, VOL-02 Concurrent users, VOL-03 Customer base served, VOL-04 Products / services count, VOL-05, 06, 07 Transactions per day, week, month). Columns: Id, What, Who / which, Year 1 normal, Year 1 busiest, When is it busiest. Rows can be removed or added (**Add a row**). **Growth per year** (%, default 15). A live **five-year view** at that growth for the first three filled rows. Figures are used exactly as typed.

### 5.2 Review and build phase

- "n of 20 questions answered", and either "Still needed: Q01, …" (links back to each) or a green *Everything needed is answered*.
- Buttons: **Back to the questions**, **Save my answers** (new `01-vision-answers-r0.N.yaml`, with answers, volumes, growth and gap answers), **1. Ask me what is missing**, **2. Write the draft** (disabled while a needed answer is missing).
- "n earlier gap answer(s) will be included. You can ask for gaps more than once."
- **Questions prompt** (mode GAPS): up to 4 clarifying questions come back, each with its section, why, and a recommended answer filled in. **Use these answers** adds them to the gap answers.
- **Draft prompt** (mode DRAFT): the prompt is filled with project name, code, domain, author, date, answers, growth, volume tables, gap answers, the Vision template and the next revision.
- **Read the answer** checks: all **16 sections** present; **volumes match** what was typed; tool-word check. A preview of the draft is offered.
- **Save draft in RUN-nnn** writes `runs/RUN-nnn/docs/00-vision/PMS-VISION-001-r0.N.md` (with front-matter: code, type Vision, stage 0, author, reviewers, version, status Draft, run), adds the document to the run with **5 review chunks**, writes `packs/PMS/01-vision-context-r0.N.yaml` (for the translator), and logs an event.

Vision review chunks:

| Chunk | Sections | Reviewers |
|---|---|---|
| A | §1–§4 | Sponsor, Product owner |
| B | §5–§7 | Sponsor, Product owner |
| C | §8–§9 | Product owner |
| D | §10 | Product owner, Enterprise architect |
| E | §11–§16 | Product owner, Enterprise architect |

---

## 6. Screen 2 – Expectations and translator (S1) `#/expectations/list|playback|packs`

Turns expectations written in everyday words into confirmed requirement items.

### 6.1 Frame of the screen

- Notes: "Using the Vision context <file>: n persona(s), n feature(s)", or a red notice if no Vision context exists yet (you can carry on; personas and features will be unknown).
- On the list and playback tabs: **Confirming as** (a person's name, default from `review_on_behalf_of` in config) **for the role** (drop-down of the 9 roles in config).

### 6.2 Expectations tab

- Each expectation: id (`EXP-nnn`), a status badge (Draft amber, Translated violet, Confirmed green), "raised by …", the confirmed item ids, the text (an editable box while Draft), added clarifications, and a ✕ to remove a draft.
- **Raised by** and a box for a new expectation, with a placeholder example ("Managers should be able to approve leave from their phone"). Buttons: **Add expectation**, **Save my expectations** (new `02-expectations-r0.N.yaml`), **Build the prompt (n new)**.
- **Translator prompt** card: prompt text, **Copy prompt**, paste box, **Read the answer**. The prompt is filled with project, domain, module list, vision context summary, a pack index and the new expectations.
- **Other questions** card for loose questions that came back.

### 6.3 Playback tab (one card per translated expectation)

- The expectation and a plain-language **playback**.
- A table of **requirement items**: kind (**Business** or **Technical**), the statement (with a red "assumed" badge and its note when the translator assumed something), and links (module, personas, feature, or **new feature**).
- A note when it adds a feature that is not in the Vision: **only the Product owner can confirm** it.
- **Changes to what is already confirmed**: side-by-side *Today* and *Proposed* text with **Accept change** (the old item becomes *Changed*, a new item replaces it, and any chunk in an active run that used the old requirement is marked *Needs regeneration*; it logs how many) and **Keep as it is**.
- **Questions** with the recommended answer filled in, and **Add my answers and ask again**.
- **Is this what you meant?** → **Yes, confirm** (writes the packs and the expectations file, logs the ids), or a correction box and **Correct and ask again** (returns it to Draft).

### 6.4 Requirement packs tab

A table for **Non-tech pack** and **Tech pack** (confirmed, proposed, changed, revision), and a collapsible list of all items (id, status, statement, expectation, module, replaces / replaced by, confirmed by). Ids are `NT-nnnn` (non-tech) and `T-nnnn` (tech), four digits wide. Files: `02-nontech-pack-r0.N.yaml`, `02-tech-pack-r0.N.yaml`.

---

## 7. Screen 3 – Journeys (S1) `#/journeys/inputs|prompt|draft`

From confirmed business requirements to journeys, screens and UX summaries, checked against requirement ids before saving.

- **Inputs:** module selector; the Vision context line; the confirmed non-tech items for the module (id, requirement, persona, feature); answers added so far; the count of journeys and screens already approved in the repository's UX index (used for naming and numbering only); **Build the prompt** (disabled with a red notice if nothing is confirmed).
- **Prompt and answer:** the prompt (filled with project, module, author, date, personas and features, items, existing index, journey-index template and UX-summary template), copy, paste, **Read the answer**.
- **Draft and save:**
  - **Journeys table:** id, journey, actor, trigger, screens (or "n/a (backend)"), outcome, covers.
  - **Screens:** collapsible, each with name, roles, covers, purpose, fields (control, required, source), actions (who, result, status) and rules.
  - **Checks:** ids follow `UJ-<MOD>-NN` and `SCR-<MOD>-NN`; no id used twice; every journey and screen traces to a requirement id in *covers*; those ids are confirmed items for the module; every screen a journey points to is described. Information lines list screens no journey uses. **Requirements not covered by any journey** are listed and need a tick box ("I have seen these…") before saving. Tool-word check.
  - **Questions for the Product owner** with recommended answers, and **Add my answers and ask again** (rebuilds the prompt).
  - **Save draft in RUN-nnn:** two documents as new revisions: `PMS-UXJ-<MOD>-r0.N.md` (journey index) and `PMS-UXS-<MOD>-r0.N.md` (UX summaries), each **one review chunk A** for **Product owner and Business stakeholder**, carrying the used requirement ids. Also writes `03-journeys-<mod>-r0.N.yaml` and logs an event.

---

## 8. Screens 4 and 5 – Artifact factory (S2 BRD, S3 HLD)

One screen with a **document switch** (Module BRD / Module HLD Part02 Functional) and a **module** selector (EIMS, AMS, LMS, SMS, SUP). The two entries in the left navigation open the same screen in different modes. It builds one **review chunk** at a time. Document codes: `PMS-BRD-M<n>-<MOD>` and `PMS-HLD-Part02-M<n>-<MOD>-Functional` (module numbers EIMS 1, AMS 2, LMS 3, SMS 4, SUP 5).

### 8.1 Module and inputs

**BRD mode** checklist (✓ or ✗): confirmed business requirements for the module (count), UX journey index in this run, UX summaries in this run, Vision context, BRD anchor extract (repository, read only), confirmed technical items (awareness only). A **Shadow run** tick appears only if an approved BRD exists for the module.

**HLD mode** checklist: module BRD draft in this run (the design is based on it), volumes table in the BRD draft (copied, never recalculated), HLD Part02 template (repository), shared HLD conventions (the Part02 and Part03 anchors), UX journey index and summaries, confirmed business requirements (traceability only), confirmed technical items. If a draft exists on disk but is not in the run, a red notice offers **Register it as Draft** (nothing is marked validated).

Both show the **Chunks** table (chunk, sections, reviewers, status, revision, Open or Start) and, for the HLD, the **Functions of the index (§3.1.5)** table (function, name, chapter §3.2.n, *designed* or *to do*) and the BRD requirements named so far.

### 8.2 Chunks and reviewers

| Document | Chunk | Sections | Reviewers |
|---|---|---|---|
| BRD | A | §1–§6 | Product owner, Business analyst |
| BRD | B | §7 | Business analyst, Module SME |
| BRD | C | §8–§9 | Business analyst, Module SME |
| BRD | D | §10–§17 | Business analyst, Product owner |
| HLD | F-A | §1–§2 and §3.1 | Enterprise architect, Architect |
| HLD | F-B | §3.2, **one function per run** | Architect, Dev lead |
| HLD | F-C | §4–§5 | Architect, Dev lead |

### 8.3 A chunk page

- Header with the status badge, reviewers and the document code. A red **Needs regeneration** notice with the reason if a requirement it used changed.
- **Gate:** if the previous chunk is not Validated, a red note offers **continue anyway**.
- **HLD F-B only:** a **Function for this run** drop-down (the next undesigned function is pre-selected; designed ones read "(redo)", and a redo replaces that chapter).
- **Build the prompt** (or *Rebuild … (new revision)*, or *Build the prompt for the chosen function*). Preconditions: an active run; BRD mode needs confirmed requirements; HLD mode needs the BRD draft, the HLD template, a saved F-A for F-B, and every function designed before F-C (or *continue anyway*).
- The prompt card shows its **size in characters and approximate tokens (k)**, the **suggested model** from the routing rules (rule id and the order to try, skipped profiles struck through with the reason), the copy button and the paste box. The rules of the **chosen compliance packs** for the stage and artifact (BRD, stage 2; HLD, stage 3) are appended at its end.
- **Draft received** checks (red lines block saving):
  - Sections missing, or sections that belong to other chunks.
  - Ids listed twice, or already used in another chunk.
  - No requirement item named; items that are not confirmed for the module.
  - HLD: a kind missing or not one of function, api, job, event, entity; BRD ids the BRD draft does not define; no BRD id named (and not marked cross-cutting).
  - Warnings: ids cited from earlier chunks (fine in a traceability matrix), ids that do not follow the pattern (BRD `XX-<MOD>-NN`; HLD `<MOD>nnnn`, `API-<MOD>-nn`, `JOB-<MOD>-nn`, event `domain.entity.action`, entity upper-case), ids not found in the text.
  - Tool-word check.
- Counts of source links, open items and questions; a **coverage so far** line; a collapsible chunk preview.
- **Questions** (recommended answers filled in) with **Add my answers and ask again**.
- **Changes the shared documents would need** (HLD): listed only, SIA edits no shared document. **Open items.**
- **Save chunk X.**

### 8.4 What a save writes

- A new revision of the sandbox document `runs/RUN-nnn/docs/02-brd|03-hld/<code>-r0.N.md`, with front-matter and the chunks in `<!-- sia-chunk X rev n -->` markers. Only the saved chunk changes; the others are copied as they are.
- **HLD:** every revision adds **one row to the revision table in §1.1** (inside F-A), naming the chunk and, for F-B, the function added.
- A sidecar `<code>-sources-r0.N.yaml` with clarifications and, per chunk, the source links, open items and questions.
- The run's `run.yaml`: the document, its chunks (status Draft, revision, the requirement ids used, links), the coverage flag on the coverage chunk (B or F-C: Pass or Fail, refreshed whenever any chunk is saved), and for the BRD the run's coverage totals.
- An event line.

### 8.5 Coverage tab

- **BRD:** every confirmed business requirement for the module must be named by at least one requirement, rule or attribute, and each of those must name a confirmed requirement. Table: requirement, text, *named by* or a red *not covered*. Summary: entries in total, requirements covered x of y, entries without a requirement. **Chunk B cannot be validated while it fails.**
- **HLD:** every functional requirement, business or validation rule and NFR id of the BRD draft must be named by a function, API, job, event or entity, and each of those must name a BRD id or be marked cross-cutting. **Chunk F-C cannot be validated while it fails.**

### 8.6 Shadow run (BRD only)

Compares **counts only** with the approved BRD (read only, never shown or sent to the assistant): top-level sections, subsections, ids per prefix, screens referenced, and screens referenced only in the approved or only in the SIA draft. It says plainly that a quality score comes only from a separate review session.

---

## 9. Screen 6 – Section review (all stages) `#/review`

Validate or send back each review chunk on behalf of a reviewer role. Every action is recorded as **a person and the role they review on behalf of**. "Nothing here changes an official document."

- **Filter card:** a document drop-down, a *show validated chunks* tick box, and a status count summary.
- **Per document card:** code, type, revision, path; then its open chunks (Draft, In review, Rework, Needs regeneration, Not started), or "✓ Every chunk is validated" / "Nothing to review here".
- **Chunk card:** sections, status, reviewers and *still due*, earlier review entries (✓ Validated or ↺ Sent back, role, person, date, revision, comment), a state message (Needs regeneration, Not drafted yet, Sent back – draft a new revision, Validated on behalf of …), **Read the chunk** (shows the text and the open items from the sidecar).
- **Form** (only for Draft or In review): **On behalf of** (the roles still due), **Person** (defaults to the person in config), a **Comment** (needed to send back), an acknowledgement tick ("I have read this chunk and I am reviewing it on behalf of the role above"), **Validate** and **Send back**.
- **Rules** (in `applyReview`): a person's name is needed; the role must be a reviewer of the chunk; a not-drafted, regenerating, sent-back or already-validated chunk cannot be acted on; **Validate** is blocked while the chunk's coverage flag is Fail, and a role that already validated cannot again; **Send back** needs a comment and sets the chunk to Rework; when the last due role validates, the chunk becomes **Validated** (and records `reviewed_by` and `on_behalf_of`), otherwise **In review**.
- It rewrites the run file and logs an event with the revision and either "chunk validated", "still due: …" or the send-back reason.

**Quality proof (outside the page):** a shadow review, using `sia/prompt/sia-shadow-review-prompt.md` (BRD) or `sia-shadow-review-hld-prompt.md` (HLD) in a **new** session that did not write the draft. It writes `SR-nnn` records under `runs/<RUN>/reviews/`.

---

## 10. Admin (`#/admin/…`) – "Configuration" area, all projects

Opens with "Admin applies to all projects: the template library, the compliance pack library and the model routing. What one project uses is chosen in Setup."

### 10.1 Templates (read only)
The repository's `templates/` folders and their `.md` files (the `00-prompt` folder is only counted). **Show structure / Hide structure** reads a template and lists its headings, indented by level.

### 10.2 Compliance packs (read only library)
Twelve packs in `sia/admin/compliance/`, grouped **Industry** and **IT industry**: AMLKYC, DPDP, FERPA, GDPR, HIPAA, PCIDSS, SOX, TMF (industry) and ISO27001, SAFE, TOGAF, WCAG (IT). Each card shows the name, a *chosen for this project* badge, id, domain, status (Starter), owner, standard and scope, and a collapsible rule table (rule and title, what the reviewer looks for, stages, artifacts). Unreadable packs are listed in red. A closing line says what the project chose in Setup, and the profile file. The rules of the chosen packs are appended to the prompts for the stages and artifact types they name.

### 10.3 Models and routing (design only)
- **Model profiles** table: Id, Provider (anthropic, openai, google, ollama), Model, Purpose, Largest prompt (characters), **Key variable** (the **name** of an environment variable; never a key), Remove; **Add profile**.
- **Routing rules** table: Rule, Prompt type (vision, translator, journeys, BRD, HLD, or any), Stage (S0–S8 or any), Chunk, Smallest and Largest size, **Use, in order** (profile ids), move up, move down, remove; **Add rule**. First match wins. Profiles smaller than the prompt are skipped; **manual mode is always last**; size 0 means no limit.
- Validation messages (for example "choose a provider", "unknown prompt type").
- **Save settings** (disabled until something changed and it is valid): new `admin/llm-routing-r0.N.yaml` and an event.
- **Try a prompt:** type, stage, chunk and size; shows which rule applies and the order, with skipped profiles struck through and the reason.

SIA calls no model today: the routing only produces the suggestion shown beside each built prompt.

---

## 11. Files, safety and configuration

### 11.1 `sia-config.yaml` (read by the page; SMD never reads it)

app and prj `PMS`; project name; author Rajesh Verma (Enterprise Architect); modules EIMS, AMS, LMS, SMS, SUP with numbers 1–5; growth default 15%, projection 5 years; paths (repository read only: `docs`, `templates`; sandbox `sia`; `runs`; `packs/PMS`; `events.log`); the 9 **roles** (Sponsor, Product owner, Business analyst, Business stakeholder, Module SME, Enterprise architect, Architect, Dev lead, DBA); `review_on_behalf_of` (Rajesh Verma, the POC rule: one person validates for each role); LLM profile `manual`; pack id format (`NT-`, `T-`, width 4, decision SIA-OI-04); browsers Chrome and Edge (SIA-OI-05); the three access roles.

### 11.2 Folder layout in `sia/`

`web/` (this page) · `sia-config.yaml` · `templates/` (SIA-only templates) · `prompt/` (prompt files, vision questions, shadow-review prompts) · `packs/PMS/` (requirement packs, one new revision file per change) · `runs/RUN-nnn/` (`run.yaml`, `docs/`, `reviews/`) · `admin/` (compliance packs, `domains.yaml`, project profile revisions, routing revisions) · `events.log` · `test/` · `README.md` · `USER-GUIDE.md`.

**Pack file names** read in the order the work happens: `<NN>-<kind>[-<MOD>]-r0.<N>.yaml`, where NN is the screen number (01 Vision, 02 Expectations, 03 Journeys, 04 BRD factory, 05 HLD factory, 06 Section review). A file is never replaced; a change is a new revision. Past r0.9, read the revision number, not the list order.

### 11.3 Safety rules (enforced in `app.js`)

1. The **repository folder is opened read only**; the page has no write function for it.
2. SIA writes **only inside `sia/`** and never replaces a file (an attempt is refused with a message).
3. The **one exception** is `runs/RUN-nnn/run.yaml`.
4. Run ids must match `RUN-nnn`.
5. Documents carry `origin: sia` and `run: RUN-nnn` in their front-matter, so SMD counts them only in its SIA lane.
6. **Promotion** of a draft into `docs/` is out of scope for the POC.
7. SIA **never runs git**: you commit locally, then refresh SMD with `node smd/refresh-sia.mjs` and `node smd/build.mjs`.

### 11.4 Tests

`node sia/test/run-all.mjs` runs the core logic tests and two screen tests (the factory HLD flow and the Admin screen) against a temporary copy of the repository.

---

## 12. Typical order of use

1. Setup: title, domain and compliance packs, connect both folders (after every reload).
2. Runs: start a run and say what it is for.
3. Vision canvas → Expectations → Journeys → Artifact factory (BRD) → Artifact factory (HLD).
4. Section review for every chunk, on behalf of each reviewer role.
5. Commit, refresh SMD, add a usage reading.

---

## 13. Observations from reading this build

- **README is behind the data.** It lists "TM Forum, HIPAA, PCI DSS, TOGAF, SAFe" as the compliance packs, but the folder holds **12** packs. The page itself reads the folder, so it shows all 12.
- **Duplicate code in `refresh()`.** `app.js` reads the project profile twice in a row (two identical blocks). It is harmless, but it is worth tidying.
- **Unreachable placeholder.** `vStub` ("This screen is built in the next stage of the first slice") is a leftover: every listed step has a registered screen, so it should never appear.
- **Two screens share a name.** Items 4 and 5 are both "Artifact factory", under S2 and S3. A first-time reader may wonder if they are the same screen. They are the same screen in two modes, and the BRD / HLD switch on the screen toggles between them.
- **The role drop-down is not security.** It only controls which areas show. Anyone can pick Platform admin.
- **Reconnect after every reload.** The live page forgets folder permission when it reloads. The single file (`PMS_SIA.html`) avoids this but keeps saved work only in the browser until it is downloaded.
- **Configuration is design-only in two places.** Model routing calls no model, and compliance packs only add text to prompts. Neither changes a stage, gate, score or metric.
- **Not checked:** I did not open the page in a browser, and I did not compare `PMS_SIA.html` line by line with `index.html`. For the single file I read the build script and the folder-layer script only.
