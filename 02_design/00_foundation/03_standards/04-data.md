# Standard 04: Database and data

**Read this when** adding or changing a table or stored data. **Builds on:** AD-2, AD-4, AD-5, AD-8, AD-14 ([architecture](../01_architecture/architecture.md)) and [ADR-010](../04_adr/ADR-010-database-holds-entities-only.md). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S04-1 | Every table is `STRICT`, is named after its entity, and has an integer primary key. There are no triggers, foreign keys or cascades | Auto |
| S04-2 | A reference to another table is a plain id. The service checks it before it saves. A job looks every night for active rows that point to nothing | Test |
| S04-3 | A business rule is in the service, and a test tries to break it. The database checks only single values and what identifies a row: a code, a number, a pair | Test |
| S04-4 | Every business table has `org_id`, `is_active`, `created_at`, `created_by`, `changed_at` and `changed_by`, see [below](#columns-of-every-business-table). What people change also has `version` | Auto |
| S04-5 | SQL has values passed as parameters. It is never put together from text | Auto |
| S04-6 | A structure change is a new numbered script. A script that was installed is never edited | Auto |
| S04-7 | A script is tested on a copy with realistic data. A removal takes two updates: stop using it, then remove it | Test |
| S04-8 | Whole numbers and money are stored as `INTEGER`, time as UTC text | Auto |
| S04-9 | Personal data is stored only when a requirement names it. The design of the capability lists it | Review |
| S04-10 | Test data is invented. Data of a customer never leaves the live server | Review |

## Columns of every business table

| Column | Meaning |
|---|---|
| `org_id` | The organization that the row belongs to. For an organization its own id, for a user and everything of a user the employer, for a project and everything in it the customer. The owner of the platform when none of these fits |
| `is_active` | 0: switched off. The row stays, and nothing uses it any more. When this says the same as a status, there is no second column for it |
| `created_at`, `created_by` | When, and the id of the user. Null: the application itself |
| `changed_at`, `changed_by` | The same for the last change. Equal to the first two when the row is new |

- The service fills them in one place.
- `org_id` helps to find and to export. It never decides who may see something: that is the check of AD-7.
- **Technical tables** do not need them: jobs, request keys and installed scripts.
- **Entries of the activity log** never change, so they have only `created_at` and `created_by`.
- SQLite can give the number of a deleted row to a new one. Who deletes a row therefore clears every reference to it in the same transaction.
