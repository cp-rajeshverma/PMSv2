# ADR-013: Call models with the official package, and keep keys only in the environment

- **Status:** Accepted, 31 December 2026
- **Decides:** how SIA talks to a model provider, and where keys are
- **Owner:** Rajesh Verma

## Situation

SIA sends prompts to a model itself (GEN-03). The first provider is Anthropic. An answer can take minutes, comes in parts, and can break off. Its interface changes several times a year.

## Options

| | Official package `@anthropic-ai/sdk` 1.25.0 | Own requests with `fetch` | A package for many providers |
|---|---|---|---|
| Long answers in parts | Included | Own reader for the stream | Included |
| Attempts after an overload | Included | Own code | Differs |
| Kinds of errors | Classes with a name | Own code | Differs for each provider |
| Follows changes of the interface | With an update | We notice when something fails | Later than the official one |
| Size, packages behind it | 23 MB, 3 | None | Larger |

For the keys: the environment of the server, the database with encryption, or a separate store for secrets.

## Decision

- Use `@anthropic-ai/sdk` 1.25.0, with a fixed version, only in the model module of `08_configuration`.
- Keys are only in the environment of the server, in variables that begin with `SIA_KEY_`.

## Why

Reading a stream, trying again and telling errors apart are exactly what goes wrong in own code, and it would need care with every change of the provider. An encrypted key in the database needs another key that has to be somewhere, and would be in every backup. A store for secrets is one more program for a platform with one server.

## Consequences

- It is the first package after ajv and Fastify that is delivered with SIA. `npm run audit` covers it. Licence Apache 2.0, read from the package register on 31 December 2026.
- RAM does not get it.
- The package also reads settings from the environment. SIA gives it key and address itself, takes away what it could find, and switches off its log, see the [design](../../08_configuration/01_solution/models.md#keys).
- A second provider needs its own decision. The module has one inner border for it: a function that sends a prompt and gives text, tokens and the reason for the end.
- A new key needs a restart of SIA. That is accepted, because it is rare.
- Whoever runs the server can read the keys. That is true for the database too.
