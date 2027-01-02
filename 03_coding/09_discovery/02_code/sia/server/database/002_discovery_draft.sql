-- What the newest text of a chunk was made with, and answers to questions about it. Approved with the design, and the same as there.
-- The text itself belongs to the run module (ADR-007). The common columns are explained in standard S04-4.
CREATE TABLE discovery_draft (
  id                 INTEGER PRIMARY KEY,
  org_id             INTEGER NOT NULL,
  project_id         INTEGER NOT NULL,                   -- project
  run_id             INTEGER NOT NULL,                   -- run
  chunk              TEXT NOT NULL,                      -- PLAN, UJ-01 or SCR-01
  answers            TEXT NOT NULL DEFAULT '[]',         -- JSON: question and answer, as in the API. Can be there before the first text
  input_marks        TEXT,                               -- JSON: a hash for each thing it was made from, as made_from.inputs in the API. Null: no text yet
  template_revision  INTEGER,                            -- of the template in the library (AD-14). Null: no text yet
  template_of        TEXT NOT NULL DEFAULT 'platform' CHECK (template_of IN ('platform', 'project')), -- whose template it was
  version            INTEGER NOT NULL DEFAULT 1,         -- of the answers
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at         TEXT NOT NULL,
  created_by         INTEGER,
  changed_at         TEXT NOT NULL,
  changed_by         INTEGER
) STRICT;
CREATE UNIQUE INDEX discovery_draft_chunk ON discovery_draft (run_id, chunk);
