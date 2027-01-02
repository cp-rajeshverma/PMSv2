// The vision of a run: questions, answers, volumes, what is missing, the draft and what stage 1 gets. Every rule about it is in this folder (ADR-010).
// Other modules use only this file.

import { asking } from './ask.mjs';
import { chunks } from './chunks.mjs';
import { contexts } from './context.mjs';
import contract from './contract.json' with { type: 'json' };
import { FEATURES } from './features.mjs';
import { reading as readingOf } from './read.mjs';
import { ACTIONS, saving } from './save.mjs';
import * as store from './store.mjs';
import { fiveYears } from './volumes.mjs';

/**
 * projects, access, runs: the services of 01_project, 04_user-access and 02_run. library: { questionSet, template, hadTemplate,
 * rulesFor, draftOf, mayTry } of 08_configuration, and usage: { countAnswer, modelChoices, requireOffered } of 06_usage. Both are built later, so
 * the start hands them over (S01-4). isAnswerOf(person, code, call, content): of 08_configuration, whether a text is the answer
 * of this call. newMark(): 16 random characters (S02-8).
 */
export function visionService({
  database,
  now,
  activity,
  access,
  projects,
  runs,
  library,
  usage,
  newMark,
  isAnswerOf = () => false,
}) {
  activity.declare(ACTIONS);
  access.declareFeatures(FEATURES);
  projects.onCustomerChange((transaction, { project }) => {
    store.changeOrganization(transaction, { project: project.id, org: project.org_id });
  });
  runs.register({
    remove: (transaction, { run }) => store.removeRun(transaction, run),
    page: { type: 'vision', address: ({ code, run, chunk }) => `#/projects/${code}/runs/${run}/vision/${chunk}` },
  });
  const reading = readingOf({ database, access, projects, runs, library });
  const listeners = [];
  const namesChanged = (transaction, change) => {
    for (const listener of listeners) listener(transaction, change);
  };
  return {
    readVision: reading.readVision,
    ...saving({ now, activity, access, projects, runs, reading }), // saveAnswers, takeOverAnswers, addLaterAnswers
    // readPrompt, checkAnswer. For 08_configuration: prompts
    ...asking({ database, now, access, projects, runs, library, usage, isAnswerOf, reading, newMark }),
    ...chunks({ database, now, access, projects, runs, library, reading, namesChanged }), // readVisionChunk, saveVisionChunk. For 10_review: forReview
    ...contexts({ database, runs, reading }), // visionContext, for later stages too

    /**
     * For a later stage: listener(transaction, { code, run, parts: of goals, users, features and technical_givens }) is called inside
     * the change in which an id or a name of them changes in a saved chunk (RULE-DIS-43).
     */
    onNamesChange(listener) {
      listeners.push(listener);
    },

    /** Of figures that are typed and not saved. given: { growth, figures: the normal figure of each row, or null }. */
    calculateFiveYears(code, run, { growth, figures }) {
      runs.placeOf(code, run);
      return { data: { rows: figures.map((figure) => fiveYears(figure, growth)) } };
    },

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const isThere = {
        org_id: (id) => access.nameOfOrganization(id) !== undefined,
        project_id: (id) => projects.projectWithId(id) !== undefined,
        run_id: runs.hasRun,
        created_by: (id) => access.nameOfUser(id) !== undefined,
        changed_by: (id) => access.nameOfUser(id) !== undefined,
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

/** The routes of the vision. An operation without a handler is not built yet. */
export const visionApi = (vision) => ({
  contract,
  handlers: {
    readVision: ({ person, path }) => vision.readVision(person, path.code, path.run),
    saveAnswers: ({ person, path, body }) => vision.saveAnswers(person, path.code, path.run, body),
    takeOverAnswers: ({ person, path, body, change }) =>
      vision.takeOverAnswers(person, path.code, path.run, body, change),
    addLaterAnswers: ({ person, path, body, change }) =>
      vision.addLaterAnswers(person, path.code, path.run, body, change),
    calculateFiveYears: ({ path, body }) => vision.calculateFiveYears(path.code, path.run, body),
    readPrompt: ({ path }) => vision.readPrompt(path.code, path.run, path.prompt),
    checkAnswer: ({ person, path, body }) => vision.checkAnswer(person, path.code, path.run, path.prompt, body),
    readVisionChunk: ({ person, path }) => vision.readVisionChunk(person, path.code, path.run, path.chunk),
    saveVisionChunk: ({ person, path, body }) => vision.saveVisionChunk(person, path.code, path.run, path.chunk, body),
    readVisionContext: ({ path }) => vision.visionContext(path.code, path.run),
  },
});
