# ADR-002: Keep document text in the database and write files as copies

- **Status:** Accepted, 26 December 2026
- **Decides:** where the text of documents is stored
- **Owner:** Rajesh Verma

## Situation

SIA saves drafts, revisions, reviews and statuses. The team also wants documents as files in the output folder. If both could be changed, they would soon disagree.

## Options

| | Text in the database, files as copies | Text in files, status in the database |
|---|---|---|
| Save | One step, complete or not at all | Two steps that can fail separately |
| Compare two runs | Simple | Many files to open |
| Work with other tools | Read the files. A change goes back through SIA | Read and change the files |
| Version control by the team | Possible | Possible |

## Decision

The database holds the text of every chunk and revision. After each save, SIA writes the document to the output folder.

## Why

A status such as "Validated" is only worth something if it is certain which text it belongs to. The BRD asks that deleting, comparing and publishing are exact.

## Consequences

- A changed file has no effect in SIA. SIA notices it, says so, and asks before it overwrites the file.
- A document written by hand is brought in with "Register a hand-written draft" (SOL-10).
- If a file cannot be written, the save still counts. The job is repeated, and the page says that the file is missing.
- Files can be created again from the database at any time.
