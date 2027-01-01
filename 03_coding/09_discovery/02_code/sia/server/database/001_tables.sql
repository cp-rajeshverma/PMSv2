-- Expectations and requirements of a run. Only entities: every rule is in the service (ADR-010).
-- From 02_design/09_discovery/01_solution/tables.sql, without what the journeys need.

-- The expectations of one run as a whole. No row before the first save
CREATE TABLE expectation_list (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  project_id   INTEGER NOT NULL,                         -- project, of 01_project
  run_id       INTEGER NOT NULL,                         -- run, of 02_run
  run_number   INTEGER NOT NULL,                         -- of that run, which never changes. To find the newest earlier one
  revision     INTEGER NOT NULL DEFAULT 1,               -- the current one: 2 is shown as r0.2
  version      INTEGER NOT NULL DEFAULT 1,               -- goes up with every save
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,                                  -- user
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER                                   -- user
) STRICT;
CREATE UNIQUE INDEX expectation_list_run ON expectation_list (run_id);
CREATE INDEX expectation_list_project ON expectation_list (project_id, run_number);

-- One wish. Its words are in expectation_text
CREATE TABLE expectation (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  run_id       INTEGER NOT NULL,                         -- run
  number       INTEGER NOT NULL,                         -- counted for the project: 8 is shown as EXP-008
  understood   TEXT NOT NULL DEFAULT '',                 -- what SIA played back with the last translation
  is_to_translate  INTEGER NOT NULL DEFAULT 1 CHECK (is_to_translate IN (0, 1)),  -- 1: new, changed, explained again, or its open question was answered
  version      INTEGER NOT NULL DEFAULT 1,
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: removed while it was a draft
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE UNIQUE INDEX expectation_number ON expectation (run_id, number);

-- What a person said, one row for each revision of the list in which it changed
CREATE TABLE expectation_text (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,
  expectation_id  INTEGER NOT NULL,                      -- expectation
  revision        INTEGER NOT NULL,                      -- of the list
  text            TEXT NOT NULL,
  raised_by       TEXT NOT NULL,                         -- a name, because the person does not need an account
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at      TEXT NOT NULL,
  created_by      INTEGER,
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER
) STRICT;
CREATE UNIQUE INDEX expectation_text_revision ON expectation_text (expectation_id, revision);

-- An answer to a question that came back, or an explanation in own words. The next prompt has all of them
CREATE TABLE expectation_answer (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,
  expectation_id  INTEGER NOT NULL,                      -- expectation
  question        TEXT NOT NULL DEFAULT '',              -- empty: an explanation
  answer          TEXT NOT NULL,                         -- empty: the question is still open
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at      TEXT NOT NULL,
  created_by      INTEGER,
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER
) STRICT;
CREATE INDEX expectation_answer_expectation ON expectation_answer (expectation_id);

-- One requirement in any state. Once it is confirmed, number, kind, text, place and user never change
CREATE TABLE requirement (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,
  run_id          INTEGER NOT NULL,                      -- run
  kind            TEXT NOT NULL CHECK (kind IN ('business', 'technical')),
  number          INTEGER NOT NULL,                      -- counted for the project and the kind: 12 is shown as NT-0012 or T-0012
  text            TEXT NOT NULL,
  place           TEXT NOT NULL CHECK (place IN ('feature', 'application', 'new_feature', 'none')), -- none: a technical one
  feature_code    TEXT NOT NULL DEFAULT '',              -- FEAT-01 of the vision, with its name of that time
  feature_name    TEXT NOT NULL DEFAULT '',
  user_code       TEXT NOT NULL DEFAULT '',              -- PER-01 of the vision, with its name of that time
  user_name       TEXT NOT NULL DEFAULT '',
  replaces_id     INTEGER,                               -- requirement that it replaces once it is confirmed
  state           TEXT NOT NULL DEFAULT 'to_confirm' CHECK (state IN ('to_confirm', 'confirmed', 'replaced', 'ended', 'declined', 'dropped')),
  state_reason    TEXT NOT NULL DEFAULT '',              -- why it was declined
  confirmed_at    TEXT,                                  -- empty until somebody confirmed it. Stays when it is replaced later
  confirmed_by    INTEGER,                               -- user
  confirmed_role  TEXT NOT NULL DEFAULT '',              -- the role that allowed it, as it was at that moment
  confirmed_for   TEXT NOT NULL DEFAULT '',              -- a name, when somebody confirmed on behalf of somebody else
  version         INTEGER NOT NULL DEFAULT 1,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at      TEXT NOT NULL,
  created_by      INTEGER,
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER
) STRICT;
CREATE UNIQUE INDEX requirement_code ON requirement (run_id, kind, number);
CREATE INDEX requirement_state ON requirement (run_id, state);

-- Why an expectation and a requirement belong together
CREATE TABLE expectation_requirement_map (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,
  expectation_id  INTEGER NOT NULL,                      -- expectation
  requirement_id  INTEGER NOT NULL,                      -- requirement
  relation        TEXT NOT NULL CHECK (relation IN ('brings', 'covers', 'ends')),
  is_confirmed    INTEGER NOT NULL DEFAULT 0 CHECK (is_confirmed IN (0, 1)),  -- of covers and ends. That of brings is the state of the requirement
  confirmed_at    TEXT,                                  -- these four only for covers and ends, as in requirement
  confirmed_by    INTEGER,                               -- user
  confirmed_role  TEXT NOT NULL DEFAULT '',
  confirmed_for   TEXT NOT NULL DEFAULT '',
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),     -- 0: dropped, because the expectation was explained again
  created_at      TEXT NOT NULL,
  created_by      INTEGER,
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER
) STRICT;
CREATE INDEX expectation_requirement_map_expectation ON expectation_requirement_map (expectation_id);
CREATE INDEX expectation_requirement_map_requirement ON expectation_requirement_map (requirement_id);

-- The highest numbers that a project ever used. The row stays when a run is deleted, so no id gets another meaning
CREATE TABLE requirement_number (
  id                INTEGER PRIMARY KEY,
  org_id            INTEGER NOT NULL,
  project_id        INTEGER NOT NULL,                    -- project
  last_expectation  INTEGER NOT NULL DEFAULT 0,
  last_business     INTEGER NOT NULL DEFAULT 0,
  last_technical    INTEGER NOT NULL DEFAULT 0,
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at        TEXT NOT NULL,
  created_by        INTEGER,
  changed_at        TEXT NOT NULL,
  changed_by        INTEGER
) STRICT;
CREATE UNIQUE INDEX requirement_number_project ON requirement_number (project_id);
