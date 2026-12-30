-- Entities of the capability 07_dashboard in the RAM database, first part: what RAM takes over from SIA.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the service (ADR-010).
-- The coding lane turns this file into a numbered script (S04-6).
-- The common columns are explained in standard S04-4. org_id is the customer of the project.

-- A project as SIA published it last. The row stays when the project is archived, because roles point to it
CREATE TABLE project (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,                          -- organization
  code        TEXT NOT NULL,                             -- SIARAM
  title       TEXT NOT NULL,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: archived, or not in the newest list
  created_at  TEXT NOT NULL,                             -- when RAM saw it first
  created_by  INTEGER,                                   -- always null: RAM does it by itself
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX project_code ON project (code);

-- The publish that RAM shows of a project, one row for each. Its parts are in the tables of the capabilities that show them
CREATE TABLE published_run (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,
  project_id      INTEGER NOT NULL,                      -- project
  sequence        INTEGER NOT NULL,                      -- number of the file
  published_at    TEXT NOT NULL,
  published_by    TEXT NOT NULL,                         -- a name, because this person may have no account in RAM
  run_number      INTEGER NOT NULL,                      -- 3 is shown as RUN-003
  purpose         TEXT NOT NULL,
  run_started_at  TEXT NOT NULL,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at      TEXT NOT NULL,                         -- when RAM took it over first
  created_by      INTEGER,
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER
) STRICT;
CREATE UNIQUE INDEX published_run_project ON published_run (project_id);
