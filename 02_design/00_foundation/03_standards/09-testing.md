# Standard 09: Testing and quality

**Read this when** writing tests, finishing a story. **Builds on:** P3, P10 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S09-1 | The test is written first and seen to fail | Review |
| S09-2 | Every requirement (BR) and every rule (RULE) has at least one test that carries its id in its name | Auto |
| S09-3 | Rules are tested in the service, without browser and network. Routes are tested against the contract. The key flow of a capability is tested in a browser | Review |
| S09-4 | Tests use a real SQLite file in a temporary folder, not a replacement | Review |
| S09-5 | Every state in the UX document is reached by a test | Review |
| S09-6 | A browser test also checks contrast, page width and the keyboard, on a wide and a narrow screen, light and dark | Test |
| S09-7 | Tests do not depend on order, the time of day or the network. Model answers are stored examples | Auto |
| S09-8 | A test that fails now and then is repaired or removed within a week | Review |
| S09-9 | A found bug gets a failing test before it is corrected | Review |
| S09-10 | There is no target for coverage in percent. Missing ids are what counts | Review |
