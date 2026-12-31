// Prompts and answers (BR-VIS-05, BR-VIS-07, BR-VIS-08): the prompt that a person copies, and the answer that comes back.
// SIA sends nothing (RULE-VIS-27), and neither the prompt nor the answer is stored or logged. What an answer used is counted.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { checkDraft, definitionOf, documentOf, draftIn, inputsNow, whyNoDraft } from './draft.mjs';
import { chunkOf } from './named.mjs';
import { changesSince } from './outdated.mjs';
import { chunkPrompt, inputsOfMissing, missingPrompt, sectionsIn, sectionsOf } from './prompts.mjs';
import { contentIn, NOT_LOADED, neededToAsk } from './read.mjs';
import { cleanDraft, readDraft, readMissing } from './read-answer.mjs';
import * as store from './store.mjs';
import { answerFirst } from './words.mjs';

const MISSING = 'missing';
const CORRECT = 'Correct the blocking problem first.';

/** What makes it another prompt: other answers, texts, template or project, but not the time. As a text, in one order. */
const basisOf = ({ inputs, template, configuration }) =>
  JSON.stringify([Object.entries(inputs).sort(), template, Object.entries(configuration).sort()]);

const refuse = (code, message) => {
  throw new Refusal(422, code, message);
};
const isBlocked = (checks) => checks.some(({ result }) => result === 'blocking');

/** As people count them, whatever line breaks the browser sent. */
const charactersOf = (text) => [...text.replace(/\r\n?/g, '\n')].length;

/** newMark(): 16 random characters. reading: of read.mjs. library: with rulesFor. usage: see service.mjs. */
export function asking({ database, now, projects, runs, library, usage, reading, newMark }) {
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
    const draft = draftIn(runs, { ...state, code, run });
    const why = whyNoDraft(draft, state.chunk);
    if (why) refuse(...why);
    return draft;
  };

  /** Whether there is enough to ask what is missing. first: the answer that is needed, if it is that. */
  const canAsk = ({ set, row, content }) => {
    const first = neededToAsk(set, content);
    return { ok: !first && row !== undefined, first };
  };

  /** { text, inputs, packs: with a rule in it }. */
  const forMissing = ({ template, set, content }, code) => {
    const text = missingPrompt({ template, set, content, project: projects.describe(code), mark: newMark() });
    return { text, inputs: inputsOfMissing(set, content), packs: [] }; // their rules are only in the prompts of the chunks
  };
  /** draft: of draftOf. */
  const forChunk = (state, draft, code, run) => {
    const { template, chunk } = state;
    const project = projects.describe(code);
    const packs = project.packs.map(({ id }) => id);
    const rules = library.rulesFor(packs, { stage: template.stage, artifact: template.artifact });
    const questions = runs.questionsOf(code, run, documentOf(code));
    return {
      text: chunkPrompt({
        ...draft,
        chunk,
        earlier: draft.earlierOf(chunk),
        project,
        questions,
        rules,
        mark: newMark(),
      }),
      inputs: inputsNow(draft, chunk),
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
    return { isRead: !isBlocked(checks), text: '', questions, checks: [...warnings, ...checks] };
  };
  const checkChunk = (draft, chunk, { kind, content: given, made_from }) => {
    const read = kind === 'text' ? { text: cleanDraft(given), questions: [] } : readDraft(given, sectionsIn(chunk));
    // It has to be copied again first, so nothing else is said (RULE-VIS-14).
    if (read.problem)
      return { isRead: false, text: '', questions: [], checks: [{ result: 'blocking', text: read.problem }] };
    const { text, questions, warnings } = read;
    return { isRead: true, text, questions, checks: checkDraft(draft, chunk, { text, made_from, warnings }) };
  };

  /**
   * RULE-USE-01: what the answer used, also when its text is never saved. The prompt is made again, so nothing about it has to
   * come from the page. When that is not possible any more, nothing is counted (RULE-USE-03).
   */
  const count = (person, { code, run, prompt, state, draft }, { content, made_from, model = null }) => {
    if (!draft && !canAsk(state).ok) return;
    const { text } = draft ? forChunk(state, draft, code, run) : forMissing(state, code);
    const { title, stage } = definitionOf(state.template);
    const about = draft
      ? { type: 'Draft', subtype: `Chunk ${prompt}`, text: `${title} chunk ${prompt} drafted` }
      : { type: 'Questions', subtype: 'What is missing', text: `Asked what is missing in the ${title.toLowerCase()}` };
    usage.countAnswer(person, {
      ...{ code, run, stage, use_case: title, ...about, model, made_at: made_from.at },
      prompt: { name: prompt, basis: basisOf(made_from), characters: charactersOf(text) },
      answer: { content: cleanDraft(content), characters: charactersOf(content) },
    });
  };

  return {
    /** Made from what is saved now, each time again. made_from: what the page hands back with the answer. */
    readPrompt(code, run, prompt) {
      const state = begin(code, run, prompt);
      if (state.place.why) refuse('RULE-RUN-07', state.place.why);
      const asked = canAsk(state);
      if (!state.chunk && !asked.ok) refuse('RULE-VIS-01', answerFirst([asked.first]));
      const { text, inputs, packs } = state.chunk
        ? forChunk(state, draftOf(state, code, run), code, run)
        : forMissing(state, code);
      return {
        data: {
          ...{ prompt, text, characters: charactersOf(text), packs, models: usage.modelChoices() },
          made_from: {
            at: timeText(now()),
            ...{ answers: state.row.version, inputs },
            ...{ template: state.template.revision, configuration: runs.configurationMarks(code) },
          },
        },
      };
    },

    /**
     * Reads a pasted answer, or a text that was corrected by hand, and saves no text. A pasted answer that could be read is
     * counted. given: { kind: answer or text, content, made_from, model: only for an answer, its code, null or left out }.
     */
    checkAnswer(person, code, run, prompt, given) {
      const state = begin(code, run, prompt);
      const isAnswer = given.kind === 'answer';
      if (isAnswer && given.model) usage.requireOffered(given.model);
      const draft = state.chunk && draftOf(state, code, run);
      const { isRead, ...data } = draft ? checkChunk(draft, state.chunk, given) : checkMissing(state, given);
      if (isAnswer && isRead) count(person, { code, run, prompt, state, draft }, given);
      return { data, can: { save: isBlocked(data.checks) ? { ok: false, why: CORRECT } : { ok: true } } };
    },
  };
}
