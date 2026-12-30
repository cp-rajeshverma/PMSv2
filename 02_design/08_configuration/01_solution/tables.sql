-- Entities of the capability 08_configuration in the SIA database, loading part.
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the library service (ADR-010).
-- The coding lane turns this file into a numbered script (S04-6).
-- The common columns are explained in standard S04-4. org_id is the owner of the platform.

-- One thing that the library holds: a domain, a region, a compliance pack
CREATE TABLE library_item (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  kind        TEXT NOT NULL,                             -- domain, sub_domain, region, data_type, not_covered, pack, question_set, template. The service knows the words
  code        TEXT NOT NULL,                             -- dpdp. Called id in files and API. Never changes, never used again
  revision    INTEGER NOT NULL DEFAULT 1,                -- the current one: 2 is shown as r0.2
  sort_order  INTEGER NOT NULL,                          -- as in the file
  is_offered  INTEGER NOT NULL DEFAULT 1 CHECK (is_offered IN (0, 1)),  -- 0: projects that have it keep it, no other can choose it
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),  -- always 1: nothing leaves the library
  created_at  TEXT NOT NULL,
  created_by  INTEGER,                                   -- user
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER                                    -- user
) STRICT;
CREATE UNIQUE INDEX library_item_code ON library_item (kind, code);

-- What an item said in one revision. The service only adds rows
CREATE TABLE library_item_revision (
  id            INTEGER PRIMARY KEY,
  org_id        INTEGER NOT NULL,
  item_id       INTEGER NOT NULL,                        -- library_item
  import_id     INTEGER,                                 -- library_import that brought it
  number        INTEGER NOT NULL,
  content       TEXT NOT NULL,                           -- JSON as in the file, without id and offered. A domain without its sub-domains. A sub-domain with the id of its domain
  content_hash  TEXT NOT NULL,                           -- to see whether the file has something else
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at    TEXT NOT NULL,
  created_by    INTEGER,
  changed_at    TEXT NOT NULL,
  changed_by    INTEGER
) STRICT;
CREATE UNIQUE INDEX library_item_revision_number ON library_item_revision (item_id, number);

-- One version of the library that was loaded. created_at says when. The service only adds rows
CREATE TABLE library_import (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL,
  version     INTEGER NOT NULL,                          -- of the library, from library.yaml
  content_hash  TEXT NOT NULL,                           -- of the whole library, with its order
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  TEXT NOT NULL,
  created_by  INTEGER,
  changed_at  TEXT NOT NULL,
  changed_by  INTEGER
) STRICT;
CREATE UNIQUE INDEX library_import_version ON library_import (version);
