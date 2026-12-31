// The usage that SIA published last: by stage and outcome, and by session. Every rule about it is in this folder (ADR-010).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { STAGES } from '../../../../00_foundation/02_code/packages/stages.mjs';
import { costCheck, readFeature } from '../../packages/server/rights.mjs';
import { runCode } from '../../packages/server/run-code.mjs';
import { sumOf } from '../../packages/server/sums.mjs';
import contract from './contract.json' with { type: 'json' };
import schema from './published-usage.schema.json' with { type: 'json' };
import * as store from './store.mjs';

const SIZE = 20;
const SUM_ONLY = { run_number: null, stage: null, text: null, use_case: null, from: null, to: null, session: null };
const each = (list) => [...new Set(list)].filter((text) => text !== '');

/** The rows of a published part. One entry, or for the runs that were never published one sum for each source. */
function rowsOf({ entries, other_runs: others }) {
  const single = entries.map(({ run, stage, text, use_case, from, to, model, source, tokens, cost, session }) => ({
    ...{ run_number: run === null ? null : Number(run.slice('RUN-'.length)), stage, text, use_case, from, to },
    ...{ model, source, tokens, cost: cost ?? 0, session },
    ...{ other_runs: null, entries: 1, without_price: cost === null ? 1 : 0 }, // RULE-USE-16
  }));
  const sums = ['measured', 'estimated']
    .map((source) => ({ source, ...others?.[source] }))
    .filter((sum) => sum.entries > 0)
    .map(({ source, entries: count, tokens, cost, without_price }) => ({
      ...{ ...SUM_ONLY, model: '', source, tokens, cost },
      ...{ other_runs: others.runs, entries: count, without_price },
    }));
  return [...single, ...sums];
}

/** access, dashboard: the services of 04_user-access and 07_dashboard. */
export function usageService({ database, now, access, dashboard }) {
  access.declareFeatures([readFeature(access.rolesInProject)]);
  const requireCost = costCheck(access);
  dashboard.register({
    ...{ name: 'usage', schema },
    replace(transaction, { id, org_id }, part) {
      store.removeAll(transaction, id);
      const about = { org: org_id, project: id, at: timeText(now()) };
      const rows = part ? rowsOf(part) : [];
      for (const [index, row] of rows.entries()) store.add(transaction, { ...about, ...row, position: index + 1 });
    },
  });
  dashboard.onCustomerChange((transaction, { id, org_id }) =>
    store.changeOrganization(transaction, { project: id, org: org_id, at: timeText(now()) }),
  );

  const stateOf = (published, groups) => {
    if (published === null) return 'not_published';
    return groups.length === 0 ? 'no_usage' : 'shown';
  };
  /** The largest first, then by name. An empty name is not stated. */
  const outcomesOf = (groups) =>
    [...Map.groupBy(groups, ({ use_case }) => use_case)]
      .map(([name, list]) => ({ name: name === '' ? null : name, sum: sumOf(list) }))
      .sort((a, b) => b.sum.tokens - a.sum.tokens || (a.name ?? '').localeCompare(b.name ?? '', 'en'));

  return {
    /** The sums of the project, and by stage and outcome (BR-USE-11). */
    readPublishedUsage(person, code) {
      const project = dashboard.findProject(code);
      requireCost(person, project);
      const published = dashboard.publishOf(code);
      const groups = store.groupsOf(database, project.id);
      const others = groups.filter(({ other_runs: runs }) => runs !== null);
      const ofStages = Map.groupBy(
        groups.filter(({ stage }) => stage !== null),
        ({ stage }) => stage,
      );
      return {
        data: {
          ...{ state: stateOf(published, groups), published, sum: sumOf(groups) },
          sessions: store.countSessions(database, project.id),
          stages: [...ofStages].map(([stage, list]) => ({
            ...{ stage, name: STAGES[stage], sum: sumOf(list), outcomes: outcomesOf(list) },
          })),
          other_runs: others.length === 0 ? null : { runs: others[0].other_runs, sum: sumOf(others) },
        },
        notices: dashboard.noticesOf(code),
      };
    },

    /** One page of the sessions, the newest first (BR-USE-12). query: { page }. */
    listUsageSessions(person, code, { page }) {
      const project = dashboard.findProject(code);
      requireCost(person, project);
      const total = store.countSessions(database, project.id);
      const pages = Math.max(1, Math.ceil(total / SIZE));
      const at = Math.min(page, pages);
      const rows = store.listSessions(database, { project: project.id, limit: SIZE, offset: (at - 1) * SIZE });
      const numbers = rows.map(({ session }) => session);
      const entries = Map.groupBy(store.entriesOf(database, project.id, numbers), ({ session }) => session);
      return {
        data: rows.map(({ session, started_at, ended_at, run_number }) => {
          const list = entries.get(session);
          return {
            ...{ from: started_at, to: ended_at, run: run_number === null ? null : runCode(run_number) },
            outcomes: each(list.map((one) => one.use_case)),
            activities: each(list.map((one) => one.activity_text)),
            models: each(list.map((one) => one.model)),
            sum: sumOf(list.map((one) => ({ ...one, priced: one.entries - one.without_price }))),
          };
        }),
        ...{ page: at, pages, total },
      };
    },

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const isThere = {
        org_id: (id) => access.nameOfOrganization(id) !== undefined,
        project_id: (id) => dashboard.projectWithId(id) !== undefined,
      };
      const places = store.places(database);
      return Object.entries(isThere).flatMap(([column, check]) => {
        const rows = places.filter((one) => !check(one[column])).reduce((sum, one) => sum + one.rows, 0);
        return rows === 0 ? [] : [{ table: 'published_usage', column, rows }];
      });
    },
  };
}

/** The routes of usage in RAM. */
export const usageApi = (usage) => ({
  contract,
  handlers: {
    readPublishedUsage: ({ person, path }) => usage.readPublishedUsage(person, path.code),
    listUsageSessions: ({ person, path, query }) => usage.listUsageSessions(person, path.code, query),
  },
});
