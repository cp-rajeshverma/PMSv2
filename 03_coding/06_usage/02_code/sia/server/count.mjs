// Counting an answer that somebody pasted (RULE-USE-01 to 10, RULE-USE-18). Tokens are estimated from the lengths.
import { createHash } from 'node:crypto';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { costOf, rowFor, tokensOf } from './calculate.mjs';
import { beginningOf, sessionOf } from './sessions.mjs';
import * as store from './store.mjs';

const NOT_STATED = 30; // characters in ten tokens (RULE-USE-09)

/** The same answer to the same prompt of a run (RULE-USE-02). Nobody can read the answer from it. */
export const markOf = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

/** projects, runs: the services of 01_project and 02_run. requireOffered: of models.mjs. newMark(): a random text. */
export function counting({ database, now, projects, runs, requireOffered, newMark }) {
  /** RULE-USE-03: undefined for a project in which nobody can work now. */
  const openProject = (code) => {
    try {
      return projects.requireApproved(code);
    } catch (error) {
      if (error instanceof Refusal) return undefined;
      throw error;
    }
  };
  /** With what is not stated there is no price, and never a cost of 0 (RULE-USE-16). */
  const calculated = (from, model, prompt, answer) => {
    const row = model ? requireOffered(model, from) : undefined;
    const perTen = row?.characters_per_ten ?? NOT_STATED;
    const tokens = { input: tokensOf(prompt, perTen), output: tokensOf(answer, perTen) };
    const price = row && rowFor(row.prices, tokens.input);
    return {
      ...{ ...tokens, cache_write: 0, cache_read: 0, per_ten: perTen },
      ...{ provider: row?.provider ?? '', model: row?.name ?? '', model_version: row?.model_version ?? '' },
      ...{ cost: price ? costOf(tokens, price) : null, price: price?.id ?? null },
    };
  };

  return {
    /**
     * Adds one estimated entry, or nothing when it is there already or the project is archived. For every stage with copy and
     * paste. person: { id }. given: { code, run: RUN-003, also an inactive one, stage, use_case: the outcome, type, subtype,
     * text: what was done, prompt: { name, basis: a text that differs when it was made from something else, characters }, answer: { content: cleaned, characters }, model: its code or null,
     * made_at: when SIA made the prompt, or undefined }.
     */
    countAnswer(person, given) {
      const { code, run, stage, use_case, type, subtype, text, prompt, answer, model, made_at: made } = given;
      const { number } = runs.placeOf(code, run);
      // A record of its own (S06-1), and no change of the work. So it has no entry in the activity log.
      database.housekeeping((transaction) => {
        const project = openProject(code);
        const mark = markOf(run, prompt.name, prompt.basis, answer.content);
        if (!project || store.hasMark(transaction, project.id, mark)) return;
        const at = timeText(now());
        const from = beginningOf(made, at);
        const last = store.lastOfPerson(transaction, {
          ...{ project: project.id, person: person.id, run: number, outcome: use_case },
        });
        store.addUsage(transaction, {
          ...{
            org: project.org_id,
            project: project.id,
            run: number,
            stage,
            type,
            subtype,
            text,
            use_case,
            from,
            to: at,
          },
          ...{
            source: 'estimated',
            requests: 1,
            ...calculated(transaction, model, prompt.characters, answer.characters),
          },
          ...{ prompt_characters: prompt.characters, answer_characters: answer.characters },
          ...{ session: sessionOf(last, from, newMark), mark, note: '', at, by: person.id },
        });
      });
    },
  };
}
