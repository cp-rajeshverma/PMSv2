# Standard 12: Documents and governance

**Read this when** writing or approving a document. **Builds on:** P5, P11 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S12-1 | Plain words, short sentences, tables for facts. The reader did not take part in the discussion | Review |
| S12-2 | Documents describe sdlcpipe as it is. Earlier applications and their problems are not mentioned | Auto |
| S12-3 | One fact, one place. Other documents link to it | Review |
| S12-4 | Status is `draft` or `final`. A final document has an approval with name and date. A later change is noted there | Review |
| S12-5 | Open questions have the answer used for now, an owner and what they block. An answered one is moved to the decisions | Review |
| S12-6 | Until SIA runs, questions and decisions about sdlcpipe stay in this repository. Those of an application built with sdlcpipe are records of its project (AD-13) | Review |
| S12-7 | Ids are never used again. Links, ids and traceability are checked by the check command | Auto |
| S12-8 | A lane uses only approved output of the lane before, and is at most two capabilities ahead | Review |
| S12-9 | Token usage is logged for every activity | Review |
| S12-10 | **Done** means: tests pass, every rule has its test, the change is reviewed, documents match, the page was seen in a browser, and usage is logged | Review |
