-- Entities of the capability 03_activity-log in the SIA database. RAM has its own: tables-ram.sql.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the activity service (ADR-010).
-- Script 002 of the coding lane turns the earlier tables into these (S04-6).
-- The common columns are explained in standard S04-4.

-- One entry for one action. The service only adds rows, so there are no columns about a change
CREATE TABLE activity (
  id             INTEGER PRIMARY KEY,                    -- also the order: a later entry has a higher number
  created_at     TEXT NOT NULL,                          -- when it happened
  created_by     INTEGER,                                -- user. Null: SIA acted by itself
  user_name      TEXT NOT NULL,                          -- as it was then
  role           TEXT,                                   -- the role that allowed the action
  action         TEXT NOT NULL,                          -- from the list that the modules declare: run_publish
  text           TEXT NOT NULL,                          -- "validated journey UJ-02"
  reason         TEXT NOT NULL DEFAULT '',
  area           TEXT NOT NULL CHECK (area IN ('setup', 'runs', 'people', 'platform', 'stage_0', 'stage_1', 'stage_2', 'stage_3', 'stage_4', 'stage_5', 'stage_6', 'stage_7', 'stage_8')),
  project_id     INTEGER,                                -- project. Null: the whole platform or an account
  project_code   TEXT,                                   -- never changes (RULE-PRJ-03), so it can be kept here
  run_number     INTEGER,
  item_kind      TEXT CHECK (item_kind IN ('project', 'document')),
  item_code      TEXT,
  about_user_id  INTEGER,                                -- user: whose access changed, for "History of access"
  changed        TEXT NOT NULL DEFAULT '[]',             -- [["Status","In review","Validated"]]
  ram_type       TEXT CHECK (ram_type IN ('decision', 'status_change', 'review')),  -- null: never in RAM
  ram_text       TEXT,                                   -- "Journey UJ-02 was validated"
  ram_item_kind  TEXT CHECK (ram_item_kind IN ('project', 'document', 'run', 'stage', 'decision')),
  ram_item_code  TEXT,
  search         TEXT NOT NULL                           -- everything the search looks at, in lower case
) STRICT;
CREATE INDEX activity_project ON activity (project_id, area, id);
CREATE INDEX activity_run ON activity (project_id, run_number, id);
CREATE INDEX activity_about_user ON activity (about_user_id, id) WHERE about_user_id IS NOT NULL;
CREATE INDEX activity_area ON activity (area, id);
CREATE INDEX activity_for_ram ON activity (project_id, id) WHERE ram_type IS NOT NULL;
CREATE INDEX activity_run_deleted ON activity (project_id, run_number) WHERE action = 'run_delete';

-- How far the log was when a run was published. Whether the file was written is known by the run module
CREATE TABLE activity_publish (
  id                INTEGER PRIMARY KEY,
  org_id            INTEGER NOT NULL,                    -- organization, that of the project
  project_id        INTEGER NOT NULL,                    -- project
  sequence          INTEGER NOT NULL,                    -- the number of the publish, from the run module
  run_number        INTEGER NOT NULL,
  last_activity_id  INTEGER NOT NULL,                    -- activity
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at        TEXT NOT NULL,
  created_by        INTEGER,
  changed_at        TEXT NOT NULL,
  changed_by        INTEGER
) STRICT;
CREATE UNIQUE INDEX activity_publish_sequence ON activity_publish (project_id, sequence);

-- A commit that a publish found in the repository. It stays when the repository cannot be read later
CREATE TABLE repository_commit (
  id            INTEGER PRIMARY KEY,
  org_id        INTEGER NOT NULL,                        -- organization, that of the project
  project_id    INTEGER NOT NULL,                        -- project
  hash          TEXT NOT NULL,
  committed_at  TEXT NOT NULL,
  author_name   TEXT NOT NULL,                           -- from the account, otherwise from the repository. The email is not stored
  role          TEXT,                                    -- null when the email belongs to no account
  text          TEXT NOT NULL,                           -- first line of the message
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at    TEXT NOT NULL,                           -- when SIA found it
  created_by    INTEGER,
  changed_at    TEXT NOT NULL,
  changed_by    INTEGER
) STRICT;
CREATE UNIQUE INDEX repository_commit_hash ON repository_commit (project_id, hash);
