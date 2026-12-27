# Standard 08: Resilience

**Read this when** calling something that can fail, writing files, starting or stopping. **Builds on:** AD-6, AD-10 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S08-1 | Every call to a model provider has a time limit. The page says what is happening and lets a person stop waiting | Test |
| S08-2 | A repeat waits longer each time and stops after the agreed number | Test |
| S08-3 | A file is written under a temporary name and then gets its own. One that must never be replaced gets it in a way that fails when the name is taken | Auto |
| S08-4 | The server ends cleanly: it takes no new requests, finishes running ones within 10 seconds, closes the database | Test |
| S08-5 | At start it checks settings, database, folders and exchange folder, and names what is wrong. Wrong settings or a database problem stop the start. A missing folder is a warning, see S08-6 | Test |
| S08-6 | When a folder, RAM or a provider is not available, only the actions that need it are off, with the reason | Test |
| S08-7 | A restore from the last backup is practised before go-live and every quarter, and its duration written down | Operate |
