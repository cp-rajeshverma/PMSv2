-- Tables of the capability 04_user-access. SIA and RAM each have them in their own database (RULE-ACC-01).
-- What only SIA needs is in tables-sia.sql. The coding lane turns this file into a numbered script (S04-6).

CREATE TABLE access_company (
  id          INTEGER PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE CHECK (code <> '' AND code NOT GLOB '*[^a-z0-9-]*'),  -- in addresses: rv-tech
  name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  name_key    TEXT NOT NULL UNIQUE CHECK (name_key <> ''),    -- lower case, single spaces
  own         INTEGER NOT NULL DEFAULT 0 CHECK (own IN (0, 1)),  -- the platform's own company
  created_at  TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX access_one_own_company ON access_company (own) WHERE own = 1;

-- What access needs to know about a project. Written in the same transaction as the project itself:
-- in SIA by the project module, in RAM by the import of the project list
CREATE TABLE access_project (
  id          INTEGER PRIMARY KEY,                            -- the id of the project
  code        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  company_id  INTEGER REFERENCES access_company (id)          -- null: no customer entered yet
) STRICT;

CREATE TABLE access_person (
  id              INTEGER PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE CHECK (code <> '' AND code NOT GLOB '*[^a-z0-9-]*'),  -- in addresses: nina-park
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  email           TEXT CHECK (length(email) <= 120),
  email_key       TEXT UNIQUE,                                -- lower case, RULE-ACC-02
  company_id      INTEGER NOT NULL REFERENCES access_company (id),
  status          TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'blocked')),
  status_before   TEXT CHECK (status_before IN ('invited', 'active')),
  platform_admin  INTEGER NOT NULL DEFAULT 0 CHECK (platform_admin IN (0, 1)),
  password        TEXT,                                       -- scrypt$N$r$p$salt$hash, never readable
  last_sign_in_at TEXT,
  version         INTEGER NOT NULL DEFAULT 1,                 -- also goes up when a role changes, AD-9
  created_at      TEXT NOT NULL,
  created_by      INTEGER REFERENCES access_person (id),      -- who invited. Null: the installation
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER REFERENCES access_person (id),
  CHECK ((status = 'blocked') = (status_before IS NOT NULL)),
  CHECK (status <> 'active' OR password IS NOT NULL),
  CHECK (status <> 'invited' OR password IS NULL),
  CHECK ((email IS NULL) = (email_key IS NULL)),
  CHECK (email IS NOT NULL OR status = 'blocked')             -- RULE-ACC-23
) STRICT;
CREATE INDEX access_person_company ON access_person (company_id);

-- The role of a person in a project. No row means no access. The history is in the activity log
CREATE TABLE access_membership (
  id          INTEGER PRIMARY KEY,
  person_id   INTEGER NOT NULL REFERENCES access_person (id),
  project_id  INTEGER NOT NULL REFERENCES access_project (id),
  level       TEXT NOT NULL CHECK (level IN ('team_member', 'project_admin')),
  created_at  TEXT NOT NULL,
  created_by  INTEGER REFERENCES access_person (id),
  UNIQUE (person_id, project_id)
) STRICT;
CREATE INDEX access_membership_project ON access_membership (project_id, level);

CREATE TABLE access_review_role (
  id            INTEGER PRIMARY KEY,
  membership_id INTEGER NOT NULL REFERENCES access_membership (id) ON DELETE CASCADE,
  role          TEXT NOT NULL CHECK (role IN ('sponsor', 'product_owner', 'business_analyst', 'stakeholder', 'module_sme', 'architect', 'dev_lead', 'dba', 'experience_designer', 'qa')),
  UNIQUE (membership_id, role)
) STRICT;

-- Links for an invitation or a new password. Only a hash is stored, so nobody can read a link here
CREATE TABLE access_link (
  id          INTEGER PRIMARY KEY,
  person_id   INTEGER NOT NULL REFERENCES access_person (id),
  purpose     TEXT NOT NULL CHECK (purpose IN ('invitation', 'password')),
  token_hash  TEXT UNIQUE,                                    -- null until the email job makes the link
  delivery    TEXT NOT NULL CHECK (delivery IN ('waiting', 'sent', 'failed', 'copied')),
  created_at  TEXT NOT NULL,
  created_by  INTEGER REFERENCES access_person (id),          -- null: the installation, or asked for on the sign-in page
  expires_at  TEXT NOT NULL,                                  -- 72 hours, RULE-ACC-13
  used_at     TEXT,
  ended_at    TEXT,                                           -- by a newer link or a block
  CHECK (expires_at > created_at),
  CHECK (used_at IS NULL OR ended_at IS NULL),
  CHECK (delivery NOT IN ('sent', 'copied') OR token_hash IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX access_one_open_link ON access_link (person_id) WHERE used_at IS NULL AND ended_at IS NULL;  -- RULE-ACC-13

-- Signed-in browsers. A session that ends is deleted. Nothing of this is in the activity log (RULE-ACT-08)
CREATE TABLE access_session (
  id            INTEGER PRIMARY KEY,
  person_id     INTEGER NOT NULL REFERENCES access_person (id),
  token_hash    TEXT NOT NULL UNIQUE,
  created_at    TEXT NOT NULL,
  last_used_at  TEXT NOT NULL,
  ends_at       TEXT NOT NULL                                 -- 8 hours after created_at, RULE-ACC-20
) STRICT;
CREATE INDEX access_session_person ON access_session (person_id);

-- Wrong passwords for each email, also for one without an account: otherwise the wait would tell who has one, RULE-ACC-19
CREATE TABLE access_attempt (
  id          INTEGER PRIMARY KEY,
  email_hash  TEXT NOT NULL UNIQUE,
  wrong       INTEGER NOT NULL CHECK (wrong BETWEEN 0 AND 5),
  waits_until TEXT,                                           -- RULE-ACC-18
  changed_at  TEXT NOT NULL,                                  -- rows are removed after a day
  CHECK ((wrong = 5) = (waits_until IS NOT NULL))
) STRICT;

-- RULE-ACC-23
CREATE TRIGGER access_person_never_deleted BEFORE DELETE ON access_person
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-23'); END;
-- RULE-ACC-03
CREATE TRIGGER access_person_fixed BEFORE UPDATE OF company_id, code ON access_person WHEN new.company_id <> old.company_id OR new.code <> old.code
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-03'); END;
CREATE TRIGGER access_company_fixed BEFORE UPDATE OF own, code ON access_company WHEN new.own <> old.own OR new.code <> old.code
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-03'); END;
-- RULE-ACC-06
CREATE TRIGGER access_platform_admin_new BEFORE INSERT ON access_person
WHEN new.platform_admin = 1 AND (SELECT own FROM access_company WHERE id = new.company_id) = 0
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-06'); END;
CREATE TRIGGER access_platform_admin_change BEFORE UPDATE OF platform_admin ON access_person
WHEN new.platform_admin = 1 AND (SELECT own FROM access_company WHERE id = new.company_id) = 0
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-06'); END;
-- RULE-ACC-04, for a new role and for a project that gets another customer
CREATE TRIGGER access_membership_company BEFORE INSERT ON access_membership
WHEN EXISTS (SELECT 1 FROM access_person p JOIN access_company c ON c.id = p.company_id
  WHERE p.id = new.person_id AND c.own = 0 AND p.company_id IS NOT (SELECT company_id FROM access_project WHERE id = new.project_id))
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-04'); END;
CREATE TRIGGER access_project_company BEFORE UPDATE OF company_id ON access_project
WHEN new.company_id IS NOT old.company_id AND EXISTS (SELECT 1 FROM access_membership m JOIN access_person p ON p.id = m.person_id JOIN access_company c ON c.id = p.company_id
  WHERE m.project_id = new.id AND c.own = 0 AND p.company_id IS NOT new.company_id)
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-04'); END;
CREATE TRIGGER access_membership_fixed BEFORE UPDATE OF person_id, project_id ON access_membership
BEGIN SELECT RAISE(ABORT, 'a role is given or removed, not moved'); END;
-- RULE-ACC-09
CREATE TRIGGER access_last_admin_removed BEFORE DELETE ON access_membership
WHEN old.level = 'project_admin' AND (SELECT status FROM access_person WHERE id = old.person_id) = 'active'
  AND NOT EXISTS (SELECT 1 FROM access_membership m JOIN access_person p ON p.id = m.person_id WHERE m.project_id = old.project_id AND m.level = 'project_admin' AND p.status = 'active' AND m.id <> old.id)
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-09'); END;
CREATE TRIGGER access_last_admin_changed BEFORE UPDATE OF level ON access_membership
WHEN old.level = 'project_admin' AND new.level <> 'project_admin' AND (SELECT status FROM access_person WHERE id = old.person_id) = 'active'
  AND NOT EXISTS (SELECT 1 FROM access_membership m JOIN access_person p ON p.id = m.person_id WHERE m.project_id = old.project_id AND m.level = 'project_admin' AND p.status = 'active' AND m.id <> old.id)
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-09'); END;
-- RULE-ACC-13
CREATE TRIGGER access_link_once BEFORE UPDATE ON access_link WHEN old.used_at IS NOT NULL OR old.ended_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-13'); END;
-- RULE-ACC-21: a block ends sessions and links, and nobody signs in without an active account
CREATE TRIGGER access_block AFTER UPDATE OF status ON access_person WHEN new.status = 'blocked' AND old.status <> 'blocked'
BEGIN
  DELETE FROM access_session WHERE person_id = new.id;
  UPDATE access_link SET ended_at = new.changed_at WHERE person_id = new.id AND used_at IS NULL AND ended_at IS NULL;
END;
CREATE TRIGGER access_session_active BEFORE INSERT ON access_session WHEN (SELECT status FROM access_person WHERE id = new.person_id) <> 'active'
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-21'); END;
CREATE TRIGGER access_link_not_blocked BEFORE INSERT ON access_link WHEN (SELECT status FROM access_person WHERE id = new.person_id) = 'blocked'
BEGIN SELECT RAISE(ABORT, 'RULE-ACC-21'); END;
