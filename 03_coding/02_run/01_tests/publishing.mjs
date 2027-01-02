// Publishing runs through the API, for tests: what the page sends, and what lies in the exchange folder afterwards.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { stageOf } from './stage.mjs';
import { switchesOf } from './switching.mjs';

export const [WRITE, CHECK] = ['run_publish', 'run_publish_check'];
const contract = resolve(import.meta.dirname, '../../../02_design/02_run/02_contracts/published-run.schema.json');
/** As the design has it, and not the copy next to the code. */
export const SCHEMAS = { 1: JSON.parse(readFileSync(contract, 'utf8')) };
/** What the modules of SIA put into every publish, also when nothing is there (RULE-DIS-24 of 09_discovery). */
export const OWN_PARTS = {
  ...{ 'open-questions': { questions: [] }, usage: { entries: [], other_runs: null } },
  requirements: { to_confirm: 0, packs: ['business', 'technical'].map((kind) => ({ kind, requirements: [] })) },
  reviews: { reviews: [], waiting: [] },
};
export const LATER = 'RAM may show a later publish than SIA knows. Publish again.';
export const NOT_ACTIVE = 'This run is not active. Its documents can be read, not changed.';

/** SDC with the active run RUN-001 that has a text in chunk A, and nothing published. count: more runs before it. */
export async function publishesOf(t, { count = 1, text = 'One' } = {}) {
  const place = await switchesOf(t, count);
  const { send, cookies, get, rows, database, runJobs, later, change, now, outside, exchangeOf } = place;
  const stage = stageOf(place);
  const last = `RUN-00${count}`;
  if (text !== null) stage.save('A', text, { run: last });
  /** What a page sends that shows the run as it is now. body: instead of that. */
  const publish = async (run = last, { by = PEOPLE.rajesh, code = 'SDC', ...body } = {}) => {
    const { data = {} } = (await get(`/${run}`, { by, code })).body;
    const seen = {
      version: data.version ?? 1,
      changes: data.changes ?? 0,
      replaces: data.published?.shown?.run ?? null,
    };
    return send('POST', `/projects/${code}/runs/${run}/publish`, { cookie: cookies[by], body: { ...seen, ...body } });
  };
  /** The answer has to be the run as reading gives it, which fits the contract. */
  const accepted = async (run = last, given = {}) => {
    const { status, body } = await publish(run, given);
    assert.equal(status, 202, JSON.stringify(body));
    assert.deepEqual(body, (await get(`/${run}`, { by: given.by, code: given.code })).body);
    return body;
  };
  const published = async (run, given) => {
    await accepted(run, given);
    await runJobs();
  };
  const pathOf = (...names) => outside('exchange', 'from-sia', ...names);
  /** The files of runs, also unfinished ones. */
  const names = () =>
    existsSync(pathOf())
      ? readdirSync(pathOf())
          .filter((name) => name.startsWith('run-'))
          .sort()
      : [];
  const numbers = () => names().map((name) => Number(/(\d{8})\.json$/.exec(name)?.[1]));
  /** The newest file of a project as RAM finds, reads and checks it, or undefined. */
  const ofRam = async (code = 'SDC') => {
    const ram = exchangeOf('ram');
    const file = (await ram.newest('run')).find(({ project }) => project === code);
    return file && ram.read(file, SCHEMAS);
  };
  /** A later file that the database does not know, as after a restore. */
  const putLater = async (sequence, more = {}) =>
    exchangeOf('sia').write({ ...(await ofRam()), sequence, ...more }, SCHEMAS);
  const said = async (run = last, { by } = {}) => {
    const { data, can } = (await get(`/${run}`, { by })).body;
    return { ...data.published, notices: data.notices.map(({ text: words }) => words), publish: can.publish };
  };
  const listNotices = async () => (await get('')).body.notices.map(({ text: words }) => words);
  /** Time passes, with everybody still signed in. */
  const wait = (minutes) => {
    later(minutes);
    change((transaction) =>
      transaction.run('UPDATE user_session SET created_at = :at, last_used_at = :at', [{ at: timeText(now()) }]),
    );
  };
  /** Three attempts, with the time between them. */
  const allAttempts = async () => {
    for (const minutes of [1, 5, 1]) {
      await runJobs();
      wait(minutes);
    }
  };
  const jobsOf = (kind = WRITE) =>
    database.all('SELECT * FROM job WHERE kind = ? ORDER BY id', [kind]).map((row) => ({ ...row }));
  const publishRows = () => rows('run_publish');
  return {
    ...{ ...place, ...stage, publish, accepted, published, pathOf, names, numbers, ofRam, putLater, said },
    ...{ listNotices, wait, allAttempts, jobsOf, publishRows },
  };
}
