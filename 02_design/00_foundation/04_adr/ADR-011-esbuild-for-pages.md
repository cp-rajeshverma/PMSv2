# ADR-011: Make the browser scripts with esbuild

- **Status:** Accepted, 28 December 2026
- **Decides:** what puts browser scripts and styles together and makes them small
- **Owner:** Rajesh Verma

## Situation

Browser code is written in many small modules. Browsers should get few and small files, without source maps, and before sign-in only what signing in needs (AD-3). LowDB comes as a package, so something has to put it into our script ([ADR-004](ADR-004-lowdb-in-browser.md)).

## Options

| | esbuild 0.28.2 | Rollup with a minifier | Nothing, modules as written |
|---|---|---|---|
| Programs | One | Several | None |
| Time for SIA | Less than a second | Some seconds | – |
| Minified | Yes | With another package | No, against AD-3 |

## Decision

Use esbuild 0.28.2, with a fixed version, only while building.

## Why

One program does all of it: put together, make small, and give each file a name that follows from its content.

## Consequences

- It is not delivered. A server starts without it, because the build already made the pages. From the source, `npm run sia` makes them first.
- It contains a compiled part for each operating system. Its own script during installation is not needed and not allowed to run. Without it the version was tried on Windows.
- The build stops when code of the application gets into the script that everybody gets (AD-3).
- The licences of packages inside the scripts are in `licences.txt` next to the pages.
- One page may have at most 200 KB of scripts and styles (S07-5). More stops the build. Since story 46 the pages of some capabilities are parts that the browser loads when somebody opens one, see [size of the scripts](../../08_configuration/01_solution/models.md#size-of-the-scripts).
- Licence MIT, read from the package register on 28 December 2026.
