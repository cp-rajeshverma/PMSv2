// Models, keys, calls and limits, as one service (BR-CFG-09 to 17). Every rule is in the files that it joins (ADR-010).
import { CALL_ACTIONS, calls } from './calls.mjs';
import { CONFIGURATION_ACTIONS, configuration as configurationIn } from './configuration.mjs';
import { LIMIT_ACTIONS, limits as limitsOf } from './limits.mjs';
import contract from './models-contract.json' with { type: 'json' };
import { MODEL_FEATURES } from './models-features.mjs';
import * as store from './models-store.mjs';

const wait = (ms) => new Promise((done) => setTimeout(done, ms).unref());

/**
 * projects, access, runs, usage: the services of 01_project, 04_user-access, 02_run and 06_usage. stages(): what the stages give
 * for their prompts, see calls.mjs. They are asked only after the start. sender: of modelSender, or stored answers in a test
 * (S09-7). jobs, log: only the server has them. pause(ms): waits (S02-8).
 */
export function modelService(given) {
  const { database, now, activity, access, projects, runs, usage, sender, stages, jobs, log, pause = wait } = given;
  activity.declare([...CONFIGURATION_ACTIONS, ...LIMIT_ACTIONS, ...CALL_ACTIONS]);
  access.declareFeatures(MODEL_FEATURES);
  projects.onCustomerChange((transaction, { project }) => {
    store.changeOrganization(transaction, { project: project.id, org: project.org_id }); // RULE-CFG-54
  });
  const notAccepted = new Set(); // the names of keys that the provider refused since the start. Never stored
  let limits;
  const excludedOf = (code) => {
    const project = projects.findProject(code);
    return project && limits.excludedOf(project.id);
  };
  const ofConfiguration = { database, now, activity, access, usage, sender, notAccepted, stages, excludedOf };
  const configuration = configurationIn(ofConfiguration);
  limits = limitsOf({ database, now, activity, access, projects, usage, configuration });
  const ofCalls = calls({
    ...{ database, now, log, activity, access, projects, runs, usage, jobs, pause },
    ...{ stages, configuration, limits, sender, notAccepted },
  });
  const { loadFirst, configurationOf, readModelConfiguration, saveModelConfiguration, tryPrompt, checkKey } =
    configuration;
  const { readProjectCalls, saveLimit, saveAllowedModels, listProjectCalls } = limits;
  return {
    ...{ loadFirst, configurationOf }, // for the start and for 02_run
    ...{ readModelConfiguration, saveModelConfiguration, tryPrompt, checkKey },
    ...{ readProjectCalls, saveLimit, saveAllowedModels, listProjectCalls },
    // endInterrupted, removeOld for the start and the night, isAnswerOf for 05_vision, readCallChoice, startCall, readCall, discardCall
    ...ofCalls,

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

/** The routes of models and calls. */
export const modelApi = (models) => ({
  contract,
  handlers: {
    readModelConfiguration: ({ query }) => models.readModelConfiguration(query.revision),
    saveModelConfiguration: ({ person, body }) => models.saveModelConfiguration(person, body),
    tryPrompt: ({ body }) => models.tryPrompt(body),
    checkKey: ({ body }) => models.checkKey(body),
    listProjectCalls: ({ person }) => models.listProjectCalls(person),
    readProjectCalls: ({ person, path }) => models.readProjectCalls(person, path.code),
    saveLimit: ({ person, path, body }) => models.saveLimit(person, path.code, body),
    saveAllowedModels: ({ person, path, body }) => models.saveAllowedModels(person, path.code, body),
    readCallChoice: ({ person, path, query }) => models.readCallChoice(person, path.code, path.run, query),
    startCall: ({ person, path, body, change }) => models.startCall(person, path.code, path.run, body, change),
    readCall: ({ person, path }) => models.readCall(person, path.code, path.call),
    discardCall: ({ person, path }) => models.discardCall(person, path.code, path.call),
  },
});
