// The usage of a project in the file for RAM (RULE-USE-21, BR-USE-14). It names no person (RULE-USE-20).
import { runCode } from '../../packages/server/run-code.mjs';
import { modelName } from './models.mjs';
import schema from './published-usage.schema.json' with { type: 'json' };
import * as store from './store.mjs';

const nothing = () => ({ entries: 0, tokens: 0, cost: 0, without_price: 0 });

/** Of the runs that were never published: how many, and their sums. RAM learns neither their numbers nor their texts. */
function otherRuns(groups) {
  if (groups.length === 0) return null;
  const sums = { measured: nothing(), estimated: nothing() };
  for (const { source, entries, tokens, cost, priced } of groups) {
    const sum = sums[source];
    sum.entries += entries;
    sum.tokens += tokens;
    sum.cost += cost ?? 0;
    sum.without_price += entries - priced;
  }
  return { runs: new Set(groups.map(({ run_number: number }) => number)).size, ...sums };
}

/** All usage of the project up to now, each time. Also what was added to an earlier published run after its publish. */
function freeze(transaction, { project, run, earlier }) {
  const shown = new Set([run, ...earlier.map((one) => one.run)]);
  const sessions = new Map(); // the marks of SIA do not leave it
  const sessionOf = (mark) => {
    if (!sessions.has(mark)) sessions.set(mark, sessions.size + 1);
    return sessions.get(mark);
  };
  return {
    entries: store.entriesOfRuns(transaction, project.id, [...shown]).map((row) => ({
      ...{ from: row.started_at, to: row.ended_at },
      run: row.run_number === null ? null : runCode(row.run_number),
      ...{ stage: row.stage, text: row.activity_text, use_case: row.use_case },
      model: row.model === '' ? '' : modelName({ name: row.model, model_version: row.model_version }),
      source: row.source,
      tokens: row.input + row.cache_write + row.cache_read + row.output,
      ...{ cost: row.cost, session: sessionOf(row.session) },
    })),
    other_runs: otherRuns(
      store
        .groupsOfProject(transaction, project.id)
        .filter(({ run_number: number }) => number !== null && !shown.has(number)),
    ),
  };
}

export const usagePart = { name: 'usage', schema, freeze };
