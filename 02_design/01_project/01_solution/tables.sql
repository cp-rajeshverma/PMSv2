-- Entities of the capability 01_project in the SIA database.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the project service (ADR-010).
-- The coding lane turns this file into a numbered script (S04-6).
-- The common columns are explained in standard S04-4. org_id is the customer of the project, and the owner of the
-- platform while there is none.

-- One project: who it is and where it stands
CREATE TABLE project (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,                      -- organization
  code            TEXT NOT NULL,                         -- SIARAM
  title_key       TEXT NOT NULL,                         -- title in lower case, to find a second one
  repository_key  TEXT,                                  -- real path in lower case
  status          TEXT NOT NULL CHECK (status IN ('draft', 'in_review', 'approved')),  -- stays while archived
  revision        INTEGER NOT NULL DEFAULT 1,            -- the current one: 2 is shown as r0.2
  version         INTEGER NOT NULL DEFAULT 1,            -- what the browser sends back (AD-9)
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: archived
  created_at      TEXT NOT NULL,
  created_by      INTEGER,                               -- user
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER                                -- user
) STRICT;
CREATE UNIQUE INDEX project_code ON project (code);
CREATE UNIQUE INDEX project_title ON project (title_key);
CREATE UNIQUE INDEX project_repository ON project (repository_key);

-- What a person entered about a project
CREATE TABLE project_revision (
  id                 INTEGER PRIMARY KEY,
  org_id             INTEGER NOT NULL,
  project_id         INTEGER NOT NULL,                   -- project
  number             INTEGER NOT NULL,
  title              TEXT NOT NULL,
  description        TEXT NOT NULL DEFAULT '',
  customer_id        INTEGER,                            -- organization. Null: none entered yet
  primary_domain     TEXT,
  other_domain       TEXT NOT NULL DEFAULT '',
  secondary_domain   TEXT,
  other_sub_domains  TEXT NOT NULL DEFAULT '',
  compliance_owner   TEXT NOT NULL DEFAULT '',
  repository_folder  TEXT NOT NULL DEFAULT '',
  output_folder      TEXT NOT NULL DEFAULT '',
  folders_passed_at  TEXT,
  repository_problem TEXT,                               -- why the check of the saved folders did not pass, as a short fixed word
  output_problem     TEXT,
  approved_at        TEXT,                               -- filled: the service changes nothing in this revision any more
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at         TEXT NOT NULL,
  created_by         INTEGER,
  changed_at         TEXT NOT NULL,
  changed_by         INTEGER
) STRICT;
CREATE UNIQUE INDEX project_revision_number ON project_revision (project_id, number);

-- One tick of a revision
CREATE TABLE project_choice (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  revision_id  INTEGER NOT NULL,                         -- project_revision
  kind         TEXT NOT NULL CHECK (kind IN ('sub_domain', 'region', 'data_type', 'pack', 'pack_removed')),  -- pack_removed: a decision against a suggestion
  value        TEXT NOT NULL,
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: the tick was taken away
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE UNIQUE INDEX project_choice_once ON project_choice (revision_id, kind, value);

-- One step of the approval. created_at and created_by say when and who. The service only adds rows
CREATE TABLE project_approval (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  project_id   INTEGER NOT NULL,                         -- project
  revision_id  INTEGER NOT NULL,                         -- project_revision
  step         TEXT NOT NULL CHECK (step IN ('sent', 'withdrawn', 'sent_back', 'approved')),
  comment      TEXT NOT NULL DEFAULT '',
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE INDEX project_approval_latest ON project_approval (project_id, id);
