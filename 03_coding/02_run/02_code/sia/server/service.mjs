// The runs of SIA. Every rule about them is in this folder (ADR-010). Other modules use only this file.
import { comparing } from './compare.mjs';
import { partsOf } from './configuration.mjs';
import contract from './contract.json' with { type: 'json' };
import { DELETE_ACTIONS, deleting } from './delete.mjs';
import { deletedFiles } from './deleted-files.mjs';
import { documentFiles } from './document-files.mjs';
import { countChange } from './document-store.mjs';
import { featuresOf } from './features.mjs';
import { laterModules } from './later-modules.mjs';
import { PUBLISH_ACTIONS, publishing as publishingOf } from './publish.mjs';
import { publishParts } from './publish-parts.mjs';
import { publishedRuns } from './published.mjs';
import { QUESTION_ACTIONS, questioning } from './questions.mjs';
import questionContract from './questions-contract.json' with { type: 'json' };
import { reading as readingOf } from './read.mjs';
import { documentReading } from './read-document.mjs';
import { SAVE_ACTIONS, saving } from './save.mjs';
import { START_ACTIONS, starting } from './start.mjs';
import * as store from './store.mjs';
import { SWITCH_ACTIONS, switching as switchingOf } from './switch.mjs';

/**
 * Each kind of action has a file of its own, and gets the parts that it needs. projects: the service of 01_project.
 * access: the one of 04_user-access. folders: the project folders. exchange: the folder shared with RAM. jobs. log: the
 * server log. A command has none of these four. models(): { revision, mark } of 08_configuration, which is built later, or
 * undefined when it has nothing yet.
 */
export function runService({
  database,
  now,
  activity,
  access,
  projects,
  folders,
  exchange,
  jobs,
  log,
  models = () => undefined,
}) {
  activity.declare([...START_ACTIONS, ...SWITCH_ACTIONS, ...SAVE_ACTIONS, ...PUBLISH_ACTIONS, ...DELETE_ACTIONS]);
  activity.declare(QUESTION_ACTIONS);
  access.declareFeatures(featuresOf(access.rolesInProject));
  projects.onCustomerChange((transaction, { project }) => {
    store.changeOrganization(transaction, { project: project.id, org: project.org_id });
  });
  const partsNow = (code) => partsOf(projects.snapshot(code), models());
  const parts = publishParts({ log });
  const later = laterModules({ parts });
  const published = publishedRuns({ database, access, exchange, parts });
  const reading = readingOf({ database, activity, access, projects, published, later, partsNow });
  const switching = switchingOf({ database, now, activity, access, projects, reading });
  projects.onArchive(switching.archive);
  const files = documentFiles({ database, now, projects, folders, jobs });
  const publishing = publishingOf({
    ...{ database, now, activity, access, projects, exchange, jobs, log },
    ...{ parts, later, published, switching, reading, partsNow },
  });
  const removal = deletedFiles({ database, now, projects, folders, exchange, jobs, log, inTurn: files.inTurn });
  const saves = saving({ database, now, activity, access, projects, files });
  const { publish, ...questions } = questioning({
    ...{ database, now, activity, access, projects, files },
    ...{ requireActive: saves.requireActive, placeOf: reading.placeOf },
  });
  later.register({ publish }); // the part "open-questions"
  return {
    ...reading, // listRuns, getRun, placeOf. For later modules: statusesOf, documentsIn, activeRun
    ...documentReading({ database, projects, questionsOf: questions.questionsOf }), // readDocument
    ...comparing({ database, projects, published, later }), // compareRuns, compareChunk
    ...starting({ now, activity, access, projects, switching, reading, partsNow }), // startRun
    activateRun: switching.activateRun,
    deactivateRun: switching.deactivateRun,
    publishRun: publishing.publishRun,
    register: later.register, // for modules that are built later
    ...deleting({ database, now, activity, access, projects, published, switching, later, files: removal }), // deleteRun
    whyNoDeletion: published.whyNoDeletion, // only for tests
    ...saves, // for the stages: requireActive, change, configurationMarks, chunkStates, readChunk, saveChunk, requireChunk, setStatus, setChunks ...
    ...questions, // listQuestions, updateQuestion. For the stages: addQuestions, questionsOf

    /**
     * For a later module, inside a change of something that a publish has: the run can be published again (RULE-RUN-15). run: its
     * id. The module registers "lastChange" too.
     */
    countChange,

    /** For the nightly look of a module that keeps something for a run: whether there is one with this id. */
    hasRun: (id) => store.findRunById(database, id)?.deleted_at === null,

    /** For a module that keeps only the id of a run, when its project gets another customer: the ids of all its runs. project: its id. */
    idsOfRuns: (project) => store.idsOfRuns(database, project),

    /** For a module that keeps the id of a run: its number. */
    numberOf: (id) => store.findRunById(database, id).number,

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const isThere = {
        org_id: (id) => access.nameOfOrganization(id) !== undefined,
        project_id: (id) => projects.projectWithId(id) !== undefined,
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

/** The routes of the runs. An operation without a handler is not built yet. */
export const runApi = (runs) => ({
  contract,
  handlers: {
    listRuns: ({ person, path, query }) => runs.listRuns(person, path.code, query),
    startRun: ({ person, path, body, change }) => runs.startRun(person, path.code, body, change),
    getRun: ({ person, path }) => runs.getRun(person, path.code, path.run),
    readDocument: ({ path }) => runs.readDocument(path.code, path.run, path.document),
    compareRuns: ({ person, path }) => runs.compareRuns(person, path.code, path.left, path.right),
    compareChunk: ({ path }) => runs.compareChunk(path.code, path.left, path.right, path.document, path.chunk),
    activateRun: ({ person, path, body }) => runs.activateRun(person, path.code, path.run, body),
    deactivateRun: ({ person, path, body }) => runs.deactivateRun(person, path.code, path.run, body),
    publishRun: ({ person, path, body }) => runs.publishRun(person, path.code, path.run, body),
    deleteRun: ({ person, path, query }) => runs.deleteRun(person, path.code, path.run, query),
  },
});

/** The routes of the open questions, from the second contract of this module. */
export const questionApi = (runs) => ({
  contract: questionContract,
  handlers: {
    listQuestions: ({ person, path, query }) => runs.listQuestions(person, path.code, path.run, query),
    updateQuestion: ({ person, path, body }) => runs.updateQuestion(person, path.code, path.run, path.question, body),
  },
});
