-- Entities of the capability 08_configuration in the SIA database, part packs and templates. It changes the tables of
-- tables.sql, which are installed already, so it is a script of its own (S04-6).
-- Only entities: no triggers, no foreign keys, no cascades. Every rule is in the library service (ADR-010).

-- An item can belong to one project, is changed on a page, and remembers what the last file said about it
ALTER TABLE library_item ADD COLUMN project_id INTEGER;                       -- project. Null: of the platform
ALTER TABLE library_item ADD COLUMN version INTEGER NOT NULL DEFAULT 1;       -- goes up with every change on a page and every import (AD-9)
ALTER TABLE library_item ADD COLUMN file_hash TEXT;                           -- content of the last import. Null: never came from a file
ALTER TABLE library_item ADD COLUMN file_is_offered INTEGER CHECK (file_is_offered IN (0, 1));
ALTER TABLE library_item ADD COLUMN begun_from INTEGER;                       -- library_item_revision of the platform with which an own template began
ALTER TABLE library_item ADD COLUMN draft_version INTEGER NOT NULL DEFAULT 0; -- of its last draft. It never repeats, so an old page never changes a later draft
-- Everything that is there came from a file, and nobody has changed it on a page
UPDATE library_item SET file_is_offered = is_offered, file_hash = (
  SELECT content_hash FROM library_item_revision r WHERE r.item_id = library_item.id AND r.number = library_item.revision);

-- Null is different from every null in an index, so two indexes take the place of one
DROP INDEX library_item_code;
CREATE UNIQUE INDEX library_item_code ON library_item (kind, code) WHERE project_id IS NULL;
CREATE UNIQUE INDEX library_item_project_code ON library_item (project_id, kind, code) WHERE project_id IS NOT NULL;

-- A change that nobody uses yet. A new item has a draft and no revision
CREATE TABLE library_draft (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL,
  item_id      INTEGER NOT NULL,                         -- library_item
  begun_from   INTEGER,                                  -- library_item_revision. Null: a new item
  content      TEXT NOT NULL,                            -- JSON like content of library_item_revision. Can have mistakes
  tried_at     TEXT,                                     -- a template was tried with exactly this content
  version      INTEGER NOT NULL DEFAULT 1,
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at   TEXT NOT NULL,
  created_by   INTEGER,
  changed_at   TEXT NOT NULL,
  changed_by   INTEGER
) STRICT;
CREATE UNIQUE INDEX library_draft_item ON library_draft (item_id);

-- The certified PDF of one revision of a pack. Lists never read content
CREATE TABLE library_file (
  id            INTEGER PRIMARY KEY,
  org_id        INTEGER NOT NULL,
  revision_id   INTEGER NOT NULL,                        -- library_item_revision
  name          TEXT NOT NULL,                           -- as people see it
  bytes         INTEGER NOT NULL,
  content_hash  TEXT NOT NULL,
  content       BLOB NOT NULL,
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at    TEXT NOT NULL,
  created_by    INTEGER,
  changed_at    TEXT NOT NULL,
  changed_by    INTEGER
) STRICT;
CREATE UNIQUE INDEX library_file_revision ON library_file (revision_id);
