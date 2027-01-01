// Reads and writes what is changed on pages: items, drafts and files. It decides nothing. Lists never read the content of a file.
// project: the id of the one to which something belongs, or null for the platform.

/** One item, also one that was never in use. Its revision is 0 then. */
export const findItem = (database, kind, code, project = null) =>
  database.get('SELECT * FROM library_item WHERE kind = ? AND code = ? AND project_id IS ? AND is_active = 1', [
    kind,
    code,
    project,
  ]);
/** The same, also one that was ended or discarded. */
export const anyItem = (database, kind, code, project) =>
  database.get('SELECT * FROM library_item WHERE kind = ? AND code = ? AND project_id IS ?', [kind, code, project]);

/** Every item of a kind, with what it says now and with its draft. What was never in use has no content. */
export const itemsWithDrafts = (database, kind, project = null) =>
  database.all(
    `SELECT i.*, r.content, d.content AS draft FROM library_item i
     LEFT JOIN library_item_revision r ON r.item_id = i.id AND r.number = i.revision
     LEFT JOIN library_draft d ON d.item_id = i.id
     WHERE i.kind = ? AND i.project_id IS ? AND i.is_active = 1 ORDER BY i.sort_order, i.id`,
    [kind, project],
  );

/** For the platform also an id that some project uses, and for a project one of the platform. Two projects can have the same one. */
export const isCodeTaken = (database, kind, code, project = null) =>
  database.get(
    `SELECT 1 AS found FROM library_item WHERE kind = :kind AND code = :code AND is_active = 1
       AND (:project IS NULL OR project_id IS NULL OR project_id = :project)`,
    [{ kind, code, project }],
  ) !== undefined;
/** The ids of a kind that belong to single projects. */
export const codesOfProjects = (database, kind) =>
  database
    .all('SELECT DISTINCT code FROM library_item WHERE kind = ? AND project_id IS NOT NULL AND is_active = 1', [kind])
    .map(({ code }) => code);

/** A new item without a revision, after all others of its kind at the same place. */
export const addNewItem = (transaction, { org, project = null, kind, code, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO library_item (
         org_id, project_id, kind, code, revision, sort_order, created_at, created_by, changed_at, changed_by
       ) SELECT :org, :project, :kind, :code, 0, coalesce(max(sort_order), 0) + 1, :at, :by, :at, :by
         FROM library_item WHERE kind = :kind AND project_id IS :project`,
      [{ org, project, kind, code, at, by }],
    ).lastInsertRowid,
  );
/**
 * Something that was never in use and whose draft was discarded, or an own template that ended. The row stays for the version of
 * its drafts and for its revisions, and comes back when somebody uses the same id again.
 */
export const removeItem = (transaction, { id, at, by }) =>
  transaction.run('UPDATE library_item SET is_active = 0, changed_at = ?, changed_by = ? WHERE id = ?', [at, by, id]);
/** Gives its row, or undefined when there was none. */
export function reviveItem(transaction, { project = null, kind, code, at, by }) {
  transaction.run(
    `UPDATE library_item SET is_active = 1, is_offered = 1, version = version + 1, file_hash = NULL, file_is_offered = NULL,
       sort_order = (SELECT max(sort_order) + 1 FROM library_item WHERE kind = :kind AND project_id IS :project),
       created_at = :at, created_by = :by, changed_at = :at, changed_by = :by
     WHERE kind = :kind AND code = :code AND project_id IS :project AND is_active = 0`,
    [{ project, kind, code, at, by }],
  );
  return findItem(transaction, kind, code, project);
}
/** An own template, which counts only once it is in use. begunFrom: the id of the revision of the platform. */
export const beginItem = (transaction, { id, begunFrom, at, by }) =>
  transaction.run(
    `UPDATE library_item SET is_active = 1, is_offered = 0, begun_from = :begunFrom, version = version + 1, changed_at = :at,
       changed_by = :by WHERE id = :id`,
    [{ id, begunFrom, at, by }],
  );

/** Everything that belongs to a project gets the organization of its new customer (RULE-CFG-54). */
export function changeOrganization(transaction, { project, org }) {
  const values = [{ project, org }];
  transaction.run('UPDATE library_item SET org_id = :org WHERE project_id = :project', values);
  transaction.run(
    `UPDATE library_item_revision SET org_id = :org
     WHERE item_id IN (SELECT id FROM library_item WHERE project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE library_draft SET org_id = :org WHERE item_id IN (SELECT id FROM library_item WHERE project_id = :project)`,
    values,
  );
  transaction.run(
    `UPDATE library_file SET org_id = :org WHERE revision_id IN (
       SELECT r.id FROM library_item_revision r JOIN library_item i ON i.id = r.item_id WHERE i.project_id = :project
     )`,
    values,
  );
}

/** Every change on a page: the version goes up. revision, offered: as they are from now on. */
export const changeItem = (transaction, { id, revision, offered, at, by }) =>
  transaction.run(
    `UPDATE library_item SET revision = :revision, is_offered = :offered, version = version + 1, changed_at = :at,
       changed_by = :by WHERE id = :id`,
    [{ id, revision, offered, at, by }],
  );

/* ---- Revisions ---- */
/** Without their content, the newest first. */
export const revisionsOf = (database, item) =>
  database.all(
    `SELECT r.id, r.number, r.created_at, r.created_by, f.id AS file FROM library_item_revision r
     LEFT JOIN library_file f ON f.revision_id = r.id WHERE r.item_id = ? ORDER BY r.number DESC`,
    [item],
  );
export const findRevision = (database, item, number) =>
  database.get('SELECT * FROM library_item_revision WHERE item_id = ? AND number = ?', [item, number]);
export const findRevisionById = (database, id) =>
  database.get('SELECT * FROM library_item_revision WHERE id = ?', [id]);
/** The newest one of an item that is older than this row, or that came with it. Ids only go up. */
export const revisionBefore = (database, item, id) =>
  database.get('SELECT * FROM library_item_revision WHERE item_id = ? AND id < ? ORDER BY id DESC LIMIT 1', [item, id]);
/** From a page: no import brought it. Gives its id. */
export const addRevision = (transaction, { org, item, number, content, hash, at, by }) =>
  Number(
    transaction.run(
      `INSERT INTO library_item_revision (
         org_id, item_id, number, content, content_hash, created_at, created_by, changed_at, changed_by
       ) VALUES (:org, :item, :number, :content, :hash, :at, :by, :at, :by)`,
      [{ org, item, number, content, hash, at, by }],
    ).lastInsertRowid,
  );

/* ---- Drafts ---- */
export const findDraft = (database, item) => database.get('SELECT * FROM library_draft WHERE item_id = ?', [item]);
/** A save empties tried_at, because nobody has tried this content. version: of the draft from now on, higher than all before. */
export const saveDraft = (transaction, { org, item, begunFrom, content, version, at, by }) => {
  transaction.run('UPDATE library_item SET draft_version = ? WHERE id = ?', [version, item]);
  transaction.run(
    `INSERT INTO library_draft (
       org_id, item_id, begun_from, content, version, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :item, :begunFrom, :content, :version, :at, :by, :at, :by)
     ON CONFLICT (item_id) DO UPDATE SET begun_from = :begunFrom, content = :content, version = :version, tried_at = NULL,
       changed_at = :at, changed_by = :by`,
    [{ org, item, begunFrom, content, version, at, by }],
  );
};
export const removeDraft = (transaction, item) =>
  transaction.run('DELETE FROM library_draft WHERE item_id = ?', [item]);
/** Only while it has the content that was tried. */
export const markTried = (transaction, { item, version, at }) =>
  transaction.run('UPDATE library_draft SET tried_at = ? WHERE item_id = ? AND version = ?', [at, item, version]);

/* ---- Certified PDFs ---- */
/** [{ item_id, number: of its revision, name, bytes, created_at, created_by }], the newest revision first. */
export const allFiles = (database) =>
  database.all(
    `SELECT r.item_id, r.number, f.name, f.bytes, f.created_at, f.created_by
     FROM library_file f JOIN library_item_revision r ON r.id = f.revision_id ORDER BY r.number DESC`,
  );
/** With its content, or undefined. */
export const findFile = (database, revision) =>
  database.get('SELECT * FROM library_file WHERE revision_id = ?', [revision]);
export const addFile = (transaction, { org, revision, name, content, hash, at, by }) =>
  transaction.run(
    `INSERT INTO library_file (
       org_id, revision_id, name, bytes, content_hash, content, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :revision, :name, :bytes, :hash, :content, :at, :by, :at, :by)`,
    [{ org, revision, name, bytes: content.length, content, hash, at, by }],
  );
