// Drafting and saving the plan and the journeys (BR-DIS-08 to BR-DIS-10): the prompt, the answer that comes back, a correction by hand, and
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
import { revisionNumber, revisionText } from '../../../../00_foundation/02_code/packages/words.mjs';
import { refuse, STAGE, wrongInput } from './begin.mjs';
import { JOURNEY_FEATURE } from './features.mjs';
import { checksOfJourney, checksOfPlan } from './journey-checks.mjs';
import { inputsOfPart, journeyPrompt, warningsOfChange } from './journey-prompts.mjs';
import { changedSince, JOURNEYS, NOT_LOADED, notThere } from './journey-read.mjs';
import {
  chunkFor,
  chunksOfMockups,
  chunksOfPlan,
  definitionOf,
  journeysDocument,
  mockupsDocument,
  PLAN,
  partOf,
  textsOf,
} from './journey-state.mjs';
import { readJourney } from './journey-texts.mjs';
import { allowed } from './read.mjs';
import * as store from './store.mjs';
import { countOf } from './words.mjs';

const ANSWERS = 'chunk_answers_save';
export const JOURNEY_ACTIONS = [{ action: ANSWERS, area: 'stage' }];
const EACH = 'JOURNEY'; // for the rules that choose a model: they cannot know every journey
const AGAIN = 'Make the prompt again.';
const NO_WRITER = 'You cannot write here, so SIA cannot ask a model for you. Ask a project admin.';
const UNKNOWN_PROMPT = `It is not known which prompt this text was made with. ${AGAIN}`;
const isBlocked = (checks) => checks.some(({ result }) => result === 'blocking');
const SAVED_ALREADY = new Error('These answers are saved already');

/** What the usage says about a prompt. name: PLAN or the code of the journey. */
const aboutOf = (template, name, isTried) => ({
  ...{ stage: STAGE, use_case: template.name, type: 'Draft' },
  ...(isTried
    ? { subtype: 'Tried a template', text: `${template.name}, chunk ${name}: tried a draft of the template` }
    : { subtype: `Chunk ${name}`, text: `${template.name} chunk ${name} drafted` }),
});

/** The same prompt made both, whatever the order of its inputs. */
const isSamePrompt = (one, other) => basisOf(one) === basisOf(other);

/** base: of beginning. read: of journeyReading. marks: of marking. The others: see service.mjs. */
export function journeys(given) {
  const { database, now, access, projects, runs, library, usage, isAnswerOf, newMark, base, read, marks } = given;
  const { begin, changedBy } = base;

  /**
   * Everything about one part as it is saved now: { place, template, chunk: of it, state, part }. draft: of the template, or left out. name:
   * PLAN or the code of a journey. source: the database or a transaction.
   */
  const needed = (code, run, name, { draft, source } = {}) => {
    const place = runs.placeOf(code, run);
    const template = draft ?? read.templateOf(place.project_id);
    if (!template) refuse('not_loaded', NOT_LOADED);
    const state = read.stateOf(code, run, place, source);
    const part = partOf(state, name);
    if (!part) throw notThere();
    const why = read.whyNoPart(state, part);
    if (why) refuse(...why); // RULE-DIS-14, RULE-DIS-25, RULE-DIS-28
    return { place, template, chunk: chunkFor(template, name), state, part };
  };

  /** { text, inputs, packs: with a rule in it }. */
  const promptOf = ({ place, template, chunk, state, part }) => {
    const project = projects.describe(place.code);
    const rules = library.rulesFor(
      place.project_id,
      project.packs.map(({ id }) => id),
      { stage: template.stage, artifact: template.artifact },
    );
    const questions = runs.questionsOf(place.code, place.run, journeysDocument(place.code));
    const parts = { ...state, ...part };
    return {
      text: journeyPrompt({ template, chunk, project, questions, rules, mark: newMark(), ...parts }),
      inputs: inputsOfPart(parts),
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

  /** What the saved text of a part was made from, as made_from, or undefined. */
  const savedFrom = ({ state, part }, configuration) => {
    const row = state.drafts.get(part.name);
    if (!row?.input_marks || !state.hasText(part.name)) return undefined;
    const template = revisionText(row.template_revision);
    return { inputs: JSON.parse(row.input_marks), template, template_of: row.template_of, configuration };
  };
  /**
   * RULE-DIS-05: what makes this the answer to other words: answers of people about this part, or what an earlier journey says about a screen.
   * A correction by hand of the saved text keeps what it was made with (RULE-DIS-39), so nothing does. Only a prompt that was made now has
   * a time, so its answer is never taken for such a correction. kind: answer, text or undefined.
   */
  const outdatedWords = (found, { made_from, kind }) => {
    const saved = savedFrom(found, made_from.configuration);
    const isByHand = kind !== 'answer' && made_from.at === undefined;
    if (isByHand && saved && isSamePrompt(saved, made_from)) return { answers: false, summary: false };
    const ids = changedSince(found.state, found.part, made_from);
    return { answers: ids.includes('answers'), summary: ids.includes('summary') };
  };
  const otherText = ({ answers, summary }, name) =>
    [
      answers && `The answers about ${name} changed since this prompt was made. ${AGAIN}`,
      summary && `What an earlier journey says about a screen of ${name} changed since this prompt was made. ${AGAIN}`,
    ].filter(Boolean);

  /** What people wrote themselves. An AI tool that they name is a part of the application. */
  const ownWords = ({ requirements, answers }) =>
    [...requirements.map(({ text }) => text), ...answers.map(({ answer }) => answer)].join('\n');
  const placesOf = (found, plan) => ({
    journeys: [journeysDocument(found.state.code), chunksOfPlan(found.template, plan)],
    mockups: [mockupsDocument(found.state.code), chunksOfMockups(plan)],
  });
  const followed = (found, plan) => {
    const { code, run, mockups } = found.state;
    const places = placesOf(found, plan);
    const lists = [places.journeys, ...(mockups.size > 0 ? [places.mockups] : [])];
    return lists.map(([document, chunks]) => runs.chunksAfter(code, run, document, chunks));
  };

  /** The checks of a text against everything that is saved now: { checks, plan: of it, only for the plan }. given: with text and made_from. */
  const examine = (found, { text, made_from, warnings = [], kind }) => {
    const { state, part, template, chunk } = found;
    const ids = changedSince(state, part, made_from);
    const other = outdatedWords(found, { made_from, kind });
    const isWarned = {
      answers: ids.includes('answers') && !other.answers,
      summary: ids.includes('summary') && !other.summary,
    };
    const changes = [
      ...warningsOfChange(ids, part.isPlan),
      ...(isWarned.answers ? [`The answers about ${part.name}`] : []),
      ...(isWarned.summary ? ['What an earlier journey says about a screen'] : []),
      ...changedTemplate(made_from, template),
    ].map((what) => `${what} changed since the prompt of this text was made.`);
    const common = {
      ...{ text, chunk, inForce: state.byCode, users: state.vision.users, own: ownWords(part), changes, warnings },
      isOther: otherText(other, part.name),
    };
    if (!part.isPlan) return checksOfJourney({ ...common, plan: state.plan, journey: part.journey });
    const startsRevision = (plan) => {
      const starts = followed(found, plan).some((one) => one.startsRevision);
      return (
        starts &&
        'Something is validated, so saving this plan starts the next revision. The validated one stays as it is.'
      );
    };
    return checksOfPlan({ ...common, saved: state.plan, startsRevision });
  };

  /** What saving this text would do to other chunks, as in the contract. */
  const changesBy = (found, text, plan) => {
    const { state, part } = found;
    const lists = part.isPlan ? followed(found, plan).flatMap(({ changes }) => changes) : [];
    const moved = new Set(lists.map(({ chunk }) => chunk));
    const after = {
      plan: plan ?? state.plan,
      readOf: (id) => (id === part.name ? readJourney(text) : state.readOf(id)),
    };
    const outdated = marks.afterText(state, after, state);
    return [
      ...lists.map(({ chunk, change }) => ({ chunk, change })),
      ...[...Object.keys(outdated.journeys), ...Object.keys(outdated.mockups)]
        .filter((chunk) => !moved.has(chunk))
        .map((chunk) => ({ chunk, change: 'needs_regeneration' })),
    ];
  };

  /** given: { kind: answer or text, content, made_from }. Gives { isRead, text, questions, checks, plan }. */
  const readAnswer = (found, { kind, content, made_from }) => {
    const answer =
      kind === 'text'
        ? { text: cleanDraft(content), questions: [], warnings: [] }
        : readDraft(content, sectionsIn(found.chunk));
    // It has to be copied again first, so nothing else is said.
    if (answer.problem)
      return { isRead: false, text: '', questions: [], checks: [{ result: 'blocking', text: answer.problem }] };
    const { text, questions, warnings } = answer;
    return { isRead: true, text, questions, ...examine(found, { text, made_from, warnings, kind }) };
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
    const isKnown = Object.keys(inputs).length > 0 && library.hadTemplate(JOURNEYS, run.project.id, about);
    if (!isKnown) refuse('unknown_prompt', UNKNOWN_PROMPT);
  };
  const rowOf = (transaction, { run, stamp }, chunk) => {
    const found = store.findDraft(transaction, run.id, chunk);
    if (found) return found;
    store.addDraft(transaction, { ...stamp, project: run.project.id, run: run.id, chunk });
    return store.findDraft(transaction, run.id, chunk);
  };
  /** RULE-DIS-05: who was faster with an answer. An earlier journey has no name here: its entry in the log says who. */
  const refuseOther = (transaction, found, other, { person, run }) => {
    const { name } = found.part;
    if (other.answers) {
      const row = store.findDraft(transaction, run.id, name);
      if (row) throw changedBy(row, person, `changed the answers about ${name}`);
    }
    if (other.answers || other.summary)
      throw new Refusal(409, 'changed', `${otherText(other, name)[0]} Nothing was saved.`);
  };

  return {
    readJourneyPrompt(code, run, name) {
      const { text, characters, packs, made_from } = make(code, run, name);
      return { data: { chunk: name, text, characters, packs, models: usage.modelChoices(), made_from } };
    },

    /**
     * Saves no text. A pasted answer that could be read is counted. given: as in the contract { kind, content, made_from, model, call }.
     */
    checkJourneyAnswer(person, code, run, name, answer) {
      const { kind, call, model } = answer;
      const isAnswer = kind === 'answer';
      const found = withPlace(needed(code, run, name), code, run);
      if (isAnswer && !call && model) usage.requireOffered(model);
      const { isRead, text, questions, checks, plan } = readAnswer(found, answer);
      // A changed answer is a pasted one, of a model that nobody named.
      if (isAnswer && isRead && !(call && isAnswerOf(person, code, call, answer.content)))
        count(person, found, call ? { ...answer, model: null } : answer);
      const wrong = checks.filter(({ result }) => result === 'blocking').length;
      const why = wrong > 0 ? `Correct ${countOf(wrong, 'blocking problem')} before saving.` : undefined;
      return {
        data: {
          text,
          checks,
          questions,
          changes: isBlocked(checks) ? [] : changesBy(found, text, plan),
          preview: null,
        },
        can: { save: allowed(found.place.why ?? why) },
      };
    },

    /**
     * Saves the text, with the questions that stay open. given: as in the contract { as, seen, text, made_from, open_questions }. Everything is
     * checked again (RULE-DIS-38). Saving the plan brings, switches off and brings back the chunks of journeys and mockups (RULE-DIS-26).
     */
    saveJourneyChunk(person, code, run, name, { as, seen, text: typed, made_from, open_questions }) {
      const text = cleanDraft(typed);
      runs.change((transaction) => {
        const work = begin(transaction, person, code, run, JOURNEY_FEATURE);
        const found = withPlace(needed(code, run, name, { source: transaction }), code, run);
        const { state, part, template, chunk } = found;
        checkMadeFrom(made_from, work);
        refuseOther(transaction, found, outdatedWords(found, { made_from }), work);
        const { checks, plan } = examine(found, { text, made_from });
        const wrong = checks.find(({ result }) => result === 'blocking');
        if (wrong) refuse('RULE-DIS-38', `Nothing was saved, because the text has a problem. ${wrong.text}`);
        const numbers = sectionsIn(chunk).map(({ number }) => number);
        const other = open_questions.find(({ section }) => !numbers.includes(section));
        if (other) refuse('unknown_section', `${name} has no section ${other.section}. Load the page again.`);

        // Everything that is compared later is read before the save.
        const before = { plan: state.plan, readOf: state.readOf };
        for (const { id } of state.mockups.size > 0 ? state.plan.journeys : []) state.readOf(id);
        const places = part.isPlan ? placesOf(found, plan) : undefined;
        const where = { run, document: journeysDocument(code), chunk: name };
        runs.saveChunk(transaction, work.person, code, {
          ...{ ...where, text, as, seen, built_with: made_from.configuration, definition: definitionOf(template) },
          ...(places ? { chunks: places.journeys[1] } : {}),
        });
        // A repeat has ended the change here, so nothing below is written a second time.
        const questions = open_questions.map(({ question, ...one }) => ({ ...one, text: question }));
        runs.addQuestions(transaction, work.person, code, { ...where, questions });
        rowOf(transaction, work, name);
        store.setDraft(transaction, {
          ...{ ...work.stamp, run: work.run.id, chunk: name, marks: JSON.stringify(made_from.inputs) },
          ...{ template: revisionNumber(made_from.template), of: made_from.template_of },
        });
        if (places) {
          const [document, chunks] = places.mockups;
          runs.setChunks(transaction, code, { run, document, chunks });
        }
        const after = textsOf(runs, code, run);
        marks.markAll(transaction, after, marks.afterText(before, after, after));
      });
      return read.readJourneyChunk(person, code, run, name);
    },

    /** Answers to questions about one part, for its next prompt. given: { version, answers: all of them }. They mark no text. */
    saveChunkAnswers(person, code, run, name, { version, answers }) {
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
      return read.readJourneyChunk(person, code, run, name);
    },

    /**
     * For 08_configuration, which sends the prompts of every stage. The same prompt as readJourneyPrompt gives, with the same refusals, and
     * first whether this person may write here now (RULE-CFG-29, RULE-CFG-30). Also inside a change.
     */
    journeyPrompts: {
      ...{ name: JOURNEYS, stage: STAGE },
      /** For the rules of "Models and routing". Empty while the library is not loaded. */
      chunks: () => (read.templateOf() ? [PLAN, EACH] : []),
      titleOf(prompt) {
        const name = isTrial(prompt) ? withoutTrial(prompt) : prompt;
        const title = name === PLAN ? 'the plan of the journeys' : `the journey ${name}`;
        return isTrial(prompt) ? `${title}, ${trialTitle(prompt)}` : title;
      },
      mayWrite: (person, code, prompt) =>
        isTrial(prompt)
          ? library.mayTry(person, code, { own: isOwnTrial(prompt) })
          : access.mayUse(person.id, JOURNEY_FEATURE, projects.findProject(code)),
      isTrial,
      /** As in 05_vision. chunk: PLAN or JOURNEY, for choosing a model. */
      promptFor(person, { code, run, prompt, trial = null }) {
        runs.placeOf(code, run); // a run that is not there is said before a role that is missing
        const shown = ({ text, characters, made_from, template, part }, isTried) => ({
          ...{ kind: 'draft', chunk: part.isPlan ? PLAN : EACH, text, characters, made_from },
          about: aboutOf(template, part.name, isTried),
        });
        if (isTrial(prompt)) {
          const about = { code, version: trial ?? undefined, own: isOwnTrial(prompt) };
          const { template, version } = library.draftOf(person, JOURNEYS, about);
          const made = make(code, run, withoutTrial(prompt), { draft: template });
          return shown({ ...made, made_from: { ...made.made_from, draft: version } }, true);
        }
        if (!access.mayUse(person.id, JOURNEY_FEATURE, projects.findProject(code)))
          throw new Refusal(403, 'not_allowed', NO_WRITER);
        return shown(make(code, run, prompt), false);
      },
      /** For a page that tries a draft by copying. Any run. */
      tryPrompt(person, { code, run, prompt, version, own }) {
        const draft = library.draftOf(person, JOURNEYS, { code, version, own });
        const { text, characters, made_from } = make(code, run, prompt, { draft: draft.template, anyRun: true });
        return {
          ...{ prompt: `${JOURNEYS}/${trialOf(prompt, own)}`, text, characters },
          made_from: { ...made_from, draft: draft.version }, // so an answer never counts for a later draft
        };
      },
      /** The checks of an answer to it: { isRead, checks }. Saves nothing, and counts nothing. */
      checkTrial(person, { code, run, prompt, version, own, content, made_from }) {
        const { template } = library.draftOf(person, JOURNEYS, { code, version, own });
        const found = withPlace(needed(code, run, prompt, { draft: template }), code, run);
        const { isRead, checks } = readAnswer(found, { kind: 'answer', content, made_from });
        return { isRead, checks };
      },
    },
  };
}
