/**
 * Says no to a request, in words for the person. Services throw it, also inside a change, which is then taken back.
 * code: a short fixed word, or the id of the rule that was not met.
 * more: { fields: { name: text }, changed: { at, by } }, as in the schema Error of common.yaml.
 */
export class Refusal extends Error {
  constructor(status, code, message, more = {}) {
    // Anything else is a mistake of the server. It is thrown as a normal error, so that it gets into the log.
    if (![400, 401, 403, 404, 409, 422, 429, 503].includes(status))
      throw new Error(`A refusal cannot have status ${status}`);
    super(message);
    this.status = status;
    this.code = code;
    this.more = more;
  }
}
