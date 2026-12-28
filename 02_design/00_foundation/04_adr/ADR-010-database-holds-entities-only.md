# ADR-010: The database holds entities only

- **Status:** Accepted, 28 December 2026
- **Decides:** where business rules are, and what a table looks like
- **Owner:** Rajesh Verma

## Situation

A rule such as "a project keeps one project admin" can be kept by the service behind the API, by the database, or by both. A rule in two places has to be changed in two places. A rule in a trigger is easy to overlook, and an installed script can never be edited.

## Options

| | Rules in the service only | Rules in the service and in the database |
|---|---|---|
| Where to read a rule | One place, with its test | Two places, in two languages |
| Changing a rule | Change the code | Change the code and install a new script |
| A mistake in the code | Saves wrong data. Only a test finds it | The database refuses it |
| Someone changes the database file by hand | Nothing stops it | Some of it is refused |
| Another database later | Tables move as they are | Triggers are written again |

## Decision

- **No triggers, no stored procedures, no foreign keys, no cascades.** In no capability, also not in the activity log.
- **The service of a module keeps every rule.**
- **The database checks only single values and identity:** type, not empty, 0 or 1, one of a few fixed words, and unique codes, numbers and pairs.
- **Tables are named after the entity,** without the name of the capability: `user`, `project`, `run`.
- **Every business table has the same columns** for organization, active or not, and who created and changed it (S04-4).

## Why

Each rule can be read, tested and changed in one place. This is safe here because one process writes, and changes run one after the other. What the service reads in a transaction is therefore still true when it saves.

## Consequences

- **Every rule needs a test that tries to break it** and then looks into the database. Before, a forgotten check could still be caught by the database. Now nothing is behind the service.
- An entry of the activity log is protected only by the code: the service can add one and nothing else. The database module refuses any statement that changes or deletes one, and the check command looks for such statements.
- Whoever can open the database file can change anything in it. Only those who run the server may have this access.
- The service checks an id before it saves it. Every night, a job looks for active rows that point to nothing, and writes them to the server log.
- When rows really are deleted, the service deletes what belongs to them first, in the same transaction, and clears references to them. SQLite can give the number of a deleted row to a new one.
- If more than one process ever writes, the rules need locks or constraints again. That needs a new decision record.
- The tables of the activity log and of the foundation were installed with prefixes and triggers. New scripts changed them on 28 December 2026.
