// Deleting a run, through the API. What happens to its files is in delete-files.test.mjs.
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { deletesOf, PARTS, SECRET } from './deleting.mjs';
import { once } from './filing.mjs';
import { TABLES } from './place.mjs';
import { about } from './switching.mjs';

const { meera, rajesh, elena, tom, paul } = PEOPLE;
const OLD = 'so nothing was done.';
const ACTIVE = 'An active run cannot be deleted.';
const SHOWN = 'RAM shows RUN-001. It can be deleted after another run was published.';
const LATER = 'RAM may show a later publish than SIA knows. Publish again. Until then no run can be deleted.';

test('BR-RUN-12, RULE-RUN-19, BR-RUN-14, BR-ACT-06: texts, documents and configuration go, the row, the publishes and every entry stay, with one more', async (t) => {
  const { rows, deleted, added, entries, projectId, get, runs, everything, idsOf, now } = await deletesOf(t);
  const [first, second] = rows('run');
  const [publishes, earlier, mine] = [rows('run_publish'), entries(), idsOf('RUN-001')];
  const others = Object.fromEntries(
    PARTS.map((table) => [table, rows(table).filter(({ id }) => !mine[table].has(id))]),
  );
  for (const table of PARTS) assert.ok(mine[table].size > 0 && others[table].length > 0, table);
  assert.ok(JSON.stringify(everything()).includes(SECRET));

  const added1 = await added(async () => {
    const { data } = await deleted('RUN-001');
    assert.deepEqual(data, { run: 'RUN-001', deleted: true, files_kept: [], files_not_checked: false });
  });
  for (const table of PARTS) assert.deepEqual(rows(table), others[table], table);
  const at = timeText(now());
  const change = { purpose: '', deleted_at: at, version: 3, changed_at: at, changed_by: rajesh };
  assert.deepEqual(rows('run'), [{ ...first, ...change }, second]);
  assert.deepEqual(rows('run_publish'), publishes);
  assert.deepEqual(runs.lostRows(), []);
  assert.ok(!JSON.stringify(TABLES.map(rows)).includes(SECRET));

  assert.deepEqual(added1.map(about), [
    ['run_delete', 1, 'deleted the run', '[["Status","Inactive","Deleted"]]', null, null, null, null],
  ]);
  const [{ user_name, role, created_at, project_id, project_code, area }] = added1;
  assert.deepEqual(
    [user_name, role, created_at, project_id, project_code, area],
    ['Rajesh V', 'Project admin', at, projectId('SDC'), 'SDC', 'runs'],
  );
  assert.deepEqual(entries().slice(0, earlier.length), earlier);
  assert.ok(!JSON.stringify(entries()).includes('Attempt 1')); // the purpose

  assert.equal((await get('/RUN-001')).status, 404);
  const { body } = await get('');
  assert.deepEqual([body.data.map(({ run }) => run), body.active], [['RUN-002'], 'RUN-002']);
});

test('RULE-RUN-03: the number of a run that was deleted is never used again', async (t) => {
  const { deleted, started, switched, deactivate } = await deletesOf(t);
  await deleted('RUN-001');
  assert.equal((await started('Next', 'RUN-002')).data.run, 'RUN-003');
  await switched(deactivate, 'RUN-003');
  await deleted('RUN-003');
  assert.equal((await started('Another', null)).data.run, 'RUN-004');
});

test('RULE-RUN-18: an active run is not deleted, and after it was deactivated it is, also as the last one', async (t) => {
  const { remove, refused, get, switched, deactivate, deleted } = await deletesOf(t, { isPublished: false });
  await deleted('RUN-001');
  assert.deepEqual((await refused(() => remove('RUN-002'))).slice(0, 3), [422, 'RULE-RUN-18', ACTIVE]);
  assert.deepEqual((await get('/RUN-002')).body.can.delete, { ok: false, why: ACTIVE });
  await switched(deactivate, 'RUN-002');
  assert.deepEqual((await get('/RUN-002')).body.can.delete, { ok: true });
  await deleted('RUN-002');
  assert.deepEqual((await get('')).body.data, []);
});

test('RULE-RUN-18: a run that RAM shows is not deleted before another one was published, and none while a publish is on its way', async (t) => {
  const { remove, refused, get, published, accepted, runJobs, switched, activate, deleted, save } = await deletesOf(t, {
    isPublished: false,
  });
  const says = async (run, code, why) => {
    assert.deepEqual((await refused(() => remove(run))).slice(0, 3), [422, code, why]);
    assert.deepEqual((await get(`/${run}`)).body.can.delete, { ok: false, why });
    assert.deepEqual((await get('')).body.data.find((one) => one.run === run).can.delete, { ok: false, why });
  };
  await switched(activate, 'RUN-001');
  await published('RUN-001');
  await switched(activate, 'RUN-002');
  await says('RUN-001', 'RULE-RUN-18', SHOWN);
  save('B', 'More', { run: 'RUN-002' });
  await accepted('RUN-002');
  await says('RUN-001', 'publish_on_its_way', 'RUN-002 is being published. Delete the run after that.');
  // Its own publish, after it was deactivated.
  await switched(activate, 'RUN-001');
  await says('RUN-002', 'publish_on_its_way', 'RUN-002 is being published, and RAM shows it after that.');
  await runJobs();
  await switched(activate, 'RUN-002');
  await deleted('RUN-001');
});

test('RULE-RUN-18: after a restore nothing is deleted before the next publish, and the folder is looked at in that moment', async (t) => {
  const { remove, refused, get, putLater, published, deleted } = await deletesOf(t);
  await putLater(9); // which nobody has seen yet
  assert.deepEqual((await get('/RUN-001')).body.can.delete, { ok: true });
  assert.deepEqual((await refused(() => remove('RUN-001'))).slice(0, 3), [422, 'RULE-RUN-18', LATER]);
  assert.deepEqual((await get('/RUN-001')).body.can.delete, { ok: false, why: LATER });
  await published('RUN-002');
  await deleted('RUN-001');
});

test('RULE-RUN-18: when nobody knows what RAM shows, a run that it may show says that, and not that RAM shows it', async (t) => {
  const { get, switched, activate, putLater, remove } = await deletesOf(t);
  await switched(activate, 'RUN-001');
  assert.equal((await get('/RUN-002')).body.can.delete.why, SHOWN.replace('001', '002'));
  await putLater(9);
  assert.equal((await remove('RUN-002')).body.message, LATER);
  assert.equal((await get('/RUN-002')).body.can.delete.why, LATER);
});

test('RULE-RUN-18: without the exchange folder nothing is deleted, with the reason', async (t) => {
  const { remove, refused, outside, deleted } = await deletesOf(t);
  await move(outside('exchange'), outside('gone'));
  const [status, code, message] = await refused(() => remove('RUN-001'));
  assert.deepEqual([status, code], [422, 'folder_unreachable']);
  assert.equal(message, 'The exchange folder cannot be reached, so SIA does not know what RAM shows. Try again later.');
  await move(outside('gone'), outside('exchange'));
  await deleted('RUN-001');
});

test('RULE-RUN-18: a run whose file is the newest one in the exchange folder is not deleted, also when a later file was lost', async (t) => {
  const { remove, refused, pathOf, save, published, deleted } = await deletesOf(t);
  rmSync(pathOf('run-SDC-00000002.json')); // RAM finds the file of RUN-001 now
  const text = 'The newest file in the exchange folder is of RUN-001, so RAM may show it.';
  assert.deepEqual((await refused(() => remove('RUN-001'))).slice(0, 3), [
    ...[422, 'RULE-RUN-18'],
    `${text} It can be deleted after another run was published.`,
  ]);
  save('B', 'More', { run: 'RUN-002' });
  await published('RUN-002');
  await deleted('RUN-001');
});

test('RULE-RUN-18, RULE-RUN-09: what happens while SIA looks into the folders counts', async (t) => {
  const { remove, refused, folders, accepted, runJobs, switched, activate, save, everything } = await deletesOf(t);
  /** The work happens after the look into the exchange folder, while SIA looks at the first file. */
  const during = (work) => {
    let before;
    once(folders, 'read', async (real) => {
      await work();
      before = everything();
      return real();
    });
    return async (action) => {
      const { status, body } = await action();
      assert.deepEqual(everything(), before);
      return [status, body.code, body.message];
    };
  };
  // Somebody publishes another run.
  save('B', 'More', { run: 'RUN-002' });
  const publishing = during(() => accepted('RUN-002', { by: meera }));
  assert.deepEqual((await publishing(() => remove('RUN-001'))).slice(0, 2), [422, 'publish_on_its_way']);
  await runJobs();
  // Somebody activates exactly this one.
  const activating = during(() => switched(activate, 'RUN-001', { by: meera }));
  assert.deepEqual(await activating(() => remove('RUN-001')), [
    ...[409, 'changed'],
    `Meera Shah activated RUN-001 in the meantime, ${OLD}`,
  ]);
  assert.equal((await refused(() => remove('RUN-001')))[1], 'RULE-RUN-18');
});

test('RULE-RUN-09: a conflict says who did what and when, also that the run was deleted already', async (t) => {
  const { remove, refused, deleted, switched, activate, later, now } = await deletesOf(t);
  const conflict = async (run, given, text) => {
    const [status, code, message] = await refused(() => remove(run, given));
    assert.deepEqual([status, code, message], [409, 'changed', `${text} in the meantime, ${OLD}`]);
  };
  await conflict('RUN-001', { version: 1 }, 'You deactivated RUN-001');
  await switched(activate, 'RUN-001', { by: meera });
  await conflict('RUN-001', { version: 2 }, 'Meera Shah activated RUN-001');
  await switched(activate, 'RUN-002');
  later(1);
  await deleted('RUN-001', { by: meera });
  await conflict('RUN-001', { version: 4 }, 'Meera Shah deleted RUN-001');
  const { body } = await remove('RUN-001', { version: 4 });
  assert.deepEqual(body.changed, { at: timeText(now()), by: 'Meera Shah' });
  // By the same person, but from a page that is older than that.
  await conflict('RUN-001', { by: meera, version: 3 }, 'You deleted RUN-001');
});

test('S03-4, BR-RUN-14: a repeat whose answer was lost gets the same answer and writes nothing, also in an archived project', async (t) => {
  const { remove, deleted, everything, versionOf, step, runJobs } = await deletesOf(t);
  const version = versionOf('RUN-001');
  const first = await deleted('RUN-001');
  const again = async () => {
    const before = everything();
    const { status, body } = await remove('RUN-001', { version });
    assert.deepEqual([status, body], [200, first]);
    assert.deepEqual(everything(), before);
  };
  await again();
  await runJobs();
  await again();
  assert.equal((await step('archive')).status, 200);
  await again();
});

test('S03-4: two requests at the same moment delete once, and both get the answer', async (t) => {
  const { remove, versionOf, added } = await deletesOf(t);
  const version = versionOf('RUN-001');
  const entries = await added(async () => {
    const answers = await Promise.all([remove('RUN-001', { version }), remove('RUN-001', { version })]);
    assert.deepEqual(
      answers.map(({ status }) => status),
      [200, 200],
    );
    assert.deepEqual(answers[0].body, answers[1].body);
  });
  assert.equal(entries.length, 1);
});

test('BR-RUN-13: only a project admin or platform admin deletes a run, also when the page is bypassed', async (t) => {
  const { remove, refused, get, send, giveRole, projectId, deleted } = await deletesOf(t);
  giveRole(elena, 'sponsor', projectId('SDC'));
  for (const [by, wanted] of [
    [tom, 403],
    [elena, 403],
    [paul, 404], // without a role in the project it does not exist for them
  ])
    assert.equal((await refused(() => remove('RUN-001', { by })))[0], wanted);
  assert.equal((await refused(() => send('DELETE', '/projects/SDC/runs/RUN-001?version=2')))[0], 401);
  const no = { ok: false, why: 'Ask a project admin to delete a run.' };
  const { data } = (await get('', { by: tom })).body;
  for (const { can } of [...data, (await get('/RUN-001', { by: tom })).body]) assert.deepEqual(can.delete, no);
  await deleted('RUN-001', { by: meera });
});

test('BR-RUN-13, RULE-ACC-10: a role that is taken away between the check and the change counts, also for a repeat', async (t) => {
  const { runs, person, change, everything, versionOf, deleted } = await deletesOf(t);
  const version = versionOf('RUN-001');
  const takeRole = () =>
    change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [rajesh]));
  const isRefused = async () => {
    const before = everything();
    await assert.rejects(runs.deleteRun(person(rajesh), 'SDC', 'RUN-001', { version }), { status: 403 });
    assert.deepEqual(everything(), before);
  };
  takeRole();
  await isRefused();
  await deleted('RUN-001', { by: meera });
  await isRefused();
});

test('RULE-RUN-01, RULE-RUN-10: in an archived project no run is deleted, and "can" says why', async (t) => {
  const { remove, refused, step, get, deleted } = await deletesOf(t);
  await step('archive');
  const [status, code, message] = await refused(() => remove('RUN-001'));
  assert.deepEqual([status, code], [422, 'RULE-PRJ-20']);
  assert.deepEqual((await get('/RUN-001')).body.can.delete, { ok: false, why: message });
  await step('restore');
  await deleted('RUN-001');
});

test('S03-8: a run that does not exist, or is of another project, answers 404, and nothing else of the other project changes', async (t) => {
  const { remove, refused, create, approve, person, started, rows, projectId, deleted } = await deletesOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  for (const [run, code] of [
    ['RUN-009', 'SDC'],
    ['RUN-0001', 'SDC'],
    ['RUN-002', 'OTHER'],
  ])
    assert.deepEqual(
      (await refused(() => remove(run, { by: meera, code, version: 1 }))).slice(0, 2),
      [404, 'not_found'],
      `${code} ${run}`,
    );
  const ofOther = () => rows('run').filter((row) => row.project_id === projectId('OTHER'));
  const before = ofOther();
  await deleted('RUN-001');
  assert.deepEqual(ofOther(), before);
});

test('S03-2, S03-6: a request without the version, or with something else, is refused', async (t) => {
  const { send, cookies, refused } = await deletesOf(t);
  for (const query of ['', '?version=0', '?version=x', '?version=2&force=1'])
    assert.equal(
      (await refused(() => send('DELETE', `/projects/SDC/runs/RUN-001${query}`, { cookie: cookies[rajesh] })))[0],
      400,
      query,
    );
});

test('BR-ACT-02, S08-2: when the entry cannot be written, nothing is deleted', async (t) => {
  const { runs, person, everything, versionOf } = await deletesOf(t);
  const before = everything();
  const nameless = { ...person(rajesh), name: '' }; // an entry needs one
  await assert.rejects(runs.deleteRun(nameless, 'SDC', 'RUN-001', { version: versionOf('RUN-001') }));
  assert.deepEqual(everything(), before);
});

test('RUN-07, RULE-RUN-07: a deleted run cannot be compared, read, activated or published', async (t) => {
  const { deleted, compare, readDocument, activate, publish, refused, open } = await deletesOf(t);
  await deleted('RUN-001');
  assert.equal((await compare('RUN-001/RUN-002')).status, 404);
  assert.equal((await compare('RUN-001/RUN-002', { chunk: 'SDC-VISION-001/A' })).status, 404);
  assert.equal((await readDocument('RUN-001', 'SDC-VISION-001')).status, 404);
  assert.equal((await refused(() => activate('RUN-001', { version: 4 })))[0], 404);
  assert.equal((await publish('RUN-001')).status, 404);
  assert.throws(() => open('A', { run: 'RUN-001' }), { status: 404 });
});
