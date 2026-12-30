-- Entity of the capability 06_usage in the RAM database. SIA has its own.
-- Only entities (ADR-010). The common columns are explained in standard S04-4. org_id is that of the project.

-- What SIA published last. Every publish brings all usage of the project, so its rows are replaced together.
-- A row is one entry, or the sum of all runs that were never published
CREATE TABLE published_usage (
  id                INTEGER PRIMARY KEY,
  org_id            INTEGER NOT NULL,
  project_id        INTEGER NOT NULL,                    -- project, of 07_dashboard
  position          INTEGER NOT NULL,                    -- place in the file
  other_runs        INTEGER,                             -- null: one entry. Otherwise how many runs this sum is about
  entries           INTEGER NOT NULL DEFAULT 1,          -- how many entries the row stands for
  without_price     INTEGER NOT NULL DEFAULT 0,          -- how many of them have no cost
  run_number        INTEGER,                             -- null: not from a run, or a sum
  stage             INTEGER,                             -- null only for a sum, like the next four
  activity_text     TEXT,
  use_case          TEXT,                                -- empty: not stated
  started_at        TEXT,
  ended_at          TEXT,
  model             TEXT NOT NULL DEFAULT '',            -- Claude Opus 5.6. Empty: not stated, or a sum
  source            TEXT NOT NULL CHECK (source IN ('measured', 'estimated')),
  tokens            INTEGER NOT NULL,
  cost              INTEGER NOT NULL,                    -- millionths of a US dollar, of the entries that have one
  session           INTEGER,                             -- counted in the file. Null for a sum
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at        TEXT NOT NULL,                       -- when RAM took it over
  created_by        INTEGER,
  changed_at        TEXT NOT NULL,
  changed_by        INTEGER
) STRICT;
CREATE UNIQUE INDEX published_usage_position ON published_usage (project_id, position);
CREATE INDEX published_usage_session ON published_usage (project_id, session);
