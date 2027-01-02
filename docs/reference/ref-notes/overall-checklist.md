# AI-SDLC Platform (SIA + RAM) & BMAD Framework — Exhaustive Checklist

> **Scope:** Consolidated checklist covering environment readiness, AI-SDLC design guardrails, SIA platform/project configuration, atomic stage execution, BMAD + `bmad-loop` + Party Mode synergy, API-First & TDD practices, RAM KPI observability, and the step-by-step POC execution roadmap.

---

## 1. Workspace, BMAD & `bmad-loop` Readiness

- [ ] **Refresh BMAD shared scripts:** Run `bmad setup` to update stale `_bmad/scripts`.
- **Not applicable: `gds` (Game Dev Studio).** Not in the current setup and not to be used until needed.
- [ ] **Verify orchestrator package:** Confirm `bmad-loop` (`v0.13.2+`) is installed via `uv tool list` and `bmad-loop --version`.
- [ ] **Initialize Git repository:** Run `git init` and create an initial baseline commit in the platform repo before running automated `bmad-loop` workflows.
- [ ] **Install Windows multiplexer & shell prerequisites:** Ensure PowerShell 7+ (`pwsh`) and `psmux` are installed and available on `PATH` (verify via `bmad-loop mux`).
- [ ] **Call Node.js and Python by their full path, not through `PATH`:** plain `node` is another version on this computer, and `python` is not in `PATH`.
  - [ ] Node.js 26.15.1: `D:\RV\Tools\Node\node-v26.15.1-win-x64\node.exe`
  - [ ] Python 3.14: `C:\Program Files\Python314\python.exe` (3.13 is also installed, in `C:\Program Files\Python313`, and not used)
- [ ] **Run `git fetch` before `npm run library-file` and before `npm run check`:** both compare the library with the `main` that this computer knows.
- [ ] **Before `npm run check`, look for test processes left over from earlier sessions:** they can slow the tests down or change code. End only those that you started, and ask about the others.
- [ ] **Before a long test run, check that no other session or heavy program is using the computer:** two sessions side by side can slow each other down, and then a failed test says little. In story 51 tests ran into their time limits and passed when they were repeated alone. The cause was not proven, because nobody had looked at what else was running.
- [ ] **When a browser test times out, measure how long programs take to start before changing code:** usually 0.25 seconds on this computer, at times 17 to 19, and the whole browser waits meanwhile.
- [ ] **Slow work looks at the current state again before it writes its result:** a folder check, for example, can end after somebody has sent or approved the project. Its late result must not change that.
- [ ] **A page never says more than the server knows:** when the server is not sure, its answer has a field for that, and the page does not guess from other fields. After a restore, for example, SIA does not know what RAM shows.
- [ ] **Every example in a contract shows a state that the code can really reach:** look for the code that would lead there. In the design of `10_review` two examples showed a plan that was in review without a new requirement, but confirming a requirement always marks the plan. The pages would have been built for something that never happens.
- [ ] **The design of a page measures how much room is left in its script:** before `10_review` the largest page had 196,393 of 200,000 bytes. Found in the design, the pages can be divided first. Found in the build, it would have stopped the work halfway.
- [ ] **Content that a model or a person wrote and that is shown as a page has two protections that do not depend on each other:** each is tested without the other, and a control without any protection shows that the test can see an attack. Built like this for the mockups of story 56.
- [ ] **A list of what else a save changes never names the thing that is saved, and is tested with the very first save too:** before the first save of a plan SIA said "PLAN, UJ-01 and UJ-02 are new". The tests without a browser had only looked at later saves.
- [ ] **A page that keeps typed text also keeps it when somebody else removed the item it belongs to:** the review of story 37 found that such a text was deleted while the page said it was saved.
- [ ] **The version number of a draft never starts again, also after the draft was used or discarded:** otherwise a page that is still open from before can change the next draft of a colleague without a warning. The review of stories 47 and 48 found this.
- [ ] **A request that decides something says which earlier decision the page showed:** the version of the item alone is not enough when a decision leaves it as it is. Otherwise the server cannot tell a deliberate change of mind from an outdated page. The review of the design of `10_review` found this.
- [ ] **When an action also discards something, its request names the version that the page showed:** otherwise somebody can lose the work of a colleague unseen. The review of story 49 found that ending an own template also deleted a draft that a colleague had saved meanwhile.
- [ ] **The id of a field is used only once on a page, also while a dialog lies above it:** otherwise a label or a test reaches the wrong field. In story 48 the page and its dialog both had a field `reason`, and a browser test found it.
- [ ] **A test waits for the thing that it expects, and not for a number that could have been right before:** a test of RAM waited until a list had two entries, but it had two before as well. So it sometimes looked too early, and a full check failed.
- [ ] **Prove the tests of a rule by breaking the code on purpose:** in a copy, never in the repository. A break that no test notices needs a test.
- [ ] **A trial with random cases also runs the faulty rule, to prove that it notices the mistake:** and count how often the difficult case really came up. The first trial of the limit for model calls missed a hole, because each call had only one model. The second one had only 44 broken connections among 10,292, because its random numbers were bad.
- [ ] **Measure a speed that the design promises again as soon as the real tables exist:** at full size and on disk. The nightly look at the rows of runs was planned with 43 ms and first took 1.2 seconds.
- [ ] **Measure a speed with the real settings of the database:** SIA overwrites deleted text and waits for the disk. Deleting a run was planned with 11 ms and takes about 100.
- [ ] **A test that loses an answer names the request whose answer is lost:** the page also sends requests by itself, for example for suggestions. On a slow moment one of them takes the lost answer, and the test fails without an error in the code.
- [ ] **When agents work side by side, agree before the start who owns which file and which field:** two stories in one capability then gave only three small merge conflicts.
- [ ] **When agents work side by side, give each one its own git worktree, and join the work in a third:** nobody tests the half-finished code of the other, and the main folder stays as it is. `npm ci --offline` makes one ready in about 10 seconds.
- [ ] **A test that starts jobs or a timer also ends them when it fails:** otherwise the whole test run never ends.
- [ ] **A test has no fixed end date that the real calendar can reach:** use one far away, such as 2099, or calculate it from the clock of the test. The sessions of a test helper ended on 1 January 2027, and on that day almost all page tests of the vision failed.
- [ ] **Run the short parts of `npm run check` before the review:** format, SQL and module borders. Otherwise a broken rule is found only after the browser tests, and the full check runs twice.
- [ ] **After moving code to another file, let the linter look for names that are declared nowhere, before the browser tests:** the build does not notice them. In stories 52 and 53 one missed name was found only after a check of 28 minutes. Since then the rule `noUndeclaredVariables` is a part of every check.
- [ ] **Run both browser files of a capability before `npm run check`:** in Edge and in Chrome. They show a wrong test in a few minutes, and the full check is not started for nothing.
- [ ] **Before a long check, search the tests of all capabilities for lists that the change makes longer, such as the menu:** in stories 54 and 55 one new entry of the menu was missing in a test of `05_vision`, and was found only by a check of 27 minutes.
- [ ] **When a list in the product gets longer, run all tests that compare a whole list, also those in which the name of the list does not appear:** in story 56 a new template was missing in two lists that a search by its name could not find.
- [ ] **Do not filter browser tests by name, run the whole file:** the tests of one file are inside a test named Edge or Chrome, so a filter does not reach them and still reports "passed". Look at how many tests ran.
- [ ] **A test run without its closing summary counts as not passed:** look at the numbers of passed and failed tests, not only for the word "failed". In stories 45 and 46 a run ended in its time limit and looked fine, and five page tests were wrong.
- [ ] **A time limit in a test only catches what hangs, and is measured with all tests running together:** tests that start several programs need 5 seconds alone and more than 30 beside all others. The full check of `09_discovery` was not green because of this.
- [ ] **A browser test never waits for something that the page shows only for a moment, and does steps that belong together in one go:** on a slow computer the moment is over before the test looks. Two full checks of story 35 failed that way, although the pages were right.
- [ ] **A browser test waits for what it reads, and says what the page shows when it is not there:** otherwise a failure only says that something was null, and nobody knows why. A full check of stories 40 and 41 failed that way, and the cause could not be proven.
- [ ] **After a page script is divided, search the tests for places that read a page right after its title:** the next part is loaded first, so the title stands there before the content. In stories 59 and 60 this was found only by a check of 37 minutes.
- [ ] **After an action with the keyboard, a test waits until the page has moved the focus before it presses the next key:** otherwise the key can reach another element. In the check of stories 54 and 55 this was the likely cause of a failed key flow.
- [ ] **When the same test fails twice, look for its cause before running it again, and repeat it with the code of `main` too:** "the computer was slow" explains one failure, not the same one twice. In the full check of stories 42 and 43 the time limit of a request in the page also counted while the browser started another tab.
- [ ] **Commit and push only after reading the result of the full check itself:** the exit code of a command that is chained after it says nothing about the check. The design of `05_vision` was pushed once with a failed check that way.
- [ ] **After changing an approved contract, run the tests of its capability before the review:** the contract check alone does not find a reference that the tests cannot follow.
- [ ] **Test an update with an installation that the code on `main` made, not with a rebuilt one:** only that has the tables and the library that real installations have.
- [ ] **Keep the computer awake during long checks, give them a time limit, read the check's own exit code, and discard results from a time when it slept:** such a result is neither passed nor failed. While `05_vision` was built, four key flows ended with a time limit only because the computer slept. A full check of stories 40 and 41 waited 13 hours without an end, because the browsers were gone in standby. The next one failed, while the command around it reported 0. The Windows event log (Kernel-Power) says when the computer slept.
- [ ] **Before a series of test runs, agree on the total time and run only what the decision needs:** for story 51 a series of about 3 hours was proposed, which was too much. Two runs of less than 20 minutes each were enough to decide about the push.
- [ ] **Before a long check goes on, read which tests it chose, and take the result from its own exit code:** for the documents of `09_discovery` no browser test was expected, but `check:changed` chose all of them, because a contract had no code yet. It ran for over 9 minutes before anybody looked, and the command around it reported 0.
- [ ] **Test every pattern that reads pasted text with a very long repeated text:** two repetitions side by side, such as `\s*§?\s*`, need far more time with each character. The review of story 38 found one that blocked the whole server for 12 seconds with one pasted answer.
- [ ] **Show HTML that a model made only behind two protections that do not depend on each other, and try each alone with a hostile page:** a list of what is allowed, and a policy of its own in the header of the page. In the trial for `09_discovery` the attribute `sandbox` alone stopped scripts, but pictures and styles were still loaded.
- [ ] **Recognize a repeated request by its result, not only by version and person:** otherwise another change of the same person, for example in a second tab, is answered as a success although nothing was done. The review of stories 52 and 53 found a confirmation that said "confirmed" and had confirmed nothing.
- [ ] **A button sends what the page has checked and shown, not what stands in the field by now:** the review of stories 52 and 53 found that a pasted answer could be changed after the check, and then be taken over without anybody having seen what it brings.
- [ ] **A button sends the version of what the page shows, not of something that was loaded again meanwhile:** otherwise somebody sends a text that they never saw. The review of stories 59 and 60 found it in the card "Review": the page kept the old text, because something was typed in it, but took over the new version.
- [ ] **Try shared code in the second application before a design counts on it:** the access module was planned for SIA and RAM, but did not start in RAM. A trial in a copy showed it while `06_usage` was designed.
- [ ] **Every wait for a file or another system has a time limit, also reading a file after its folder has answered:** the review of story 42 found that one file that never finished stopped everything that RAM takes over, without a notice and without a line in the log.
- [ ] **Measure a rule of thumb with our own data before building it in:** "4 characters for one token" was about a third too low for the tokens of our texts. Measured were 2.7.
- [ ] **Measure how much room is left under a fixed limit before designing new pages:** the script of SIA had 192,781 of 200,000 bytes when the pages of `08_configuration` were designed. It came up only by chance, and the script has to be divided first.
- [ ] **Verify coding CLI hooks & versions:**
  - [ ] Confirm `antigravity` (`agy >= 1.1.3`), `claude` (`>= 2.1.78` if used, for `StopFailure` hook support), and/or `gemini` (`>= 0.46`) are installed on `PATH`.
  - [ ] Complete one-time interactive trust/authentication per CLI (`agy`, `claude`, `gemini`) so headless/spawned sessions do not hang on first-run dialogs.
  - [ ] Re-run `bmad-loop init --cli claude` if Claude is installed/upgraded later so the `StopFailure` hook registers cleanly.
- [ ] **Configure `.bmad-loop/policy.toml`:**
  - [ ] Set `[adapter] name` to an installed CLI (`antigravity`, `gemini`, or `claude`).
  - [ ] Optionally configure per-stage overrides (`[adapter.dev]`, `[adapter.review]`, `[adapter.triage]`, `[adapter.retro]`).
  - [ ] Configure `[verify] commands` (e.g., unit/contract test commands) and `[scm]` isolation (`none` vs. `worktree`).
- [ ] **Pass preflight:** Re-run `bmad-loop validate --project "<project-root>"` until zero `FAIL` lines remain.

---

## 2. Core AI-SDLC Philosophy & Anti-Big-Bang Guardrails

- [ ] **Keep the platform and applications apart inside one repository:**
  - [ ] Keep each application built with the platform in its own folder, `workspace/<customer>/<project>/`, never mixed with platform files.
  - [ ] Allow an application to live in its own separate repository, with access given to the platform.
  - [ ] Treat `docs/ref-repo-pms` strictly as a read-only reference archive — never mix its PMS files into active platform artifacts.
- [ ] **Enforce capability-level scoping:** One target repository (or bounded workspace) = one micro-application / business capability to avoid mono-repo context explosion.
- [ ] **Separate cross-cutting concerns out of functional artifacts:** Keep cloud/AWS deployment, CI/CD pipelines, data migration/cutover strategies, and org-wide engineering standards in dedicated artifacts rather than repeating them inside every BRD/HLD.
- [ ] **Separate human sign-off documents from AI execution substrates:**
  - [ ] Human/ARB-facing artifacts: `BRD`, `Solution Design`, `HLD Part01 / Part01a`.
  - [ ] Lean AI-agent execution artifacts: `Architecture Spine`, `API Design` contracts, `AGENTS.md`, and atomic story specs.
- [ ] **Preserve role-owned independent artifacts:** Keep UX mockups, BRDs, Solution Designs, API contracts, and Test designs decoupled enough to be owned and signed off independently by Experience Designers, BAs/POs, Solution Architects, and QA.
- [ ] **Avoid score-chasing loops:** Review for factual defects, coverage gaps, and acceptance criteria — fix Critical/High issues and move on instead of burning tokens chasing arbitrary numeric scores.
- [ ] **Reset context across phase handoffs:** Start a fresh chat/session at every major role handoff (`Mary` → `Sally` → `Winston` → `Sofia` → `Amelia`/`bmad-loop`).
- [ ] **Log token usage for every activity:** activity (type, subtype, text), when (date, from, to), model (provider, name, version), project (customer, application, use case), tokens consumed and cost.
- [ ] **Get consent before changing this checklist:** present new points for Yes/No, and add them only after a Yes.
- [ ] **Support both model modes for every chunk:** manual (copy the prompt, paste the response) and API key, using the same chunk definition.
- [ ] **Decide the fate of every old feature:** mark it keep, change or drop before its capability is built.
- [ ] **Limit how far a lane runs ahead:** a lane (mockup, design, coding) stays at most two capabilities ahead of the next lane.
- [ ] **Use only approved output:** a lane uses only approved output from the lane before it.
- [ ] **Score once per revision:** one scored review per revision, with no repeat runs to raise a score.
- [ ] **Keep SIA and RAM separate:** they are separate applications that share only a reusable layout and theme, and the agreed data format.

---

## 3. SIA Configuration — Platform Admin vs. Project Setup

### 3.1 Role Separation (UI Layout & Governance)
- [ ] **Team Member view:** Work area only (Runs, Events, Stage Screens, Section Review).
- [ ] **Project Admin view:** Work area + Project Setup & project-level overrides.
- [ ] **Platform Admin view:** Work area + Project Setup + Platform Admin (Templates, Compliance Packs, LLM Models & Routing).

### 3.2 Platform & Project Admin Features
- [ ] **Manage Templates (`templates/`):**
  - [ ] Organize standardized platform templates (`00-prompt`, `01-ux`, `02-brd`, `03-hld`, `04-standards`, `decisions`, `adr`, `open-items`, `gap-register`).
  - [ ] Support project-level custom template overrides without mutating platform defaults.
  - [ ] Provide a "Manage Template" admin screen (inspect structure, version/revision, add/override templates) restricted to Platform & Project Admins.
- [ ] **Manage Compliance Pack Library:**
  - [ ] Maintain a platform-level library of compliance/governance packs (e.g., TM Forum, TOGAF, SAFe, HIPAA, PCI DSS, GDPR, DPDP, ISO 27001, SOX, WCAG, AML/KYC, FERPA).
  - [ ] Attach a certified PDF (or equivalent readable artifact) alongside each pack's structured rule checklist.
  - [ ] Tag every rule with the target SDLC stage(s) and artifact type(s) where SIA injects it.
  - [ ] Provide a "Manage Compliance Pack" admin screen restricted to Platform & Project Admins.
  - [ ] Have every compliance pack confirmed by an expert before the first project with sensitive data of a real customer.
  - [ ] Look at the preview before every import of the library, and record who decided.
- [ ] **Manage LLM Models & Routing Rules:**
  - [ ] Define LLM model profiles at platform & project levels (provider, model ID, max prompt/context size, and environment variable name for credentials — **never store raw API keys**).
  - [ ] Define deterministic routing rules (by prompt type, SDLC stage, chunk, prompt size) with ordered fallback and manual mode fallback.

### 3.3 Project Initiation & Setup Page
- [ ] **Idea Title:** Capture project/application title (used as project identity/naming anchor).
- [ ] **Short Description:** Capture crisp, simple, clear objective statement of the application.
- [ ] **Business Domain Suggestion:** Auto-suggest Primary & Secondary Business Domains (and sub-domains) from Title + Short Description, allowing user confirmation/override.
- [ ] **Compliance & Region Mapping:** Select Region(s), Sensitive Data Types, and suggested/custom Compliance Packs.
- [ ] **Paths Configuration:** Configure Target Application Repository Root and SIA Output Folder (with safe boundary enforcement).

### 3.4 Multi-Run Execution Model
- [ ] **Multiple runs per project:** Support `RUN-nnn` history per project.
- [ ] **Single active run lock:** Enforce only one active run at a time (the old SIA allowed two); write all run-generated artifacts inside the active run directory.
- [ ] **Configuration revision pinning:** Record `config_rev` (platform routing revision + project profile revision) in each run manifest and warn if config changes after the run started.
- [ ] **Two ways to save:** "Save" (default) updates the current revision; "Save as revision" (optional) creates a new one (`-r0.N`). A validated or scored revision is locked, so the next save starts a new one.

---

## 4. Atomic Stage Execution in SIA (No-BigBang Workflow)

- [ ] **Predefined Micro-Capability Directory Structure:** Initialize/target consistent folders (`00-prompt/`, `01-ux/`, `02-brd/`, `03-hld/`, `04-standards/`, `contracts/`, `decisions/`, `_bmad-output/`).
- [ ] **Stage 0 — Vision & Objective:**
  - [ ] Interactive Vision Canvas inputs → structured Vision draft + Context pack.
- [ ] **Stage 1 — Discovery & UX (Atomic):**
  - [ ] Capture plain-language expectations per small feature/item → confirmed requirement packs.
  - [ ] Author independent user journeys, screen specs, UX summaries, and HTML mockups (`SCR-*`, `UJ-*`) verified against requirement IDs.
- [ ] **Stage 2 — Business Requirements (BRD, Atomic):**
  - [ ] Generate/update module or capability BRD in small, independent chunks rather than one giant prompt.
  - [ ] Run automated requirement/screen coverage checks per chunk.
- [ ] **Stage 3 — Architecture & Solution Design (HLD, Atomic):**
  - [ ] **`HLD-Part01-Architecture-and-Design`:** Overall architecture & design document where every section is non-functional by design and contextualized to the project.
  - [ ] **`HLD-Part01a-Principles-Patterns-Decisions`:** Architecture & design principles, industry best practices, applicability assessment, and ADR register.
  - [ ] **`HLD-Part02` (Functional):** Chunked by capability and individual function/use-case (`one function per run`) with BRD coverage verification.
  - [ ] **`HLD-Part03` (Data Model):** Per-capability entity definitions and ownership rules.
  - [ ] **Supporting Registers:** Maintain independent Decision Register, Open Items (`OI-*`), Gap Register, and Standards (`04-standards/`).
- [ ] **Section Review & Role Sign-Off:**
  - [ ] Allow independent validation or send-back per chunk on behalf of reviewer roles (Sponsor, PO, BA, Architect, UX, Dev Lead, DBA, QA).
  - [ ] Block chunk sign-off if required coverage checks fail or regeneration is flagged.

---

## 5. BMAD Framework Synergy (Upstream Authoring + Downstream Delivery)

### 5.1 Clear Agent Selection Rules
- [ ] **Product & Delivery (`BMad Method`):**
  - [ ] **Mary (Business Analyst):** Market/codebase research, Brief/PRFAQ, and capability-scoped **BRD**.
  - [ ] **Sally (UX Designer):** Software product UI/UX (`System UX Design`, `Epic UX Design`, HTML mockups, `UX Audit`).
  - [ ] **Winston (System Architect):** Technical architecture (`Solution Design`, `Architecture Spine`, `Epic Technical Design` per use-case, `API Design`, `Decision Record`).
  - [ ] **John (Product Manager):** Full/epic PRDs when product-led discovery is needed.
  - [ ] **Sofia (Product Owner):** Condensing approved Mockups + BRD + HLD directly into atomic ordered epics/stories (`SPEC` / `TICKETS`).
  - [ ] **Amelia (Senior Software Engineer):** Interactive build (`Build`) for the first/riskiest vertical slice or tightly steered stories.
  - [ ] **Murat (Test Architect):** `Test Design`, `Test Framework`, `ATDD` red-phase tests, `Traceability`, `NFR Evidence Audit`.
- [ ] **Creative vs. Software UX Distinction:**
  - [ ] Use **Sally** for all software UI/UX, screens, and mockups.
  - [ ] Use **Clio** only for talks, essays, origin stories, presentation narratives, and non-software creative visuals (Clio calls in studio guests **Maya** and **Sophia** when needed; avoid legacy v6 CIS Maya/Sophia).

### 5.2 Upstream Authoring with BMAD (HTML Mockups, BRD, HLD)
- [ ] Register custom organizational templates (`BRD`, `HLD Part01`, `Part01a`, `Part02`, `Part03`) and compliance rules under `_bmad/custom/` via **BMad Customize**.
- [ ] Author/audit HTML Mockups + UX specs with **Sally** (`System UX Design` → `Epic UX Design` / `UX Audit`).
- [ ] **When several pages tell one story, keep all its figures in one file, and let the pages calculate from it:** the 17 early pages of SIA take theirs from `mockups/early/story.js`, and the review found no wrong sum.
- [ ] **Look at the pictures of every new page yourself, wide and on a phone, also when all measurements are good:** for the early pages of SIA, width, contrast and buttons were fine, but a badge covered a link and text columns were too narrow to read.
- [ ] **Check that a chart shows its newest value in the narrowest card and on a phone:** in the early pages of RAM the last value was cut off, and only the pictures showed it.
- [ ] **Click through every guided path and every button in a real browser, not only follow the links:** in the early pages of RAM this found a button that did nothing.
- [ ] Author capability-scoped BRDs with **Mary** (`Business Requirements Document (BRD)`).
- [ ] Author overall architecture + per-use-case solution approaches with **Winston** (`Solution Design`, `Architecture Spine`, `Decision Record`, `Epic Technical Design`, `API Design`).

### 5.3 Downstream Delivery Lifecycle (Entering with Existing Mockups, BRD & HLD)
- [ ] **Do NOT re-run Discovery/PRD** when approved HTML Mockups + BRD + HLD are already supplied.
- [ ] **Shard large docs:** Split any BRD/HLD >50 KB using **Shard** (`bmad-shard-pro`) so agents read only relevant slices.
- [ ] **Maintain `AGENTS.md`:** Run **Project Context** (`bmad-project-context`) to keep repo structure, commands, and non-negotiable standards lean and automatic.
- [ ] **Slice backlog via Sofia:** Feed Mockups + BRD + HLD into **Sofia** (`SPEC` / `TICKETS`) + `Sprint Planning` to generate atomic, traceable story specs (`sprint-status.yaml` or v7 ticket tree).
- [ ] **API-First + TDD before implementation:**
  - [ ] Lock OpenAPI / AsyncAPI contracts in `contracts/` before coding.
  - [ ] Generate red-phase acceptance test scaffolds (`ATDD`) before writing implementation code.
- [ ] **Right-sized build execution:**
  - [ ] Build Story 1 (riskiest end-to-end vertical slice) interactively with **Amelia**.
  - [ ] Run remaining well-bounded stories unattended in fresh sessions via `bmad-loop run`.
- [ ] **Verify & Compound:** Run **Code Review** / **Review** (fix Critical/High defects), **Traceability**, and **Retrospective** at each epic boundary to update `AGENTS.md` and `_bmad/custom/`.

---

## 6. Party Mode Operating Rules (With & Without `bmad-loop`)

- [ ] **Use Party Mode without `bmad-loop`** for interactive architectural/product trade-off debates (`session` mode by default; `subagent` mode only when personas need independent file research).
- [ ] **Never invoke Party Mode inside an unattended `bmad-loop` story run.**
- [ ] **Bookend `bmad-loop` with Party Mode when needed:**
  - [ ] *Before `bmad-loop`:* Name 2–3 relevant personas (e.g., Winston, John, Murat), cap rounds (e.g., 3 rounds), lock the verdict into the story spec, then launch `bmad-loop run`.
  - [ ] *On `bmad-loop` pause (`CRITICAL` escalation):* Inspect `bmad-loop status` → run `bmad-loop resolve` → run focused Party Mode (e.g., Winston + Amelia) to pick the cleanest fix → update frozen spec & `resolution.json` → resume `bmad-loop run`.

---

## 7. RAM (Review, Assurance & Monitoring, formerly SMD) & KPI Governance

- [ ] **Define SIA → RAM telemetry contract:** Emit structured `run.yaml`, `events.log`, chunk status, and artifact front-matter (`origin`, `run`) so RAM stays decoupled and read-only.
- [ ] **Stage Progress & Gate KPIs:** Track Done / Doing / Next, milestones, and gate evidence across all SDLC stages (Stages 0–8).
- [ ] **End-to-End Traceability Matrix:** Link and verify coverage across `Screen (SCR)` → `Journey (UJ)` → `Requirement (FR/BR)` → `HLD` → `API Contract` → `Story (US)` → `Test`.
- [ ] **Governance Feeds:** Surface Decisions/ADRs, Open Items, Gap findings, Risks, Change Requests, and Activity timeline in one view.
- [ ] **Audience & Security Hygiene:** Enforce customer-facing sanitization rules (neutral terminology, strip internal token/AI-tooling telemetry sections before external sharing).
- [ ] **Productivity & Reuse Metrics:** Track reuse benefits (with-reuse vs. without-reuse), defect/gap trends, and cycle throughput across runs.

---

## 8. Step-by-Step POC Execution Roadmap

- [ ] **Phase 0 — Workspace Hygiene:** Refresh `_bmad/scripts` (`bmad setup`), initialize git, set up `psmux`/`pwsh`, configure `.bmad-loop/policy.toml`.
- [ ] **Phase 1 — Distill & Scope:** Run **Ingest** on `docs/ref-repo-pms-conversation/PMS - POC & Observation.pdf` + `Notes on ai-sdlc taken on notebook.txt`; run **Create Brief** (or **Forge Idea**) to lock SIA + RAM POC v1 scope.
- [ ] **Phase 2 — Requirements & UX:** Define platform PRD (**John**) and SIA/RAM UI flows & design specs (**Sally**, anchored on `sia/web/index.html` and `smd/web/PMS_SMD_Dashboard.html`).
- [ ] **Phase 3 — Architecture & Test Strategy:** Design SIA backend/CLI/LLM/PDF/BMAD runner architecture & SIA↔RAM contracts (**Winston**); define contract & UI/API test framework (**Murat**).
- [ ] **Phase 4 — Capability by capability:** take each one through UX → BRD → design and API → failing tests → code → visible in RAM, in this order:
  - [ ] Project and run
  - [ ] Vision
  - [ ] Usage and RAM overview
  - [ ] Configuration (templates, compliance packs with PDFs, LLM models and routing)
  - [ ] Discovery and journeys
  - [ ] Review
  - [ ] BRD
  - [ ] Design
  - [ ] Remaining RAM screens
  - [ ] SIA stages 4–8 (planning, build, testing, release, go-live)
- [ ] **Phase 5 — Fresh Target App Validation (PMS Pilot):** Point the finished SIA + RAM platform at a **new application workspace** for one single PMS micro-capability and run the full atomic AI-SDLC end-to-end to prove reusability, zero context bloat, and live RAM KPIs.
