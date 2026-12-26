# ADR-004: Pin LowDB 7.0.1 in the browser, behind one small script

- **Status:** Accepted, 26 December 2026
- **Decides:** how the browser keeps settings and unsaved text
- **Owner:** Rajesh Verma

## Situation

LowDB in the browser is decided. Version 8 was released in December 2026 and works only in Node.js: it has no browser part, and a bundle for the browser fails. Version 7.0.1 is the last one that runs in a browser. It is from December 2023.

## Options

| | LowDB 7.0.1 | Own script on the browser's storage |
|---|---|---|
| Size | Less than 1 KB in the page | About 20 lines |
| Updates | None expected | Ours |
| Follows the decision to use LowDB | Yes | No |

Both store the same way, in the browser's `localStorage`. LowDB adds a convenient way to read and change the data, not more space or safety.

## Decision

Use LowDB 7.0.1 with a fixed version. Only the script `keep` imports it.

## Why

It follows the decision that was made, works in a trial, and can be replaced in one file. The own script was recommended, because a package without updates brings little here. The decision keeps LowDB.

## Consequences

- The browser holds about 5 million characters for one application. That is enough for unsaved text, not for documents.
- Anyone who uses the same account on the same computer could read the stored text. That is why it is removed after saving and after 7 days.
- LowDB must not be updated to version 8 in the browser part.
