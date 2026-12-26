-- Tables of the capability 03_activity-log in the RAM database. SIA has its own: tables-sia.sql.
-- The coding lane turns this file into a numbered script (S04-6).
-- project_id and person_id are plain ids: projects and people belong to other modules (S04-2).

-- What people did in RAM itself. Rows are only added
CREATE TABLE activity_entry (
  id              INTEGER PRIMARY KEY,
  at              TEXT NOT NULL,
  person_id       INTEGER,                            -- null: RAM acted by itself, RULE-ACT-05
  person_name     TEXT NOT NULL CHECK (person_name <> ''),
  role            TEXT,
  action          TEXT NOT NULL CHECK (action <> ''),
  text            TEXT NOT NULL CHECK (text <> '' AND length(text) <= 300),
  reason          TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 1000),
  type            TEXT CHECK (type IN ('gate', 'decision')),   -- null: a change to people and roles, not on the activity page
  project_id      INTEGER,
  project_code    TEXT,
  item_kind       TEXT CHECK (item_kind IN ('stage', 'decision')),
  item_code       TEXT,
  about_person_id INTEGER,
  changed         TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(changed) AND json_type(changed) = 'array'),
  search          TEXT NOT NULL,
  CHECK (person_id IS NOT NULL OR reason <> ''),
  CHECK ((person_id IS NULL) = (role IS NULL)),
  CHECK ((project_id IS NULL) = (project_code IS NULL)),
  CHECK ((item_kind IS NULL) = (item_code IS NULL)),
  CHECK (type IS NULL OR project_id IS NOT NULL),
  CHECK ((type IS NULL) = (about_person_id IS NOT NULL))       -- RULE-ACT-22
) STRICT;
CREATE INDEX activity_of_project ON activity_entry (project_id, at, id) WHERE type IS NOT NULL;
CREATE INDEX activity_of_person ON activity_entry (about_person_id, id) WHERE about_person_id IS NOT NULL;

-- What SIA published last. Every publish brings the whole history, so the rows of the project are replaced together
CREATE TABLE activity_published (
  id          INTEGER PRIMARY KEY,
  project_id  INTEGER NOT NULL,
  position    INTEGER NOT NULL CHECK (position > 0),  -- place in the file, keeps the order inside one second
  at          TEXT NOT NULL,
  started_at  TEXT,                                   -- only for a working session: at is its end
  person_name TEXT,                                   -- null: SIA acted by itself
  role        TEXT,
  type        TEXT NOT NULL CHECK (type IN ('commit', 'decision', 'status_change', 'working_session', 'review')),
  text        TEXT NOT NULL,
  reason      TEXT NOT NULL,
  item_kind   TEXT CHECK (item_kind IN ('project', 'document', 'run', 'stage', 'decision', 'commit')),
  item_code   TEXT,
  search      TEXT NOT NULL,
  UNIQUE (project_id, position),
  CHECK ((type = 'working_session') = (started_at IS NOT NULL)),
  CHECK ((item_kind IS NULL) = (item_code IS NULL))
) STRICT;
CREATE INDEX activity_published_order ON activity_published (project_id, at, position);

-- RULE-ACT-03, for the entries made in RAM
CREATE TRIGGER activity_entry_no_change BEFORE UPDATE ON activity_entry
BEGIN SELECT RAISE(ABORT, 'RULE-ACT-03'); END;
CREATE TRIGGER activity_entry_no_delete BEFORE DELETE ON activity_entry
BEGIN SELECT RAISE(ABORT, 'RULE-ACT-03'); END;
CREATE TRIGGER activity_entry_no_replace BEFORE INSERT ON activity_entry WHEN EXISTS (SELECT 1 FROM activity_entry WHERE id = new.id)
BEGIN SELECT RAISE(ABORT, 'RULE-ACT-03'); END;
