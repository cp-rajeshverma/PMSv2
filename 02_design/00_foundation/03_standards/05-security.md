# Standard 05: Security

**Read this when** anything with sign-in, roles, input, files, keys or prompts. **Builds on:** AD-3, AD-7, AD-11, AD-12 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S05-1 | A route without a feature stops the server from starting | Auto |
| S05-2 | Feature and project are checked on the server for every request, also for lists, exports and files | Test |
| S05-3 | For each route a test proves that a user without the feature and a person of another project are refused | Test |
| S05-4 | A password has at least 12 characters and is checked against a list of common ones. After 5 wrong attempts the account waits 15 minutes | Test |
| S05-5 | An invitation link works once and for 72 hours. A session ends after 8 hours, or 1 hour without use | Test |
| S05-6 | Text from people, files and models is shown as text. HTML is never built from it without escaping | Test |
| S05-7 | Pages send a content security policy that allows scripts only from the application itself | Auto |
| S05-8 | Keys and passwords are never in the repository, the log, an error message or a prompt. The check command looks for them | Auto |
| S05-9 | A prompt marks text from people and documents as data. The answer of a model starts no action | Review |
| S05-10 | Packages with a known serious weakness block a release | Auto |
| S05-11 | The design of a capability has a short list: what could be misused, and what prevents it | Review |
