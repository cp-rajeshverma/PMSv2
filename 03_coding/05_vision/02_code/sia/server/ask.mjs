// Asking for what is missing (BR-VIS-05, BR-VIS-08): the prompt that a person copies, and the answer that comes back. SIA
// sends nothing (RULE-VIS-27), and neither the prompt nor the answer is stored or logged.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { inputsOfMissing, missingPrompt, sectionsOf } from './prompts.mjs';
import { answerFirst, contentIn, NOT_LOADED, neededToAsk } from './read.mjs';
import { readMissing } from './read-answer.mjs';
import * as store from './store.mjs';

const MISSING = 'missing';
const SINCE = 'changed since this prompt was made.';
const CORRECT = 'Correct the blocking problem first.';

const refuse = (code, message) => {
  throw new Refusal(422, code, message);
};

/** What changed since a prompt was made, in words for people. Both: of inputsOfMissing. */
function changesSince(earlier, now) {
  const ids = [...new Set([...Object.keys(earlier), ...Object.keys(now)])].filter((id) => earlier[id] !== now[id]);
  const questions = ids.filter((id) => /^Q/.test(id)).sort();
  return [
    questions.length > 0 && `The answers to ${questions.join(', ').replace(/, (?=[^,]*$)/, ' and ')} ${SINCE}`,
    ids.some((id) => /^LA-/.test(id)) && `What was answered later ${SINCE}`,
    ids.includes('volumes') && `The volumes ${SINCE}`,
  ].filter(Boolean);
}

/** newMark(): 16 random characters. reading: of read.mjs. */
export function asking({ database, projects, runs, reading, newMark }) {
  /** The prompts of the chunks are not built yet, so they are not there. */
  const begin = (code, run, prompt) => {
    const place = runs.placeOf(code, run);
    if (prompt !== MISSING) throw new Refusal(404, 'not_found', 'This prompt does not exist.');
    const parts = reading.loaded();
    if (!parts) refuse('not_loaded', NOT_LOADED);
    const row = store.findInput(database, place.id);
    return { ...parts, place, row, content: contentIn(row, parts.set) };
  };

  return {
    /** Made from what is saved now, each time again. made_from: what the page hands back with the answer. */
    readPrompt(code, run, prompt) {
      const { set, template, place, row, content } = begin(code, run, prompt);
      if (place.why) refuse('RULE-RUN-07', place.why);
      const first = neededToAsk(set, content);
      if (first || !row) refuse('RULE-VIS-01', answerFirst([first]));
      const text = missingPrompt({ template, set, content, project: projects.describe(code), mark: newMark() });
      return {
        data: {
          ...{ prompt, text, characters: [...text].length },
          packs: [], // their rules are only in the prompts of the chunks
          made_from: {
            ...{ answers: row.version, inputs: inputsOfMissing(set, content) },
            ...{ template: template.revision, configuration: runs.configurationMarks(code) },
          },
        },
      };
    },

    /** Reads a pasted answer and saves nothing. given: { kind: answer or text, content, made_from }. */
    checkAnswer(code, run, prompt, { kind, content: given, made_from }) {
      const { set, template, content } = begin(code, run, prompt);
      if (kind === 'text') refuse('no_text', 'The answer to this prompt has no text that can be corrected.');
      const sections = sectionsOf(template).map(({ number }) => number);
      const { questions, checks } = readMissing(given, sections);
      const isBlocked = checks.some(({ result }) => result === 'blocking');
      const changes = isBlocked ? [] : changesSince(made_from.inputs, inputsOfMissing(set, content));
      return {
        data: {
          ...{ text: '', questions },
          checks: [...changes.map((text) => ({ result: 'warning', text })), ...checks],
        },
        can: { save: isBlocked ? { ok: false, why: CORRECT } : { ok: true } },
      };
    },
  };
}
