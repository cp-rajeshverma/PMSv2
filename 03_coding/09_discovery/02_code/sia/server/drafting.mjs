// What drafting has in common for the plan, a journey and a mockup: the prompt, the answer that comes back, a correction by hand, the save, and
// answers to questions. This module sends nothing. 08_configuration asks a model with the same prompt. Neither prompt nor answer is logged.
import {
  cleanDraft,
  LONGEST_ANSWER,
  LONGEST_QUESTION,
  readDraft,
} from '../../../../00_foundation/02_code/packages/answer.mjs';
import { sectionsIn } from '../../../../00_foundation/02_code/packages/chunk-text.mjs';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import {
  basisOf,
  changedTemplate,
  charactersOf,
  isOwnTrial,
  isTrial,
  ownerOf,
  trialOf,
  trialTitle,
  withoutTrial,
} from '../../../../00_foundation/02_code/packages/prompt.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, cleanText, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';
import { revisionNumber } from '../../../../00_foundation/02_code/packages/words.mjs';
import { refuse, STAGE, wrongInput } from './begin.mjs';
import { JOURNEY_FEATURE } from './features.mjs';
import { inputsOfPart, warningsOfChange } from './journey-prompts.mjs';
import { changedSince, madeFromSaved, notThere } from './journey-read.mjs';
import { allowed } from './read.mjs';
import * as store from './store.mjs';
import { countOf } from './words.mjs';

const ANSWERS = 'chunk_answers_save';
export const DRAFT_ACTIONS = [{ action: ANSWERS, area: 'stage' }];
const AGAIN = 'Make the prompt again.';
const NO_WRITER = 'You cannot write here, so SIA cannot ask a model for you. Ask a project admin.';
const UNKNOWN_PROMPT = `It is not known which prompt this text was made with. ${AGAIN}`;
const isBlocked = (checks) => checks.some(({ result }) => result === 'blocking');
const SAVED_ALREADY = new Error('These answers are saved already');

/** What the usage says about a prompt. name: the code of the chunk. */
const aboutOf = (template, name, isTried) => ({
  ...{ stage: STAGE, use_case: template.name, type: 'Draft' },
  ...(isTried
    ? { subtype: 'Tried a template', text: `${template.name}, chunk ${name}: tried a draft of the template` }
    : { subtype: `Chunk ${name}`, text: `${template.name} chunk ${name} drafted` }),
});

/**
 * given: base: of beginning, read: of journeyReading, and the others, see service.mjs.
 * kind: what the plan with the journeys has in its own way, and the mockups in theirs:
 * - everything of kinds.mjs
 * - promptText(found, { project, questions, rules, mark }). codes, codeOf(part): for the rules that choose a model. titleOf(name)
 * - check(found, { text, changes, warnings, isOther, own }): { checks, ...more }
 * - changesBy(found, text, more), preview(person, found, more): as in the contract
 * - definition(found), list(found, more): of saveChunk. before(found), after(transaction, { found, more, before }): what the save does to others
 */
export function drafting(given, kind) {
  const { database, now, access, projects, runs, library, usage, isAnswerOf, newMark, base, read } = given;
  const { begin, changedBy } = base;

  /**
   * Everything about one part as it is saved now: { place, template, chunk: of it, state, part }. draft: of the template, or left out.
   * source: the database or a transaction.
   */
  const needed = (code, run, name, { draft, source } = {}) => {
    const place = runs.placeOf(code, run);
    const template = draft ?? read.templateOf(kind, place.project_id);
    if (!template) refuse('not_loaded', kind.notLoaded);
    const state = read.stateOf(code, run, place, source);
    const part = kind.partOf(state, name);
    if (!part) throw notThere();
    const why = kind.whyNoPart(state, part);
    if (why) refuse(...why); // RULE-DIS-14, RULE-DIS-25, RULE-DIS-28
    return { place, template, chunk: kind.chunkOf(template, name), state, part };
  };

  /** { text, inputs, packs: with a rule in it }. */
  const promptOf = (found) => {
    const { place, template, state, part } = found;
    const project = projects.describe(place.code);
    const rules = library.rulesFor(
      place.project_id,
      project.packs.map(({ id }) => id),
      { stage: template.stage, artifact: template.artifact },
    );
    const questions = runs.questionsOf(place.code, place.run, kind.document(place.code));
    return {
      text: kind.promptText(found, { project, questions, rules, mark: newMark() }),
      inputs: inputsOfPart({ ...state, ...part }),
      packs: rules.map(({ short_name }) => short_name),
    };
  };
  const withPlace = (found, code, run) => ({ ...found, place: { ...found.place, code, run } });

  /** Made from what is saved now, each time again. anyRun: also of a run in which nobody can work any more. */
  const make = (code, run, name, { draft, anyRun = false } = {}) => {
    const found = withPlace(needed(code, run, name, { draft }), code, run);
    if (found.place.why && !anyRun) refuse('RULE-DIS-02', found.place.why);
    const { text, inputs, packs } = promptOf(found);
    const made_from = {
      ...{ inputs, template: found.template.revision, template_of: ownerOf(found.template) },
      ...{ configuration: runs.configurationMarks(code), at: timeText(now()) },
    };
    return { ...found, text, characters: charactersOf(text), packs, made_from };
  };

  /**
   * RULE-DIS-05: what makes this the answer to other words, of "words" of the kind. A correction by hand of a text that was saved keeps what it was
   * made with (RULE-DIS-39), so nothing does. Its made_from has no time, and that of a prompt has one. answer: answer, text or undefined.
   */
  const otherWords = (ids, { made_from, answer }) =>
    answer !== 'answer' && made_from.at === undefined
      ? []
      : kind.words.filter(({ id, isRefused }) => isRefused && ids.includes(id));
  const otherText = ({ what, whatOf = what }, name) => `${whatOf(name)} changed since this prompt was made. ${AGAIN}`;

  /** What people wrote themselves. An AI tool that they name is a part of the application. */
  const ownWords = ({ requirements, answers }) =>
    [...requirements.map(({ text }) => text), ...answers.map(({ answer }) => answer)].join('\n');

  /** The checks of a text against everything that is saved now: { checks, ...more }. */
  const examine = (found, { text, made_from, warnings = [], answer }) => {
    const { state, part, template } = found;
    const ids = changedSince(state, part, made_from);
    const other = otherWords(ids, { made_from, answer });
    const changes = [
      ...warningsOfChange(ids),
      ...kind.words.filter((one) => ids.includes(one.id) && !other.includes(one)).map(({ what }) => what(part.name)),
      ...changedTemplate(made_from, template),
    ].map((what) => `${what} changed since the prompt of this text was made.`);
    return kind.check(found, {
      text,
      changes,
      warnings,
      own: ownWords(part),
      isOther: other.map((one) => otherText(one, part.name)),
    });
  };

  /** given: { kind: answer or text, content, made_from }. Gives { isRead, text, questions, checks, more }. */
  const readAnswer = (found, { kind: answer, content, made_from }) => {
    const pasted =
      answer === 'text'
        ? { text: cleanDraft(content), questions: [], warnings: [] }
        : readDraft(content, sectionsIn(found.chunk));
    // It has to be copied again first, so nothing else is said.
    if (pasted.problem)
      return { isRead: false, text: '', questions: [], checks: [{ result: 'blocking', text: pasted.problem }] };
    const { text, questions, warnings } = pasted;
    const { checks, ...more } = examine(found, { text, made_from, warnings, answer });
    return { isRead: true, text, questions, checks, more: { ...more, text } };
  };

  /** RULE-USE-01: what the answer used, also when its text is never saved. */
  const count = (person, found, { content, made_from, model = null }) => {
    const { code, run } = found.state;
    const { name } = found.part;
    const { text } = promptOf(found);
    usage.countAnswer(person, {
      ...{ code, run, ...aboutOf(found.template, name, false), model, made_at: made_from.at },
      prompt: { name, basis: basisOf(made_from), characters: charactersOf(text) },
      answer: { content: cleanDraft(content), characters: charactersOf(content) },
    });
  };

  /** What a prompt was made from comes back from the page. What SIA never had was not made by it. */
  const checkMadeFrom = ({ template_of: of, template, inputs }, { run }) => {
    const about = { own: of === 'project', revision: revisionNumber(template) };
    const isKnown = Object.keys(inputs).length > 0 && library.hadTemplate(kind.id, run.project.id, about);
    if (!isKnown) refuse('unknown_prompt', UNKNOWN_PROMPT);
  };
  const rowOf = (transaction, { run, stamp }, chunk) => {
    const found = store.findDraft(transaction, run.id, chunk);
    if (found) return found;
    store.addDraft(transaction, { ...stamp, project: run.project.id, run: run.id, chunk });
    return store.findDraft(transaction, run.id, chunk);
  };
  /** RULE-DIS-05: who was faster with an answer. An earlier journey has no name here: its entry in the log says who. */
  const refuseOther = (transaction, found, made_from, { person, run }) => {
    const { name } = found.part;
    const [first] = otherWords(changedSince(found.state, found.part, made_from), { made_from });
    if (!first) return;
    const row = first.id === 'answers' && store.findDraft(transaction, run.id, name);
    if (row) throw changedBy(row, person, `changed the answers about ${name}`);
    throw new Refusal(409, 'changed', `${otherText(first, name)} Nothing was saved.`);
  };

  return {
    readPrompt(code, run, name) {
      const { text, characters, packs, made_from } = make(code, run, name);
      return { data: { chunk: name, text, characters, packs, models: usage.modelChoices(), made_from } };
    },

    /**
     * Saves no text. A pasted answer that could be read is counted. given: as in the contract { kind, content, made_from, model, call }.
     */
    checkAnswer(person, code, run, name, answer) {
      const { kind: what, call, model } = answer;
      const isAnswer = what === 'answer';
      const found = withPlace(needed(code, run, name), code, run);
      if (isAnswer && !call && model) usage.requireOffered(model);
      const { isRead, text, questions, checks, more } = readAnswer(found, answer);
      // A changed answer is a pasted one, of a model that nobody named.
      if (isAnswer && isRead && !(call && isAnswerOf(person, code, call, answer.content)))
        count(person, found, call ? { ...answer, model: null } : answer);
      const wrong = checks.filter(({ result }) => result === 'blocking').length;
      const why = wrong > 0 ? `Correct ${countOf(wrong, 'blocking problem')} before saving.` : undefined;
      return {
        data: {
          ...{ text, checks, questions, changes: isBlocked(checks) ? [] : kind.changesBy(found, text, more) },
          preview: isRead ? kind.preview(person, found, more) : null,
        },
        can: { save: allowed(found.place.why ?? why) },
      };
    },

    /**
     * Saves the text, with the questions that stay open. given: as in the contract { as, seen, text, made_from, open_questions }. Everything is
     * checked again (RULE-DIS-38).
     */
    save(person, code, run, name, { as, seen, text: typed, made_from, open_questions }) {
      const text = cleanDraft(typed);
      runs.change((transaction) => {
        const work = begin(transaction, person, code, run, JOURNEY_FEATURE);
        const where = { run, document: kind.document(code), chunk: name };
        // First, because what the text is checked against can be another one since it was saved.
        const sent = { ...where, text, as, seen, built_with: made_from.configuration };
        runs.endRepeat(transaction, work.person, code, sent);
        const found = withPlace(needed(code, run, name, { source: transaction }), code, run);
        checkMadeFrom(made_from, work);
        refuseOther(transaction, found, made_from, work);
        const { checks, ...more } = examine(found, { text, made_from });
        const wrong = checks.find(({ result }) => result === 'blocking');
        if (wrong) refuse('RULE-DIS-38', `Nothing was saved, because the text has a problem. ${wrong.text}`);
        const numbers = sectionsIn(found.chunk).map(({ number }) => number);
        // A part without sections has questions without one.
        const other = open_questions.find(({ section }) => !(numbers.length > 0 ? numbers : ['']).includes(section));
        if (other) refuse('unknown_section', `${name} has no section ${other.section}. Load the page again.`);

        const before = kind.before(found);
        const chunks = kind.list(found, more);
        runs.saveChunk(transaction, work.person, code, {
          ...sent,
          definition: kind.definition(found),
          ...(chunks ? { chunks } : {}),
        });
        // A repeat has ended the change here, so nothing below is written a second time.
        const questions = open_questions.map(({ question, ...one }) => ({ ...one, text: question }));
        runs.addQuestions(transaction, work.person, code, { ...where, questions });
        rowOf(transaction, work, name);
        store.setDraft(transaction, {
          ...{ ...work.stamp, run: work.run.id, chunk: name, marks: JSON.stringify(made_from.inputs) },
          ...{ template: revisionNumber(made_from.template), of: made_from.template_of },
        });
        kind.after(transaction, { found, more, before });
      });
      return read.readChunk(person, code, run, name, kind);
    },

    /** Answers to questions about one part, for its next prompt. given: { version, answers: all of them }. They mark no text. */
    saveAnswers(person, code, run, name, { version, answers }) {
      const all = answers.map(({ question, answer }) => ({
        question: cleanLine(cleanText(question).replaceAll('\n', ' ')),
        answer: cleanText(answer),
      }));
      const wrong = {};
      all.forEach(({ question, answer }, index) => {
        if (!saysSomething(question) || [...question].length > LONGEST_QUESTION)
          wrong[`answers.${index}.question`] = 'This question cannot be read.';
        if (answer === '' || [...answer].length > LONGEST_ANSWER)
          wrong[`answers.${index}.answer`] = 'Write an answer of up to 2,000 characters.';
      });
      if (Object.keys(wrong).length > 0) wrongInput(wrong);
      const saved = JSON.stringify(all);
      try {
        database.change((transaction) => {
          const work = begin(transaction, person, code, run, JOURNEY_FEATURE);
          const { part } = needed(code, run, name, { source: transaction });
          const earlier = store.findDraft(transaction, work.run.id, name);
          const seen = earlier?.version ?? 0;
          // Only the answer to the first request was lost (S03-4).
          if (seen === version + 1 && earlier.changed_by === person.id && earlier.answers === saved)
            throw SAVED_ALREADY;
          if (seen !== version) throw changedBy(earlier, work.person, `changed the answers about ${name}`);
          rowOf(transaction, work, name);
          store.setAnswers(transaction, { ...work.stamp, run: work.run.id, chunk: name, answers: saved });
          const known = part.answers.map((one) => JSON.stringify(one));
          const fresh = all.filter((one) => !known.includes(JSON.stringify(one))).length;
          const isMore = fresh > 0 && all.length === known.length + fresh;
          const what = fresh === 1 ? 'a question' : countOf(fresh, 'question');
          work.write({
            action: ANSWERS,
            text: isMore ? `answered ${what} about ${name}` : `changed the answers about ${name}`,
          });
        });
      } catch (error) {
        if (error !== SAVED_ALREADY) throw error;
      }
      return read.readChunk(person, code, run, name, kind);
    },

    /**
     * For 10_review: the checks of the saved text of one part against everything that is saved now, as its page shows them:
     * [{ result, text }]. Refuses when they cannot be made. Also inside a change.
     */
    checksOf({ code, run, chunk: name }) {
      const found = withPlace(needed(code, run, name), code, run);
      const saved = runs.readChunk(code, run, kind.document(code), name);
      const made_from = saved && madeFromSaved(found.state.drafts.get(name), saved);
      if (!made_from) throw notThere();
      return examine(found, { text: saved.text, made_from, answer: 'text' }).checks;
    },

    /**
     * For 08_configuration, which sends the prompts of every stage. The same prompt as readPrompt gives, with the same refusals, and
     * first whether this person may write here now (RULE-CFG-29, RULE-CFG-30). Also inside a change.
     */
    prompts: {
      ...{ name: kind.id, stage: STAGE },
      /** For the rules of "Models and routing". Empty while the library is not loaded. */
      chunks: () => (read.templateOf(kind) ? kind.codes : []),
      titleOf(prompt) {
        const title = kind.titleOf(isTrial(prompt) ? withoutTrial(prompt) : prompt);
        return isTrial(prompt) ? `${title}, ${trialTitle(prompt)}` : title;
      },
      mayWrite: (person, code, prompt) =>
        isTrial(prompt)
          ? library.mayTry(person, code, { own: isOwnTrial(prompt) })
          : access.mayUse(person.id, JOURNEY_FEATURE, projects.findProject(code)),
      isTrial,
      /** As in 05_vision. chunk: one of its codes, for choosing a model. */
      promptFor(person, { code, run, prompt, trial = null }) {
        runs.placeOf(code, run); // a run that is not there is said before a role that is missing
        const shown = ({ text, characters, made_from, template, part }, isTried) => ({
          ...{ kind: 'draft', chunk: kind.codeOf(part), text, characters, made_from },
          about: aboutOf(template, part.name, isTried),
        });
        if (isTrial(prompt)) {
          const about = { code, version: trial ?? undefined, own: isOwnTrial(prompt) };
          const { template, version } = library.draftOf(person, kind.id, about);
          const made = make(code, run, withoutTrial(prompt), { draft: template });
          return shown({ ...made, made_from: { ...made.made_from, draft: version } }, true);
        }
        if (!access.mayUse(person.id, JOURNEY_FEATURE, projects.findProject(code)))
          throw new Refusal(403, 'not_allowed', NO_WRITER);
        return shown(make(code, run, prompt), false);
      },
      /** For a page that tries a draft by copying. Any run. */
      tryPrompt(person, { code, run, prompt, version, own }) {
        const draft = library.draftOf(person, kind.id, { code, version, own });
        const { text, characters, made_from } = make(code, run, prompt, { draft: draft.template, anyRun: true });
        return {
          ...{ prompt: `${kind.id}/${trialOf(prompt, own)}`, text, characters },
          made_from: { ...made_from, draft: draft.version }, // so an answer never counts for a later draft
        };
      },
      /** The checks of an answer to it: { isRead, checks }. Saves nothing, and counts nothing. */
      checkTrial(person, { code, run, prompt, version, own, content, made_from }) {
        const { template } = library.draftOf(person, kind.id, { code, version, own });
        const found = withPlace(needed(code, run, prompt, { draft: template }), code, run);
        const { isRead, checks } = readAnswer(found, { kind: 'answer', content, made_from });
        return { isRead, checks };
      },
    },
  };
}
