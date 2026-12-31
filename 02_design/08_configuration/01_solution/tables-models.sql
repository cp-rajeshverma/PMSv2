-- Entities of the capability 08_configuration in the SIA database, part models.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the model service (ADR-010).
-- The coding lane turns this file into a numbered script (S04-6).
-- The common columns are explained in standard S04-4. org_id is that of the project, and for the configuration the owner
-- of the platform. Money is in whole millionths of a US dollar. No table has a place for a key.

-- Models with their use and the rules, as one thing. There is one row
CREATE TABLE model_configuration (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  revision    INTEGER NOT NULL DEFAULT 1,                -- the current one: 2 is shown as r0.2
  version     INTEGER NOT NULL DEFAULT 1,                -- goes up with every save (AD-9)
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,                                   -- user. Null: SIA, with the first content
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER                                    -- user
) STRICT;

-- What it said in one revision
CREATE TABLE model_configuration_revision (
  id                INTEGER PRIMARY KEY,
  org_id            INTEGER NOT NULL,
  configuration_id  INTEGER NOT NULL,                    -- model_configuration
  number            INTEGER NOT NULL,
  content           TEXT NOT NULL,                       -- JSON { models, rules }, as in the contract. Of a key only the name of the variable
  first_used_at     TEXT,                                -- by a call. From then on it never changes
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at        TEXT NOT NULL,
  created_by        INTEGER,
  changed_at        TEXT NOT NULL,
  changed_by        INTEGER
) STRICT;
CREATE UNIQUE INDEX model_configuration_revision_number ON model_configuration_revision (configuration_id, number);

-- What a project decided about calls. No row: no limit, and every model is allowed
CREATE TABLE project_call_setting (
  id               INTEGER PRIMARY KEY,
  org_id           INTEGER NOT NULL,
  project_id       INTEGER NOT NULL,                     -- project, of 01_project
  monthly_limit    INTEGER,                              -- null: SIA makes no calls
  limit_set_at     TEXT,
  limit_set_by     INTEGER,                              -- user
  last_call        INTEGER NOT NULL DEFAULT 0,           -- the highest number of a call, also of one that is gone. Never used again
  excluded_models  TEXT NOT NULL DEFAULT '[]',           -- JSON: codes of language_model, of 06_usage. Read and saved only together
  version          INTEGER NOT NULL DEFAULT 1,
  is_active        INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at       TEXT NOT NULL,
  created_by       INTEGER,
  changed_at       TEXT NOT NULL,
  changed_by       INTEGER
) STRICT;
CREATE UNIQUE INDEX project_call_setting_project ON project_call_setting (project_id);

-- One prompt that SIA sends for a person. It goes when its answer is not needed any more. What it used stays in `usage`
CREATE TABLE model_call (
  id                INTEGER PRIMARY KEY,
  org_id            INTEGER NOT NULL,
  project_id        INTEGER NOT NULL,                    -- project
  run_id            INTEGER,                             -- run, of 02_run. Null: it was deleted, and something is still held
  number            INTEGER NOT NULL,                    -- counted for each project: 42 is shown as CALL-0042
  revision_id       INTEGER NOT NULL,                    -- model_configuration_revision that chose the models
  prompt_name       TEXT NOT NULL,                       -- vision/B
  about             TEXT NOT NULL,                       -- JSON for the entry in the usage: stage, use_case, type, subtype, text
  made_from         TEXT NOT NULL,                       -- JSON of the stage: what the prompt was made from
  prompt            TEXT,                                -- null once the call has ended
  answer            TEXT,                                -- null until it is there, and once it was removed
  status            TEXT NOT NULL,                       -- waiting, running, done, failed. The service knows the words
  models            TEXT NOT NULL,                       -- JSON: for each model of the rule its name and what happened. No text of the provider
  sending           TEXT,                                -- JSON while a model writes: its name, provider and price, so that its cost can be recorded whatever changes meanwhile
  held_running      INTEGER NOT NULL DEFAULT 0 CHECK (held_running >= 0),  -- set aside for the model that writes now
  held_broken       INTEGER NOT NULL DEFAULT 0 CHECK (held_broken >= 0),   -- set aside after broken connections until the end of the month in which the call ended. Only grows
  started_at        TEXT,
  ended_at          TEXT,
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: discarded, saved or older than 7 days. Only what is held still counts
  created_at        TEXT NOT NULL,
  created_by        INTEGER NOT NULL,                    -- user who asked, and the only one who can read the answer
  changed_at        TEXT NOT NULL,
  changed_by        INTEGER
) STRICT;
CREATE UNIQUE INDEX model_call_number ON model_call (project_id, number);
CREATE INDEX model_call_person ON model_call (created_by, status);

-- In 06_usage, with a script of its own: which entries count for the limit. Pasted answers and the token log do not
ALTER TABLE usage ADD COLUMN is_call INTEGER NOT NULL DEFAULT 0 CHECK (is_call IN (0, 1));
CREATE INDEX usage_call ON usage (project_id, ended_at) WHERE is_call = 1;
