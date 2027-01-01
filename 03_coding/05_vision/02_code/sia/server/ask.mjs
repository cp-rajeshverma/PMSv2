// Prompts and answers (BR-VIS-05, BR-VIS-07, BR-VIS-08): the prompt that a person copies, and the answer that comes back.
// This module sends nothing (RULE-VIS-27), and neither the prompt nor the answer is stored or logged here. What a pasted answer
// used is counted. 08_configuration asks a model with the same prompt.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { checkDraft, definitionOf, documentOf, draftIn, inputsNow, whyNoDraft } from './draft.mjs';
import { SAVE_FEATURE } from './features.mjs';
import { chunkOf } from './named.mjs';
import { changedTemplate, changesSince, ownerOf } from './outdated.mjs';
import { chunkPrompt, inputsOfMissing, missingPrompt, sectionsIn, sectionsOf } from './prompts.mjs';
import { contentIn, NOT_LOADED, neededToAsk, VISION } from './read.mjs';
import { cleanDraft, readDraft, readMissing } from './read-answer.mjs';
import * as store from './store.mjs';
import { answerFirst } from './words.mjs';

const MISSING = 'missing';
const NO_WRITER = 'You cannot write here, so SIA cannot ask a model for you. Ask a project admin.';
const CORRECT = 'Correct the blocking problem first.';
/** How the prompt is called that is made with a draft of the template (RULE-CFG-50): B-trial, of an own template B-own-trial. */
const TRIAL = '-trial';
const OWN_TRIAL = `-own${TRIAL}`;
const isTrial = (prompt) => prompt.endsWith(TRIAL);
const isOwnTrial = (prompt) => prompt.endsWith(OWN_TRIAL);
const withoutTrial = (prompt) => prompt.slice(0, isOwnTrial(prompt) ? -OWN_TRIAL.length : -TRIAL.length);

/** What makes it another prompt: other answers, texts, template or project, but not the time. As a text, in one order. */
const basisOf = ({ inputs, template, template_of: of = 'platform', configuration }) =>
  JSON.stringify([
    Object.entries(inputs).sort(),
    of === 'platform' ? template : `${of} ${template}`, // as it was before a project could have its own
    Object.entries(configuration).sort(),
  ]);

const refuse = (code, message) => {
  throw new Refusal(422, code, message);
};
const isBlocked = (checks) => checks.some(({ result }) => result === 'blocking');

/** As people count them, whatever line breaks the browser sent. */
const charactersOf = (text) => [...text.replace(/\r\n?/g, '\n')].length;

/** What the usage says about a prompt. chunk: its code, or undefined for what is missing. */
const aboutOf = (template, chunk) => {
  const { title, stage } = definitionOf(template);
  return {
    ...{ stage, use_case: title },
    ...(chunk
      ? { type: 'Draft', subtype: `Chunk ${chunk}`, text: `${title} chunk ${chunk} drafted` }
      : { type: 'Questions', subtype: 'What is missing', text: `Asked what is missing in the ${title.toLowerCase()}` }),
  };
};

/** The same for a prompt that only tries a draft of the template. */
const aboutTrial = (template, chunk) => {
  const { title } = definitionOf(template);
  const what = chunk ? `chunk ${chunk}` : 'what is missing';
  return {
    ...aboutOf(template, chunk),
    subtype: 'Tried a template',
    text: `${title}, ${what}: tried a draft of the template`,
  };
};

/** newMark(): 16 random characters. reading: of read.mjs. library: with rulesFor, draftOf, mayTry. usage, isAnswerOf: see service.mjs. */
export function asking({ database, now, access, projects, runs, library, usage, isAnswerOf, reading, newMark }) {
  /** { set, template, place, row, content, chunk: of the template, or undefined for "missing" }. parts: a draft of the library. */
  const begin = (code, run, prompt, given) => {
    const place = runs.placeOf(code, run);
    const parts = given ?? reading.loaded(place.project_id);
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
    const rules = library.rulesFor(state.place.project_id, packs, {
      stage: template.stage,
      artifact: template.artifact,
    });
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
    const changes = isBlocked(checks)
      ? []
      : [
          ...changesSince(made_from.inputs, inputsOfMissing(set, content), template),
          ...changedTemplate(made_from, template),
        ];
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
    usage.countAnswer(person, {
      ...{ code, run, ...aboutOf(state.template, state.chunk?.code), model, made_at: made_from.at },
      prompt: { name: prompt, basis: basisOf(made_from), characters: charactersOf(text) },
      answer: { content: cleanDraft(content), characters: charactersOf(content) },
    });
  };

  /**
   * Made from what is saved now, each time again: { state, text, characters, packs, made_from }. parts: see begin. anyRun: also
   * with the answers of a run in which nobody can work any more, because nothing is saved there.
   */
  const make = (code, run, prompt, { parts, anyRun = false } = {}) => {
    const state = begin(code, run, prompt, parts);
    if (state.place.why && !anyRun) refuse('RULE-RUN-07', state.place.why);
    const asked = canAsk(state);
    if (!state.chunk && !asked.ok) refuse('RULE-VIS-01', answerFirst([asked.first]));
    const { text, inputs, packs } = state.chunk
      ? forChunk(state, draftOf(state, code, run), code, run)
      : forMissing(state, code);
    const made_from = {
      at: timeText(now()),
      ...{ answers: state.row.version, inputs },
      ...{ template: state.template.revision, template_of: ownerOf(state.template) },
      configuration: runs.configurationMarks(code),
    };
    return { state, text, characters: charactersOf(text), packs, made_from };
  };

  return {
    /** made_from: what the page hands back with the answer. */
    readPrompt(code, run, prompt) {
      const { text, characters, packs, made_from } = make(code, run, prompt);
      return { data: { prompt, text, characters, packs, models: usage.modelChoices(), made_from } };
    },

    /**
     * For 08_configuration, which sends the prompts of every stage. The same prompt as readPrompt gives, with the same
     * refusals, and first whether this person may write here now (RULE-CFG-29, RULE-CFG-30). Also inside a change.
     */
    prompts: {
      ...{ name: VISION, stage: 0 },
      /** The codes of the chunks that have a prompt. Empty while the library is not loaded. */
      chunks: () => reading.loaded()?.template.chunks.map(({ code }) => code) ?? [],
      /** What a person reads about a prompt: "One of your calls is still running, for chunk B of the vision." */
      titleOf(prompt) {
        const name = isTrial(prompt) ? withoutTrial(prompt) : prompt;
        const title = name === MISSING ? 'what is missing in the vision' : `chunk ${name} of the vision`;
        if (!isTrial(prompt)) return title;
        return `${title}, with a draft of ${isOwnTrial(prompt) ? 'the own template of the project' : 'its template'}`;
      },
      /** Whoever changes a template tries it, without writing anything in the run. */
      mayWrite: (person, code, prompt) =>
        isTrial(prompt)
          ? library.mayTry(person, code, { own: isOwnTrial(prompt) })
          : access.mayUse(person.id, SAVE_FEATURE, projects.findProject(code)),
      isTrial,
      /**
       * { kind: questions or draft, chunk: its code or null, text, characters, made_from, about: for the usage }. trial: of a
       * prompt like B-trial, the version of the draft that the page showed, or null for the draft of now.
       */
      promptFor(person, { code, run, prompt, trial = null }) {
        runs.placeOf(code, run); // a run that is not there is said before a role that is missing
        if (isTrial(prompt)) {
          const given = { code, version: trial ?? undefined, own: isOwnTrial(prompt) };
          const parts = library.draftOf(person, VISION, given);
          const { state, text, characters, made_from: from } = make(code, run, withoutTrial(prompt), { parts });
          const made_from = { ...from, draft: parts.version };
          const chunk = state.chunk?.code;
          return {
            ...{ kind: chunk ? 'draft' : 'questions', chunk: chunk ?? null, text, characters, made_from },
            about: aboutTrial(state.template, chunk),
          };
        }
        if (!access.mayUse(person.id, SAVE_FEATURE, projects.findProject(code)))
          throw new Refusal(403, 'not_allowed', NO_WRITER);
        const { state, text, characters, made_from } = make(code, run, prompt);
        const chunk = state.chunk?.code;
        return {
          ...{ kind: chunk ? 'draft' : 'questions', chunk: chunk ?? null, text, characters, made_from },
          about: aboutOf(state.template, chunk),
        };
      },

      /** For a page that tries a draft by copying. own: a draft of the own template of this project. Gives { prompt: its name for a call, text, characters, made_from }. Any run. */
      tryPrompt(person, { code, run, prompt, version, own }) {
        const parts = library.draftOf(person, VISION, { code, version, own });
        const { text, characters, made_from } = make(code, run, prompt, { parts, anyRun: true });
        return {
          ...{ prompt: `${VISION}/${prompt}${own ? OWN_TRIAL : TRIAL}`, text, characters },
          made_from: { ...made_from, draft: parts.version }, // so an answer never counts for a later draft
        };
      },
      /** The checks of an answer to it: { isRead, checks }. Saves nothing, and counts nothing: a call was counted already. */
      checkTrial(person, { code, run, prompt, version, own, content, made_from }) {
        const parts = library.draftOf(person, VISION, { code, version, own });
        const state = begin(code, run, prompt, parts);
        const given = { kind: 'answer', content, made_from };
        const { isRead, checks } = state.chunk
          ? checkChunk(draftOf(state, code, run), state.chunk, given)
          : checkMissing(state, given);
        return { isRead, checks };
      },
    },

    /**
     * Reads a pasted answer, or a text that was corrected by hand, and saves no text. A pasted answer that could be read is
     * counted. given: { kind: answer or text, content, made_from, model: only for an answer, its code, null or left out, call: the
     * call of SIA that gave the answer, null or left out }. What a call used is counted already, and its model is known.
     */
    checkAnswer(person, code, run, prompt, given) {
      const state = begin(code, run, prompt);
      const isAnswer = given.kind === 'answer';
      const { call } = given;
      if (isAnswer && !call && given.model) usage.requireOffered(given.model);
      const draft = state.chunk && draftOf(state, code, run);
      const { isRead, ...data } = draft ? checkChunk(draft, state.chunk, given) : checkMissing(state, given);
      // A changed answer is a pasted one, of a model that nobody named.
      if (isAnswer && isRead && !(call && isAnswerOf(person, code, call, given.content)))
        count(person, { code, run, prompt, state, draft }, call ? { ...given, model: null } : given);
      return { data, can: { save: isBlocked(data.checks) ? { ok: false, why: CORRECT } : { ok: true } } };
    },
  };
}
