// Prompts and answers (BR-VIS-05, BR-VIS-07, BR-VIS-08): the prompt that a person copies, and the answer that comes back.
// SIA sends nothing (RULE-VIS-27), and neither the prompt nor the answer is stored or logged.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { checkDraft, documentOf, earlierOf, statesOf, whyNoDraft } from './draft.mjs';
import { chunkOf } from './named.mjs';
import { changesSince } from './outdated.mjs';
import { chunkPrompt, inputsOfChunk, inputsOfMissing, missingPrompt, sectionsIn, sectionsOf } from './prompts.mjs';
import { contentIn, NOT_LOADED, neededToAsk } from './read.mjs';
import { cleanDraft, readDraft, readMissing } from './read-answer.mjs';
import * as store from './store.mjs';
import { answerFirst } from './words.mjs';

const MISSING = 'missing';
const CORRECT = 'Correct the blocking problem first.';

const refuse = (code, message) => {
  throw new Refusal(422, code, message);
};
const isBlocked = (checks) => checks.some(({ result }) => result === 'blocking');

/** newMark(): 16 random characters. reading: of read.mjs. library: with rulesFor. */
export function asking({ database, projects, runs, library, reading, newMark }) {
  /** { set, template, place, row, content, chunk: of the template, or undefined for "missing" }. */
  const begin = (code, run, prompt) => {
    const place = runs.placeOf(code, run);
    const parts = reading.loaded();
    if (!parts) refuse('not_loaded', NOT_LOADED);
    const chunk = chunkOf(parts.template, prompt);
    if (!chunk && prompt !== MISSING) throw new Refusal(404, 'not_found', 'This prompt does not exist.');
    const row = store.findInput(database, place.id);
    return { ...parts, place, row, chunk, content: contentIn(row, parts.set) };
  };

  /** The same with the saved chunks, or the reason why this one cannot be drafted (RULE-VIS-01, RULE-VIS-13). */
  const draftOf = (state, code, run) => {
    const draft = { ...state, states: statesOf(runs, { code, run, template: state.template }) };
    const why = whyNoDraft(draft, state.chunk);
    if (why) refuse(...why);
    return draft;
  };

  /** { text, inputs, packs: with a rule in it }. */
  const forMissing = ({ template, set, row, content }, code) => {
    const first = neededToAsk(set, content);
    if (first || !row) refuse('RULE-VIS-01', answerFirst([first]));
    const text = missingPrompt({ template, set, content, project: projects.describe(code), mark: newMark() });
    return { text, inputs: inputsOfMissing(set, content), packs: [] }; // their rules are only in the prompts of the chunks
  };
  const forChunk = (state, code, run) => {
    const draft = draftOf(state, code, run);
    const { template, chunk } = draft;
    const project = projects.describe(code);
    const packs = project.packs.map(({ id }) => id);
    const rules = library.rulesFor(packs, { stage: template.stage, artifact: template.artifact });
    const parts = { ...draft, earlier: earlierOf(draft, chunk) };
    const questions = runs.questionsOf(code, run, documentOf(code));
    return {
      text: chunkPrompt({ ...parts, project, questions, rules, mark: newMark() }),
      inputs: inputsOfChunk(parts),
      packs: rules.map(({ short_name }) => short_name),
    };
  };

  const checkMissing = ({ set, template, content }, { kind, content: given, made_from }) => {
    if (kind === 'text') refuse('no_text', 'The answer to this prompt has no text that can be corrected.');
    const sections = sectionsOf(template).map(({ number }) => number);
    const { questions, checks } = readMissing(given, sections);
    const changes = isBlocked(checks) ? [] : changesSince(made_from.inputs, inputsOfMissing(set, content), template);
    const warnings = changes.map((what) => ({
      result: 'warning',
      text: `${what} changed since this prompt was made.`,
    }));
    return { text: '', questions, checks: [...warnings, ...checks] };
  };
  const checkChunk = (draft, { kind, content: given, made_from }) => {
    const { chunk } = draft;
    const read = kind === 'text' ? { text: cleanDraft(given), questions: [] } : readDraft(given, sectionsIn(chunk));
    // It has to be copied again first, so nothing else is said (RULE-VIS-14).
    if (read.problem) return { text: '', questions: [], checks: [{ result: 'blocking', text: read.problem }] };
    const { text, questions, warnings } = read;
    return { text, questions, checks: checkDraft(draft, chunk, { text, made_from, warnings }) };
  };

  return {
    /** Made from what is saved now, each time again. made_from: what the page hands back with the answer. */
    readPrompt(code, run, prompt) {
      const state = begin(code, run, prompt);
      if (state.place.why) refuse('RULE-RUN-07', state.place.why);
      const { text, inputs, packs } = state.chunk ? forChunk(state, code, run) : forMissing(state, code);
      return {
        data: {
          ...{ prompt, text, characters: [...text].length, packs },
          made_from: {
            ...{ answers: state.row.version, inputs },
            ...{ template: state.template.revision, configuration: runs.configurationMarks(code) },
          },
        },
      };
    },

    /**
     * Reads a pasted answer, or a text that was corrected by hand, and saves nothing. given: { kind: answer or text, content,
     * made_from }.
     */
    checkAnswer(code, run, prompt, given) {
      const state = begin(code, run, prompt);
      const data = state.chunk ? checkChunk(draftOf(state, code, run), given) : checkMissing(state, given);
      return { data, can: { save: isBlocked(data.checks) ? { ok: false, why: CORRECT } : { ok: true } } };
    },
  };
}
