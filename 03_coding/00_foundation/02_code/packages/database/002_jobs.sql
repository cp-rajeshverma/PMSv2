-- Slow work that runs in the background (AD-10). A row is saved in the same transaction as the change that starts it.
-- The input holds ids and never names, emails or text. Ended jobs are removed after 30 days.
CREATE TABLE foundation_job (
  id               INTEGER PRIMARY KEY,
  kind             TEXT NOT NULL CHECK (kind <> ''),
  input            TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(input)),
  status           TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'running', 'done', 'failed')),
  attempts         INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  most_attempts    INTEGER NOT NULL CHECK (most_attempts > 0),
  repeatable       INTEGER NOT NULL CHECK (repeatable IN (0, 1)),  -- 0: failed when the server ends while it runs
  next_attempt_at  TEXT,                                           -- only while it waits
  last_error       TEXT,                                           -- stays when a later attempt works
  created_at       TEXT NOT NULL,
  started_at       TEXT,                                           -- the last attempt
  ended_at         TEXT,
  CHECK (attempts <= most_attempts),
  CHECK ((status = 'waiting') = (next_attempt_at IS NOT NULL)),
  CHECK ((status IN ('done', 'failed')) = (ended_at IS NOT NULL)),
  CHECK (status <> 'failed' OR last_error IS NOT NULL)
) STRICT;
CREATE INDEX foundation_job_status ON foundation_job (status, next_attempt_at);
CREATE INDEX foundation_job_kind ON foundation_job (kind, created_at);
