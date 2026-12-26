# Standard 04: Database and data

**Read this when** adding or changing a table or stored data. **Builds on:** AD-2, AD-4, AD-5, AD-8, AD-14 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S04-1 | Every table is `STRICT`, has an integer primary key, and has foreign keys inside its module | Auto |
| S04-2 | A reference to a table of another module is a plain id, checked by the service of that module | Review |
| S04-3 | A rule that must never break is also a constraint or a unique index | Review |
| S04-4 | Tables that people change have `version`, `created_at`, `created_by`, `changed_at`, `changed_by` | Auto |
| S04-5 | SQL has values passed as parameters. It is never put together from text | Auto |
| S04-6 | A structure change is a new numbered script. A script that was installed is never edited | Auto |
| S04-7 | A script is tested on a copy with realistic data. A removal takes two updates: stop using it, then remove it | Test |
| S04-8 | Whole numbers and money are stored as `INTEGER`, time as UTC text | Auto |
| S04-9 | Personal data is stored only when a requirement names it. The design of the capability lists it | Review |
| S04-10 | Test data is invented. Data of a customer never leaves the live server | Review |
