# ADR-012: The run module holds the open questions of all documents

- **Status:** Accepted, 30 December 2026
- **Decides:** which module owns the table for open questions
- **Owner:** Rajesh Verma

## Situation

An open question is a record and not only a sentence in a document (AD-13). The vision is the first document that raises some, and every later stage does the same. RAM shows them together (TRC-05, DSH-17). They are published with a run, and go when it is deleted.

## Options

| | The run module owns them | Each stage owns its own | A separate module |
|---|---|---|---|
| Publish and delete with the run | In the same transaction | Ask every stage | Two modules for one transaction |
| One list with one numbering | Yes | No | Yes |
| New stage | Raises questions with one call | Builds table, page and rules again | Raises questions with one call |
| Risk | The module grows | The stages drift apart | One more part, always used together with runs |

## Decision

The run module owns `open_question`, next to the documents it already holds (ADR-007). A stage raises questions while it saves a chunk. Changing and answering one is the same in every stage, with routes of the run module.

## Why

A question belongs to a document, and a document never exists outside a run.

## Consequences

- Numbers are counted for each run: `OQ-001`.
- The published run gets the part `open-questions`, with a schema of its own.
- Changing a question counts as a change of the run, so it can be published.
- Decisions and risks (DEC-04) are not decided here.
