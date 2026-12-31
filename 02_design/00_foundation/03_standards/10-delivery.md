# Standard 10: Delivery and operations

**Read this when** merging, building, installing. **Builds on:** Structure and operations in the architecture ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S10-1 | `main` is always ready to be installed. Work happens in a short branch for each capability or story | Review |
| S10-2 | One command runs format, lint, module borders, tests, contracts, links in documents and the search for keys, for all capabilities. `npm run check:changed` passes before every push, with the browser tests that the change needs, see [below](#which-browser-tests-run). `npm run check` runs all of them. It passes once when a capability is complete, and before each release | Auto |
| S10-3 | The slow part of the checks runs side by side. Without a browser it takes less than 5 minutes. The time of the browser tests is kept low by running only those that a change needs | Review |
| S10-4 | Versions of packages are fixed, with a lock file. Node.js has one version for everyone, in `.nvmrc` | Auto |
| S10-5 | A build has a number and is installed unchanged on test and live | Operate |
| S10-6 | SIA and RAM are built, numbered and installed separately | Auto |
| S10-7 | An installation has a written way back: the earlier `dist` and the backup made before | Operate |
| S10-8 | A package is updated on purpose, at least every quarter, and at once for a serious weakness | Operate |

## Which browser tests run

Decided by Rajesh Verma on 31 December 2026, because the full check takes about 20 minutes, most of it for pages that nobody touched.

| Changed | Browser tests |
|---|---|
| One capability | Its own and those of the capabilities that use it, in Edge and Chrome |
| Shared code: page frame, signing in, theme, test helpers | The same, and one browser for the others |
| Only documents, checks or tests without a browser | None |
| Something that the command cannot judge | All |

The command compares with `main`, also what is not committed. It names what it left out and why. A mistake that shows only in a capability that it left out is found by the full check, so a capability is not complete before that has passed.
