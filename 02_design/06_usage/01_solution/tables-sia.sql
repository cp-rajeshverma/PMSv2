-- Entities of the capability 06_usage in the SIA database.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the usage service (ADR-010).
-- The coding lane turns this file into a numbered script (S04-6).
-- The common columns are explained in standard S04-4. org_id is that of the project, and for models and prices the owner
-- of the platform. Money is in whole millionths of a US dollar.

-- A model that people can name when they paste an answer, and that prices belong to
CREATE TABLE language_model (
  id                  INTEGER PRIMARY KEY,
  org_id              INTEGER NOT NULL,
  code                TEXT NOT NULL,                     -- claude-opus-5-6, as the provider calls it. Never changes
  provider            TEXT NOT NULL,                     -- Anthropic
  name                TEXT NOT NULL,                     -- Claude Opus
  model_version       TEXT NOT NULL,                     -- 5.6
  characters_per_ten  INTEGER NOT NULL,                  -- characters in ten tokens: 27 is shown as 2.7 for one token
  version             INTEGER NOT NULL DEFAULT 1,        -- also goes up with a new price (AD-9)
  is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- 0: not offered any more
  created_at          TEXT NOT NULL,
  created_by          INTEGER,                           -- user. Null: SIA, with the first models
  changed_at          TEXT NOT NULL,
  changed_by          INTEGER                            -- user
) STRICT;
CREATE UNIQUE INDEX language_model_code ON language_model (code);

-- One price of a model, for a million tokens. The highest number counts. An earlier one stays, because entries name it
CREATE TABLE model_price (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL,
  model_id        INTEGER NOT NULL,                      -- language_model
  number          INTEGER NOT NULL,                      -- counted for each model
  prompt_over     INTEGER NOT NULL DEFAULT 0,            -- counts for a prompt with more tokens than this. 0: every other prompt. A price can have two rows
  input           INTEGER NOT NULL,
  output          INTEGER NOT NULL,
  cache_read      INTEGER,                               -- null: the provider has none
  cache_write_5m  INTEGER,
  cache_write_1h  INTEGER,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at      TEXT NOT NULL,                         -- from this moment it counts
  created_by      INTEGER,
  changed_at      TEXT NOT NULL,
  changed_by      INTEGER
) STRICT;
CREATE UNIQUE INDEX model_price_number ON model_price (model_id, number, prompt_over);

-- What one activity used, with one model. Rows are only added. Only org_id follows the customer of the project.
-- An entry explains itself: it has the names as they were, and it stays when its run is deleted
CREATE TABLE usage (
  id                INTEGER PRIMARY KEY,
  org_id            INTEGER NOT NULL,
  project_id        INTEGER NOT NULL,                    -- project, of 01_project
  run_number        INTEGER,                             -- 3 is shown as RUN-003. Null: not from a run
  stage             INTEGER NOT NULL,                    -- 0 to 8
  activity_type     TEXT NOT NULL,                       -- Draft, Questions. From the token log also others: Coding
  activity_subtype  TEXT NOT NULL,                       -- Chunk B
  activity_text     TEXT NOT NULL,                       -- Draft of Vision chunk B
  use_case          TEXT NOT NULL DEFAULT '',            -- the outcome: Vision. Empty: not stated
  started_at        TEXT NOT NULL,
  ended_at          TEXT NOT NULL,
  provider          TEXT NOT NULL DEFAULT '',            -- empty, like the next two: the model was not stated
  model             TEXT NOT NULL DEFAULT '',
  model_version     TEXT NOT NULL DEFAULT '',
  source            TEXT NOT NULL CHECK (source IN ('measured', 'estimated')),
  requests          INTEGER NOT NULL,
  input             INTEGER NOT NULL,                    -- tokens, like the next three
  cache_write       INTEGER NOT NULL,
  cache_read        INTEGER NOT NULL,
  output            INTEGER NOT NULL,
  prompt_characters   INTEGER,                           -- only when estimated, like the next two: so everybody can calculate it again
  answer_characters   INTEGER,
  characters_per_ten  INTEGER,                           -- as it was then: 27 is 2.7 for one token
  cost              INTEGER,                             -- null: no price was known. Never 0 instead
  price_id          INTEGER,                             -- model_price. Null: no price, or the cost came with the token log
  session           TEXT NOT NULL,                       -- the same text: the same session
  mark              TEXT NOT NULL,                       -- hash of what makes the entry unique, so that nothing counts twice
  note              TEXT NOT NULL DEFAULT '',            -- only from the token log
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at        TEXT NOT NULL,
  created_by        INTEGER,                             -- user. Null: loaded from the token log
  changed_at        TEXT NOT NULL,
  changed_by        INTEGER
) STRICT;
CREATE UNIQUE INDEX usage_mark ON usage (project_id, mark);
CREATE INDEX usage_order ON usage (project_id, ended_at, id);
CREATE INDEX usage_run ON usage (project_id, run_number);
CREATE INDEX usage_session ON usage (project_id, created_by, ended_at) WHERE created_by IS NOT NULL;
