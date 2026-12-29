# ADR-009: Three small packages for contracts and checks

- **Status:** Accepted, 27 December 2026
- **Decides:** what reads the contracts, what checks exchanged files, and which formatter and linter all code uses
- **Owner:** Rajesh Verma

## Situation

Contracts are written in YAML and JSON Schema. Node.js reads neither. Exchanged files have to be checked against their schema (AD-6), and all code needs one formatter and one linter (S02-9). A new package needs a decision (S01-6).

## Options

| Need | Chosen | Instead of |
|---|---|---|
| Read YAML | `yaml` 2.9.1, no further packages | Writing the contracts in JSON, which is hard to read for people |
| Check against a JSON Schema | `ajv` 8.21.0. Fastify already brings it along | Own checks, which would repeat the schema |
| Format and lint | Biome 2.6.12, one program for both | ESLint and Prettier: two tools, two settings, many more packages |

## Decision

Use these three, with fixed versions.

## Why

Each does one thing that would otherwise be written and maintained here. Only `ajv` is delivered with the applications. The other two are used while developing and building.

## Consequences

- `yaml` is used by the check command and the build. The servers never read YAML. `npm run contracts` writes what a server needs into a `contract.json` next to its code. That file is in Git and never edited by hand, and the check command compares it with the contract (27 December 2026). It copies the schema of an exchanged file in the same way (29 December 2026).
- `ajv` has the version that Fastify uses, so it is installed once. Both are updated together.
- Biome contains a compiled part for each operating system. It is not part of a delivered application.
- Versions and licences (ISC, MIT, MIT or Apache 2.0) were read from the package register on 27 December 2026.
