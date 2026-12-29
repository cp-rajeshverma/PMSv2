// Activating and deactivating runs through the API, for tests.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runsOf } from './place.mjs';

const { rajesh } = PEOPLE;
export const runCode = (number) => `RUN-00${number}`;

/** The place of runsOf with the runs RUN-001 to RUN-00<count>, a minute apart. The last one is active. */
export async function switchesOf(t, count = 2) {
  const place = await runsOf(t);
  const { send, cookies, database, projectId, started, activeRuns, later, get, entries } = place;
  for (let number = 1; number <= count; number += 1) {
    await started(`Attempt ${number}`, number === 1 ? null : runCode(number - 1));
    later(1);
  }
  const versionOf = (run, code = 'SDC') =>
    database.get('SELECT version FROM run WHERE project_id = ? AND number = ?', [
      projectId(code),
      Number(run.slice('RUN-'.length)),
    ])?.version ?? 1;
  const activeNow = (code) => activeRuns(code).map(runCode)[0] ?? null;
  /** What a page sends that shows the runs as they are now. body: instead of that. */
  const activate = (run, { by = rajesh, code = 'SDC', ...body } = {}) =>
    send('POST', `/projects/${code}/runs/${run}/activate`, {
      cookie: cookies[by],
      body: { version: versionOf(run, code), replaces: activeNow(code), ...body },
    });
  const deactivate = (run, { by = rajesh, code = 'SDC', ...body } = {}) =>
    send('POST', `/projects/${code}/runs/${run}/deactivate`, {
      cookie: cookies[by],
      body: { version: versionOf(run, code), ...body },
    });
  /** Archives or restores the project as its page does. */
  const step = (name, { by = rajesh, ...body } = {}) => {
    const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
    return send('POST', `/projects/SDC/${name}`, { cookie: cookies[by], body: { version, ...body } });
  };
  /** The answer has to be the run as reading gives it, which fits the contract. */
  const switched = async (action, run, given = {}) => {
    const { status, body } = await action(run, given);
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual(body, (await get(`/${run}`, { by: given.by, code: given.code })).body);
    return body;
  };
  /** The entries that the work added. */
  const added = async (work) => {
    const before = entries().length;
    await work();
    return entries().slice(before);
  };
  return { ...place, versionOf, activate, deactivate, step, switched, added };
}

/** What an entry about the status of a run says. */
export const about = (entry) => [
  ...[entry.action, entry.run_number, entry.text, entry.changed],
  ...[entry.ram_type, entry.ram_text, entry.ram_item_kind, entry.ram_item_code],
];
export const OFF = '[["Status","Active","Inactive"]]';
export const ON = '[["Status","Inactive","Active"]]';
/** The columns of about() after "changed", for RAM. */
export const forRam = (run, what) => ['status_change', `${run} was ${what}`, 'run', run];
