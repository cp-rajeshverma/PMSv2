-- The tables of 001 as entities: no triggers, no foreign keys, plain names and the common columns (ADR-010, S04-1 to S04-4).
-- SIA has its own. Every rule is in the activity service.

-- What people did in RAM itself. The service only adds rows, so there are no columns about a change
CREATE TABLE activity (
  id             INTEGER PRIMARY KEY,
  created_at     TEXT NOT NULL,                          -- when it happened
  created_by     INTEGER,                                -- user. Null: RAM acted by itself
  user_name      TEXT NOT NULL,                          -- as it was then
  role           TEXT,                                   -- the role that allowed the action
  action         TEXT NOT NULL,
  text           TEXT NOT NULL,
  reason         TEXT NOT NULL DEFAULT '',
  type           TEXT CHECK (type IN ('gate', 'decision')),  -- null: a change to people and roles, not on the activity page
  project_id     INTEGER,                                -- project
  project_code   TEXT,
  item_kind      TEXT CHECK (item_kind IN ('stage', 'decision')),
  item_code      TEXT,
  about_user_id  INTEGER,                                -- user: whose access changed
  changed        TEXT NOT NULL DEFAULT '[]',
  search         TEXT NOT NULL
) STRICT;
INSERT INTO activity (
  id, created_at, created_by, user_name, role, action, text, reason, type, project_id, project_code,
  item_kind, item_code, about_user_id, changed, search
) SELECT
    id, at, person_id, person_name, role, action, text, reason, type, project_id, project_code,
    item_kind, item_code, about_person_id, changed, search
  FROM activity_entry;
DROP TABLE activity_entry; -- with its triggers and indexes

CREATE INDEX activity_project ON activity (project_id, created_at, id) WHERE type IS NOT NULL;
CREATE INDEX activity_about_user ON activity (about_user_id, id) WHERE about_user_id IS NOT NULL;

-- What SIA published last. Every publish brings the whole history, so the rows of the project are replaced together
CREATE TABLE published_activity (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,                         -- organization, that of the project
  project_id   INTEGER NOT NULL,                         -- project
  position     INTEGER NOT NULL,                         -- place in the file, keeps the order inside one second
  happened_at  TEXT NOT NULL,
  started_at   TEXT,                                     -- only for a working session: happened_at is its end
  user_name    TEXT,                                     -- null: SIA acted by itself
  role         TEXT,
  type         TEXT NOT NULL CHECK (type IN ('commit', 'decision', 'status_change', 'working_session', 'review')),
  text         TEXT NOT NULL,
  reason       TEXT NOT NULL,
  item_kind    TEXT CHECK (item_kind IN ('project', 'document', 'run', 'stage', 'decision', 'commit')),
  item_code    TEXT,
  search       TEXT NOT NULL,
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,                            -- when RAM took it over
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
-- Nothing has written to the earlier table yet, so nobody can say to whom a row belongs. If there is one, the update stops
INSERT INTO published_activity (id, org_id, project_id, position, happened_at, type, text, reason, search, created_at, changed_at)
  SELECT id, NULL, project_id, position, at, type, text, reason, search, '', '' FROM activity_published;
DROP TABLE activity_published;

CREATE UNIQUE INDEX published_activity_position ON published_activity (project_id, position);
CREATE INDEX published_activity_order ON published_activity (project_id, happened_at, position);
