# Coding lane

Code of SIA and RAM. The rules are in the [architecture](../02_design/00_foundation/01_architecture/architecture.md) and the [standards](../02_design/00_foundation/03_standards/README.md).

What is built and what comes next is in the [stories](stories.md).

## Commands

Node.js 26.15.1 is needed (`.nvmrc`). Run the commands in this folder.

| Command | Does |
|---|---|
| `npm ci` | Installs the packages, exactly as in the lock file |
| `npm run check` | Everything that has to be right before a merge |
| `npm test` | Only the tests |
| `npm run sia`, `npm run ram` | Starts the application from the source, with the settings in `.env.sia` or `.env.ram` in this folder. Git ignores these files. Ctrl+C stops it |
| `npm run format` | Corrects the format |
| `npm run build` | Writes `dist/sia` and `dist/ram`. `npm run build -- sia` builds only one |
| `npm run audit` | Looks for known weaknesses in packages. Needs the network. Run it before each release |

A build contains everything except Node.js. Copy the folder to the server and run `npm start` in it. The build number is in `build.json`. A number that ends with `changed` was built from files that are not committed, and is not for test or live.

## Settings

Environment variables. The server does not start when a needed one is missing or wrong, and names it.

| Setting | Needed | Meaning |
|---|---|---|
| `PORT` | Yes | Port of the server. `0` takes any free one |
| `HOST` | No, `127.0.0.1` | IP address it listens on, not a name. The default is only reachable from the same computer |
| `DATABASE_FILE` | Yes | Complete path of the database, for example `...\database\sia\sia.db`. The folder must exist, the file is made at the first start |
| `BACKUP_DIR` | Yes | Complete path of the folder for backups. Without it, an update that changes the structure of the database does not start |

The server log goes to the standard output, one line of JSON for each event. Whoever installs the server directs it into the `logs` folder and keeps it for 30 days (S06-7). `GET /health` says whether each part can be used.

## Folders

```text
<capability>/01_tests/        tests
<capability>/02_code/sia/     only in SIA
<capability>/02_code/ram/     only in RAM
<capability>/02_code/packages/   in both: the build copies it into each application
```

Database scripts are in a folder `database`: `001_tables.sql`, `002_...`. They run once at start, all in one transaction, after a backup. An installed script is never edited, a change is a new script. Tables and triggers change only there: inside `change` and `housekeeping` only rows can be read and written.

A capability offers its service in `service.mjs`. Others import only that file.

## What `npm run check` proves today

| Part | Rules |
|---|---|
| Versions | S10-4 |
| Format and lint | S02-9 |
| Module borders | S01-3, S01-4, S01-5, S02-1, S02-7, and that only delivered packages are used |
| Tables and SQL | S04-1, S04-5, S04-8, AD-2 for the names of tables and for scripts that change a table of another module, ADR-001. It also lists every use of `housekeeping`. The search for SQL that is put together knows texts that begin with a word like `SELECT`, `WHERE` or `AND` in capital letters. Other forms, and rows that a script writes into a table of another module, are seen by the reviewer |
| Tests | S10-6 and AD-1 for the build, and every rule that has a test |
| Contracts and examples | S03-10 for good answers and exchanged files, S05-1 in the contracts |
| Links and words in documents | S12-2, S12-7 (links) |
| Search for keys | S05-8 |

An edited script (S04-6) stops the start of the server. Whether a table needs `version` and `created_at` (S04-4) is seen by the reviewer, because only the design says which tables people change.

Other rules marked "Auto" are added by the story that builds what they are about: S05-1 in the code with the API frame, S08-3 with the folders module, S05-7 and S11 with the first page, S09-2 with the first complete capability, and the test that goes through all declared actions (BR-ACT-01) with the first module that declares some. Until then the reviewer checks them.

## Deviation

| Rule | Deviation | Reason | Ends |
|---|---|---|---|
| S05-10 | `npm run audit` is a command of its own, not a part of `npm run check` | It needs the network, and a check must also work without | With the first installation on the test server, when releases get a fixed procedure |
