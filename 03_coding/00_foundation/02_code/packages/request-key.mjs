// Something is not started twice by accident: a repeat with the same request key gets the first answer (S03-5).
import { createHash } from 'node:crypto';
import { daysBefore, timeText } from './database.mjs';
import { Refusal } from './refusal.mjs';

const oldest = (now) => timeText(daysBefore(now, 1));

/** At each start, with each new key and every night. */
export const removeOldKeys = (transaction, now) =>
  transaction.run('DELETE FROM foundation_request WHERE created_at <= ?', [oldest(now)]);

export function requestKeys({ database, now }) {
  database.housekeeping((transaction) => removeOldKeys(transaction, now()));

  const find = (source, { person, key, route, hash }) => {
    const row = source.get(
      `SELECT route, content_hash, status, answer FROM foundation_request
       WHERE person_id = ? AND request_key = ? AND created_at > ?`,
      [person, key, oldest(now())],
    );
    if (!row) return undefined;
    if (row.route !== route || row.content_hash !== hash) {
      const message = 'This form was already saved, with other content. Open the page again to see what was saved.';
      throw new Refusal(422, 'request_key_used', message);
    }
    return { status: row.status, answer: JSON.parse(row.answer) };
  };
  const save = (transaction, { person, key, route, hash }, { status, answer }) =>
    transaction.run(
      `INSERT INTO foundation_request (person_id, request_key, route, content_hash, status, answer, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [person, key, route, hash, status, JSON.stringify(answer), timeText(now())],
    );

  /**
   * Runs the work once for a key and gives { status, answer }.
   * request: { person, key, route, content }. The work gets "change", as the one of the database: what is given back
   * inside it is the answer. The same content in another order of its fields counts as other content: a page that
   * repeats a request sends exactly the same. It is saved in the same transaction, so there is never one without the other.
   */
  return async function once({ content, ...about }, status, work) {
    const request = { ...about, hash: createHash('sha256').update(JSON.stringify(content)).digest('hex') };
    let earlier = find(database, request);
    if (earlier) return earlier;
    let saved;
    const change = (make) => {
      if (saved) throw new Error(`${request.route} can save only once with a request key`);
      let first;
      database.change((transaction) => {
        // Again, because the same request can have come in between. Changes never run side by side.
        earlier = find(transaction, request);
        if (earlier) throw new Error('This request was already done'); // ends the work. The person gets the first answer
        const answer = make(transaction);
        if (answer === null || typeof answer !== 'object') throw new Error(`${request.route} gave no answer to save`);
        removeOldKeys(transaction, now());
        first = { status, answer };
        save(transaction, request, first);
        return answer; // the database refuses one that has to be waited for
      });
      saved = first;
    };
    try {
      await work(change);
    } catch (error) {
      if (!earlier) throw error;
    }
    if (!earlier && !saved) throw new Error(`${request.route} has a request key, but saved nothing with "change"`);
    return earlier ?? saved;
  };
}
