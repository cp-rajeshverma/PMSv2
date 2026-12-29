// What archiving and restoring a project does with its runs, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { about, forRam, OFF, switchesOf } from './switching.mjs';

const { meera, rajesh, tom } = PEOPLE;
const ARCHIVED = 'The project is archived. Restore it first.';

/** The place with a function that archives or restores the project as its page does. */
async function placeOf(t, count) {
  const place = await switchesOf(t, count);
  const { send, cookies, database } = place;
  const step = (name, { by = rajesh, ...body } = {}) => {
    const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
    return send('POST', `/projects/SDC/${name}`, { cookie: cookies[by], body: { version, ...body } });
  };
  return { ...place, step };
}

test('RULE-RUN-10, BR-RUN-05, BR-RUN-14: archiving deactivates the active run with the reason, and restoring does not activate it', async (t) => {
  const { step, rows, added, activeRuns, get, activate, switched, create, approve, person, started } = await placeOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  const [first, second, other] = rows('run');
  const entries = await added(async () => assert.equal((await step('archive', { by: meera })).status, 200));
  const stamp = { changed_at: '2026-12-27T10:02:00Z', changed_by: meera };
  const after = [first, { ...second, ...stamp, is_active: 0, version: 2 }, other];
  assert.deepEqual(rows('run'), after);
  assert.deepEqual(about(entries[0]), [
    ...['run_deactivate', 2, 'deactivated the run, because the project was archived', OFF],
    ...forRam('RUN-002', 'deactivated'),
  ]);
  assert.deepEqual([entries[0].user_name, entries[0].role], ['Meera Shah', 'Platform admin']);
  assert.deepEqual(
    entries.map(({ action }) => action),
    ['run_deactivate', 'project_archive'],
  );
  const { body } = await get('');
  assert.equal(body.active, null);

  const restoring = await added(async () => assert.equal((await step('restore')).status, 200));
  assert.deepEqual(
    restoring.map(({ action }) => action),
    ['project_restore'],
  );
  assert.deepEqual(rows('run'), after);
  await switched(activate, 'RUN-002');
  assert.deepEqual(activeRuns(), [2]);
});

test('RULE-RUN-10: a project without an active run is archived without an entry about a run', async (t) => {
  const { step, deactivate, switched, added, rows } = await placeOf(t);
  await switched(deactivate, 'RUN-002');
  const before = rows('run');
  const entries = await added(async () => assert.equal((await step('archive')).status, 200));
  assert.deepEqual(
    entries.map(({ action }) => action),
    ['project_archive'],
  );
  assert.deepEqual(rows('run'), before);
});

test('RULE-RUN-10: in an archived project no run is activated, deactivated or started, and all can be read', async (t) => {
  const { step, activate, deactivate, start, refused, get } = await placeOf(t);
  await step('archive');
  for (const by of [rajesh, meera])
    for (const work of [
      () => activate('RUN-001', { by }),
      () => activate('RUN-002', { by }),
      () => deactivate('RUN-002', { by }),
      () => start('Another', null, { by }),
    ])
      assert.deepEqual((await refused(work)).slice(0, 3), [422, 'RULE-PRJ-20', ARCHIVED]);
  const no = { ok: false, why: ARCHIVED };
  const { data } = (await get('')).body;
  assert.equal(data.length, 2);
  for (const { run, can } of data) {
    assert.deepEqual([can.activate, can.deactivate], [no, no]);
    const one = (await get(`/${run}`)).body;
    assert.deepEqual([one.can.activate, one.can.deactivate, one.data.status], [no, no, 'inactive']);
  }
  assert.equal((await get('/RUN-002', { by: tom })).body.data.purpose, 'Attempt 2');
});

test('RULE-RUN-09, RULE-RUN-10: whoever had the page open while the project was archived is told', async (t) => {
  const { step, deactivate, refused, everything } = await placeOf(t);
  await step('archive', { by: meera });
  const [status, , message] = await refused(() => deactivate('RUN-002', { version: 1 }));
  const text = 'Meera Shah deactivated RUN-002 in the meantime, so nothing was done.';
  assert.deepEqual([status, message], [409, text]);
  // Whoever archived it wanted the same, so there is nothing to tell.
  const before = everything();
  assert.equal((await deactivate('RUN-002', { by: meera, version: 1 })).status, 200);
  assert.deepEqual(everything(), before);
});

test('RULE-RUN-10, AD-8: when the project cannot be archived, its run stays active', async (t) => {
  const { step, projects, refused, activeRuns } = await placeOf(t);
  assert.equal((await refused(() => step('archive', { version: 99 })))[0], 409);
  projects.onArchive(() => {
    throw new Error('disk full');
  });
  assert.equal((await refused(() => step('archive')))[0], 500);
  assert.deepEqual(activeRuns(), [2]);
});
