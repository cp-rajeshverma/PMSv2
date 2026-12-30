-- Entities of the capability 02_run in the SIA database.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the run service (ADR-010).
-- The coding lane turns this file into a numbered script (S04-6).
-- The common columns are explained in standard S04-4. org_id is that of the project.

-- One run. The row stays when the run is deleted, so its number is never used again
CREATE TABLE run (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,                          -- organization
  project_id  INTEGER NOT NULL,                          -- project, of 01_project
  number      INTEGER NOT NULL,                          -- 3 is shown as RUN-003
  purpose     TEXT NOT NULL,                             -- emptied when the run is deleted
  changes     INTEGER NOT NULL DEFAULT 0,                -- counts every saved text and chunk status
  version     INTEGER NOT NULL DEFAULT 1,                -- goes up when the run is switched on or off, not when a chunk is saved
  deleted_at  TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 1: the active run of its project
  created_at  TEXT NOT NULL,
  created_by  INTEGER,                                   -- user
  changed_at  TEXT NOT NULL,                             -- of the last switch, not of a saved chunk
  changed_by  INTEGER                                    -- user
) STRICT;
CREATE UNIQUE INDEX run_number ON run (project_id, number);

-- One part of the configuration when the run started. No row for models until 08_configuration has them
CREATE TABLE run_configuration (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  run_id      INTEGER NOT NULL,                          -- run
  part        TEXT NOT NULL CHECK (part IN ('profile', 'packs', 'models')),
  shown       TEXT NOT NULL,                             -- what people read: "r0.1, saved 30 Nov 2026"
  mark        TEXT NOT NULL,                             -- changes with every save of this part
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX run_configuration_part ON run_configuration (run_id, part);

-- One document of a run, of every stage (ADR-007)
CREATE TABLE document (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  run_id      INTEGER NOT NULL,                          -- run
  code        TEXT NOT NULL,                             -- SIARAM-BRD-PROJECT
  stage       INTEGER NOT NULL,                          -- 0 to 8
  type        TEXT NOT NULL,                             -- vision, journeys, brd ...
  title       TEXT NOT NULL,
  position    INTEGER NOT NULL,
  revision    INTEGER NOT NULL DEFAULT 1,                -- the current one
  version     INTEGER NOT NULL DEFAULT 1,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX document_code ON document (run_id, code);

CREATE TABLE document_chunk (
  id             INTEGER PRIMARY KEY,
  org_id         INTEGER NOT NULL,
  document_id    INTEGER NOT NULL,                       -- document
  code           TEXT NOT NULL,                          -- A, B or UJ-01
  title          TEXT NOT NULL,
  position       INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'draft', 'in_review', 'validated', 'rework', 'needs_regeneration')),
  status_reason  TEXT NOT NULL DEFAULT '',
  version        INTEGER NOT NULL DEFAULT 1,
  is_active      INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at     TEXT NOT NULL,
  created_by     INTEGER,
  changed_at     TEXT NOT NULL,
  changed_by     INTEGER
) STRICT;
CREATE UNIQUE INDEX document_chunk_code ON document_chunk (document_id, code);

-- The text of a chunk, one row for each revision of the document in which it changed
CREATE TABLE chunk_text (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  chunk_id    INTEGER NOT NULL,                          -- document_chunk
  revision    INTEGER NOT NULL,
  text        TEXT NOT NULL,
  same_mark   TEXT NOT NULL,                             -- hash with spaces and line breaks evened out
  built_with  TEXT NOT NULL,                             -- marks of the configuration used
  is_locked   INTEGER NOT NULL DEFAULT 0 CHECK (is_locked IN (0, 1)),  -- 1: validated or scored, the service changes it no more. Locking leaves changed_at, the time of the save
  version     INTEGER NOT NULL DEFAULT 1,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX chunk_text_revision ON chunk_text (chunk_id, revision);

-- A file that SIA wrote, so that it never overwrites or deletes one that someone changed (AD-5)
CREATE TABLE document_file (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  run_id       INTEGER NOT NULL,                         -- run
  document_id  INTEGER,                                  -- document. Null once its run was deleted
  revision     INTEGER NOT NULL,
  output_folder  TEXT NOT NULL,                          -- the real path that was used. A project can get another one later
  path         TEXT NOT NULL,                            -- inside that folder
  hash         TEXT,                                     -- of what was written last, with even line endings
  next_hash    TEXT,                                     -- saved before writing, so that a stop in between is no change by hand
  problem      TEXT CHECK (problem IN ('failed', 'changed_by_hand')),  -- null: written, or waiting while written_at is empty. Of a deleted run: null waits for the removal, failed could not be looked at or removed yet
  written_at   TEXT,                                     -- empty: the file does not have the text of now
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: its run was deleted, the job removes the file and then this row. The row stays when the file was changed by hand
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE UNIQUE INDEX document_file_revision ON document_file (document_id, revision, output_folder);
CREATE INDEX document_file_run ON document_file (run_id);

-- One publish of a run
CREATE TABLE run_publish (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  project_id  INTEGER NOT NULL,                          -- project, of 01_project
  run_id      INTEGER NOT NULL,                          -- run
  sequence    INTEGER NOT NULL,                          -- number of the file in the exchange folder
  changes     INTEGER NOT NULL,                          -- run.changes at that moment
  state       TEXT NOT NULL CHECK (state IN ('waiting', 'written', 'failed')),
  content     TEXT,                                      -- the file to write, removed once it is written or has failed
  parts_missing TEXT,                                    -- JSON list of parts whose second step failed. Null: these steps have not run yet
  job_id      INTEGER,                                   -- job that writes it. Waiting without an open job: failed
  written_at  TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX run_publish_sequence ON run_publish (project_id, sequence);
CREATE INDEX run_publish_shown ON run_publish (project_id, state, sequence);
