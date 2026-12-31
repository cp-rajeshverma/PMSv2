---
title: "sdlcpipe standards"
status: final
created: 2026-12-26
updated: 2026-12-31
---

# sdlcpipe standards

106 rules in 12 short files. Open only those that fit your task. They add detail to the [architecture](../01_architecture/architecture.md) and the [principles](../02_principles/principles.md), and apply to building sdlcpipe.

| No. | Standard | Read it when |
|---|---|---|
| 01 | [Architecture](01-architecture.md) | Designing a capability or adding a part |
| 02 | [Coding and code review](02-coding.md) | Writing or reviewing code |
| 03 | [API and exchange](03-api.md) | Adding or changing an API or an exchanged file |
| 04 | [Database and data](04-data.md) | Adding or changing a table or stored data |
| 05 | [Security](05-security.md) | Anything with sign-in, roles, input, files, keys or prompts |
| 06 | [Logging and health](06-logging.md) | Adding a log line, a job or a health check |
| 07 | [Performance](07-performance.md) | Building a list, a compare, a publish or a page |
| 08 | [Resilience](08-resilience.md) | Calling something that can fail, writing files, starting or stopping |
| 09 | [Testing and quality](09-testing.md) | Writing tests, finishing a story |
| 10 | [Delivery and operations](10-delivery.md) | Merging, building, installing |
| 11 | [Frontend](11-frontend.md) | Building a page |
| 12 | [Documents and governance](12-documents.md) | Writing or approving a document |

## How a rule is checked

| Word | Meaning |
|---|---|
| Auto | `npm run check` fails when the rule is broken. The command is built in `03_coding/00_foundation/`; until then the reviewer checks it |
| Test | A test of the capability proves it |
| Review | The person who reviews looks for it |
| Operate | Whoever runs the servers does it and writes it down |

Every rule must be followed. An exception follows S01-7.

## What to read for common tasks

| Task | Standards |
|---|---|
| Design a capability | 01, 03, 04, 05 |
| Build a server part | 02, 03, 04, 05, 09 |
| Build a page | 02, 05, 09, 11 |
| Install or update | 06, 08, 10 |
| Write a document | 12 |

## Decisions

Made by Rajesh Verma on 26 December 2026.

| Decision | Rule |
|---|---|
| While the team is one person and an AI assistant, a second AI session that did not write the change reviews it, and Rajesh Verma approves | S02-10 |
| Sign-in limits: 12 characters, 5 attempts, 8 hours or 1 hour without use | S05-4, S05-5 |
| Current versions of Chrome, Edge and Firefox. Safari is not supported | S11-8 |

On 27 December 2026, with the plan of the coding foundation:

| Decision | Rule |
|---|---|
| `/health` shows only yes or no. Details are in the server log until there is a page | S06-8 |
| A missing folder does not stop the start, a wrong setting or a database problem does | S08-5 |

On 28 December 2026:

| Decision | Rule |
|---|---|
| The database holds entities only. Rules are in the service, and every business table has the same columns | S04-1 to S04-4 |
| A route names a feature. Which roles have it is data | S05-1 to S05-3 |

On 31 December 2026:

| Decision | Rule |
|---|---|
| The full check runs when a capability is complete and before a release. Every other session runs the checks that its change needs | S10-2, S10-3 |

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Owner of the MVP scope | Rajesh Verma | Approved | 26 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | Changes of 28 December approved | 28 Dec 2026 |
| Owner of the MVP scope | Rajesh Verma | S10-2 and S10-3 changed as he decided | 31 Dec 2026 |
