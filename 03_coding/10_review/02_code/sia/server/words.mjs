// What reviews say in the same words in several places.
import { inSentence } from '../../../../00_foundation/02_code/packages/words.mjs';

export const VALIDATED = 'validated';
export const SENT_BACK = 'sent_back';
export const IN_REVIEW = 'in_review';
/** The statuses in which the newest request of a chunk counts. */
export const COUNTS = [IN_REVIEW, VALIDATED];

/** "Vision chunk C". document: with its title. */
export const titleOf = ({ title }, chunk) => `${title} chunk ${chunk}`;

/** Why the checks of a stage cannot be made, from its refusal. */
export const noChecksText = ({ code, message }) =>
  code === 'not_loaded'
    ? 'The checks cannot be made, because the questions and prompts are not loaded. A platform admin imports the library first.'
    : `The checks cannot be made. ${message}`;

/**
 * The end of a sentence about a decision, in SIA and in RAM: { text, ramText }. role: its name. person: who decided, when somebody
 * else entered it, or ''. RAM gets no name then, and no sentence that looks like a decision in the own role.
 */
export function endingOf(role, person) {
  const name = inSentence(role);
  if (person === '') return { text: `as ${name}`, ramText: `by the ${name}` };
  return { text: `for the ${name}, ${person}`, ramText: `for the ${name}` };
}
