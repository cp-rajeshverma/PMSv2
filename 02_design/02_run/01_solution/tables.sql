-- Tables of the capability 02_run in the SIA database.
-- The coding lane turns this file into a numbered script (S04-6).
-- project_id is a plain id: projects belong to another module (S04-2).

-- The last run number used in a project. It only goes up, RULE-RUN-03
CREATE TABLE run_counter (
  id          INTEGER PRIMARY KEY,                    -- the id of the project
  last_number INTEGER NOT NULL CHECK (last_number > 0)
) STRICT;

CREATE TABLE run_run (
  id          INTEGER PRIMARY KEY,
  project_id  INTEGER NOT NULL,
  number      INTEGER NOT NULL CHECK (number > 0),    -- 3 is shown as RUN-003
  purpose     TEXT NOT NULL CHECK (trim(purpose) <> '' AND length(purpose) <= 200),  -- RULE-RUN-02
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  changes     INTEGER NOT NULL DEFAULT 0,             -- counts every saved text and chunk status
  version     INTEGER NOT NULL DEFAULT 1,             -- goes up when the status changes, not when a chunk is saved
  created_at  TEXT NOT NULL,
  created_by  INTEGER NOT NULL,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER NOT NULL,
  UNIQUE (project_id, number)
) STRICT;
CREATE UNIQUE INDEX run_one_active ON run_run (project_id) WHERE status = 'active';  -- RULE-RUN-06

-- The configuration when the run started, RULE-RUN-05
CREATE TABLE run_configuration (
  id     INTEGER PRIMARY KEY,
  run_id INTEGER NOT NULL REFERENCES run_run (id) ON DELETE CASCADE,
  part   TEXT NOT NULL CHECK (part IN ('profile', 'packs', 'models')),
  shown  TEXT NOT NULL,                               -- what people read: "r0.1, saved 30 Nov 2026"
  mark   TEXT NOT NULL,                               -- changes with every save of this part, RULE-RUN-11
  UNIQUE (run_id, part)
) STRICT;

-- Documents of every stage, see ADR-007
CREATE TABLE run_document (
  id          INTEGER PRIMARY KEY,
  run_id      INTEGER NOT NULL REFERENCES run_run (id) ON DELETE CASCADE,
  code        TEXT NOT NULL,                          -- SIARAM-BRD-PROJECT
  stage       INTEGER NOT NULL CHECK (stage BETWEEN 0 AND 8),
  type        TEXT NOT NULL,                          -- vision, journeys, brd ...
  title       TEXT NOT NULL,
  position    INTEGER NOT NULL,
  revision    INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  created_by  INTEGER NOT NULL,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER NOT NULL,
  UNIQUE (run_id, code)
) STRICT;

CREATE TABLE run_chunk (
  id            INTEGER PRIMARY KEY,
  document_id   INTEGER NOT NULL REFERENCES run_document (id) ON DELETE CASCADE,
  code          TEXT NOT NULL,                        -- A, B or UJ-01
  title         TEXT NOT NULL,
  position      INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'draft', 'in_review', 'validated', 'rework', 'needs_regeneration')),
  status_reason TEXT NOT NULL DEFAULT '',
  version       INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  created_by    INTEGER NOT NULL,
  changed_at    TEXT NOT NULL,
  changed_by    INTEGER NOT NULL,
  UNIQUE (document_id, code)
) STRICT;

-- The text of a chunk in the revisions of the document in which it changed
CREATE TABLE run_text (
  id          INTEGER PRIMARY KEY,
  chunk_id    INTEGER NOT NULL REFERENCES run_chunk (id) ON DELETE CASCADE,
  revision    INTEGER NOT NULL CHECK (revision > 0),
  text        TEXT NOT NULL,
  same_mark   TEXT NOT NULL,                          -- hash with spaces and line breaks evened out, RULE-RUN-21
  built_with  TEXT NOT NULL,                          -- marks of the configuration used, RULE-RUN-12
  locked      INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1)),  -- validated or scored, GEN-06
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  created_by  INTEGER NOT NULL,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER NOT NULL,
  UNIQUE (chunk_id, revision)
) STRICT;

-- The files SIA wrote, so that it never overwrites or deletes a file someone changed (AD-5)
CREATE TABLE run_file (
  id          INTEGER PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES run_document (id) ON DELETE CASCADE,
  revision    INTEGER NOT NULL,
  path        TEXT NOT NULL,                          -- inside the output folder
  hash        TEXT,                                   -- of what was written last, with even line endings
  next_hash   TEXT,                                   -- saved before writing, so that a stop in between is no change by hand
  written_at  TEXT,
  UNIQUE (document_id, revision),
  CHECK ((hash IS NULL) = (written_at IS NULL)),
  CHECK (hash IS NOT NULL OR next_hash IS NOT NULL)
) STRICT;

-- Files of a deleted run, until the job has removed them. The run is gone by then, so there is no reference to it
CREATE TABLE run_file_removal (
  id          INTEGER PRIMARY KEY,
  project_id  INTEGER NOT NULL,
  run_number  INTEGER NOT NULL,
  path        TEXT NOT NULL,                          -- inside the output folder
  hash        TEXT,
  next_hash   TEXT,
  UNIQUE (project_id, run_number, path),
  CHECK (hash IS NOT NULL OR next_hash IS NOT NULL)
) STRICT;

-- Every publish. The number of the run stays, so there is no reference to run_run
CREATE TABLE run_publish (
  id          INTEGER PRIMARY KEY,
  project_id  INTEGER NOT NULL,
  sequence    INTEGER NOT NULL CHECK (sequence > 0),
  run_number  INTEGER NOT NULL,
  changes     INTEGER NOT NULL,                       -- run_run.changes at that moment
  state       TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'written', 'failed')),
  content     TEXT,                                   -- the file to write, removed once it is written
  created_at  TEXT NOT NULL,
  created_by  INTEGER NOT NULL,
  written_at  TEXT,
  UNIQUE (project_id, sequence),
  CHECK ((state = 'written') = (written_at IS NOT NULL)),
  CHECK (state <> 'waiting' OR content IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX run_one_publish_waiting ON run_publish (project_id) WHERE state = 'waiting';
CREATE INDEX run_publish_shown ON run_publish (project_id, sequence) WHERE state = 'written';

-- RULE-RUN-03
CREATE TRIGGER run_counter_up BEFORE UPDATE ON run_counter WHEN new.last_number <= old.last_number OR new.id <> old.id
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-03'); END;
CREATE TRIGGER run_counter_stays BEFORE DELETE ON run_counter
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-03'); END;
CREATE TRIGGER run_number_from_counter BEFORE INSERT ON run_run
WHEN new.number IS NOT (SELECT last_number FROM run_counter WHERE id = new.project_id)
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-03'); END;
CREATE TRIGGER run_identity_fixed BEFORE UPDATE OF project_id, number ON run_run
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-03'); END;
-- RULE-RUN-02
CREATE TRIGGER run_purpose_fixed BEFORE UPDATE OF purpose ON run_run
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-02'); END;
-- RULE-RUN-05
CREATE TRIGGER run_configuration_fixed BEFORE UPDATE ON run_configuration
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-05'); END;
-- RULE-RUN-07
CREATE TRIGGER run_text_only_active_new BEFORE INSERT ON run_text
WHEN (SELECT r.status FROM run_chunk c JOIN run_document d ON d.id = c.document_id JOIN run_run r ON r.id = d.run_id WHERE c.id = new.chunk_id) <> 'active'
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-07'); END;
CREATE TRIGGER run_text_only_active_change BEFORE UPDATE ON run_text
WHEN (SELECT r.status FROM run_chunk c JOIN run_document d ON d.id = c.document_id JOIN run_run r ON r.id = d.run_id WHERE c.id = new.chunk_id) <> 'active'
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-07'); END;
CREATE TRIGGER run_chunk_only_active BEFORE UPDATE ON run_chunk
WHEN (SELECT r.status FROM run_document d JOIN run_run r ON r.id = d.run_id WHERE d.id = new.document_id) <> 'active'
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-07'); END;
-- GEN-06
CREATE TRIGGER run_text_locked BEFORE UPDATE ON run_text WHEN old.locked = 1
BEGIN SELECT RAISE(ABORT, 'GEN-06'); END;
-- RULE-RUN-18: not active, not shown by RAM, no publish on its way
CREATE TRIGGER run_delete_allowed BEFORE DELETE ON run_run
WHEN old.status = 'active'
  OR old.number = (SELECT run_number FROM run_publish WHERE project_id = old.project_id AND state = 'written' ORDER BY sequence DESC LIMIT 1)
  OR EXISTS (SELECT 1 FROM run_publish WHERE project_id = old.project_id AND run_number = old.number AND state = 'waiting')
BEGIN SELECT RAISE(ABORT, 'RULE-RUN-18'); END;
