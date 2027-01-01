// Reads what a comparison of two runs needs, and decides nothing.

/**
 * Every chunk of a run with its document, in the order of the stages. mark: of its newest text, null when it has none.
 * No text is read.
 */
export const listChunks = (database, run) =>
  database.all(
    `SELECT d.code AS document, d.title AS document_title, d.stage, d.position AS document_position, d.revision,
       c.code, c.title, c.position, c.status,
       (SELECT same_mark FROM chunk_text WHERE chunk_id = c.id ORDER BY revision DESC LIMIT 1) AS mark
     FROM document d JOIN document_chunk c ON c.document_id = d.id AND c.is_active = 1
     WHERE d.run_id = ? ORDER BY d.stage, d.position, d.id, c.position`,
    [run],
  );
