# ADR-005: Build the API with Fastify

- **Status:** Accepted, 26 December 2026
- **Decides:** what handles requests on the server
- **Owner:** Rajesh Verma

## Situation

Every capability has an API with checked input, the same error format and a role check on every route. Contracts are written first, as OpenAPI.

## Options

| | Fastify 5.12.10 | Express 5.3.0 | Only Node.js |
|---|---|---|---|
| Input check from the contract's schema | Built in | Needs another package | Own code |
| Modules with their own routes | Built in | Built in | Own code |
| Packages to maintain | Some | Some | None |

## Decision

Use Fastify in both applications.

## Why

The contract already describes the input. Fastify uses the same JSON Schema to refuse wrong input, so the check is not written twice.

## Consequences

- A route without a schema or without roles stops the server from starting. This is checked by code in the foundation.
- Capability services do not know Fastify. They take plain values and can be tested alone.
