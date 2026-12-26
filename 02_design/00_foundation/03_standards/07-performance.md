# Standard 07: Performance

**Read this when** building a list, a compare, a publish or a page. **Builds on:** Targets in the architecture ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S07-1 | 95 of 100 pages and saves answer within 1 second, with 20 people working and the largest expected data | Test |
| S07-2 | A query that can return many rows uses an index. The test data is large enough to show it | Test |
| S07-3 | No request reads all text of a run when it needs only statuses | Review |
| S07-4 | Work that can take longer than 2 seconds is a background job with visible progress | Review |
| S07-5 | A page loads at most 200 KB of scripts and styles | Auto |
| S07-6 | Measure first, then improve. A cache needs a measurement and a decision record | Review |
