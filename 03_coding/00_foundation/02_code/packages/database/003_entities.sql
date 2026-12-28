-- The tables of 001 and 002 with plain names and without rules between columns (ADR-010, S04-1, S04-3).
-- They are technical tables, so they have no columns for organization and changes (S04-4).

-- First answers to requests with a request key (S03-5)
CREATE TABLE request_key (
  id            INTEGER PRIMARY KEY,
  user_id       INTEGER NOT NULL,                              -- who sent it. A key belongs to one person
  request_key   TEXT NOT NULL,
  route         TEXT NOT NULL,                                 -- the operation in the contract
  content_hash  TEXT NOT NULL,
  status        INTEGER NOT NULL,
  answer        TEXT NOT NULL,                                 -- can hold personal data, so it is removed after 24 hours
  created_at    TEXT NOT NULL
) STRICT;
INSERT INTO request_key (id, user_id, request_key, route, content_hash, status, answer, created_at)
  SELECT id, person_id, request_key, route, content_hash, status, answer, created_at FROM foundation_request;
DROP TABLE foundation_request;
CREATE UNIQUE INDEX request_key_once ON request_key (user_id, request_key);
CREATE INDEX request_key_created ON request_key (created_at);

-- Slow work in the background (AD-10)
CREATE TABLE job (
  id               INTEGER PRIMARY KEY,
  kind             TEXT NOT NULL,
  input            TEXT NOT NULL DEFAULT '{}',                 -- only ids, never personal data
  status           TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'running', 'done', 'failed')),
  attempts         INTEGER NOT NULL DEFAULT 0,
  most_attempts    INTEGER NOT NULL,
  repeatable       INTEGER NOT NULL CHECK (repeatable IN (0, 1)),  -- 0: failed when the server ends while it runs
  next_attempt_at  TEXT,                                       -- only while it waits
  last_error       TEXT,                                       -- stays when a later attempt works
  created_at       TEXT NOT NULL,
  started_at       TEXT,                                       -- the last attempt
  ended_at         TEXT
) STRICT;
INSERT INTO job (id, kind, input, status, attempts, most_attempts, repeatable, next_attempt_at, last_error, created_at, started_at, ended_at)
  SELECT id, kind, input, status, attempts, most_attempts, repeatable, next_attempt_at, last_error, created_at, started_at, ended_at
  FROM foundation_job;
DROP TABLE foundation_job;
CREATE INDEX job_status ON job (status, next_attempt_at);
CREATE INDEX job_kind ON job (kind, created_at);
