# Coding lane

Code of SIA and RAM. The rules are in the [architecture](../02_design/00_foundation/01_architecture/architecture.md) and the [standards](../02_design/00_foundation/03_standards/README.md).

## Commands

Node.js 26.15.1 is needed (`.nvmrc`). Run the commands in this folder.

| Command | Does |
|---|---|
| `npm ci` | Installs the packages, exactly as in the lock file |
| `npm run check` | Everything that has to be right before a merge |
| `npm test` | Only the tests |
| `npm run format` | Corrects the format |
| `npm run build` | Writes `dist/sia` and `dist/ram`. `npm run build -- sia` builds only one |
| `npm run audit` | Looks for known weaknesses in packages. Needs the network. Run it before each release |

A build contains everything except Node.js. Copy the folder to the server and run `npm start` in it. The build number is in `build.json`. A number that ends with `changed` was built from files that are not committed, and is not for test or live.

## Folders

```text
<capability>/01_tests/        tests
<capability>/02_code/sia/     only in SIA
<capability>/02_code/ram/     only in RAM
<capability>/02_code/packages/   in both: the build copies it into each application
```

A capability offers its service in `service.mjs`. Others import only that file.

## What `npm run check` proves today

| Part | Rules |
|---|---|
| Versions | S10-4 |
| Format and lint | S02-9 |
| Module borders | S01-3, S01-4, S01-5, S02-1, S02-7, and that only delivered packages are used |
| Tests | S10-6 and AD-1 for the build, and every rule that has a test |
| Contracts and examples | S03-10, S05-1 in the contracts |
| Links and words in documents | S12-2, S12-7 (links) |
| Search for keys | S05-8 |

Other rules marked "Auto" are added by the story that builds what they are about: S04 with the database, S05-1 in the code with the API frame, S08-3 with the folders module, S05-7 and S11 with the first page, S09-2 with the first capability. Until then the reviewer checks them.

## Deviation

| Rule | Deviation | Reason | Ends |
|---|---|---|---|
| S05-10 | `npm run audit` is a command of its own, not a part of `npm run check` | It needs the network, and a check must also work without | With the first installation on the test server, when releases get a fixed procedure |
