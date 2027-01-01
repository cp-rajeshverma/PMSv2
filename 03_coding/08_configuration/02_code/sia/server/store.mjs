export const lastImport = (database) =>
  database.get('SELECT version, content_hash FROM library_import ORDER BY version DESC LIMIT 1');

/**
 * Every item of the platform with what it says now, in the order of the files, and after them those of this project. Not what
 * has only a draft. Prompts have much text, and few need them. project: an id, or null, and then nothing of a project fits. An own
 * template counts only while it is offered: one that was begun waits for its first use.
 */
export const currentItems = (database, kinds, project = null) =>
  database.all(
    `SELECT i.id, i.project_id, i.kind, i.code, i.revision, i.sort_order, i.is_offered, i.file_hash, i.file_is_offered,
       r.content, r.content_hash
     FROM library_item i JOIN library_item_revision r ON r.item_id = i.id AND r.number = i.revision
     WHERE i.kind IN (SELECT value FROM json_each(:kinds)) AND i.is_active = 1 AND (i.project_id IS NULL
       OR (i.project_id = :project AND (i.is_offered = 1 OR i.kind NOT IN ('template', 'question_set'))))
     ORDER BY i.project_id IS NOT NULL, i.sort_order, i.id`,
    [{ kinds: JSON.stringify(kinds), project }],
  );

/** One item with what it says now, or undefined: the own one of this project when it has one in use. */
export const currentItem = (database, kind, code, project = null) =>
  database.get(
    `SELECT i.revision, i.project_id, r.content FROM library_item i
     JOIN library_item_revision r ON r.item_id = i.id AND r.number = i.revision
     WHERE i.kind = :kind AND i.code = :code AND i.is_active = 1
       AND (i.project_id IS NULL OR (i.project_id = :project AND i.is_offered = 1))
     ORDER BY i.project_id IS NULL LIMIT 1`,
    [{ kind, code, project }],
  );

/** Items that were made on a page and were never in use, also discarded ones: [{ kind, code, id, file_hash, is_active }]. */
export const unusedItems = (database) =>
  database.all(
    `SELECT id, kind, code, file_hash, is_active FROM library_item WHERE revision = 0 AND project_id IS NULL
     ORDER BY id`,
  );

/** What the items of one kind said in all their revisions: those of the platform, and of this project. */
export const allRevisions = (database, kind, project = null) =>
  database.all(
    `SELECT i.code, r.content FROM library_item_revision r JOIN library_item i ON i.id = r.item_id
     WHERE i.kind = :kind AND (i.project_id IS NULL OR i.project_id = :project) ORDER BY i.id, r.number`,
    [{ kind, project }],
  );

export const addImport = (transaction, { org, version, hash, at }) =>
  Number(
    transaction.run(
      `INSERT INTO library_import (org_id, version, content_hash, created_at, changed_at)
       VALUES (:org, :version, :hash, :at, :at)`,
      [{ org, version, hash, at }],
    ).lastInsertRowid,
  );

/** From a file, so it remembers what the file says. */
export const addItem = (transaction, { org, kind, code, order, offered, hash, at }) =>
  Number(
    transaction.run(
      `INSERT INTO library_item (
         org_id, kind, code, sort_order, is_offered, file_hash, file_is_offered, created_at, changed_at
       ) VALUES (:org, :kind, :code, :order, :offered, :hash, :offered, :at, :at)`,
      [{ org, kind, code, order, offered: +offered, hash, at }],
    ).lastInsertRowid,
  );

/** fileHash, fileOffered: what the file of this import says, also when something else counts. */
export const updateItem = (transaction, { id, revision, order, offered, fileHash, fileOffered, at }) =>
  transaction.run(
    `UPDATE library_item SET revision = :revision, sort_order = :order, is_offered = :offered, file_hash = :fileHash,
       file_is_offered = :fileOffered, is_active = 1, version = version + 1, changed_at = :at, changed_by = NULL
     WHERE id = :id`,
    [{ id, revision, order, offered: +offered, fileHash, fileOffered: +fileOffered, at }],
  );

export const addRevision = (transaction, { org, item, brought, number, content, hash, at }) =>
  transaction.run(
    `INSERT INTO library_item_revision (
       org_id, item_id, import_id, number, content, content_hash, created_at, changed_at
     ) VALUES (:org, :item, :brought, :number, :content, :hash, :at, :at)`,
    [{ org, item, brought, number, content, hash, at }],
  );

/** The organizations that the rows name. They belong to another module: [{ table, id, rows }]. */
export const organizations = (database) =>
  database.all(
    `WITH used AS (
       SELECT 'library_item' AS name, org_id FROM library_item WHERE is_active = 1
       UNION ALL SELECT 'library_item_revision', org_id FROM library_item_revision WHERE is_active = 1
       UNION ALL SELECT 'library_import', org_id FROM library_import WHERE is_active = 1
       UNION ALL SELECT 'library_draft', org_id FROM library_draft WHERE is_active = 1
       UNION ALL SELECT 'library_file', org_id FROM library_file WHERE is_active = 1
     )
     SELECT name AS "table", org_id AS id, count(*) AS rows FROM used GROUP BY name, org_id ORDER BY name, org_id`,
  );

/** Ids of projects and people that the rows name. They belong to other modules: [{ table, column, id, rows }]. */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS (
       SELECT 'library_item' AS name, 'project_id' AS part, project_id AS id FROM library_item
       UNION ALL SELECT 'library_item', 'created_by', created_by FROM library_item
       UNION ALL SELECT 'library_item', 'changed_by', changed_by FROM library_item
       UNION ALL SELECT 'library_item_revision', 'created_by', created_by FROM library_item_revision
       UNION ALL SELECT 'library_draft', 'created_by', created_by FROM library_draft
       UNION ALL SELECT 'library_draft', 'changed_by', changed_by FROM library_draft
       UNION ALL SELECT 'library_file', 'created_by', created_by FROM library_file
     )
     SELECT name AS "table", part AS "column", id, count(*) AS rows FROM used WHERE id IS NOT NULL
     GROUP BY name, part, id ORDER BY name, part, id`,
  );

/** Active rows whose id of another table exists nowhere (S04-2). */
export const lostRows = (database) =>
  database.all(
    `WITH lost AS (
       SELECT 'library_item' AS name, 'revision' AS part FROM library_item i
         WHERE i.is_active = 1 AND i.revision > 0
           AND NOT EXISTS (SELECT 1 FROM library_item_revision r WHERE r.item_id = i.id AND r.number = i.revision)
       UNION ALL SELECT 'library_item', 'draft' FROM library_item i -- made on a page, and nothing says what it is
         WHERE i.is_active = 1 AND i.revision = 0 AND NOT EXISTS (SELECT 1 FROM library_draft d WHERE d.item_id = i.id)
       UNION ALL SELECT 'library_item', 'begun_from' FROM library_item
         WHERE is_active = 1 AND begun_from NOT IN (SELECT id FROM library_item_revision)
       UNION ALL SELECT 'library_draft', 'item_id' FROM library_draft
         WHERE is_active = 1 AND item_id NOT IN (SELECT id FROM library_item)
       UNION ALL SELECT 'library_draft', 'begun_from' FROM library_draft
         WHERE is_active = 1 AND begun_from NOT IN (SELECT id FROM library_item_revision)
       UNION ALL SELECT 'library_file', 'revision_id' FROM library_file
         WHERE is_active = 1 AND revision_id NOT IN (SELECT id FROM library_item_revision)
       UNION ALL SELECT 'library_item_revision', 'item_id' FROM library_item_revision
         WHERE is_active = 1 AND item_id NOT IN (SELECT id FROM library_item)
       UNION ALL SELECT 'library_item_revision', 'import_id' FROM library_item_revision
         WHERE is_active = 1 AND import_id NOT IN (SELECT id FROM library_import)
     )
     SELECT name AS "table", part AS "column", count(*) AS rows FROM lost GROUP BY name, part ORDER BY name, part`,
  );
