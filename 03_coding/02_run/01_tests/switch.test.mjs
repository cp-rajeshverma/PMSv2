// Activating and deactivating a run, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { about, forRam, OFF, ON, switchesOf } from './switching.mjs';

const { meera, rajesh, elena, tom } = PEOPLE;
const OLD = 'so nothing was done.';
const messageOf = async (refused, work) => {
  const [status, code, message] = await refused(work);
  assert.deepEqual([status, code], [409, 'changed']);
  return message;
};

test('BR-RUN-03, BR-RUN-04, RULE-RUN-06, BR-RUN-14: activating takes the place of the active run, with an entry for each of the two', async (t) => {
  const { rows, activate, switched, added, activeRuns, projectId } = await switchesOf(t, 3);
  const [first, second, third] = rows('run');
  const others = () => ['run_configuration', 'document', 'chunk_text', 'run_publish'].map(rows);
  const before = others();
  let body;
  const entries = await added(async () => {
    body = await switched(activate, 'RUN-001', { by: meera });
  });
  assert.deepEqual(
    [body.data.run, body.data.status, body.data.version, body.data.active, body.data.purpose],
    ['RUN-001', 'active', 3, 'RUN-001', 'Attempt 1'],
  );
  assert.deepEqual(activeRuns(), [1]);
  const stamp = { changed_at: '2026-12-27T10:03:00Z', changed_by: meera };
  assert.deepEqual(rows('run'), [
    { ...first, ...stamp, is_active: 1, version: 3 },
    second,
    { ...third, ...stamp, is_active: 0, version: 2 },
  ]);
  assert.deepEqual(others(), before);
  assert.deepEqual(entries.map(about), [
    [
      ...['run_deactivate', 3, 'deactivated the run, because RUN-001 was activated', OFF],
      ...forRam('RUN-003', 'deactivated'), // RULE-ACT-18: without the other run
    ],
    ['run_activate', 1, 'activated the run', ON, ...forRam('RUN-001', 'activated')],
  ]);
  for (const entry of entries)
    assert.deepEqual(
      [entry.user_name, entry.role, entry.created_at, entry.project_id, entry.project_code, entry.area],
      ['Meera Shah', 'Platform admin', stamp.changed_at, projectId('SDC'), 'SDC', 'runs'],
    );
});

test('BR-RUN-05, RULE-RUN-06, BR-RUN-14: after deactivating the project has no active run, and one can be activated again', async (t) => {
  const { rows, activate, deactivate, switched, added, activeRuns, get } = await switchesOf(t);
  const [first, second] = rows('run');
  const off = await added(async () => {
    const { data } = await switched(deactivate, 'RUN-002');
    assert.deepEqual([data.status, data.version, data.active], ['inactive', 2, null]);
  });
  assert.deepEqual(activeRuns(), []);
  assert.deepEqual(rows('run'), [
    first,
    { ...second, is_active: 0, version: 2, changed_at: '2026-12-27T10:02:00Z', changed_by: rajesh },
  ]);
  assert.deepEqual(off.map(about), [
    ['run_deactivate', 2, 'deactivated the run', OFF, ...forRam('RUN-002', 'deactivated')],
  ]);
  assert.deepEqual([off[0].user_name, off[0].role], ['Rajesh V', 'Project admin']);
  assert.equal((await get('')).body.active, null);
  const on = await added(() => switched(activate, 'RUN-002'));
  assert.deepEqual(on.map(about), [['run_activate', 2, 'activated the run', ON, ...forRam('RUN-002', 'activated')]]);
  assert.deepEqual(activeRuns(), [2]);
});

test('BR-RUN-03, RULE-RUN-06: a run of another project is not touched', async (t) => {
  const { create, approve, person, started, activate, deactivate, switched, activeRuns } = await switchesOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  await switched(activate, 'RUN-001');
  assert.deepEqual([activeRuns('SDC'), activeRuns('OTHER')], [[1], [1]]);
  await switched(deactivate, 'RUN-001', { by: meera, code: 'OTHER' });
  assert.deepEqual([activeRuns('SDC'), activeRuns('OTHER')], [[1], []]);
});

test('BR-RUN-03, RULE-RUN-09: two people at the same moment leave exactly one active run, and one of them is told', async (t) => {
  const { activate, activeRuns } = await switchesOf(t, 3);
  const seen = { replaces: 'RUN-003', version: 2 };
  const answers = await Promise.all([
    activate('RUN-001', { by: rajesh, ...seen }),
    activate('RUN-002', { by: meera, ...seen }),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
  const isFirst = answers[0].status === 200;
  const loser = answers[isFirst ? 1 : 0].body;
  const [by, run] = isFirst ? ['Rajesh V', 1] : ['Meera Shah', 2];
  assert.equal(loser.message, `${by} activated RUN-00${run} in the meantime, ${OLD}`);
  assert.deepEqual(loser.changed, { at: '2026-12-27T10:03:00Z', by });
  assert.deepEqual(activeRuns(), [run]);
});

test('RULE-RUN-09: an outdated version is refused, and says who did what to which run and when', async (t) => {
  const { activate, deactivate, switched, refused, later } = await switchesOf(t);
  const say = (work) => messageOf(refused, work);
  // The page showed RUN-001 as active, before RUN-002 was started.
  assert.equal(
    await say(() => deactivate('RUN-001', { by: meera, version: 1 })),
    `Rajesh V deactivated RUN-001 in the meantime, ${OLD}`,
  );
  assert.equal(await say(() => deactivate('RUN-002', { version: 9 })), `You started RUN-002 in the meantime, ${OLD}`);
  await switched(activate, 'RUN-001', { by: meera });
  later(1);
  for (const work of [
    () => activate('RUN-001', { version: 2, replaces: 'RUN-002' }), // the same wish, by somebody else
    () => deactivate('RUN-001', { version: 2 }),
    () => deactivate('RUN-001', { version: 1 }),
  ])
    assert.equal(await say(work), `Meera Shah activated RUN-001 in the meantime, ${OLD}`);
  const { body } = await deactivate('RUN-001', { version: 2 });
  assert.deepEqual(body.changed, { at: '2026-12-27T10:02:00Z', by: 'Meera Shah' });
});

test('RULE-RUN-09: activating is refused when another run is active than the dialog named', async (t) => {
  const { activate, deactivate, switched, refused } = await switchesOf(t, 3);
  const say = (replaces) => messageOf(refused, () => activate('RUN-001', { by: meera, replaces }));
  for (const replaces of [null, 'RUN-002'])
    assert.equal(await say(replaces), `Rajesh V started RUN-003 in the meantime, ${OLD}`);
  await switched(deactivate, 'RUN-003');
  assert.equal(await say('RUN-003'), `Rajesh V deactivated RUN-003 in the meantime, ${OLD}`);
  assert.equal(await say('RUN-009'), `RUN-009 is not active any more, ${OLD}`);
  await switched(activate, 'RUN-001', { by: meera, replaces: null });
});

test('RULE-RUN-09, S03-4: a repeat whose answer was lost gets the run and writes nothing', async (t) => {
  const { activate, deactivate, switched, everything, refused, later } = await switchesOf(t);
  const again = async (action, given) => {
    const first = await switched(action, 'RUN-001', given);
    later(1);
    const before = everything();
    const { status, body } = await action('RUN-001', given);
    assert.deepEqual([status, body], [200, first]);
    assert.deepEqual(everything(), before);
    // Of somebody else it is no repeat.
    assert.equal((await refused(() => action('RUN-001', { ...given, by: meera })))[0], 409);
  };
  await again(activate, { version: 2, replaces: 'RUN-002' });
  await again(deactivate, { version: 3 });
  // Two versions later, and the other action with the same version.
  assert.equal((await refused(() => activate('RUN-001', { version: 2, replaces: 'RUN-002' })))[0], 409);
  assert.equal((await refused(() => activate('RUN-001', { version: 3, replaces: null })))[0], 409);
  // Active again by the same person, but not with this request.
  await switched(activate, 'RUN-001');
  assert.equal((await refused(() => activate('RUN-001', { version: 2, replaces: 'RUN-002' })))[0], 409);
});

test('RULE-RUN-06: a run that has the wanted status already is refused with the reason', async (t) => {
  const { activate, deactivate, refused } = await switchesOf(t);
  const say = async (work) => (await refused(work)).slice(0, 3);
  assert.deepEqual(await say(() => deactivate('RUN-001')), [422, 'not_active', 'The run is not active.']);
  assert.deepEqual(await say(() => activate('RUN-002')), [422, 'already_active', 'The run is already active.']);
});

test('BR-RUN-13: a team member and everybody without a role in the project are refused, and read why', async (t) => {
  const { activate, deactivate, refused, send, get } = await switchesOf(t);
  for (const work of [(by) => activate('RUN-001', { by }), (by) => deactivate('RUN-002', { by })]) {
    const statusOf = async (by) => (await refused(() => work(by)))[0];
    assert.deepEqual([await statusOf(tom), await statusOf(elena)], [403, 404]);
  }
  for (const [name, body] of Object.entries({ activate: { version: 2, replaces: null }, deactivate: { version: 2 } }))
    assert.equal((await refused(() => send('POST', `/projects/SDC/runs/RUN-001/${name}`, { body })))[0], 401);
  const no = { ok: false, why: 'Ask a project admin to activate or deactivate a run.' };
  const { data } = (await get('', { by: tom })).body;
  for (const { can } of [...data, (await get('/RUN-001', { by: tom })).body])
    assert.deepEqual([can.activate, can.deactivate], [no, no]);
});

test('BR-RUN-13: the buttons say what is possible with each run, in the list and on its page', async (t) => {
  const { get } = await switchesOf(t);
  const empty = { ok: false, why: 'There is nothing to publish before the first document is saved.' };
  const closed = { ok: false, why: 'Only the active run can be published.' };
  const never = { ok: false, why: 'An active run cannot be deleted.' };
  const on = {
    activate: { ok: false, why: 'The run is already active.' },
    deactivate: { ok: true },
    publish: empty,
    delete: never,
  };
  const off = {
    activate: { ok: true },
    deactivate: { ok: false, why: 'The run is not active.' },
    publish: closed,
    delete: { ok: true },
  };
  for (const by of [rajesh, meera]) {
    const { data } = (await get('', { by })).body;
    for (const [index, wanted] of [on, off].entries()) {
      assert.deepEqual(data[index].can, wanted);
      assert.deepEqual((await get(`/${data[index].run}`, { by })).body.can, wanted);
    }
  }
});

test('BR-RUN-13, RULE-ACC-10: a role that is taken away between the check and the change counts', async (t) => {
  const { runs, person, change, everything, create, giveRole, projectId } = await switchesOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [rajesh]));
  giveRole(rajesh, 'project_admin', projectId('OTHER')); // which says nothing about SDC
  giveRole(rajesh, 'team_member', projectId('SDC'));
  const before = everything();
  const [who, seen] = [person(rajesh), { version: 2, replaces: 'RUN-002' }];
  assert.throws(() => runs.activateRun(who, 'SDC', 'RUN-001', seen), { status: 403 });
  assert.throws(() => runs.deactivateRun(who, 'SDC', 'RUN-002', { version: 1 }), { status: 403 });
  // Also a repeat.
  assert.throws(() => runs.deactivateRun(who, 'SDC', 'RUN-001', { version: 1 }), { status: 403 });
  assert.deepEqual(everything(), before);
});

test('S03-8: a run that does not exist, was deleted, or is of another project, answers 404', async (t) => {
  const { activate, deactivate, refused, create, approve, person, change } = await switchesOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  change((transaction) => transaction.run("UPDATE run SET deleted_at = 'x', purpose = '' WHERE number = 1"));
  for (const [run, code] of [
    ['RUN-001', 'SDC'],
    ['RUN-009', 'SDC'],
    ['RUN-0002', 'SDC'],
    ['RUN-002', 'OTHER'],
  ]) {
    for (const action of [activate, deactivate]) {
      const [status, word] = await refused(() => action(run, { by: meera, code, version: 1 }));
      assert.deepEqual([status, word], [404, 'not_found'], `${code} ${run}`);
    }
  }
});

test('S03-2, S03-6: a request without the version, or with other fields, is refused', async (t) => {
  const { activate, deactivate, refused } = await switchesOf(t);
  for (const [work, field] of [
    [() => activate('RUN-001', { version: undefined }), 'version'],
    [() => activate('RUN-001', { version: 0 }), 'version'],
    [() => activate('RUN-001', { replaces: undefined }), 'replaces'],
    [() => activate('RUN-001', { replaces: 'RUN-1' }), 'replaces'],
    [() => activate('RUN-001', { purpose: 'x' }), 'purpose'],
    [() => deactivate('RUN-002', { version: undefined }), 'version'],
    [() => deactivate('RUN-002', { replaces: null }), 'replaces'],
  ]) {
    const [status, , , fields] = await refused(work);
    assert.deepEqual([status, Object.keys(fields)], [400, [field]]);
  }
});

test('BR-RUN-14, AD-8: when an entry cannot be written, no run is switched', async (t) => {
  const { runs, person, everything } = await switchesOf(t);
  const before = everything();
  const nobody = { ...person(rajesh), name: '' };
  const seen = { version: 2, replaces: 'RUN-002' };
  assert.throws(() => runs.activateRun(nobody, 'SDC', 'RUN-001', seen), /needs a person/);
  assert.throws(() => runs.deactivateRun(nobody, 'SDC', 'RUN-002', { version: 1 }), /needs a person/);
  assert.deepEqual(everything(), before);
});

test('BR-RUN-07, RULE-RUN-11: a saved change of the configuration is a notice on every run that started before', async (t) => {
  const { get, save, later, started } = await switchesOf(t);
  const noticesOf = async (run) => (await get(`/${run}`, { by: tom })).body.data.notices;
  // An inactive run has another notice before it.
  const inactive = await noticesOf('RUN-001');
  assert.deepEqual([inactive.length, await noticesOf('RUN-002')], [1, []]);
  later(1);
  save({ customer: 'AISMITH', description: 'Teams order.' }); // a plain save, without a new revision
  const text =
    'The configuration changed after this run started. New prompts use the latest one. Saved drafts keep what they were built with.';
  const { data } = (await get('/RUN-002')).body;
  assert.deepEqual(data.notices, [{ kind: 'warn', text }]);
  assert.deepEqual(
    data.configuration.map(({ part, changed }) => [part, changed]),
    [
      ['profile', true],
      ['packs', false],
      ['models', false],
    ],
  );
  assert.deepEqual(await noticesOf('RUN-001'), [...inactive, { kind: 'warn', text }]);
  assert.deepEqual((await started('Attempt 3', 'RUN-002')).data.notices, []);
});

test('BR-RUN-14, RULE-ACT-16: a run shows its latest eight entries, the newest first, and none of another run or project', async (t) => {
  const { get, activate, deactivate, switched, create, approve, person, started, later } = await switchesOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  const activityOf = async (run) => (await get(`/${run}`)).body.data.activity;
  assert.deepEqual(await activityOf('RUN-001'), [
    {
      ...{ at: '2026-12-27T10:01:00Z', by: 'Rajesh V', role: 'Project admin' },
      text: 'deactivated the run, because RUN-002 was started',
    },
    { at: '2026-12-27T10:00:00Z', by: 'Rajesh V', role: 'Project admin', text: 'started the run' },
  ]);
  // The third run of all, and the first one of its project.
  const there = (await get('/RUN-001', { by: meera, code: 'OTHER' })).body.data.activity;
  assert.deepEqual(
    there.map(({ by, text }) => [by, text]),
    [['Meera Shah', 'started the run']],
  );
  // All within the same second: only the order of the entries says what came last.
  for (let turn = 0; turn < 4; turn += 1) {
    await switched(deactivate, 'RUN-002');
    await switched(activate, 'RUN-002');
  }
  const [on, off] = ['activated the run', 'deactivated the run'];
  const texts = async () => (await activityOf('RUN-002')).map(({ text }) => text);
  assert.deepEqual(await texts(), [on, off, on, off, on, off, on, off]);
  later(1);
  const { data } = await switched(deactivate, 'RUN-002', { by: meera });
  assert.deepEqual(data.activity[0], {
    ...{ at: '2026-12-27T10:03:00Z', by: 'Meera Shah', role: 'Platform admin', text: off },
  });
  assert.equal(data.activity.length, 8);
});
