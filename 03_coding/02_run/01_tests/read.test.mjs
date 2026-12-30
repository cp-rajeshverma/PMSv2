// The list of runs and one run, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { runsOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;

test('an approved project without a run has an empty list, and says that one can be started', async (t) => {
  const { get } = await runsOf(t);
  const { status, body } = await get('');
  assert.equal(status, 200);
  assert.deepEqual(body, { data: [], more: false, active: null, notices: [], can: { start: { ok: true } } });
});

test('BR-RUN-01, BR-RUN-02: the list has every run with its purpose, the newest first', async (t) => {
  const { started, get, later } = await runsOf(t);
  await started('One');
  later(1);
  await started('Two', 'RUN-001');
  const { body } = await get('');
  const nothing = { in_ram: false, progress: { documents: 0, chunks: 0, validated: 0 } };
  const EMPTY = { ok: false, why: 'There is nothing to publish before the first document is saved.' };
  const NEVER = { ok: false, why: 'An active run cannot be deleted.' };
  const ACTIVE = { ok: false, why: 'The run is already active.' };
  const INACTIVE = { ok: false, why: 'The run is not active.' };
  assert.deepEqual(body.data, [
    {
      run: 'RUN-002',
      purpose: 'Two',
      status: 'active',
      ...nothing,
      started_at: '2026-12-27T10:01:00Z',
      version: 1,
      can: { activate: ACTIVE, deactivate: { ok: true }, publish: EMPTY, delete: NEVER },
    },
    {
      run: 'RUN-001',
      purpose: 'One',
      status: 'inactive',
      ...nothing,
      started_at: '2026-12-27T10:00:00Z',
      version: 2,
      can: {
        ...{ activate: { ok: true }, deactivate: INACTIVE },
        ...{ publish: { ok: false, why: 'Only the active run can be published.' }, delete: { ok: true } },
      },
    },
  ]);
  assert.deepEqual([body.active, body.more], ['RUN-002', false]);
});

test('S03-7: the list has a limit, and says when there is more', async (t) => {
  const { started, get } = await runsOf(t);
  for (const number of [1, 2, 3]) await started(`Run ${number}`, number === 1 ? null : `RUN-00${number - 1}`);
  const codes = async (query) => {
    const { body } = await get(query);
    return [body.data.map(({ run }) => run), body.more, body.active];
  };
  assert.deepEqual(await codes('?limit=2'), [['RUN-003', 'RUN-002'], true, 'RUN-003']);
  assert.deepEqual(await codes('?limit=3'), [['RUN-003', 'RUN-002', 'RUN-001'], false, 'RUN-003']);
  for (const limit of [0, 501, 'x']) assert.equal((await get(`?limit=${limit}`)).status, 400);
});

const NOT_MEASURED = { name: 'Usage', value: 'Not measured yet' };
test('one run can be read, also an inactive one, and it names the active one', async (t) => {
  const { started, get } = await runsOf(t);
  await started('One');
  const second = await started('Two', 'RUN-001');
  assert.deepEqual((await get('/RUN-002')).body, second);
  const { data } = (await get('/RUN-001')).body;
  assert.deepEqual(
    [data.run, data.purpose, data.status, data.version, data.active],
    ['RUN-001', 'One', 'inactive', 2, 'RUN-002'],
  );
  // What there is nothing of is empty, and not invented.
  assert.deepEqual(
    [data.documents, data.not_validated, data.facts, data.published],
    [[], 0, [NOT_MEASURED], { in_ram: false, shown: null, may_be_later: false, changes_since: null, state: 'idle' }],
  );
});

test('S03-8: a run that does not exist, or of another project, answers 404', async (t) => {
  const { started, get, create, approve, person } = await runsOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('One');
  for (const [path, code] of [
    ['/RUN-002', 'SDC'],
    ['/RUN-0001', 'SDC'],
    ['/RUN-99999999999999999999999', 'SDC'],
    ['/RUN-1', 'SDC'],
    ['/RUN-001', 'OTHER'],
  ]) {
    const { status, body } = await get(path, { by: meera, code });
    assert.deepEqual([status, body.code], [404, 'not_found'], `${code} ${path}`);
  }
});

test('S05-2, S03-8: everybody with a role in the project reads runs, and nobody else', async (t) => {
  const { started, get, send, giveRole, projectId } = await runsOf(t);
  await started('One');
  giveRole(paul, 'sponsor', projectId('SDC'));
  for (const path of ['', '/RUN-001']) {
    for (const by of [meera, rajesh, tom, paul]) assert.equal((await get(path, { by })).status, 200);
    const [hidden, missing] = [await get(path, { by: elena }), await get(path, { by: elena, code: 'NOPE' })];
    assert.equal(hidden.status, 404);
    assert.deepEqual([hidden.body.code, hidden.body.message], [missing.body.code, missing.body.message]);
    assert.equal((await send('GET', `/projects/SDC/runs${path}`)).status, 401);
  }
});

test('the runs of an archived project can still be read', async (t) => {
  const { started, get, setProject } = await runsOf(t);
  await started('One');
  setProject('is_active = 0');
  assert.equal((await get('', { by: tom })).body.data.length, 1);
  assert.equal((await get('/RUN-001', { by: tom })).body.data.purpose, 'One');
});

test('reading changes nothing', async (t) => {
  const { started, get, everything } = await runsOf(t);
  await started('One');
  const before = everything();
  await get('');
  await get('/RUN-001');
  assert.deepEqual(everything(), before);
});

test('RULE-RUN-01, RULE-RUN-10: the list says when no run is active, and when nobody can work in the project', async (t) => {
  const { started, get, setProject, create, person, runs } = await runsOf(t);
  const noticesFor = async (by, code) => {
    const { notices, can, data } = (await get('', { by, code })).body;
    return [notices.map(({ kind, text }) => [kind, text.split('. ')[0]]), can.start.why, data[0]?.can.activate.why];
  };
  await started('One');
  assert.deepEqual((await noticesFor(rajesh))[0], []);
  runs.deactivateRun(person(rajesh), 'SDC', 'RUN-001', { version: 1 });
  const ask = ['Ask a project admin to start a run.', 'Ask a project admin to activate or deactivate a run.'];
  assert.deepEqual(await noticesFor(tom), [[['warn', 'No run is active']], ...ask]);
  assert.deepEqual(await noticesFor(rajesh), [[['warn', 'No run is active']], undefined, undefined]);
  setProject('is_active = 0');
  // For everybody the same: a project admin could not help either.
  const ARCHIVED = 'The project is archived. Restore it first.';
  for (const by of [tom, rajesh, meera])
    assert.deepEqual(await noticesFor(by), [[['info', 'This project is archived']], ARCHIVED, ARCHIVED]);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  const notYet = [[['info', 'This project is not approved yet']], 'The project is not approved yet.', undefined];
  assert.deepEqual(await noticesFor(meera, 'OTHER'), notYet);
});

test('RULE-RUN-07, RULE-RUN-10: a run says why nothing can be saved into it, and first what concerns the whole project', async (t) => {
  const { started, get, setProject, save, later, runs, person } = await runsOf(t);
  /** The first sentence of each notice, the same for everybody. */
  const noticesOf = async (run) => {
    const seen = [];
    for (const by of [rajesh, tom])
      seen.push((await get(`/${run}`, { by })).body.data.notices.map(({ kind, text }) => [kind, text.split('. ')[0]]));
    assert.deepEqual(seen[0], seen[1]);
    return seen[0];
  };
  await started('One');
  await started('Two', 'RUN-001');
  const NOT_ACTIVE = ['info', 'This run is not active'];
  assert.deepEqual([await noticesOf('RUN-001'), await noticesOf('RUN-002')], [[NOT_ACTIVE], []]);
  later(1);
  save({ customer: 'AISMITH', description: 'Teams order.' });
  const CHANGED = ['warn', 'The configuration changed after this run started'];
  assert.deepEqual([await noticesOf('RUN-001'), await noticesOf('RUN-002')], [[NOT_ACTIVE, CHANGED], [CHANGED]]);
  runs.deactivateRun(person(rajesh), 'SDC', 'RUN-002', { version: 1 });
  const none = [['warn', 'No run is active'], CHANGED];
  assert.deepEqual([await noticesOf('RUN-001'), await noticesOf('RUN-002')], [none, none]);
  setProject('is_active = 0');
  assert.deepEqual(await noticesOf('RUN-002'), [['info', 'This project is archived'], CHANGED]);
  setProject("is_active = 1, status = 'draft'");
  assert.deepEqual(await noticesOf('RUN-002'), [['info', 'This project is not approved yet'], CHANGED]);
});
