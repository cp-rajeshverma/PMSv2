# Standard 06: Logging and health

**Read this when** adding a log line, a job or a health check. **Builds on:** AD-8, AD-10 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S06-1 | Three separate records: the **activity log** for people (AD-8), the **usage log** for tokens and cost, the **server log** for technicians. One never replaces another | Review |
| S06-2 | A server log line is JSON with time, level, module, request number, event name and duration | Auto |
| S06-3 | Levels: `error` needs action by a person, `warn` may need it, `info` is a normal event | Review |
| S06-4 | Never logged: passwords, keys, cookies, prompts, answers, document text. A person is logged by internal number | Test |
| S06-5 | Every job logs its start, end, attempts and last error | Test |
| S06-6 | The error a person sees carries the request number, so a technician can find the line | Test |
| S06-7 | Server logs are kept for 30 days | Operate |
| S06-8 | A platform admin sees failed jobs, the last backup and the free disk space on one page, or in the server log until that page exists | Test |
