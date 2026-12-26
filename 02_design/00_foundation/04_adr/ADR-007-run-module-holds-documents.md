# ADR-007: The run module holds the documents of all stages

- **Status:** Accepted, 26 December 2026
- **Decides:** which module owns the tables for documents, chunks and their text
- **Owner:** Rajesh Verma

## Situation

Vision, journeys, BRD, architecture and every later stage produce documents made of chunks. A run counts them, compares them, publishes them and deletes them. A table has one owner (AD-2), and a module may not call one that is built later (S01-4).

## Options

| | The run module owns them | Each stage owns its own | A separate document module |
|---|---|---|---|
| Count, compare, publish, delete | One query, one transaction | Ask every stage | Two modules for one transaction |
| Save, lock, revisions, files | Written once | Written for each stage | Written once |
| New stage | Adds chunk definitions and checks | Adds everything again | Adds chunk definitions and checks |
| Risk | The module grows | The stages drift apart | One more part, always used together with runs |

## Decision

The run module owns documents, chunks, texts and written files. A stage owns what is special: its chunk list, prompts, reading of the answer and checks. It saves through the run module.

## Why

The rules for saving are the same in every stage. A document never exists outside a run.

## Consequences

- A stage never changes a chunk status or a text by itself.
- Structured items of a stage, for example the confirmed requirements of `09_discovery`, stay in tables of that stage.
- Later modules add to a run by registering with it: reviews, usage, notices, parts of a publish. The run module does not know them.
