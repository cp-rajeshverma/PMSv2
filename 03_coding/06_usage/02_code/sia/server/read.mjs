// Usage as the pages get it (BR-USE-06, 07, 10). Every sum is calculated from the entries, each time.
import { STAGES } from '../../../../00_foundation/02_code/packages/stages.mjs';
import { costOrNone } from '../../packages/server/money.mjs';
import { runCode } from '../../packages/server/run-code.mjs';
import { sumOf } from '../../packages/server/sums.mjs';
import { dollarsText, perTokenText } from './calculate.mjs';
import { PLATFORM_FEATURE } from './features.mjs';
import { lineOf } from './line.mjs';
import { modelName } from './models.mjs';
import * as store from './store.mjs';

const SIZE = 50;
const NO_RUN = 'none';
const ONLY_ADMINS = 'Only a platform admin sees the usage of all projects.';

/** requireCost(person, project): refuses whoever may not see tokens and cost. */
export function reading({ database, access, projects, runs, requireCost }) {
  const entryOf = (row, runOf) => ({
    ...{ from: row.started_at, to: row.ended_at },
    by: row.created_by === null ? null : access.nameOfUser(row.created_by),
    ...{ run: runOf(row.run_number), stage: row.stage },
    ...{ type: row.activity_type, subtype: row.activity_subtype, text: row.activity_text, use_case: row.use_case },
    model: row.model === '' ? null : modelName({ name: row.model, model_version: row.model_version }),
    ...{ source: row.source, requests: row.requests },
    tokens: { input: row.input, cache_write: row.cache_write, cache_read: row.cache_read, output: row.output },
    total: row.input + row.cache_write + row.cache_read + row.output,
    estimate:
      row.characters_per_ten === null
        ? null
        : {
            ...{ prompt_characters: row.prompt_characters, answer_characters: row.answer_characters },
            characters_per_token: perTokenText(row.characters_per_ten),
          },
    cost: costOrNone(row.cost),
    rates:
      row.price_id === null ? null : { input: dollarsText(row.price_input), output: dollarsText(row.price_output) },
    note: row.note,
    is_call: row.is_call === 1,
  });

  return {
    /** One page of a project. query: { run: RUN-003 or "none", stage, source, page }. A run or stage without entries is ignored. */
    listUsage(person, code, { run, stage, source, page }) {
      const project = projects.findProject(code);
      requireCost(person, project);
      const groups = store.groupsOfProject(database, project.id);
      const statuses = new Map(runs.statusesOf(code).map(({ number, status }) => [number, status]));
      const runOf = (number) =>
        number === null ? null : { run: runCode(number), status: statuses.get(number) ?? 'deleted' };
      const byRun = [...Map.groupBy(groups, ({ run_number: number }) => number)]; // the newest first, and null last
      const stages = [...new Set(groups.map((one) => one.stage))].sort((a, b) => a - b);

      const names = new Map(byRun.map(([number]) => [number === null ? NO_RUN : runCode(number), number]));
      const filter = {
        run: names.get(run), // undefined: every run
        stage: stages.includes(stage) ? stage : undefined,
        source,
      };
      const left = groups.filter(
        (one) =>
          (filter.run === undefined || one.run_number === filter.run) &&
          (filter.stage === undefined || one.stage === filter.stage) &&
          (source === undefined || one.source === source),
      );
      const sum = sumOf(left);
      const pages = Math.max(1, Math.ceil(sum.entries / SIZE));
      const at = Math.min(page, pages);
      const rows = store.listEntries(database, {
        ...{ project: project.id, ...filter, limit: SIZE, offset: (at - 1) * SIZE },
      });
      const isAdmin = access.mayUse(person.id, PLATFORM_FEATURE);
      return {
        ...{ data: rows.map((row) => entryOf(row, runOf)), sum },
        runs: byRun.map(([number, list]) => ({ run: runOf(number), sum: sumOf(list) })),
        stages: stages.map((one) => ({ stage: one, name: STAGES[one] })),
        filters: {
          run: filter.run === undefined ? null : run,
          ...{ stage: filter.stage ?? null, source: source ?? null },
        },
        ...{ page: at, pages, all: groups.reduce((all, { entries }) => all + entries, 0) },
        can: { platform: isAdmin ? { ok: true } : { ok: false, why: ONLY_ADMINS } },
      };
    },

    /** BR-USE-10: every project that has usage, by customer and title. Without a customer it comes last. */
    listProjectUsage(person) {
      requireCost(person);
      const groups = store.groupsOfAll(database);
      const byProject = Map.groupBy(groups, ({ project_id: id }) => id);
      const compare = (a, b) => a.localeCompare(b, 'en');
      const data = projects
        .overviewOf([...byProject.keys()])
        .map(({ id, code, title, customer, archived }) => ({
          ...{ project: code, title, customer, archived, sum: sumOf(byProject.get(id)) },
        }))
        .sort(
          (a, b) =>
            (a.customer === null) - (b.customer === null) ||
            compare(a.customer ?? '', b.customer ?? '') ||
            compare(a.title, b.title),
        );
      return { data, sum: sumOf(groups) };
    },

    /** For the page of a run and the comparison (RULE-RUN-21): one line, or nothing for a person of a customer. run: its number. */
    factsOf: ({ person, project, run }) =>
      access.seesCost(person.id, project)
        ? [{ name: 'Usage', value: lineOf(store.groupsOfRun(database, project.id, run)) }]
        : [],
  };
}
