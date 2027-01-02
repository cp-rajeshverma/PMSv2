// Reads and writes the rows of 10_review, and decides nothing. Nobody changes a row, so there are no updates of their content.

/** The newest request of every chunk of a run that was ever sent. */
export const newestRequests = (database, run) =>
  database.all(
    `SELECT q.id, q.document_code, q.chunk_code, q.revision, q.roles, q.created_at, q.created_by FROM review_request q WHERE q.id IN (
       SELECT max(id) FROM review_request WHERE run_id = ? GROUP BY document_code, chunk_code)`,
    [run],
  );

/** The newest one of one chunk, or undefined. */
export const newestRequest = (database, { run, document, chunk }) =>
  database.get(
    `SELECT q.id, q.document_code, q.chunk_code, q.revision, q.roles, q.created_at, q.created_by FROM review_request q WHERE q.run_id = ? AND q.document_code = ? AND q.chunk_code = ?
     ORDER BY q.id DESC LIMIT 1`,
    [run, document, chunk],
  );

/** The decisions about these requests, the oldest first. requests: their ids. */
export const reviewsOf = (database, requests) =>
  database.all(
    `SELECT v.id, v.request_id, v.role, v.decision, v.decided_by, v.comment, v.is_own_text, v.created_at, v.created_by,
       q.document_code, q.chunk_code, q.revision
     FROM review v JOIN review_request q ON q.id = v.request_id
     WHERE v.request_id IN (SELECT value FROM json_each(?)) ORDER BY v.id`,
    [JSON.stringify(requests)],
  );

/** The decisions of a run, the newest first. before: only older ones than this number, or null. */
export const listReviews = (database, { run, before, limit }) =>
  database.all(
    `SELECT v.id, v.request_id, v.role, v.decision, v.decided_by, v.comment, v.is_own_text, v.created_at, v.created_by,
       q.document_code, q.chunk_code, q.revision
     FROM review v JOIN review_request q ON q.id = v.request_id
     WHERE q.run_id = :run AND (:before IS NULL OR v.id < :before) ORDER BY v.id DESC LIMIT :limit`,
    [{ run, before, limit }],
  );

/** Every decision about one chunk, the newest first. */
export const reviewsOfChunk = (database, { run, document, chunk }) =>
  database.all(
    `SELECT v.id, v.request_id, v.role, v.decision, v.decided_by, v.comment, v.is_own_text, v.created_at, v.created_by,
       q.document_code, q.chunk_code, q.revision
     FROM review v JOIN review_request q ON q.id = v.request_id
     WHERE q.run_id = ? AND q.document_code = ? AND q.chunk_code = ? ORDER BY v.id DESC`,
    [run, document, chunk],
  );

export const addRequest = (transaction, { org, run, document, chunk, revision, roles, at, by }) =>
  transaction.run(
    `INSERT INTO review_request (org_id, run_id, document_code, chunk_code, revision, roles, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :run, :document, :chunk, :revision, :roles, :at, :by, :at, :by)`,
    [{ org, run, document, chunk, revision, roles: JSON.stringify(roles), at, by }],
  );

export const addReview = (transaction, { org, request, role, decision, decidedBy, comment, isOwnText, at, by }) =>
  transaction.run(
    `INSERT INTO review (org_id, request_id, role, decision, decided_by, comment, is_own_text, created_at, created_by, changed_at, changed_by)
     VALUES (:org, :request, :role, :decision, :decidedBy, :comment, :isOwnText, :at, :by, :at, :by)`,
    [{ org, request, role, decision, decidedBy, comment, isOwnText, at, by }],
  );

/** Everything of a run that is deleted (RULE-RUN-19). */
export function removeRun(transaction, run) {
  transaction.run('DELETE FROM review WHERE request_id IN (SELECT id FROM review_request WHERE run_id = ?)', [run]);
  transaction.run('DELETE FROM review_request WHERE run_id = ?', [run]);
}

/** Only org_id: the other columns say who entered what. runs: their ids. */
export function changeOrganization(transaction, { runs, org }) {
  const values = [{ runs: JSON.stringify(runs), org }];
  transaction.run(
    'UPDATE review_request SET org_id = :org WHERE run_id IN (SELECT value FROM json_each(:runs))',
    values,
  );
  transaction.run(
    `UPDATE review SET org_id = :org WHERE request_id IN (
       SELECT id FROM review_request WHERE run_id IN (SELECT value FROM json_each(:runs)))`,
    values,
  );
}

/** Every id that leads to another module, of active rows: [{ table, column, id, rows }]. */
export const idsOfOthers = (database) =>
  database.all(
    `WITH used AS MATERIALIZED (
       SELECT 'review_request' AS name, org_id, run_id, created_by, changed_by FROM review_request WHERE is_active = 1
       UNION ALL SELECT 'review', org_id, NULL, created_by, changed_by FROM review WHERE is_active = 1
     ), ids AS (
       SELECT name, 'org_id' AS part, org_id AS id FROM used
       UNION ALL SELECT name, 'run_id', run_id FROM used
       UNION ALL SELECT name, 'created_by', created_by FROM used
       UNION ALL SELECT name, 'changed_by', changed_by FROM used
     )
     SELECT name AS "table", part AS "column", id, count(*) AS rows FROM ids WHERE id IS NOT NULL
     GROUP BY name, part, id ORDER BY name, part, id`,
  );

/** Active decisions about a request that does not exist. */
export const lostRows = (database) =>
  database.all(
    `SELECT 'review' AS "table", 'request_id' AS "column", count(*) AS rows FROM review
     WHERE is_active = 1 AND request_id NOT IN (SELECT id FROM review_request) HAVING count(*) > 0`,
  );
