// What modules that are built later add to a published run (S01-4). This module asks all of them and knows none.
import Ajv from 'ajv/dist/2020.js';
import { withLimit } from '../../../../00_foundation/02_code/packages/limit.mjs';

const NAME = /^[a-z]+(-[a-z]+)*$/;
const SECONDS = 10; // for a second step

/** log: the server log. A command has none, and publishes nothing. */
export function publishParts({ log }) {
  const parts = new Map(); // name: what was registered, with the check of its schema

  /** The part is written by us and not by a person, so a wrong one is a mistake in the code. Without its values (S06-4). */
  const checked = ({ name, check }, part) => {
    if (check(part)) return part;
    const [{ instancePath, message }] = check.errors;
    throw new Error(`The part "${name}" does not fit its schema: ${instancePath || '/'} ${message}`);
  };

  return {
    /**
     * Adds a later module, at the start. publish: its part of the file for RAM:
     * { name: under "parts" in the file, schema,
     *   freeze(transaction, publish): gives the part as it is now, inside the change that publishes,
     *   complete(publish, part, { signal }): only for something slow. The job waits for it before it writes the file. Gives
     *     the whole part. It can run again after a stop of the server. seconds: the most that it gets, then "signal" ends it,
     *   notice: what the page of the run says when "complete" failed. The file then has the part as it was frozen }.
     * publish, as both get it: { sequence, at, project: { id, org_id, code }, run: its number, earlier: [{ run, sequence }]
     * of every publish that was written before, the earliest first }.
     */
    register({ publish, ...unknown }) {
      const [other] = Object.keys(unknown);
      if (other || !publish) throw new Error(`Nothing can be registered as "${other}"`);
      const { name, schema, freeze, complete, seconds = SECONDS, notice } = publish;
      if (!NAME.test(name)) throw new Error(`A part of a publish cannot have the name "${name}"`);
      if (parts.has(name)) throw new Error(`The part "${name}" is registered twice`);
      if (typeof freeze !== 'function') throw new Error(`The part "${name}" has no "freeze"`);
      if (Boolean(complete) !== Boolean(notice))
        throw new Error(`The part "${name}" needs "complete" and "notice" together`);
      const check = new Ajv({ strict: false }).compile(schema);
      parts.set(name, { name, freeze, complete, seconds, notice, check });
    },

    /** Inside the change that publishes. Gives { name: part }. */
    freeze: (transaction, publish) =>
      Object.fromEntries(
        [...parts.values()].map((part) => [part.name, checked(part, part.freeze(transaction, publish))]),
      ),

    needsSecondStep: () => [...parts.values()].some(({ complete }) => complete),

    /**
     * The second steps. Gives { parts, missing: the names of those that failed }. frozen: of freeze. It is not changed,
     * also not by a step that fails halfway.
     */
    async complete(publish, frozen, signal) {
      const missing = [];
      const done = { ...frozen };
      for (const part of parts.values()) {
        if (!part.complete || !Object.hasOwn(frozen, part.name)) continue;
        const tooLong = new AbortController();
        const given = { signal: AbortSignal.any([signal, tooLong.signal]) };
        const step = async () => part.complete(publish, structuredClone(frozen[part.name]), given);
        try {
          done[part.name] = checked(part, await withLimit(step, part.seconds * 1000)());
        } catch (error) {
          if (signal.aborted) throw error; // the server stops, and the next start does it again
          missing.push(part.name);
          log.warn('runs', 'publish_part_failed', { part: part.name, error: error.message });
        } finally {
          tooLong.abort(); // nobody waits for it any more
        }
      }
      return { parts: done, missing };
    },

    /** names: as JSON, of the publish that RAM shows. */
    noticesOf: (names) =>
      JSON.parse(names ?? '[]')
        .filter((name) => parts.has(name))
        .map((name) => ({ kind: 'warn', text: parts.get(name).notice })),
  };
}
