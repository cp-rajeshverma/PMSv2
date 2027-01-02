-- Entities of the capability 10_review in the SIA database.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the review service (ADR-010).
-- The coding lane turns this file into a numbered script (S04-6), with story 59.
-- The common columns are explained in standard S04-4. org_id is that of the project.
-- The text of a chunk, its status and its lock belong to 02_run (ADR-007).

-- A chunk that somebody sent for review. The newest one of a chunk counts, while the chunk is in review or validated.
-- Nobody changes a row, so there is no version
CREATE TABLE review_request (
  id             INTEGER PRIMARY KEY,                    -- also the order: a later request has a higher number
  org_id         INTEGER NOT NULL,                       -- organization
  run_id         INTEGER NOT NULL,                       -- run, of 02_run
  document_code  TEXT NOT NULL,                          -- SIARAM-VISION-001
  chunk_code     TEXT NOT NULL,                          -- A, UJ-01 or SCR-01
  revision       INTEGER NOT NULL,                       -- in which this text was saved, as RAM gets it with the text: 2 is shown as r0.2. The document can be further
  roles          TEXT NOT NULL,                          -- JSON list of the codes of the roles that have to decide
  is_active      INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at     TEXT NOT NULL,
  created_by     INTEGER,                                -- user who sent it
  changed_at     TEXT NOT NULL,
  changed_by     INTEGER                                 -- user
) STRICT;
CREATE INDEX review_request_chunk ON review_request (run_id, document_code, chunk_code, id);

-- One decision for one role. Nobody changes a row, so there is no version
CREATE TABLE review (
  id           INTEGER PRIMARY KEY,                      -- also the order
  org_id       INTEGER NOT NULL,
  request_id   INTEGER NOT NULL,                         -- review_request
  role         TEXT NOT NULL,                            -- code of the role for which it was decided: product_owner
  decision     TEXT NOT NULL CHECK (decision IN ('validated', 'sent_back')),
  decided_by   TEXT NOT NULL DEFAULT '',                 -- name of somebody else who decided, who does not need an account. Empty: who entered it
  comment      TEXT NOT NULL DEFAULT '',
  is_own_text  INTEGER NOT NULL CHECK (is_own_text IN (0, 1)),  -- 1: who entered it had also saved the text
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,                                  -- user who entered it
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER                                   -- user
) STRICT;
CREATE UNIQUE INDEX review_decision ON review (request_id, role, decision);
