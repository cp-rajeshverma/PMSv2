// Archiving and restoring a project, through the API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breakFolder, canOf, holdNext, completeOf as place } from './complete.mjs';
import { fits, fitsList, form, PEOPLE } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const TITLE = 'Software Development Center';

const approved = async ({ step }) => {
  await step('send', { by: rajesh });
  await step('approve');
};
/** Every table without the columns that archiving changes in the project, and without entries and jobs. */
const recordsOf = ({ all }) => {
  const [projects, ...others] = all();
  const kept = projects.map(({ is_active, version, changed_at, changed_by, ...row }) => row);
  return [kept, ...others.slice(0, 6)];
};

for (const [status, by, role] of [
  ['draft', rajesh, 'Project admin'],
  ['approved', meera, 'Platform admin'],
]) {
  test(`BR-PRJ-14, BR-PRJ-15, RULE-PRJ-20: a project that is ${status} is archived and restored as it was, with one entry each`, async (t) => {
    const site = await place(t);
    const { step, get, entries, database, versionOf } = site;
    if (status === 'approved') await approved(site);
    const { data: before } = await get();
    const [records, count, version] = [recordsOf(site), entries().length, versionOf('SDC')];
    const row = () => ({ ...database.get("SELECT status, is_active, version FROM project WHERE code = 'SDC'") });

    const archived = await step('archive', { by });
    assert.equal(archived.status, 200, JSON.stringify(archived.body));
    assert.ok(fits(archived.body), JSON.stringify(fits.errors));
    assert.deepEqual(row(), { status, is_active: 0, version: version + 1 });
    const name = by === rajesh ? 'Rajesh V' : 'Meera Shah';
    const at = `2026-12-27T10:0${status === 'approved' ? 3 : 1}:00Z`;
    assert.deepEqual([archived.body.data.status, archived.body.data.archived], ['archived', { at, by: name }]);
    assert.deepEqual(canOf(archived.body), ['restore']);
    assert.deepEqual(recordsOf(site), records);
    const now = status === 'draft' ? 'Draft' : 'Approved';
    const first = entries().at(-1);
    assert.deepEqual(
      [first.action, first.user_name, first.role, first.text, first.area, first.project_code],
      ['project_archive', name, role, `archived the project ${TITLE}`, 'setup', 'SDC'],
    );
    assert.deepEqual(JSON.parse(first.changed), [['Status', now, 'Archived']]);

    const { status: code, body } = await step('restore', { by });
    assert.equal(code, 200);
    assert.ok(fits(body), JSON.stringify(fits.errors));
    assert.deepEqual(row(), { status, is_active: 1, version: version + 2 });
    assert.deepEqual({ ...body.data, version }, before);
    assert.equal(body.data.archived, null);
    assert.deepEqual(recordsOf(site), records);
    const second = entries().at(-1);
    assert.deepEqual(
      [second.action, second.role, second.text],
      ['project_restore', role, `restored the project ${TITLE}`],
    );
    assert.deepEqual(JSON.parse(second.changed), [['Status', 'Archived', now]]);
    assert.equal(entries().length, count + 2);
  });
}

test('RULE-PRJ-19: a project in review is not archived, and the answer says what to do first', async (t) => {
  const { step, refused, get } = await place(t);
  await step('send', { by: rajesh });
  const why = 'The project is in review. Withdraw it, or wait for the decision, to archive it.';
  for (const by of [rajesh, meera]) {
    assert.deepEqual(await refused(() => step('archive', { by })), [422, 'RULE-PRJ-19', why, undefined]);
    assert.deepEqual((await get('', by)).can.archive, { ok: false, why });
  }
  await step('withdraw', { by: rajesh });
  assert.equal((await step('archive', { by: rajesh })).status, 200);
});

test('RULE-PRJ-19, S05-3: only a project admin or a platform admin archives and restores', async (t) => {
  const { step, refused, send, giveRole, projectId, setProject, change } = await place(t);
  giveRole(tom, 'team_member', projectId('SDC'));
  for (const [name, isActive] of [
    ['archive', 1],
    ['restore', 0],
  ]) {
    setProject(`is_active = ${isActive}`);
    const statusOf = async (by) => (await refused(() => step(name, { by })))[0];
    assert.deepEqual([await statusOf(tom), await statusOf(elena), await statusOf(paul)], [403, 404, 404], name);
    assert.equal((await refused(() => send('POST', `/projects/SDC/${name}`, { body: { version: 1 } })))[0], 401);
    const unknown = await refused(() => step(name, { reason: 'x' }));
    assert.deepEqual([unknown[0], Object.keys(unknown[3])], [400, ['reason']]);
  }
  // Whoever may only read the project sees that it is archived, and no button.
  change((transaction) =>
    transaction.run(
      `UPDATE role_feature_map SET is_active = 0 WHERE feature_id = (SELECT id FROM feature WHERE code = 'project.archive')`,
    ),
  );
  const { can } = (await send('GET', '/projects/SDC', { cookie: `__Host-sia_session=${String(meera).repeat(43)}` }))
    .body;
  assert.deepEqual(can.restore, { ok: false, why: 'Your role in this project does not include this.' });
});

test('RULE-ACC-10: a role that is taken away between the check and the archiving counts', async (t) => {
  const { projects, person, change, all, versionOf, setProject } = await place(t);
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0'));
  for (const [name, isActive] of [
    ['archiveProject', 1],
    ['restoreProject', 0],
  ]) {
    setProject(`is_active = ${isActive}`);
    const before = all();
    assert.throws(() => projects[name](person(rajesh), 'SDC', { version: versionOf('SDC') }), { status: 403 }, name);
    assert.deepEqual(all(), before, name);
  }
});

test('RULE-PRJ-19, RULE-ACC-10: the feature of archiving counts, in the change and for the buttons', async (t) => {
  const { projects, person, change, all, versionOf, setProject } = await place(t);
  change((transaction) =>
    transaction.run(
      `UPDATE role_feature_map SET is_active = 0 WHERE feature_id = (SELECT id FROM feature WHERE code = 'project.archive')`,
    ),
  );
  for (const [name, button, isActive] of [
    ['archiveProject', 'archive', 1],
    ['restoreProject', 'restore', 0],
  ]) {
    setProject(`is_active = ${isActive}`);
    const before = all();
    assert.throws(() => projects[name](person(meera), 'SDC', { version: versionOf('SDC') }), { status: 403 }, name);
    assert.deepEqual(all(), before, name);
    const why = 'Your role in this project does not include this.';
    assert.deepEqual(projects.getProject(person(meera), 'SDC').can[button], { ok: false, why });
  }
});

test('RULE-PRJ-20: another module that would only act later is refused, because the change cannot wait for it', async (t) => {
  const { projects, step, refused } = await place(t);
  projects.onArchive(async () => {
    throw new Error('too late');
  });
  assert.equal((await refused(() => step('archive')))[0], 500);
});

test('AD-9, S03-4: an old page is refused, and a repeat gets the project without another entry', async (t) => {
  const { step, refused, entries, versionOf, put, later } = await place(t);
  const [status, code, message] = await refused(() => step('archive', { by: rajesh, version: 9 }));
  assert.deepEqual([status, code], [409, 'changed']);
  assert.equal(message, 'You changed this project in the meantime, so nothing was done.');

  await step('archive', { by: rajesh, version: 1 });
  let count = entries().length;
  const again = await step('archive', { by: rajesh, version: 1 });
  assert.deepEqual([again.status, again.body.data.status, versionOf('SDC')], [200, 'archived', 2]);
  assert.equal(entries().length, count);
  const others = await refused(() => step('archive', { by: meera, version: 1 }));
  assert.deepEqual(others.slice(0, 3), [
    409,
    'changed',
    'Rajesh V changed this project in the meantime, so nothing was done.',
  ]);
  assert.equal((await refused(() => step('restore', { by: rajesh, version: 1 })))[0], 409);

  await step('restore', { by: rajesh, version: 2 });
  count = entries().length;
  const twice = await step('restore', { by: rajesh, version: 2 });
  assert.deepEqual([twice.status, twice.body.data.status, versionOf('SDC')], [200, 'draft', 3]);
  assert.equal(entries().length, count);
  assert.equal((await refused(() => step('restore', { by: meera, version: 2 })))[0], 409);
  assert.equal((await refused(() => step('archive', { by: rajesh, version: 1 })))[0], 409);
  assert.equal((await refused(() => step('archive', { by: rajesh, version: 2 })))[0], 409);

  // The last change was a save or a step of the approval, and not a restoring.
  later(1);
  await put({ description: 'Changed.' });
  assert.equal((await refused(() => step('restore', { by: rajesh, version: 3 })))[0], 409);
  await step('send', { by: rajesh });
  assert.equal((await refused(() => step('restore', { by: rajesh, version: 4 })))[0], 409);
});

test('an archived project is not archived again, and only an archived one is restored', async (t) => {
  const { step, refused } = await place(t);
  assert.deepEqual((await refused(() => step('restore'))).slice(0, 3), [
    422,
    'not_archived',
    'The project is not archived.',
  ]);
  await step('archive');
  assert.deepEqual((await refused(() => step('archive'))).slice(0, 3), [
    422,
    'RULE-PRJ-20',
    'The project is archived.',
  ]);
});

test('two people at the same time: one archives, the other one is told', async (t) => {
  const { step, versionOf } = await place(t);
  const version = versionOf('SDC');
  const answers = await Promise.all([
    step('archive', { version }),
    step('archive', { by: rajesh, version }),
    step('send', { by: rajesh, version }),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409, 409]);
  assert.equal(versionOf('SDC'), version + 1);
});

test('BR-PRJ-14, RULE-PRJ-20: an archived project can be read, and nothing in it can be changed', async (t) => {
  const { step, put, get, refused, send, cookies, projects, person, inside } = await place(t);
  await step('send', { by: rajesh });
  await step('send-back', { comment: 'Name the owner.' });
  await put({ description: 'Second.' }, { as: 'revision' });
  await step('archive');
  for (const as of ['update', 'revision'])
    assert.deepEqual((await refused(() => put({ description: 'x' }, { as }))).slice(0, 2), [422, 'RULE-PRJ-20']);
  for (const name of ['send', 'withdraw', 'approve'])
    assert.deepEqual((await refused(() => step(name))).slice(0, 2), [422, 'RULE-PRJ-20'], name);
  assert.equal((await refused(() => step('send-back', { comment: 'x' })))[1], 'RULE-PRJ-20');
  assert.equal((await get('/revisions')).data.length, 2);
  assert.equal((await get('/revisions/r0.1')).data.profile.description, 'Teams order.');
  const list = projects.listProjects(person(meera), { limit: 5 });
  assert.ok(fitsList(list), JSON.stringify(fitsList.errors));
  assert.deepEqual(
    list.data.map(({ code, status }) => [code, status]),
    [
      ['OWN', 'draft'],
      ['SDC', 'archived'],
    ],
  );
  // Its title, its code and its folders stay its own.
  const profile = { title: TITLE, repository_folder: inside('sdc'), output_folder: inside('sdc', 'sia') };
  const body = form({ code: 'SDC', ...profile });
  const taken = await refused(() =>
    send('POST', '/projects', { cookie: cookies[meera], key: 'key-of-this-form-1', body }),
  );
  assert.deepEqual(
    [taken[0], Object.keys(taken[3]).sort()],
    [422, ['code', 'output_folder', 'repository_folder', 'title']],
  );
  // What was said when it was sent back is there again.
  const restored = (await step('restore', { by: rajesh })).body;
  assert.deepEqual(
    [restored.data.status, restored.data.last_step.comment, restored.data.revision],
    ['draft', 'Name the owner.', 'r0.2'],
  );
});

test('RULE-PRJ-20: no request deletes a project', async (t) => {
  const { send, cookies, all } = await place(t);
  const before = all();
  for (const url of ['/projects/SDC', '/projects', '/projects/SDC/revisions/r0.1'])
    assert.equal((await send('DELETE', url, { cookie: cookies[meera] })).status, 404, url);
  assert.equal(
    (await send('POST', '/projects/SDC/delete', { cookie: cookies[meera], body: { version: 1 } })).status,
    404,
  );
  assert.deepEqual(all(), before);
});

test('RULE-PRJ-20: what other modules do when a project is archived is part of the same change', async (t) => {
  const { projects, step, database, projectId, refused, lines } = await place(t);
  const calls = [];
  let isBroken = false;
  projects.onArchive((transaction, given) => {
    calls.push(given);
    transaction.run("UPDATE organization SET name = name || '!' WHERE id = 2");
    if (isBroken) throw new Error('the run is stuck');
  });
  projects.onArchive((_transaction, { project }) => calls.push(project.code));
  const nameNow = () => database.get('SELECT name FROM organization WHERE id = 2').name;
  await refused(() => step('archive', { version: 9 }));
  assert.deepEqual([calls, nameNow()], [[], 'AISMITH']);

  isBroken = true;
  assert.equal((await refused(() => step('archive', { by: rajesh })))[0], 500);
  assert.deepEqual([nameNow(), calls.length], ['AISMITH', 1]);
  assert.ok(lines.some((line) => line.includes('the run is stuck')));

  isBroken = false;
  calls.length = 0;
  const version = database.get("SELECT version FROM project WHERE code = 'SDC'").version;
  assert.equal((await step('archive', { by: rajesh, version })).status, 200);
  assert.deepEqual(calls, [
    {
      project: { id: projectId('SDC'), org_id: 2, code: 'SDC' },
      person: { id: rajesh, name: 'Rajesh V', role: 'Project admin' },
    },
    'SDC',
  ]);
  assert.equal(nameNow(), 'AISMITH!');
  await step('archive', { by: rajesh, version }); // a repeat
  await step('restore', { by: rajesh });
  assert.deepEqual([calls.length, nameNow()], [2, 'AISMITH!']);
});

for (const isBroken of [false, true]) {
  const how = isBroken ? 'fails' : 'passes';
  test(`RULE-PRJ-20: a slow folder check that ${how} changes nothing in a project that was archived meanwhile`, async (t) => {
    // After a save, and after creating a project.
    for (const isNew of [false, true]) {
      const { step, put, inside, folders, all, projects, person, database, FULL } = await place(t);
      const { isWaiting, go } = holdNext(folders);
      const others = { repository_folder: inside('other'), output_folder: inside('other', 'sia') };
      const code = isNew ? 'NEW' : 'SDC';
      const late = isNew
        ? projects.createWithFolders(person(rajesh), form({ ...FULL, title: 'New', code, ...others }), database.change)
        : put(others);
      await isWaiting;
      assert.equal((await step('archive', { by: meera, code })).status, 200);
      const before = all();
      if (isBroken) breakFolder(inside('other'));
      go();
      await late;
      assert.deepEqual(all(), before, code);
      // Restored it can be saved, and is checked then.
      if (isBroken || isNew) continue;
      assert.deepEqual((await step('restore')).body.data.missing, ['a passed folder check']);
      assert.deepEqual((await put(others)).body.data.missing, []);
    }
  });

  test(`AD-9, RULE-PRJ-20: a project that is archived while its folders are looked at is not sent, when the check ${how}`, async (t) => {
    const { step, inside, folders, all } = await place(t);
    const { isWaiting, go } = holdNext(folders);
    const sending = step('send', { by: rajesh });
    await isWaiting;
    assert.equal((await step('archive')).status, 200);
    const before = all();
    if (isBroken) breakFolder(inside('sdc'));
    go();
    const { status, body } = await sending;
    assert.deepEqual([status, body.code], [409, 'changed']);
    assert.deepEqual(all(), before);
  });

  test(`RULE-PRJ-17, RULE-PRJ-20: an approved project that is archived meanwhile gets no other folders, when the check ${how}`, async (t) => {
    const site = await place(t);
    const { step, put, inside, folders, all } = site;
    await approved(site);
    const { isWaiting, go } = holdNext(folders);
    const saving = put({ repository_folder: inside('other'), output_folder: inside('other', 'sia') });
    await isWaiting;
    assert.equal((await step('archive')).status, 200);
    const before = all();
    if (isBroken) breakFolder(inside('other'));
    go();
    const { status, body } = await saving;
    assert.deepEqual([status, body.code], [409, 'changed']);
    assert.deepEqual(all(), before);
  });
}
