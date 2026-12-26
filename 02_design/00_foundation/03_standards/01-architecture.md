# Standard 01: Architecture

**Read this when** designing a capability or adding a part. **Builds on:** AD-1, AD-2, AD-3 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S01-1 | A capability has a design in `02_design/<capability>/` before its code starts. It says only what differs from the architecture and the standards | Review |
| S01-2 | A module has four parts: routes, service, store, browser. Routes and store hold no business rule | Review |
| S01-3 | A module offers its service in one file. Other modules import only that file | Auto |
| S01-4 | Modules do not use each other in a circle, and never use one with a later build order | Auto |
| S01-5 | SIA code never imports RAM code, and the other way round. Shared packages are copied by the build | Auto |
| S01-6 | A decision that is hard to undo, adds a package or breaks a standard gets a decision record: situation, options, decision, why, consequences | Review |
| S01-7 | A deviation from a standard names the rule, the reason and an end date | Review |
