-- Tables of the capability 03_activity-log in the SIA database. RAM has its own: tables-ram.sql.
-- The coding lane turns this file into a numbered script (S04-6).
-- project_id and person_id are plain ids: projects and people belong to other modules (S04-2).

-- One entry for one action. Rows are only added
CREATE TABLE activity_entry (
  id              INTEGER PRIMARY KEY,                -- also the order: a later entry has a higher number, RULE-ACT-16
  at              TEXT NOT NULL,
  person_id       INTEGER,                            -- null: SIA acted by itself, RULE-ACT-05
  person_name     TEXT NOT NULL CHECK (person_name <> ''),  -- as it was then; stays when the account is blocked, RULE-ACT-13
  role            TEXT,                               -- the role that allowed the action, RULE-ACT-04
  action          TEXT NOT NULL CHECK (action <> ''), -- from the list that the modules declare: run_publish
  text            TEXT NOT NULL CHECK (text <> '' AND length(text) <= 300),   -- "validated journey UJ-02"
  reason          TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 1000),    -- what the person gave as reason, RULE-ACT-07
  area            TEXT NOT NULL CHECK (area IN ('setup', 'runs', 'people', 'platform', 'stage_0', 'stage_1', 'stage_2', 'stage_3', 'stage_4', 'stage_5', 'stage_6', 'stage_7', 'stage_8')),
  project_id      INTEGER,                            -- null: the whole platform or an account
  project_code    TEXT,                               -- never changes (RULE-PRJ-03), so it can be kept here
  run_number      INTEGER,                            -- the number, not a reference: it stays when the run is deleted, RULE-ACT-12
  item_kind       TEXT CHECK (item_kind IN ('project', 'document')),
  item_code       TEXT,
  about_person_id INTEGER,                            -- whose access changed, for "History of access"
  changed         TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(changed) AND json_type(changed) = 'array'),  -- [["Status","In review","Validated"]], RULE-ACT-06
  ram_type        TEXT CHECK (ram_type IN ('decision', 'status_change', 'review')),  -- null: never in RAM
  ram_text        TEXT CHECK (length(ram_text) <= 300),                       -- "Journey UJ-02 was validated"
  ram_item_kind   TEXT CHECK (ram_item_kind IN ('project', 'document', 'run', 'stage', 'decision')),
  ram_item_code   TEXT,
  search          TEXT NOT NULL,                      -- everything the search looks at, in lower case
  CHECK (person_id IS NOT NULL OR reason <> ''),                              -- RULE-ACT-05
  CHECK ((person_id IS NULL) = (role IS NULL)),
  CHECK ((project_id IS NULL) = (project_code IS NULL)),
  CHECK (run_number IS NULL OR project_id IS NOT NULL),
  CHECK ((item_kind IS NULL) = (item_code IS NULL)),
  CHECK ((ram_type IS NULL) = (ram_text IS NULL)),
  CHECK ((ram_item_kind IS NULL) = (ram_item_code IS NULL)),
  CHECK (ram_type IS NULL OR project_id IS NOT NULL),
  CHECK (ram_type IS NULL OR area NOT IN ('people', 'platform')),             -- RULE-ACT-22
  CHECK (area <> 'platform' OR project_id IS NULL),
  CHECK (about_person_id IS NULL OR area = 'people')
) STRICT;
CREATE INDEX activity_of_project ON activity_entry (project_id, area, id);
CREATE INDEX activity_of_run ON activity_entry (project_id, run_number, id);
CREATE INDEX activity_of_person ON activity_entry (about_person_id, id) WHERE about_person_id IS NOT NULL;
CREATE INDEX activity_of_area ON activity_entry (area, id);
CREATE INDEX activity_for_ram ON activity_entry (project_id, id) WHERE ram_type IS NOT NULL;
CREATE INDEX activity_run_deleted ON activity_entry (project_id, run_number) WHERE action = 'run_delete';

-- How far the log was when a run was published, RULE-ACT-18. Whether the file was written is known by the run module
CREATE TABLE activity_publish (
  id            INTEGER PRIMARY KEY,
  project_id    INTEGER NOT NULL,
  sequence      INTEGER NOT NULL CHECK (sequence > 0),  -- the number of the publish, from the run module
  run_number    INTEGER NOT NULL,
  last_entry_id INTEGER NOT NULL REFERENCES activity_entry (id),
  UNIQUE (project_id, sequence)
) STRICT;

-- Commits that a publish found in the repository. They stay when the repository cannot be read later, RULE-ACT-20
CREATE TABLE activity_commit (
  id          INTEGER PRIMARY KEY,
  project_id  INTEGER NOT NULL,
  hash        TEXT NOT NULL CHECK (length(hash) IN (40, 64) AND hash NOT GLOB '*[^0-9a-f]*'),
  at          TEXT NOT NULL,
  person_name TEXT NOT NULL,                          -- from the account, otherwise from the repository. The email is not stored
  role        TEXT,                                   -- null when the email belongs to no account
  text        TEXT NOT NULL CHECK (length(text) <= 300),  -- first line of the message
  UNIQUE (project_id, hash)
) STRICT;

-- RULE-ACT-03: nobody changes or deletes an entry. The third one stops INSERT OR REPLACE
CREATE TRIGGER activity_entry_no_change BEFORE UPDATE ON activity_entry
BEGIN SELECT RAISE(ABORT, 'RULE-ACT-03'); END;
CREATE TRIGGER activity_entry_no_delete BEFORE DELETE ON activity_entry
BEGIN SELECT RAISE(ABORT, 'RULE-ACT-03'); END;
CREATE TRIGGER activity_entry_no_replace BEFORE INSERT ON activity_entry WHEN EXISTS (SELECT 1 FROM activity_entry WHERE id = new.id)
BEGIN SELECT RAISE(ABORT, 'RULE-ACT-03'); END;
