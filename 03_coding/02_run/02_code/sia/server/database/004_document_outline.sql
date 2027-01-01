-- Which chunks a document has from one revision on (RULE-DIS-26). Approved with the design of 09_discovery, and the same as there.
-- Only for a document whose list can change, as the journeys follow from their plan. One row for each revision in which it
-- changed, so an earlier revision keeps its parts and their titles. Without a row: all chunks. The common columns: S04-4.
CREATE TABLE document_outline (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  document_id  INTEGER NOT NULL,                         -- document
  revision     INTEGER NOT NULL,                         -- from this one on, until the next row
  chunks       TEXT NOT NULL,                            -- JSON: code and title in their order
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE UNIQUE INDEX document_outline_revision ON document_outline (document_id, revision);
