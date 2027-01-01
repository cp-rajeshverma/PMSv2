// Translating expectations (BR-DIS-03): the prompt, the answer that comes back, and taking its requirements over to be confirmed.
// This module sends nothing. 08_configuration asks a model with the same prompt. Neither prompt nor answer is stored or logged.
import { cleanDraft } from '../../../../00_foundation/02_code/packages/answer.mjs';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import {
  basisOf,
  changedIn,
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
import { revisionNumber, someOf, together } from '../../../../00_foundation/02_code/packages/words.mjs';
import { refuse, STAGE } from './begin.mjs';
import { checksOf, rowOf } from './checks.mjs';
import { requirementCode } from './codes.mjs';
import { SAVE_FEATURE } from './features.mjs';
import { changesIn, featureText, inputsOf, isExpectation, translationPrompt, userText } from './prompts.mjs';
import { allowed, EXPECTATIONS, NO_FEATURES, NOT_LOADED } from './read.mjs';
import { readItems } from './read-items.mjs';
import { decidedOf, inForce, stateOf, toTranslate } from './state.mjs';
import * as store from './store.mjs';
import { codesWith, countOf } from './words.mjs';

const TRANSLATE = 'expectation_translate';
const [EXPECTATION, REQUIREMENT] = ['Expectations', 'Requirements'];
export const TRANSLATE_ACTIONS = [{ action: TRANSLATE, area: 'stage', fields: [EXPECTATION, REQUIREMENT] }];
/** The name of the only prompt. Nobody chooses what is in it, so one that SIA sends is the one that the page showed. */
const NEXT = 'next';
const MOST = 10; // RULE-DIS-07
const MOST_REQUIREMENTS = 1000;
const USE_CASE = 'Expectations';
const NO_WRITER = 'You cannot write here, so SIA cannot ask a model for you. Ask a project admin.';
const UNKNOWN_PROMPT = 'It is not known which prompt this answers. Make the prompt again.';

const isBlocked = (checks) => checks.some(({ result }) => result === 'blocking');
const whyBlocked = (checks) => {
  const count = checks.filter(({ result }) => result === 'blocking').length;
  return count > 0 ? `Correct ${countOf(count, 'blocking problem')} first.` : undefined;
};

/** What the usage says about it. isTried: with a draft of the template. */
const aboutOf = (count, isTried) => ({
  ...{ stage: STAGE, use_case: USE_CASE, type: 'Draft' },
  ...(isTried
    ? { subtype: 'Tried a template', text: `${USE_CASE}: tried a draft of the template` }
    : { subtype: 'Requirements', text: `Translated ${countOf(count, 'expectation')}` }),
});

/** base: of beginning. reading: of read.mjs. The others: see service.mjs. */
export function translating(given) {
  const { database, now, access, projects, runs, library, usage, isAnswerOf, newMark, base, reading } = given;
  const { begin, changedBy, numbersOf, touch } = base;

  const requirePrompt = (prompt) => {
    if (prompt !== NEXT) throw new Refusal(404, 'not_found', 'This prompt does not exist.');
  };
  const asked = (one) => ({
    ...{ code: one.code, text: one.row.text, raised_by: one.row.raised_by, decided: decidedOf(one) },
    answers: one.answers.filter(({ answer }) => answer !== ''),
  });

  /**
   * Everything that the prompt is made from, as it is now: { place, state, template, vision, project }. template: a draft of it, or
   * left out. Refused without the template, and without users and features of the vision.
   */
  const partsOf = (code, run, draft) => {
    const place = runs.placeOf(code, run);
    const template = draft ?? reading.templateOf(place.project_id);
    if (!template) refuse('not_loaded', NOT_LOADED);
    const vision = reading.visionNow(code, run);
    if (!vision.hasFeatures) refuse('RULE-DIS-07', NO_FEATURES);
    return { place, template, vision, state: stateOf(database, place.id), project: projects.describe(code) };
  };
  /** list: the expectations of the prompt, as in the state. Gives { text, inputs }. */
  const promptOf = ({ template, vision, state, project }, list) => {
    const rules = []; // no rule of a pack is about expectations. Those for the UX come with the journeys
    const parts = { vision, requirements: inForce(state), expectations: list.map(asked) };
    return {
      text: translationPrompt({ template, project, rules, mark: newMark(), ...parts }),
      inputs: inputsOf(parts),
    };
  };

  /** Made from what is saved now, each time again. anyRun: also of a run in which nobody can work any more. */
  const make = (code, run, { draft, anyRun = false } = {}) => {
    const parts = partsOf(code, run, draft);
    if (parts.place.why && !anyRun) refuse('RULE-DIS-02', parts.place.why);
    const waiting = toTranslate(parts.state);
    if (waiting.length === 0) refuse('nothing_to_translate', reading.whyNothing(parts.state));
    const list = waiting.slice(0, MOST);
    const { text, inputs } = promptOf(parts, list);
    const { template } = parts;
    const made_from = {
      ...{ inputs, template: template.revision, template_of: ownerOf(template) },
      ...{ configuration: runs.configurationMarks(code), at: timeText(now()) },
    };
    const codes = list.map((one) => one.code);
    return { codes, waiting: waiting.length - list.length, text, characters: charactersOf(text), made_from };
  };

  /**
   * Reads and checks an answer against everything that is saved now: { read, checks, list: the expectations of its prompt that are
   * there, other: codes of those that are another one by now, so nothing can be taken over (RULE-DIS-05) }.
   */
  const examine = (code, run, { content, made_from }, draft) => {
    const parts = partsOf(code, run, draft);
    const { state, vision, template } = parts;
    const codes = Object.keys(made_from.inputs).filter(isExpectation);
    if (codes.length === 0) refuse('unknown_prompt', UNKNOWN_PROMPT);
    const ready = new Map(toTranslate(state).map((one) => [one.code, one]));
    const list = codes.flatMap((one) => ready.get(one) ?? []);
    const seen = { vision, requirements: inForce(state), expectations: list.map(asked) };
    const changed = changedIn(made_from.inputs, inputsOf(seen));
    const gone = codes.filter((one) => !ready.has(one));
    const outdated = changed.filter((one) => ready.has(one)).sort();
    const other = [...gone, ...outdated];
    const problem = (text) => ({ parts, list, other, read: undefined, checks: [{ result: 'blocking', text }] });
    const read = readItems(content);
    if (read.problem) return problem(read.problem); // it has to be copied again first, so nothing else is said
    if (other.length > 0) {
      const words = [
        gone.length > 0 && `${codesWith(gone, 'is no draft', 'are no drafts')} any more, or waits for an answer.`,
        outdated.length > 0 && `${someOf(outdated)} changed since this prompt was made.`,
        'Make the prompt again.',
      ];
      return { ...problem(words.filter(Boolean).join(' ')), read };
    }
    const changes = [...changesIn(changed), ...changedTemplate(made_from, template)];
    const checks = checksOf(read, { asked: seen.expectations, vision, inForce: seen.requirements, changes });
    return { parts, list, other, read, checks };
  };

  /** What the page shows before anything is taken over. */
  const shownItems = ({ read, parts: { state, vision } }) => {
    const byCode = new Map(inForce(state).map((one) => [requirementCode(one), one]));
    return read.items.map(({ expectation, understood, requirements }) => ({
      ...{ expectation, understood },
      requirements: requirements.map((one) => {
        const row = ['new', 'replace'].includes(one.action) ? rowOf(one, vision) : byCode.get(one.of);
        return {
          ...{ action: one.action, of: one.action === 'new' ? '' : one.of, kind: row.kind, text: row.text },
          ...{ place: row.place, feature: featureText(row), user: userText(row) },
        };
      }),
    }));
  };

  /** RULE-USE-01: what the answer used, also when nothing of it is ever taken over. */
  const count = (person, { code, run, model = null }, { content, made_from }, { parts, list }) => {
    const { text } = promptOf(parts, list);
    usage.countAnswer(person, {
      ...{ code, run, ...aboutOf(list.length, false), model, made_at: made_from.at },
      prompt: { name: NEXT, basis: basisOf(made_from), characters: charactersOf(text) },
      answer: { content: cleanDraft(content), characters: charactersOf(content) },
    });
  };

  const writeItem = (transaction, work, item, { expectation, numbers, vision, byCode, questions }) => {
    const { stamp, run } = work;
    const made = [];
    const linked = new Set(expectation.links.map(({ map }) => `${map.relation} ${map.requirement_id}`));
    for (const one of item.requirements) {
      if (['new', 'replace'].includes(one.action)) {
        const row = {
          ...{ ...rowOf(one, vision), run_id: run.id, number: numbers.requirement(one.kind) },
          replaces_id: one.action === 'replace' ? byCode.get(one.of).id : null,
        };
        const requirement = store.addRequirement(transaction, row, stamp);
        store.addMap(transaction, { ...stamp, expectation: expectation.row.id, requirement, relation: 'brings' });
        made.push(requirementCode(row));
        continue;
      }
      const relation = one.action === 'end' ? 'ends' : 'covers';
      const requirement = byCode.get(one.of).id;
      // After another explanation the model can say again what somebody has confirmed already.
      if (linked.has(`${relation} ${requirement}`) || (relation === 'covers' && linked.has(`brings ${requirement}`)))
        continue;
      store.addMap(transaction, { ...stamp, expectation: expectation.row.id, requirement, relation });
    }
    // RULE-DIS-12: it stays visible until somebody answers it. With a requirement the recommended answer is in that.
    if (item.requirements.length === 0)
      for (const { expectation: about, question } of questions.filter((one) => one.expectation === item.expectation))
        if (about) store.addAnswer(transaction, { ...stamp, expectation: expectation.row.id, question, answer: '' });
    const { id } = expectation.row;
    store.updateExpectation(transaction, { ...stamp, id, understood: item.understood, isToTranslate: 0 });
    return made;
  };

  return {
    /** made_from: what the page hands back with the answer. */
    readTranslationPrompt(code, run) {
      const { codes, waiting, text, characters, made_from } = make(code, run);
      const models = usage.modelChoices();
      return { data: { expectations: codes, waiting, text, characters, packs: [], models, made_from } };
    },

    /**
     * Saves nothing. A pasted answer that could be read is counted. given: { content, made_from, model: its code, null or left out,
     * call: the call of SIA that gave the answer, null or left out }.
     */
    checkTranslation(person, code, run, answer) {
      const { call, model } = answer;
      if (!call && model) usage.requireOffered(model);
      const found = examine(code, run, answer);
      const { read, checks, list } = found;
      // A changed answer is a pasted one, of a model that nobody named.
      if (read && list.length > 0 && !(call && isAnswerOf(person, code, call, answer.content)))
        count(person, { code, run, model: call ? null : model }, answer, found);
      const isShown = read && !isBlocked(checks);
      return {
        data: { checks, items: isShown ? shownItems(found) : [], questions: isShown ? read.questions : [] },
        can: { save: allowed(found.parts.place.why ?? whyBlocked(checks)) },
      };
    },

    /** Takes the requirements over, to be confirmed. Every check again, whatever the page says (RULE-DIS-13). */
    saveTranslation: (person, code, run, { content, made_from }, change) =>
      change((transaction) => {
        const work = begin(transaction, person, code, run, SAVE_FEATURE);
        const about = { own: made_from.template_of === 'project', revision: revisionNumber(made_from.template) };
        if (!library.hadTemplate(EXPECTATIONS, work.run.project.id, about)) refuse('unknown_prompt', UNKNOWN_PROMPT);
        const { read, checks, list, other, parts } = examine(code, run, { content, made_from });
        if (other.length > 0) {
          const row = store.findExpectation(transaction, work.run.id, Number(other[0].split('-')[1]));
          if (!row) refuse('unknown_prompt', UNKNOWN_PROMPT);
          throw changedBy(row, work.person, `changed ${someOf(other)}`);
        }
        const wrong = checks.find(({ result }) => result === 'blocking');
        if (wrong) refuse('RULE-DIS-13', `Nothing was taken over, because the answer has a problem. ${wrong.text}`);
        const numbers = numbersOf(transaction, work);
        const byCode = new Map(inForce(parts.state).map((one) => [requirementCode(one), one]));
        const made = read.items.flatMap((item) => {
          const expectation = list.find((one) => one.code === item.expectation);
          const { vision } = parts;
          return writeItem(transaction, work, item, {
            ...{ expectation, numbers, vision, byCode, questions: read.questions },
          });
        });
        if (parts.state.requirements.length + made.length > MOST_REQUIREMENTS) {
          const most = MOST_REQUIREMENTS.toLocaleString('en-US');
          refuse('too_many', `A run can have ${most} requirements. Nothing was taken over.`);
        }
        numbers.save();
        touch(transaction, work);
        const [from, to] = [countOf(list.length, 'expectation'), countOf(made.length, 'requirement')];
        work.write({
          ...{ action: TRANSLATE, text: `translated ${from} into ${to}` },
          changed: [
            { field: EXPECTATION, before: '', after: together(list.map((one) => one.code)) },
            ...(made.length > 0 ? [{ field: REQUIREMENT, before: '', after: made.join(', ') }] : []),
          ],
        });
        if (made.length > 0) work.count();
        return reading.readExpectations(person, code, run);
      }),

    /**
     * For 08_configuration, which sends the prompts of every stage. The same prompt as readTranslationPrompt gives, with the same
     * refusals, and first whether this person may write here now (RULE-CFG-29, RULE-CFG-30). Also inside a change.
     */
    prompts: {
      ...{ name: EXPECTATIONS, stage: STAGE },
      /** Its answer is a list, so no rule of "Models and routing" can choose by chunk. */
      chunks: () => [],
      titleOf: (prompt) => `the next expectations${isTrial(prompt) ? `, ${trialTitle(prompt)}` : ''}`,
      mayWrite: (person, code, prompt) =>
        isTrial(prompt)
          ? library.mayTry(person, code, { own: isOwnTrial(prompt) })
          : access.mayUse(person.id, SAVE_FEATURE, projects.findProject(code)),
      isTrial,
      /** As in 05_vision. trial: of a prompt like next-trial, the version of the draft that the page showed, or null. */
      promptFor(person, { code, run, prompt, trial = null }) {
        runs.placeOf(code, run); // a run that is not there is said before a role that is missing
        requirePrompt(isTrial(prompt) ? withoutTrial(prompt) : prompt);
        const shown = ({ text, characters, made_from, codes }, isTried) => ({
          ...{ kind: 'draft', chunk: null, text, characters, made_from, about: aboutOf(codes.length, isTried) },
        });
        if (isTrial(prompt)) {
          const draft = { code, version: trial ?? undefined, own: isOwnTrial(prompt) };
          const { template, version } = library.draftOf(person, EXPECTATIONS, draft);
          const made = make(code, run, { draft: template });
          return shown({ ...made, made_from: { ...made.made_from, draft: version } }, true);
        }
        if (!access.mayUse(person.id, SAVE_FEATURE, projects.findProject(code)))
          throw new Refusal(403, 'not_allowed', NO_WRITER);
        return shown(make(code, run), false);
      },
      /** For a page that tries a draft by copying. Any run. */
      tryPrompt(person, { code, run, prompt, version, own }) {
        requirePrompt(prompt);
        const draft = library.draftOf(person, EXPECTATIONS, { code, version, own });
        const { text, characters, made_from } = make(code, run, { draft: draft.template, anyRun: true });
        return {
          ...{ prompt: `${EXPECTATIONS}/${trialOf(NEXT, own)}`, text, characters },
          made_from: { ...made_from, draft: draft.version }, // so an answer never counts for a later draft
        };
      },
      /** The checks of an answer to it: { isRead, checks }. Saves nothing, and counts nothing. */
      checkTrial(person, { code, run, prompt, version, own, content, made_from }) {
        requirePrompt(prompt);
        const { template } = library.draftOf(person, EXPECTATIONS, { code, version, own });
        const { read, checks } = examine(code, run, { content, made_from }, template);
        return { isRead: read !== undefined, checks };
      },
    },
  };
}
