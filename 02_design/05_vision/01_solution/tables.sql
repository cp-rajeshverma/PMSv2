-- Entities of the capability 05_vision in the SIA database, and the one table that the run module gets with it.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the service (ADR-010).
-- The coding lane turns this file into numbered scripts (S04-6): open_question into one of 02_run, the others into one of 05_vision.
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

-- What the newest text of a chunk was built with. The text itself belongs to the run module
CREATE TABLE vision_draft (
  id                 INTEGER PRIMARY KEY,
  org_id             INTEGER NOT NULL,
  project_id         INTEGER NOT NULL,                   -- project, of 01_project
  run_id             INTEGER NOT NULL,                   -- run, of 02_run
  chunk              TEXT NOT NULL,                      -- A to E
  input_version      INTEGER NOT NULL,                   -- vision_input.version when the prompt was made
  input_marks        TEXT NOT NULL,                      -- JSON: a hash for each thing it was made from, as made_from.inputs in the API
  template_revision  INTEGER NOT NULL,                   -- of the template in the library (AD-14)
  template_of        TEXT NOT NULL DEFAULT 'platform' CHECK (template_of IN ('platform', 'project')), -- whose template it was
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at         TEXT NOT NULL,
  created_by         INTEGER,
  changed_at         TEXT NOT NULL,
  changed_by         INTEGER
) STRICT;
CREATE UNIQUE INDEX vision_draft_chunk ON vision_draft (run_id, chunk);

-- Belongs to 02_run (ADR-012). One open question of a document, of every stage (AD-13)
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
