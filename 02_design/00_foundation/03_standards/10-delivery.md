# Standard 10: Delivery and operations

**Read this when** merging, building, installing. **Builds on:** Structure and operations in the architecture ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S10-1 | `main` is always ready to be installed. Work happens in a short branch for each capability or story | Review |
| S10-2 | One command, `npm run check`, runs format, lint, module borders, tests, contracts, links in documents and the search for keys. It passes before every merge | Auto |
| S10-3 | The slow part of the checks runs side by side and takes less than 5 minutes | Auto |
| S10-4 | Versions of packages are fixed, with a lock file. Node.js has one version for everyone, in `.nvmrc` | Auto |
| S10-5 | A build has a number and is installed unchanged on test and live | Operate |
| S10-6 | SIA and RAM are built, numbered and installed separately | Auto |
| S10-7 | An installation has a written way back: the earlier `dist` and the backup made before | Operate |
| S10-8 | A package is updated on purpose, at least every quarter, and at once for a serious weakness | Operate |
