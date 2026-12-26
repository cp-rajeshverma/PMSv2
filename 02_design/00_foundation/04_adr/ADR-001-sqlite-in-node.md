# ADR-001: Use the SQLite module inside Node.js

- **Status:** Accepted, 26 December 2026
- **Decides:** how the server reaches SQLite, and which Node.js version it needs
- **Owner:** Rajesh Verma

## Situation

SQLite on the server is decided. Two ways to use it from Node.js are realistic. The way of access also fixes the Node.js version, because the module changed between versions.

## Options

| | `node:sqlite`, inside Node.js | `better-sqlite3` 13.2.0 |
|---|---|---|
| Installation | Nothing to install | A package with a compiled part for each system and Node.js version |
| Maturity | Release candidate, not yet declared stable | In use for many years |
| Backup while in use | Yes | Yes |

## Decision

Use `node:sqlite` with **Node.js 26 LTS**. Only the database module of the foundation imports it.

## Why

It is the most lightweight choice, and there is no compiled package to maintain. In a trial on 26 December 2026 with Node.js 26.15.1:

- the database itself refused a second active run in a project;
- 500 changes, each with an activity entry of 2,000 characters, took 0.9 ms each;
- a backup made while the database was open contained every row.

## Consequences

- The module may still change before it is declared stable. The version of Node.js is pinned, and an update is tested first.
- The main class is `Database`. `DatabaseSync` is its older name and is not used. Node.js 24 knows only the older name, so everyone needs version 26. The development computer has 24 today.
- In Node.js 26 a number is sent to SQLite as a decimal value. `STRICT` tables turn it back into a whole number where the column asks for one.
- If the module disappoints, `better-sqlite3` replaces it in one file.
