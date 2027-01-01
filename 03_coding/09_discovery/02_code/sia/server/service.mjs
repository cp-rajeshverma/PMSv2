// Expectations of people and the requirements that came from them. Every rule about them is in this folder (ADR-010).
// Other modules use only this file.
import { beginning } from './begin.mjs';
import { CONFIRM_ACTIONS, confirming } from './confirm.mjs';
import contract from './contract.json' with { type: 'json' };
import { FEATURES } from './features.mjs';
import { reading as readingOf } from './read.mjs';
import { SAVE_ACTIONS, saving } from './save.mjs';
import * as store from './store.mjs';
import { TRANSLATE_ACTIONS, translating } from './translate.mjs';

/**
 * projects, access, runs, vision: the services of 01_project, 04_user-access, 02_run and 05_vision. library: { template,
 * hadTemplate, draftOf, mayTry } of 08_configuration, and usage: { countAnswer, modelChoices, requireOffered } of 06_usage.
 * isAnswerOf(person, code, call, content): of 08_configuration, whether a text is the answer of this call. newMark(): 16 random
 * characters (S02-8).
 */
export function discoveryService(given) {
  const { database, now, activity, access, projects, runs, vision, library, usage, newMark } = given;
  const { isAnswerOf = () => false } = given;
  activity.declare([...SAVE_ACTIONS, ...TRANSLATE_ACTIONS, ...CONFIRM_ACTIONS]);
  access.declareFeatures(FEATURES);
  projects.onCustomerChange((transaction, { project }) => {
    store.changeOrganization(transaction, { project: project.id, org: project.org_id });
  });
  runs.register({
    remove: (transaction, { run }) => store.removeRun(transaction, run),
    lastChange(run) {
      const last = store.lastRequirementChange(database, run);
      return last && { at: last.changed_at, by: last.changed_by, text: 'a requirement' };
    },
  });
  const reading = readingOf({ database, access, runs, vision, library });
  const base = beginning({ now, access, projects, runs, activity });
  const { readExpectations } = reading;
  return {
    readExpectations,
    ...saving({ base, reading }), // saveExpectations, takeOverExpectations
    // readTranslationPrompt, checkTranslation, saveTranslation. For 08_configuration: prompts
    ...translating({
      ...{ database, now, access, projects, runs, library, usage, isAnswerOf, newMark, base, reading },
    }),
    ...confirming({ database, base, reading }), // confirmExpectation, decideFeature, changeRequirement, answerExpectation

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
  },
});
