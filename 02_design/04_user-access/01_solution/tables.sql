-- Entities of the capability 04_user-access. SIA and RAM each have them in their own database (RULE-ACC-01).
-- Only entities: no triggers, no foreign keys, no cascades. Every business rule is in the service behind the API.
-- An id of another table is a plain number. Which table it means is written behind it.
-- The coding lane turns this file into a numbered script (S04-6).
--
-- Every table has the same first and last columns:
--   org_id      the organization that the row belongs to. For an organization its own id. For what belongs to nobody
--               else, such as roles and features, the organization that owns the platform
--   is_active   0: switched off. The row stays, and nothing uses it any more
--   created_by, changed_by   the id of a user. Null: the application itself

CREATE TABLE organization (
  id                 INTEGER PRIMARY KEY,
  org_id             INTEGER NOT NULL,
  code               TEXT NOT NULL,                        -- in addresses: rv-tech
  name               TEXT NOT NULL,
  is_platform_owner  INTEGER NOT NULL DEFAULT 0 CHECK (is_platform_owner IN (0, 1)),
  onboarded_at       TEXT,                                 -- null: its people are still being invited. Only SIA uses it
  version            INTEGER NOT NULL DEFAULT 1,           -- what the browser sends back (AD-9)
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at         TEXT NOT NULL,
  created_by         INTEGER,
  changed_at         TEXT NOT NULL,
  changed_by         INTEGER
) STRICT;
CREATE UNIQUE INDEX organization_code ON organization (code);

CREATE TABLE user (
  id               INTEGER PRIMARY KEY,
  org_id           INTEGER NOT NULL,                       -- organization: who the person works for
  code             TEXT NOT NULL,                          -- in addresses: nina-park
  name             TEXT NOT NULL,
  email            TEXT,                                   -- in lower case. Null: removed on request
  password_hash    TEXT,                                   -- scrypt$N$r$p$salt$hash. Null: has not signed up yet
  last_sign_in_at  TEXT,
  version          INTEGER NOT NULL DEFAULT 1,             -- also goes up when a role changes (AD-9)
  is_active        INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at       TEXT NOT NULL,
  created_by       INTEGER,                                -- user: who invited this one
  changed_at       TEXT NOT NULL,
  changed_by       INTEGER
) STRICT;
CREATE UNIQUE INDEX user_code ON user (code);
CREATE UNIQUE INDEX user_email ON user (email);
CREATE INDEX user_org ON user (org_id);

CREATE TABLE role (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  code         TEXT NOT NULL,                              -- project_admin
  name         TEXT NOT NULL,                              -- Project admin
  scope        TEXT NOT NULL CHECK (scope IN ('platform', 'organization', 'project')),  -- where it counts
  is_reviewer  INTEGER NOT NULL DEFAULT 0 CHECK (is_reviewer IN (0, 1)),  -- given in addition to team member or project admin
  sort_order   INTEGER NOT NULL,                           -- on the page, and which role an activity entry names first
  version      INTEGER NOT NULL DEFAULT 1,
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE UNIQUE INDEX role_code ON role (code);

-- Something that a person can be allowed to do. The module that offers it makes it known at start
CREATE TABLE feature (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  code        TEXT NOT NULL,                               -- run.publish
  name        TEXT NOT NULL,                               -- Publish a run
  module      TEXT NOT NULL,                               -- 02_run
  is_locked   INTEGER NOT NULL DEFAULT 0 CHECK (is_locked IN (0, 1)),  -- 1: a business rule names its roles, so no admin changes them
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: this version of the application does not have it
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX feature_code ON feature (code);

CREATE TABLE role_feature_map (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  role_id     INTEGER NOT NULL,                            -- role
  feature_id  INTEGER NOT NULL,                            -- feature
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX role_feature_map_once ON role_feature_map (role_id, feature_id);

CREATE TABLE user_role_map (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,                            -- organization of the user
  user_id     INTEGER NOT NULL,                            -- user
  role_id     INTEGER NOT NULL,                            -- role
  project_id  INTEGER,                                     -- project, of 01_project. Null: a role for the platform or an organization
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX user_role_map_once ON user_role_map (user_id, role_id, coalesce(project_id, 0));
CREATE INDEX user_role_map_project ON user_role_map (project_id);

-- One browser that is signed in
CREATE TABLE user_session (
  id            INTEGER PRIMARY KEY,
  org_id        INTEGER NOT NULL,                          -- organization of the user
  user_id       INTEGER NOT NULL,                          -- user
  token_hash    TEXT NOT NULL,
  last_used_at  TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: ended before its time
  created_at    TEXT NOT NULL,
  created_by    INTEGER,
  changed_at    TEXT NOT NULL,
  changed_by    INTEGER
) STRICT;
CREATE UNIQUE INDEX user_session_token ON user_session (token_hash);
CREATE INDEX user_session_user ON user_session (user_id);

-- The secret of a link that works once: to sign up after an invitation, or to choose a new password
CREATE TABLE user_token (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,                            -- organization of the user
  user_id     INTEGER NOT NULL,                            -- user
  purpose     TEXT NOT NULL CHECK (purpose IN ('sign_up', 'password')),
  token_hash  TEXT,                                        -- null until the email job makes the link
  delivery    TEXT NOT NULL CHECK (delivery IN ('waiting', 'sent', 'failed', 'copied')),
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: used, or ended by a newer link or by deactivating the user
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX user_token_hash ON user_token (token_hash);
CREATE INDEX user_token_user ON user_token (user_id);

-- Wrong passwords for each email, also for one that no user has
CREATE TABLE sign_in_attempt (
  id            INTEGER PRIMARY KEY,
  org_id        INTEGER NOT NULL,                          -- the platform, because an unknown email belongs to nobody
  email_hash    TEXT NOT NULL,
  failed_count  INTEGER NOT NULL,
  locked_until  TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at    TEXT NOT NULL,
  created_by    INTEGER,
  changed_at    TEXT NOT NULL,
  changed_by    INTEGER
) STRICT;
CREATE UNIQUE INDEX sign_in_attempt_email ON sign_in_attempt (email_hash);
