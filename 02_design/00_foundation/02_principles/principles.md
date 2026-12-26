---
title: "sdlcpipe principles"
status: final
created: 2026-12-26
updated: 2026-12-26
sources:
  - ../01_architecture/architecture.md
  - ../../../README.md
---

# sdlcpipe principles

How we choose when a rule does not give the answer. The [architecture](../01_architecture/architecture.md) holds the rules, the [standards](../03_standards/README.md) the details. If they conflict, the architecture wins, then the standards, then this page.

These principles are for building sdlcpipe. The larger catalogue that SIA offers to applications (SOL-02) is library content.

## Principles

| Id | Principle | In practice | What it does not mean |
|---|---|---|---|
| P1 | **Small steps** | One chunk, one capability, one story at a time. Each is finished and checked before the next | Splitting work until nobody sees the whole |
| P2 | **A person decides** | SIA suggests, checks and drafts. A person saves, validates, approves and publishes | Asking a person to confirm what code can prove |
| P3 | **Mockup, then contract, then test, then code** | A screen is approved before its API is written, the API before its tests, the tests before the code | Finishing all mockups before any code |
| P4 | **Simple first** | Choose the option with the fewest parts that meets the need we have today | Skipping security, backup or tests |
| P5 | **One truth** | Every fact has one owner and one place. Others link to it | One big document or one big table |
| P6 | **Independent parts** | SIA and RAM, and each capability, can be changed without changing the others | Copying logic to avoid a clear agreement |
| P7 | **Say what is missing** | "Not measured yet", "No owner yet". Never a zero, a guess or an empty space | Showing every technical detail |
| P8 | **Nothing is lost silently** | Changes are logged, revisions kept, conflicts shown, deletions confirmed | Keeping everything forever |
| P9 | **Closed by default** | Access, folders and network connections are opened one by one, with a reason | Making work hard for people who have access |
| P10 | **Prove it** | A claim has a test, a measurement or a source. Figures are measured, not estimated, or marked as estimates | Repeating a review until the score looks better |
| P11 | **Plain words** | Screens and documents can be read by someone who did not build them | Leaving out what an expert needs |
| P12 | **Careful with tokens** | Use code where code is enough, the smallest fitting model where a model is needed, and one review for each revision | Saving tokens at the cost of a wrong result |

## When two principles pull apart

| Conflict | Rule |
|---|---|
| Simple first and closed by default | Security wins |
| One truth and independent parts | Between SIA and RAM: a published copy with its date. Inside one application: one truth |
| Small steps and prove it | A step is only finished when it is proven |
| Careful with tokens and prove it | Proof by code first. A model reviews only what code cannot check |

## Known practices and whether we use them

One line for each group of common architecture practices, so nobody has to ask again.

| Group | Used | How, or why not |
|---|---|---|
| Governance | Yes | Approved documents, [decision records](../04_adr/), traceability by id |
| UX, API and security first | Yes | P3, P9. Cloud first: no, one server is enough |
| Well-architected qualities | Partly | Targets in [Context](../01_architecture/architecture.md#context). No automatic scaling |
| Software design principles | Yes | Small modules, clear owners, no code for later needs |
| Twelve-factor app | Partly | Settings from the environment, logs as a stream, same build everywhere. Data stays on the server's disk |
| Frontend architecture | Partly | Shared theme, one page frame. No framework, no separate frontends for each capability |
| Microservices | No | One process for each application (AD-1, AD-2). Module borders make a later split possible |
| Cloud patterns | Few | Retry with a limit, background jobs, health check |
| Messaging patterns | Few | Numbered files between SIA and RAM (AD-6). No message broker |
| Integration principles | Yes | Contract first, versions, tolerant reader |
| Data architecture | Yes | One owner for each table, revisions, copies marked with their date |
| Security architecture | Yes | [Standard 05](../03_standards/05-security.md) |
| Logging and observability | Partly | Structured log, health, activity log. No tracing across services, there are none |
| Performance and scalability | Partly | Time limits and one load test. No cache |
| Resilience and availability | Partly | Restart, backup, tested restore. No second server on standby |
| DevOps and delivery | Partly | Checks before every merge, one build. Installation is started by a person |
| Testing and quality | Yes | [Standard 09](../03_standards/09-testing.md) |
| AI-assisted delivery | Yes | P2, P12 and [Boundaries for AI models](../01_architecture/architecture.md#boundaries-for-ai-models) |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
