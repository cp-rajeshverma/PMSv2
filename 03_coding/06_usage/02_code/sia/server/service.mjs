// What the work with AI models used, and what that costs at list price. Every rule about it is in this folder (ADR-010).
// Other modules use only this file. Modules that are built earlier get its functions from the start (S01-4).
import { costCheck } from '../../packages/server/rights.mjs';
import { costOf, rowFor, tokensOf } from './calculate.mjs';
import contract from './contract.json' with { type: 'json' };
import { counting } from './count.mjs';
import { featuresOf } from './features.mjs';
import { LOAD_ACTIONS, loading } from './load.mjs';
import { MODEL_ACTIONS, models } from './models.mjs';
import { usagePart } from './publish.mjs';
import { reading } from './read.mjs';
import * as store from './store.mjs';

/** projects, access, runs: the services of 01_project, 04_user-access and 02_run. newMark(): a random text (S02-8). */
export function usageService({ database, now, activity, access, projects, runs, newMark }) {
  activity.declare([...MODEL_ACTIONS, ...LOAD_ACTIONS]);
  access.declareFeatures(featuresOf(access.rolesInProject));
  const requireCost = costCheck(access);
  projects.onCustomerChange((transaction, { project }) => {
    store.changeOrganization(transaction, { project: project.id, org: project.org_id }); // RULE-USE-07
  });
  const list = models({ database, now, activity, access, requireCost });
  const { requireOffered, ...ofModels } = list;
  const { factsOf, ...ofPages } = reading({ database, access, projects, runs, requireCost });
  runs.register({ facts: factsOf, publish: usagePart });
  return {
    ...ofModels, // loadFirst, modelChoices, priceList, listModels, addModel, updateModel
    ...ofPages, // listUsage, listProjectUsage
    ...counting({ database, now, projects, runs, requireOffered, newMark }), // countAnswer. For calls: addMeasured, spentIn
    ...loading({ database, now, activity, projects }), // previewTokenLog, loadTokenLog, only for the command
    /** For a stage, before it reads an answer: refuses a model that is not offered (RULE-USE-11). */
    requireOffered: (code) => {
      requireOffered(code);
    },

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const isThere = {
        org_id: (id) => access.nameOfOrganization(id) !== undefined,
        project_id: (id) => projects.projectWithId(id) !== undefined,
        created_by: (id) => access.nameOfUser(id) !== undefined,
        changed_by: (id) => access.nameOfUser(id) !== undefined,
      };
      const lost = [
        ...store.idsOfOthers(database).filter(({ column, id }) => !isThere[column](id)),
        ...lostRuns().map(({ rows }) => ({ table: 'usage', column: 'run_number', rows })),
      ];
      const places = Map.groupBy(lost, ({ table, column }) => `${table} ${column}`);
      const sums = [...places.values()].map((rows) => ({
        ...{ table: rows[0].table, column: rows[0].column },
        rows: rows.reduce((sum, one) => sum + one.rows, 0),
      }));
      return [...sums, ...store.lostRows(database).map((row) => ({ ...row }))];
    },
  };

  /** The row of a deleted run stays, so an entry of it is not lost. One of a project that is gone is named for that. */
  function lostRuns() {
    const numbers = new Map(); // project: the numbers of its runs
    return store.runsNamed(database).filter(({ project_id: id, run_number: number }) => {
      const project = projects.projectWithId(id);
      if (!project) return false;
      if (!numbers.has(id)) numbers.set(id, new Set(runs.statusesOf(project.code).map((run) => run.number)));
      return !numbers.get(id).has(number);
    });
  }
}

/** For calls, before a model is asked: what this many tokens cost at most. prices: of priceList (RULE-USE-13, RULE-USE-14). */
export const costOfTokens = (prices, { input, output }) => costOf({ input, output }, rowFor(prices, input));
/** RULE-USE-08: the tokens of a text. perTen: characters_per_ten of priceList. */
export const estimatedTokens = tokensOf;
/** As in the contract, { amount, text } or null (RULE-USE-17). */
export { costOrNone } from '../../packages/server/money.mjs';

/** For the command, before it opens the database, and for what it shows. */
export { readReason } from './load.mjs';
export { previewText } from './preview-text.mjs';
export { readTokenLog } from './token-log.mjs';

/** The routes of usage. */
export const usageApi = (usage) => ({
  contract,
  handlers: {
    listUsage: ({ person, path, query }) => usage.listUsage(person, path.code, query),
    listProjectUsage: ({ person }) => usage.listProjectUsage(person),
    listModels: ({ person }) => usage.listModels(person),
    addModel: ({ person, body, change }) => usage.addModel(person, body, change),
    updateModel: ({ person, path, body }) => usage.updateModel(person, path.model, body),
  },
});
