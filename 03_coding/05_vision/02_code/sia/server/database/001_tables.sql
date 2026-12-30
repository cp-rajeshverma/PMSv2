-- Entities of the capability 05_vision in the SIA database.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the vision service (ADR-010).
-- The common columns are explained in standard S04-4. org_id is that of the project.

-- What a person answered in one run. No row before the first save
CREATE TABLE vision_input (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  project_id   INTEGER NOT NULL,                         -- project, of 01_project
  run_id       INTEGER NOT NULL,                         -- run, of 02_run
  run_number   INTEGER NOT NULL,                         -- of that run, which never changes. To find the newest earlier one
  revision     INTEGER NOT NULL DEFAULT 1,               -- the current one: 2 is shown as r0.2
  last_volume  INTEGER NOT NULL,                         -- highest number of a volume row that was ever used in this run
  last_later   INTEGER NOT NULL DEFAULT 0,               -- the same for answers that were given later
  version      INTEGER NOT NULL DEFAULT 1,
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,                                  -- user
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER                                   -- user
) STRICT;
CREATE UNIQUE INDEX vision_input_run ON vision_input (run_id);
CREATE INDEX vision_input_project ON vision_input (project_id, run_number);

-- All answers of one revision. "Save" changes the row of the current one
CREATE TABLE vision_input_revision (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  input_id     INTEGER NOT NULL,                         -- vision_input
  number       INTEGER NOT NULL,
  content      TEXT NOT NULL,                            -- JSON: answers, volumes, growth, later. As in the API
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE UNIQUE INDEX vision_input_revision_number ON vision_input_revision (input_id, number);

-- What the newest text of a chunk was built with. The text itself belongs to the run module. Its rows come with the draft
CREATE TABLE vision_draft (
  id                 INTEGER PRIMARY KEY,
  org_id             INTEGER NOT NULL,
  project_id         INTEGER NOT NULL,                   -- project, of 01_project
  run_id             INTEGER NOT NULL,                   -- run, of 02_run
  chunk              TEXT NOT NULL,                      -- A to E
  input_version      INTEGER NOT NULL,                   -- vision_input.version when the prompt was made
  input_marks        TEXT NOT NULL,                      -- JSON: a hash for each thing it was made from, as made_from.inputs in the API
  template_revision  INTEGER NOT NULL,                   -- of the template in the library (AD-14)
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at         TEXT NOT NULL,
  created_by         INTEGER,
  changed_at         TEXT NOT NULL,
  changed_by         INTEGER
) STRICT;
CREATE UNIQUE INDEX vision_draft_chunk ON vision_draft (run_id, chunk);
