-- The open questions of all documents (ADR-012, AD-13). The common columns are explained in standard S04-4.
CREATE TABLE open_question (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,
  run_id          INTEGER NOT NULL,                      -- run
  document_id     INTEGER NOT NULL,                      -- document
  number          INTEGER NOT NULL,                      -- counted for each run: 1 is shown as OQ-001. Never used again
  chunk           TEXT NOT NULL,                         -- code of the chunk that raised it
  section         TEXT NOT NULL,                         -- 5 is shown as §5
  text            TEXT NOT NULL,                         -- never changes, like the number
  answer          TEXT NOT NULL DEFAULT '',              -- used for now while the question is open, final afterwards
  blocks          TEXT NOT NULL DEFAULT '',
  owner           TEXT NOT NULL DEFAULT '',              -- a name, because the person does not need an account
  state           TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'answered')),
  version         INTEGER NOT NULL DEFAULT 1,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at      TEXT NOT NULL,                         -- when it was raised
  created_by      INTEGER,
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER
) STRICT;
CREATE UNIQUE INDEX open_question_number ON open_question (run_id, number);
CREATE INDEX open_question_document ON open_question (document_id);
