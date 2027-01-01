// Expectations of people, the requirements that came from them, and the journeys that are planned from these. Every rule about them is in this folder (ADR-010).
// Other modules use only this file.
import { beginning } from './begin.mjs';
import { CONFIRM_ACTIONS, confirming } from './confirm.mjs';
import contract from './contract.json' with { type: 'json' };
import { FEATURES } from './features.mjs';
import { journeyReading } from './journey-read.mjs';
import { JOURNEY_ACTIONS, journeys } from './journeys.mjs';
import journeyContract from './journeys-contract.json' with { type: 'json' };
import { changesOf, marking } from './outdated.mjs';
import { packs as packsOf } from './packs.mjs';
import { reading as readingOf } from './read.mjs';
import { SAVE_ACTIONS, saving } from './save.mjs';
import * as store from './store.mjs';
import { TRANSLATE_ACTIONS, translating } from './translate.mjs';

/**
 * projects, access, runs, vision: the services of 01_project, 04_user-access, 02_run and 05_vision. library: { template,
 * hadTemplate, rulesFor, draftOf, mayTry } of 08_configuration, and usage: { countAnswer, modelChoices, requireOffered } of 06_usage.
 * isAnswerOf(person, code, call, content): of 08_configuration, whether a text is the answer of this call. newMark(): 16 random
 * characters (S02-8).
 */
export function discoveryService(given) {
  const { database, now, activity, access, projects, runs, vision, library, usage, newMark } = given;
  const { isAnswerOf = () => false } = given;
  activity.declare([...SAVE_ACTIONS, ...TRANSLATE_ACTIONS, ...CONFIRM_ACTIONS, ...JOURNEY_ACTIONS]);
  access.declareFeatures(FEATURES);
  projects.onCustomerChange((transaction, { project }) => {
    store.changeOrganization(transaction, { project: project.id, org: project.org_id });
  });
  const reading = readingOf({ database, access, runs, vision, library });
  const packs = packsOf({ database, access, runs, reading });
  runs.register({
    publish: packs.publish,
    page: { type: 'journeys', address: ({ code, run, chunk }) => `#/projects/${code}/runs/${run}/journeys/${chunk}` },
    remove: (transaction, { run }) => store.removeRun(transaction, run),
    lastChange(run) {
      const last = store.lastRequirementChange(database, run);
      return last && { at: last.changed_at, by: last.changed_by, text: 'a requirement' };
    },
  });
  const marks = marking({ runs });
  const read = journeyReading({ database, runs, library, reading });
  vision.onNamesChange((transaction, { code, run, parts }) => {
    marks.afterNames(transaction, { code, run, parts }, () =>
      read.stateOf(code, run, runs.placeOf(code, run), transaction),
    );
  });
  const listeners = [];
  /** RULE-DIS-41. work: of begin. links: of an expectation, as they are confirmed in this change. */
  const requirementsChanged = (transaction, { run }, links) => {
    const where = { code: run.project.code, run: run.run };
    marks.afterRequirements(transaction, where, changesOf(links, 'business')); // a technical one marks nothing here
    for (const listener of listeners) listener(transaction, { ...where, ...changesOf(links) });
  };
  const base = beginning({ now, access, projects, runs, activity });
  const { readExpectations } = reading;
  return {
    readExpectations,
    ...saving({ base, reading }), // saveExpectations, takeOverExpectations
    // readTranslationPrompt, checkTranslation, saveTranslation. For 08_configuration: prompts
    ...translating({
      ...{ database, now, access, projects, runs, library, usage, isAnswerOf, newMark, base, reading },
    }),
    ...confirming({ database, base, reading, requirementsChanged }), // confirmExpectation, decideFeature, changeRequirement, answerExpectation
    readRequirements: packs.readRequirements,
    requirementPacks: packs.requirementPacks, // for stages 2 and 3
    readJourneys: read.readJourneys,
    readJourneyChunk: read.readJourneyChunk,
    journeysOf: read.journeysOf, // for stages 2 and 3
    // readJourneyPrompt, checkJourneyAnswer, saveJourneyChunk, saveChunkAnswers. For 08_configuration: journeyPrompts
    ...journeys({
      ...{ database, now, access, projects, runs, library, usage, isAnswerOf, newMark, base, read, marks },
    }),

    /**
     * For stage 2: listener(transaction, { code, run, confirmed: codes, replaced: [{ from, to }], ended: codes }) is called inside the change in
     * which requirements are confirmed, replaced or ended, of both kinds.
     */
    onRequirementChange(listener) {
      listeners.push(listener);
    },

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const isUser = (id) => access.nameOfUser(id) !== undefined;
      const isThere = {
        org_id: (id) => access.nameOfOrganization(id) !== undefined,
        project_id: (id) => projects.projectWithId(id) !== undefined,
        run_id: runs.hasRun,
        ...{ confirmed_by: isUser, created_by: isUser, changed_by: isUser },
      };
      const lost = store.idsOfOthers(database).filter(({ column, id }) => !isThere[column](id));
      const places = Map.groupBy(lost, ({ table, column }) => `${table} ${column}`);
      const sums = [...places.values()].map((list) => ({
        ...{ table: list[0].table, column: list[0].column },
        rows: list.reduce((sum, { rows }) => sum + rows, 0),
      }));
      return [...sums, ...store.lostRows(database).map((row) => ({ ...row }))];
    },
  };
}

/** The routes of expectations and requirements. An operation without a handler is not built yet. */
export const discoveryApi = (discovery) => ({
  contract,
  handlers: {
    readExpectations: ({ person, path, query }) => discovery.readExpectations(person, path.code, path.run, query),
    saveExpectations: ({ person, path, body, change }) =>
      discovery.saveExpectations(person, path.code, path.run, body, change),
    takeOverExpectations: ({ person, path, body, change }) =>
      discovery.takeOverExpectations(person, path.code, path.run, body, change),
    readTranslationPrompt: ({ path }) => discovery.readTranslationPrompt(path.code, path.run),
    checkTranslation: ({ person, path, body }) => discovery.checkTranslation(person, path.code, path.run, body),
    saveTranslation: ({ person, path, body, change }) =>
      discovery.saveTranslation(person, path.code, path.run, body, change),
    answerExpectation: ({ person, path, body, change }) =>
      discovery.answerExpectation(person, path.code, path.run, path.expectation, body, change),
    confirmExpectation: ({ person, path, body }) =>
      discovery.confirmExpectation(person, path.code, path.run, path.expectation, body),
    changeRequirement: ({ person, path, body }) =>
      discovery.changeRequirement(person, path.code, path.run, path.requirement, body),
    decideFeature: ({ person, path, body }) =>
      discovery.decideFeature(person, path.code, path.run, path.requirement, body),
    readRequirements: ({ person, path, query }) => discovery.readRequirements(person, path.code, path.run, query),
  },
});

/** The routes of journeys and mockups, from the second contract of this module. The mockups are not built yet. */
export const journeyApi = (discovery) => ({
  contract: journeyContract,
  handlers: {
    readJourneys: ({ person, path }) => discovery.readJourneys(person, path.code, path.run),
    readJourneyChunk: ({ person, path }) => discovery.readJourneyChunk(person, path.code, path.run, path.chunk),
    readJourneyPrompt: ({ path }) => discovery.readJourneyPrompt(path.code, path.run, path.chunk),
    checkJourneyAnswer: ({ person, path, body }) =>
      discovery.checkJourneyAnswer(person, path.code, path.run, path.chunk, body),
    saveJourneyChunk: ({ person, path, body }) =>
      discovery.saveJourneyChunk(person, path.code, path.run, path.chunk, body),
    saveChunkAnswers: ({ person, path, body }) =>
      discovery.saveChunkAnswers(person, path.code, path.run, path.chunk, body),
  },
});
