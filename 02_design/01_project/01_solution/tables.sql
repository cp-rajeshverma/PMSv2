-- Tables of the capability 01_project in the SIA database.
-- The coding lane turns this file into the first numbered script (S04-6).

-- One row for each project: who it is and where it stands
CREATE TABLE project_project (
  id              INTEGER PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE CHECK (length(code) BETWEEN 3 AND 6 AND code NOT GLOB '*[^A-Z]*'),  -- RULE-PRJ-02
  title_key       TEXT NOT NULL UNIQUE CHECK (title_key <> ''),   -- title in lower case, RULE-PRJ-01
  repository_key  TEXT UNIQUE,                                    -- real path in lower case, RULE-PRJ-10
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved', 'archived')),
  status_before   TEXT CHECK (status_before IN ('draft', 'approved')),
  revision        INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0), -- the current one: 2 is shown as r0.2
  version         INTEGER NOT NULL DEFAULT 1,                     -- AD-9
  created_at      TEXT NOT NULL,
  created_by      INTEGER NOT NULL,                               -- person, checked by the access service
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER NOT NULL,
  CHECK ((status = 'archived') = (status_before IS NOT NULL))     -- RULE-PRJ-20
) STRICT;

-- What a person entered. An approved revision never changes
CREATE TABLE project_revision (
  id                INTEGER PRIMARY KEY,
  project_id        INTEGER NOT NULL REFERENCES project_project (id),
  number            INTEGER NOT NULL CHECK (number > 0),
  title             TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  description       TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 500),      -- RULE-PRJ-04
  customer          TEXT NOT NULL DEFAULT '' CHECK (length(customer) <= 80),
  primary_domain    TEXT,
  other_domain      TEXT NOT NULL DEFAULT '' CHECK (length(other_domain) <= 80),
  secondary_domain  TEXT CHECK (secondary_domain <> primary_domain),
  other_sub_domains TEXT NOT NULL DEFAULT '' CHECK (length(other_sub_domains) <= 200),
  compliance_owner  TEXT NOT NULL DEFAULT '' CHECK (length(compliance_owner) <= 80),  -- RULE-PRJ-21
  repository_folder TEXT NOT NULL DEFAULT '',
  output_folder     TEXT NOT NULL DEFAULT '',
  folders_passed_at TEXT,
  approved_at       TEXT,
  version           INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL,
  created_by        INTEGER NOT NULL,
  changed_at        TEXT NOT NULL,
  changed_by        INTEGER NOT NULL,
  UNIQUE (project_id, number)
) STRICT;

-- The ticks of a revision. "pack_removed" keeps a decision against a suggestion, RULE-PRJ-07
CREATE TABLE project_choice (
  id          INTEGER PRIMARY KEY,
  revision_id INTEGER NOT NULL REFERENCES project_revision (id),
  kind        TEXT NOT NULL CHECK (kind IN ('sub_domain', 'region', 'data_type', 'pack', 'pack_removed')),
  value       TEXT NOT NULL CHECK (value <> ''),
  UNIQUE (revision_id, kind, value)
) STRICT;

-- Every step of the approval. Rows are only added
CREATE TABLE project_approval (
  id          INTEGER PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES project_project (id),
  revision    INTEGER NOT NULL,
  step        TEXT NOT NULL CHECK (step IN ('sent', 'withdrawn', 'sent_back', 'approved')),
  comment     TEXT NOT NULL DEFAULT '',
  at          TEXT NOT NULL,
  by          INTEGER NOT NULL,
  CHECK (step <> 'sent_back' OR trim(comment) <> ''),              -- BR-PRJ-12
  FOREIGN KEY (project_id, revision) REFERENCES project_revision (project_id, number)
) STRICT;
CREATE INDEX project_approval_latest ON project_approval (project_id, id);

-- RULE-PRJ-03
CREATE TRIGGER project_code_fixed BEFORE UPDATE OF code ON project_project WHEN new.code <> old.code
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-03'); END;
-- RULE-PRJ-20
CREATE TRIGGER project_never_deleted BEFORE DELETE ON project_project
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-20'); END;
CREATE TRIGGER project_revision_never_deleted BEFORE DELETE ON project_revision
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-20'); END;
-- RULE-PRJ-17
CREATE TRIGGER project_revision_locked BEFORE UPDATE ON project_revision WHEN old.approved_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-17'); END;
CREATE TRIGGER project_choice_locked_add BEFORE INSERT ON project_choice
WHEN (SELECT approved_at FROM project_revision WHERE id = new.revision_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-17'); END;
CREATE TRIGGER project_choice_locked_remove BEFORE DELETE ON project_choice
WHEN (SELECT approved_at FROM project_revision WHERE id = old.revision_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-17'); END;
CREATE TRIGGER project_choice_no_change BEFORE UPDATE ON project_choice
BEGIN SELECT RAISE(ABORT, 'a choice is added or removed, not changed'); END;
-- RULE-PRJ-15 and RULE-PRJ-20. Approving sets the project to approved first, then marks the revision
CREATE TRIGGER project_closed_new BEFORE INSERT ON project_revision
WHEN (SELECT status FROM project_project WHERE id = new.project_id) IN ('in_review', 'archived')
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-15'); END;
CREATE TRIGGER project_closed_change BEFORE UPDATE ON project_revision
WHEN (SELECT status FROM project_project WHERE id = new.project_id) IN ('in_review', 'archived')
BEGIN SELECT RAISE(ABORT, 'RULE-PRJ-15'); END;
-- History stays
CREATE TRIGGER project_approval_no_change BEFORE UPDATE ON project_approval
BEGIN SELECT RAISE(ABORT, 'approval history does not change'); END;
CREATE TRIGGER project_approval_no_delete BEFORE DELETE ON project_approval
BEGIN SELECT RAISE(ABORT, 'approval history does not change'); END;
