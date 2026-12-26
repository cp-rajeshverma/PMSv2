# Standard 02: Coding and code review

**Read this when** writing or reviewing code. **Builds on:** AD-2, AD-3 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S02-1 | JavaScript modules (`.mjs` on the server). No framework, no TypeScript. Types that help are written as comments | Auto |
| S02-2 | Names say what a thing is in the words of the BRD: `run`, `publish`, `project_code`. No abbreviations except the ids people see | Review |
| S02-3 | A function does one thing. When it no longer fits on a screen, split it | Review |
| S02-4 | A business rule names its id in a comment, for example `RULE-RUN-06` | Review |
| S02-5 | Comments explain why, not what | Review |
| S02-6 | An error is handled where something can be done about it, or passed on. It is never swallowed | Review |
| S02-7 | No code for a later need, no code that is switched off, no unused exports | Auto |
| S02-8 | Time and random values are passed into services, so tests can fix them | Review |
| S02-9 | One formatter and one linter for all code, run by the check command | Auto |
| S02-10 | Every change is read by someone who did not write it. Code written by an AI assistant is approved by a person | Review |
