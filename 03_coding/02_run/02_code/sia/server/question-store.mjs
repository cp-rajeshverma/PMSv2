// Reads and writes the rows of open questions, and decides nothing. In all of these run and document are ids.

const WITH_DOCUMENT = `SELECT q.*, d.code AS document_code, d.title AS document_title, d.stage, d.revision
   FROM open_question q JOIN document d ON d.id = q.document_id`;
/** The open ones first, each group in the order of the numbers. */
const IN_ORDER = "ORDER BY q.state = 'answered', q.number";

/** One question of a run with its document, or undefined. */
export const findQuestion = (database, run, number) =>
  database.get(`${WITH_DOCUMENT} WHERE q.run_id = ? AND q.number = ?`, [run, number]);

/** limit: -1 for all of them. */
export const questionsOfRun = (database, run, limit = -1) =>
  database.all(`${WITH_DOCUMENT} WHERE q.run_id = ? ${IN_ORDER} LIMIT ?`, [run, limit]);

export const questionsOfDocument = (database, document) =>
  database.all(`${WITH_DOCUMENT} WHERE q.document_id = ? ${IN_ORDER}`, [document]);

/** Whether this person has raised the same already, and nobody has touched it since. */
export const isRaised = (database, { document, chunk, section, text, answer, by }) =>
  database.get(
    `SELECT 1 FROM open_question
     WHERE document_id = :document AND chunk = :chunk AND section = :section AND text = :text AND answer = :answer
       AND created_by = :by AND version = 1`,
    [{ document, chunk, section, text, answer, by }],
  ) !== undefined;

/** 0 when there is none. */
export const highestNumber = (database, run) =>
  database.get('SELECT coalesce(max(number), 0) AS number FROM open_question WHERE run_id = ?', [run]).number;

export const addQuestion = (transaction, { org, run, document, number, chunk, section, text, answer, at, by }) =>
  transaction.run(
    `INSERT INTO open_question (
       org_id, run_id, document_id, number, chunk, section, text, answer, created_at, created_by, changed_at, changed_by
     ) VALUES (:org, :run, :document, :number, :chunk, :section, :text, :answer, :at, :by, :at, :by)`,
    [{ org, run, document, number, chunk, section, text, answer, at, by }],
  );

export const updateQuestion = (transaction, { id, owner, answer, blocks, state, at, by }) =>
  transaction.run(
    `UPDATE open_question SET owner = :owner, answer = :answer, blocks = :blocks, state = :state, version = version + 1,
       changed_at = :at, changed_by = :by
     WHERE id = :id`,
    [{ id, owner, answer, blocks, state, at, by }],
  );

/** The last one that a person changed after it was raised: { changed_at, changed_by }, or undefined. */
export const lastQuestionChange = (database, run) =>
  database.get(
    `SELECT changed_at, changed_by FROM open_question WHERE run_id = ? AND version > 1
     ORDER BY changed_at DESC, id DESC LIMIT 1`,
    [run],
  );
