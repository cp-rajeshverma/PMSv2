// Sending, withdrawing, sending back and approving a project, and reading its earlier revisions, through the API.
import assert from 'node:assert/strict';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { fits, fitsRevisions, form, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const CHOICES = { primary_domain: 'retail', regions: ['in'], data_types: ['personal'], packs: ['dpdp'] };
const STEPS = ['send', 'withdraw', 'approve', 'send-back'];

/** SDC, complete and with its folders, created by Rajesh, who is its project admin. Everybody is signed in. */
async function place(t, given = {}) {
  const sia = await siaOf(t);
  const { send, signIn, inside, database, create, giveRole, projectId, projects, person, later } = sia;
  create({ code: 'OWN', title: 'Own' });
  giveRole(rajesh, 'project_admin', projectId('OWN'));
  const cookies = Object.fromEntries(Object.values(PEOPLE).map((id) => [id, signIn(id)]));
  const FULL = {
    ...{ description: 'Teams order.', customer: 'AISMITH', ...CHOICES },
    ...{ repository_folder: inside('sdc'), output_folder: inside('sdc', 'sia'), ...given },
  };
  await projects.createWithFolders(person(rajesh), form(FULL), database.change);
  const versionOf = (code) => database.get('SELECT version FROM project WHERE code = ?', [code]).version;
  /** One step, a minute after the one before. */
  const step = (name, { by = meera, code = 'SDC', version = versionOf(code), ...more } = {}) => {
    later(1);
    return send('POST', `/projects/${code}/${name}`, { cookie: cookies[by], body: { version, ...more } });
  };
  const get = async (path = '', by = meera) =>
    (await send('GET', `/projects/SDC${path}`, { cookie: cookies[by] })).body;
  const put = (profile, { by = rajesh, as = 'update' } = {}) => {
    const body = { version: versionOf('SDC'), save: as, profile: form({ ...FULL, ...profile }).profile };
    return send('PUT', '/projects/SDC', { cookie: cookies[by], body });
  };
  const steps = () =>
    database.all('SELECT * FROM project_approval ORDER BY id').map(({ step: name, comment, created_by, org_id }) => ({
      ...{ name, comment, created_by, org_id },
    }));
  const entry = () => sia.entries().at(-1);
  /** A refused step changes nothing. */
  const refused = async (work) => {
    const before = sia.all();
    const { status, body } = await work();
    assert.deepEqual(sia.all(), before);
    return [status, body.code, body.message, body.fields];
  };
  return { ...sia, cookies, FULL, versionOf, step, get, put, steps, entry, refused };
}
const canOf = ({ can }) =>
  Object.entries(can)
    .filter(([, { ok }]) => ok)
    .map(([name]) => name);

test('BR-PRJ-11, BR-PRJ-15: a project is sent and approved, and each step has its row and its entry', async (t) => {
  const { step, get, steps, entry, database, waitingFor } = await place(t).then((site) => ({
    ...site,
    waitingFor: (id) => site.projects.listProjects(site.person(id), { limit: 5 }).waiting,
  }));
  assert.deepEqual(canOf(await get('', rajesh)), ['save', 'send']);
  const { data: before } = await get();
  const sent = await step('send', { by: rajesh });
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  assert.ok(fits(sent.body), JSON.stringify(fits.errors));
  const { data } = sent.body;
  assert.deepEqual([data.status, data.revision, data.version, data.locked], ['in_review', 'r0.1', 2, false]);
  assert.deepEqual([data.saved_at, data.saved_by], [before.saved_at, 'Rajesh V']); // sending saves nothing
  const step1 = { step: 'sent', revision: 'r0.1', at: '2026-12-27T10:01:00Z', by: 'Rajesh V', comment: '' };
  assert.deepEqual(data.last_step, step1);
  assert.deepEqual(canOf(sent.body), ['withdraw']);
  assert.deepEqual(canOf(await get()), ['withdraw', 'approve', 'send_back']);
  assert.deepEqual([waitingFor(meera), waitingFor(rajesh)], [1, 0]);
  const first = entry();
  assert.deepEqual(
    [first.action, first.user_name, first.role, first.text],
    ['project_send', 'Rajesh V', 'Project admin', 'sent the project Software Development Center for approval in r0.1'],
  );
  assert.deepEqual(JSON.parse(first.changed), [['Status', 'Draft', 'In review']]);

  const approved = await step('approve');
  assert.ok(fits(approved.body), JSON.stringify(fits.errors));
  assert.deepEqual(
    [approved.body.data.status, approved.body.data.locked, approved.body.data.version],
    ['approved', true, 3],
  );
  assert.deepEqual(canOf(approved.body), ['save']);
  assert.equal(waitingFor(meera), 0);
  const second = entry();
  assert.deepEqual(
    [second.action, second.role, second.text],
    ['project_approve', 'Platform admin', 'approved the project Software Development Center in r0.1'],
  );
  const org = database.get("SELECT org_id FROM project WHERE code = 'SDC'").org_id;
  assert.deepEqual(steps(), [
    { name: 'sent', comment: '', created_by: rajesh, org_id: org },
    { name: 'approved', comment: '', created_by: meera, org_id: org },
  ]);
  const revision = database.get('SELECT * FROM project_revision WHERE project_id = 2');
  assert.deepEqual(
    [revision.approved_at, revision.changed_at, revision.changed_by],
    ['2026-12-27T10:02:00Z', before.saved_at, rajesh],
  );
});

test('BR-PRJ-12: sending back needs a comment, which reaches the project admin and the activity log', async (t) => {
  const { step, get, put, steps, entry, refused } = await place(t);
  await step('send', { by: rajesh });
  for (const comment of [' ', '\n\t', '\u200b\u00ad']) {
    const [status, , , fields] = await refused(() => step('send-back', { comment }));
    assert.deepEqual([status, fields], [422, { comment: 'Say what has to change.' }], JSON.stringify(comment));
  }
  for (const [comment, text] of [
    ['', 'Say what has to change.'],
    [undefined, 'Say what has to change.'],
    ['x'.repeat(1001), 'Enter at most 1000 characters.'],
  ])
    assert.deepEqual((await refused(() => step('send-back', { comment })))[3], { comment: text });
  const { status, body } = await step('send-back', { comment: '  Name the\u00ad regions.\r\nAnd the owner. ' });
  assert.equal(status, 200);
  assert.ok(fits(body), JSON.stringify(fits.errors));
  const comment = 'Name the regions.\nAnd the owner.';
  const { data, can } = await get('', rajesh);
  assert.deepEqual(
    [data.status, data.last_step.step, data.last_step.comment, data.last_step.by],
    ['draft', 'sent_back', comment, 'Meera Shah'],
  );
  assert.deepEqual([can.save.ok, can.send.ok], [true, true]);
  assert.deepEqual([entry().action, entry().reason], ['project_send_back', comment]);
  // It stays until the project is sent again, also after a save.
  await put({ description: 'Better.' });
  assert.equal((await get()).data.last_step.comment, comment);
  await step('send', { by: rajesh });
  assert.equal((await get()).data.last_step.step, 'sent');
  assert.deepEqual(
    steps().map(({ name }) => name),
    ['sent', 'sent_back', 'sent'],
  );
});

test('RULE-PRJ-15: while in review nobody changes the project, and after withdrawing it is a draft again', async (t) => {
  const { step, put, entry, refused } = await place(t);
  await step('send', { by: rajesh });
  for (const by of [rajesh, meera]) {
    const [status, code] = await refused(() => put({ description: 'Other' }, { by }));
    assert.deepEqual([status, code], [422, 'RULE-PRJ-15']);
  }
  const { body } = await step('withdraw', { by: rajesh });
  assert.deepEqual([body.data.status, body.data.last_step.step, body.can.save.ok], ['draft', 'withdrawn', true]);
  assert.deepEqual(
    [entry().action, entry().text],
    ['project_withdraw', 'withdrew the project Software Development Center from the approval'],
  );
  assert.equal((await put({ description: 'Other' })).status, 200);
});

test('RULE-PRJ-14: nothing is sent before everything is filled in, and the answer names what is missing', async (t) => {
  const { step, put, get, refused } = await place(t);
  const wanted = {
    description: ['', 'a short description'],
    customer: ['', 'the customer'],
    primary_domain: [null, 'the primary domain'],
    regions: [[], 'at least one region'],
    data_types: [[], 'the sensitive data types, or "None of these"'],
  };
  for (const [name, [value, text]] of Object.entries(wanted)) {
    assert.equal((await put({ [name]: value })).status, 200, name);
    const [status, code, message] = await refused(() => step('send', { by: rajesh }));
    assert.deepEqual([status, code], [422, 'RULE-PRJ-14'], name);
    assert.equal(message, `Some information is still missing: ${text}.`);
    assert.deepEqual((await get('', rajesh)).can.send, { ok: false, why: 'Some information is still missing.' });
  }
  await put({ primary_domain: 'other' });
  assert.match((await refused(() => step('send', { by: rajesh })))[2], /a description of the domain "Other"/);
  assert.match((await refused(() => step('send', { code: 'OWN' })))[2], /the customer, .*a passed folder check\.$/);
  await put({});
  assert.equal((await step('send', { by: rajesh })).status, 200);
});

test('RULE-PRJ-14: the folders are checked again when sending, and made again when they are gone', async (t) => {
  const { step, put, get, inside, steps, versionOf, entry } = await place(t);
  rmSync(inside('sdc', 'sia'), { recursive: true });
  writeFileSync(inside('sdc', 'sia'), 'a file with this name');
  const version = versionOf('SDC');
  const { status, body } = await step('send', { by: rajesh });
  assert.deepEqual([status, body.code], [422, 'RULE-PRJ-14']);
  assert.match(body.message, /^The folder check does not pass any more\. SIA output folder: /);
  const { data } = await get();
  assert.deepEqual([data.status, data.version, data.missing], ['draft', version, ['a passed folder check']]);
  assert.deepEqual(
    data.folders.map(({ result }) => result),
    ['passed', 'blocking'],
  );
  assert.deepEqual([steps(), entry().action], [[], 'project_prepare_folders']);
  // The next save tries it again, also without another change.
  rmSync(inside('sdc', 'sia'));
  assert.deepEqual((await put({})).body.data.missing, []);
  rmSync(inside('sdc'), { recursive: true });
  assert.equal((await step('send', { by: rajesh })).status, 200);
  assert.ok(existsSync(inside('sdc', '01_mockup')) && existsSync(inside('sdc', 'sia')));
});

test('RULE-PRJ-16: a platform admin may approve the own project, and the entry says so', async (t) => {
  const { step, projects, person, database, inside, entry } = await place(t);
  const own = {
    ...{ code: 'MINE', title: 'Mine', description: 'x', customer: 'AISMITH', ...CHOICES },
    ...{ repository_folder: inside('mine'), output_folder: inside('mine', 'sia') },
  };
  await projects.createWithFolders(person(meera, 'Platform admin'), form(own), database.change);
  await step('send', { code: 'MINE' });
  assert.equal((await step('approve', { code: 'MINE' })).status, 200);
  assert.equal(entry().text, 'approved the project Mine in r0.1, an own project');
});

test('RULE-PRJ-16, S03-8: who may not take a step is refused, and changes nothing', async (t) => {
  const { step, refused, send, giveRole, projectId, setProject } = await place(t);
  giveRole(tom, 'team_member', projectId('SDC'));
  for (const name of STEPS) {
    for (const status of ['draft', 'in_review']) {
      setProject(`status = '${status}'`);
      const more = name === 'send-back' ? { comment: 'x' } : {};
      const statusOf = async (by) => (await refused(() => step(name, { by, ...more })))[0];
      assert.deepEqual([await statusOf(tom), await statusOf(elena), await statusOf(paul)], [403, 404, 404], name);
      if (['approve', 'send-back'].includes(name)) assert.equal(await statusOf(rajesh), 403, name);
    }
    const body = { version: 1, ...(name === 'send-back' ? { comment: 'x' } : {}) };
    assert.equal((await refused(() => send('POST', `/projects/SDC/${name}`, { body })))[0], 401);
  }
});

test('RULE-ACC-10: a role that is taken away between the check and the step counts', async (t) => {
  const { projects, person, change, all, database, versionOf } = await place(t);
  const ways = { sendProject: rajesh, withdrawProject: rajesh, approveProject: meera, sendProjectBack: meera };
  const given = { version: versionOf('SDC'), comment: 'x' };
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0'));
  for (const [name, id] of Object.entries(ways)) {
    const before = all();
    await assert.rejects(async () => projects[name](person(id), 'SDC', given), { status: 403 }, name);
    assert.deepEqual(all(), before, name);
  }
  assert.equal(database.get('SELECT count(*) AS n FROM project_approval').n, 0);
});

test('a step that does not fit the status is refused, also for an archived project', async (t) => {
  const { step, refused, setProject } = await place(t);
  const fitting = { draft: ['send'], in_review: ['withdraw', 'approve', 'send-back'], approved: [] };
  for (const [status, right] of Object.entries(fitting))
    for (const active of [1, 0])
      for (const name of STEPS) {
        if (active && right.includes(name)) continue;
        setProject(`status = '${status}', is_active = ${active}`);
        const more = name === 'send-back' ? { comment: 'x' } : {};
        const [found, code] = await refused(() => step(name, more));
        assert.equal(found, 422, `${name} ${status} ${active}`);
        if (!active) assert.equal(code, 'RULE-PRJ-20');
      }
});

test('AD-9, S03-4: a step from an old page is refused, and a repeat of the last one gets the project', async (t) => {
  const { step, refused, steps, put, entries } = await place(t);
  const old = await refused(() => step('send', { by: rajesh, version: 9 }));
  assert.deepEqual(old.slice(0, 2), [409, 'changed']);
  await step('send', { by: rajesh, version: 1 });
  const count = entries().length;
  const again = await step('send', { by: rajesh, version: 1 });
  assert.deepEqual([again.status, again.body.data.version, entries().length], [200, 2, count]);
  // The same request of somebody else is no repeat, and no other step is one either.
  const [status, , message] = await refused(() => step('send', { by: meera, version: 1 }));
  assert.equal(status, 409);
  assert.equal(message, 'Rajesh V changed this project in the meantime, so nothing was done.');
  assert.equal((await refused(() => step('withdraw', { by: rajesh, version: 1 })))[0], 409);
  await step('send-back', { version: 2, comment: 'Name it.' });
  assert.equal((await step('send-back', { version: 2, comment: ' Name it. ' })).status, 200);
  assert.equal((await refused(() => step('send-back', { version: 2, comment: 'Other' })))[0], 409);
  assert.equal((await refused(() => step('approve', { version: 2 })))[0], 409);
  await put({ description: 'New' });
  assert.equal((await refused(() => step('send-back', { version: 2, comment: 'Name it.' })))[0], 409);
  assert.equal(steps().length, 2);
});

test('two people decide at the same time: one of them wins, and the other one is told', async (t) => {
  const { step, steps, versionOf, giveRole, get } = await place(t);
  giveRole(tom, 'platform_admin');
  await step('send', { by: rajesh });
  const version = versionOf('SDC');
  const answers = await Promise.all([
    step('approve', { version }),
    step('send-back', { by: tom, version, comment: 'No' }),
    step('withdraw', { by: rajesh, version }),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409, 409]);
  assert.equal(steps().length, 2);
  assert.equal((await get()).data.version, version + 1);
});

test('RULE-PRJ-17: an approved revision never changes, needs no other approval, and can be read later', async (t) => {
  const { step, put, get, database, refused, steps } = await place(t);
  await step('send', { by: rajesh });
  await step('approve');
  const rows = () => [
    database.get('SELECT * FROM project_revision WHERE project_id = 2 AND number = 1'),
    database.all(
      'SELECT * FROM project_choice WHERE revision_id = (SELECT id FROM project_revision WHERE project_id = 2 AND number = 1)',
    ),
  ];
  const before = JSON.stringify(rows());
  const changed = await put({ title: 'Center', description: 'Changed.', packs: ['wcag'], regions: ['in', 'uk'] });
  assert.deepEqual([changed.body.data.status, changed.body.data.revision], ['approved', 'r0.2']);
  assert.equal(JSON.stringify(rows()), before);
  assert.deepEqual((await refused(() => step('send', { by: rajesh }))).slice(0, 2), [422, 'RULE-PRJ-17']);
  assert.equal(changed.body.data.last_step.revision, 'r0.1');

  const earlier = await get('/revisions/r0.1', rajesh);
  assert.ok(fits(earlier), JSON.stringify(fits.errors));
  const { data } = earlier;
  assert.deepEqual([data.revision, data.next_revision, data.locked, data.status], ['r0.1', 'r0.3', true, 'approved']);
  assert.deepEqual(
    [data.profile.title, data.profile.description, data.profile.packs, data.profile.regions],
    ['Software Development Center', 'Teams order.', ['dpdp'], ['in']],
  );
  assert.deepEqual([data.missing, data.last_step.step, data.last_step.by], [[], 'approved', 'Meera Shah']);
  assert.deepEqual(
    data.folders.map(({ result }) => result),
    ['passed', 'passed'],
  );
  assert.deepEqual(
    new Set(Object.values(earlier.can).map(({ why }) => why)),
    new Set(['This is an earlier revision.']),
  );
  assert.equal(steps().length, 2);
});

test('BR-PRJ-13: the list of revisions, newest first, and the current one is the project itself', async (t) => {
  const { step, put, get, send, cookies, later } = await place(t);
  later(1);
  await put({ customer: '', description: 'Second' }, { as: 'revision' });
  await put({ description: 'Third' }, { as: 'revision', by: meera });
  await step('send', { by: rajesh });
  await step('approve');
  const list = await get('/revisions', rajesh);
  assert.ok(fitsRevisions(list), JSON.stringify(fitsRevisions.errors));
  assert.deepEqual(
    list.data.map(({ revision, saved_by, approved_at }) => [revision, saved_by, approved_at]),
    [
      ['r0.3', 'Meera Shah', '2026-12-27T10:03:00Z'],
      ['r0.2', 'Rajesh V', null],
      ['r0.1', 'Rajesh V', null],
    ],
  );
  assert.deepEqual(await get('/revisions/r0.3'), await get());
  const second = (await get('/revisions/r0.2')).data;
  assert.deepEqual([second.profile.customer, second.missing, second.last_step], ['', [], null]);
  const statusOf = async (path, by) =>
    (await send('GET', `/projects/SDC/revisions${path}`, { cookie: cookies[by] })).status;
  assert.equal(await statusOf('/r0.4', meera), 404);
  assert.equal(await statusOf(`/r0.${'9'.repeat(30)}`, meera), 404);
  for (const wrong of ['/r0.0', '/1', '/r1.1', '/r0.01']) assert.equal(await statusOf(wrong, meera), 404, wrong);
  for (const path of ['', '/r0.1'])
    assert.deepEqual([await statusOf(path, elena), await statusOf(path, tom)], [404, 404]);
});

test('RULE-CFG-16: a project with something that is no longer offered can be sent and approved', async (t) => {
  const { step, change } = await place(t);
  change((transaction) => transaction.run('UPDATE library_item SET is_offered = 0'));
  assert.equal((await step('send', { by: rajesh })).status, 200);
  assert.equal((await step('approve')).status, 200);
});

/** The next request that looks at the folders waits before the disk, until go() is called. */
function holdNext(folders) {
  const real = folders.create;
  const { promise: gate, resolve: go } = Promise.withResolvers();
  const { promise: isWaiting, resolve: arrived } = Promise.withResolvers();
  folders.create = async (...given) => {
    folders.create = real;
    arrived();
    await gate;
    return real(...given);
  };
  return { isWaiting, go };
}
const breakFolder = (path) => {
  rmSync(path, { recursive: true, force: true });
  writeFileSync(path, 'a file');
};

for (const status of ['in_review', 'approved']) {
  test(`RULE-PRJ-14, RULE-PRJ-17: a folder check that ends late changes nothing once the project is ${status}`, async (t) => {
    const { step, put, inside, folders, all, get, change } = await place(t);
    change((transaction) => transaction.run('UPDATE project_revision SET folders_passed_at = NULL'));
    const { isWaiting, go } = holdNext(folders);
    const late = put({ description: 'First.' });
    await isWaiting;
    assert.equal((await put({ description: 'Second.' })).status, 200);
    assert.equal((await step('send', { by: rajesh })).status, 200);
    if (status === 'approved') assert.equal((await step('approve')).status, 200);
    const before = all();
    breakFolder(inside('sdc', 'sia'));
    go();
    await late;
    assert.deepEqual(all(), before);
    const { data } = await get();
    assert.deepEqual([data.status, data.missing], [status, []]);
  });
}

test('AD-9, RULE-PRJ-14: what somebody saves while the folders are checked is never sent in place of what the sender saw', async (t) => {
  for (const isBroken of [false, true]) {
    const { step, put, inside, folders, all, get } = await place(t);
    const { isWaiting, go } = holdNext(folders);
    const sending = step('send', { by: rajesh });
    await isWaiting;
    const others = { repository_folder: inside('other'), output_folder: inside('other', 'sia') };
    assert.equal((await put({ description: 'Meanwhile.', ...others }, { by: meera })).status, 200);
    const before = all();
    if (isBroken) breakFolder(inside('sdc', 'sia'));
    go();
    const { status, body } = await sending;
    assert.deepEqual([status, body.code], [409, 'changed'], `broken: ${isBroken}`);
    assert.deepEqual(all(), before);
    assert.equal((await get()).data.status, 'draft');
  }
});

test('S03-4: a repeat that finds broken folders after the first request was taken gets the project', async (t) => {
  const { step, inside, folders, all } = await place(t);
  const { isWaiting, go } = holdNext(folders);
  const repeat = step('send', { by: rajesh, version: 1 });
  await isWaiting;
  assert.equal((await step('send', { by: rajesh, version: 1 })).status, 200);
  const before = all();
  breakFolder(inside('sdc', 'sia'));
  go();
  const { status, body } = await repeat;
  assert.deepEqual([status, body.data?.status], [200, 'in_review']);
  assert.deepEqual(all(), before);
});

test('BR-PRJ-12: a comment has up to 1000 characters, however the computer counts them', async (t) => {
  const { step, steps, entry, refused } = await place(t);
  await step('send', { by: rajesh });
  // This letter is kept as two characters.
  const grown = await refused(() => step('send-back', { comment: '\u0958'.repeat(600) }));
  assert.deepEqual([grown[0], Object.keys(grown[3])], [422, ['comment']]);
  const comment = '😀'.repeat(1000);
  assert.equal((await step('send-back', { comment })).status, 200);
  assert.deepEqual([steps().at(-1).comment, entry().reason], [comment, comment]);
});

test('AD-9: the answer about a conflict names who and when, also when it was the person', async (t) => {
  const { step, versionOf } = await place(t);
  const version = versionOf('SDC');
  await step('send', { by: rajesh });
  await step('withdraw', { by: rajesh });
  const { status, body } = await step('send', { by: rajesh, version });
  assert.equal(status, 409);
  assert.equal(body.message, 'You changed this project in the meantime, so nothing was done.');
  assert.deepEqual(body.changed, { at: '2026-12-27T10:02:00Z', by: 'Rajesh V' });
});

test('S03-4: a step counts as a repeat only when it was the last change, by this person', async (t) => {
  const cases = [
    ['somebody else saved in the same second', rajesh, meera, rajesh, 0],
    ['somebody else withdrew it, and this person saved in the same second', rajesh, meera, meera, 0],
    ['the person saved afterwards', rajesh, rajesh, rajesh, 1],
  ];
  for (const [what, withdraws, saves, repeats, minutes] of cases) {
    const { projects, person, step, versionOf, save, FULL, later, refused } = await place(t);
    await step('send', { by: rajesh });
    const version = versionOf('SDC');
    projects.withdrawProject(person(withdraws), 'SDC', { version });
    // One that was withdrawn before, so that the version fits the request again.
    later(minutes);
    await save({ ...FULL, description: 'Changed.' }, { by: person(saves) });
    const again = await refused(async () => {
      try {
        return { status: 200, body: projects.withdrawProject(person(repeats), 'SDC', { version: version + 1 }) };
      } catch (error) {
        return { status: error.status, body: { code: error.code } };
      }
    });
    assert.deepEqual(again.slice(0, 2), [409, 'changed'], what);
  }
  const { step, versionOf, refused } = await place(t);
  const version = versionOf('SDC');
  for (const name of ['send', 'withdraw', 'send']) await step(name, { by: rajesh });
  assert.equal((await refused(() => step('send', { by: rajesh, version })))[0], 409, 'the version is much older');
});

test('S03-8: the steps of one project are never shown at another one', async (t) => {
  const { step, projects, person } = await place(t);
  await step('send', { by: rajesh });
  assert.equal(projects.getProject(person(meera), 'OWN').data.last_step, null);
});

test('RULE-ACT-04: the entry of a check that failed at sending names the role that allowed the sending', async (t) => {
  const { projects, person, versionOf, inside, entry } = await place(t);
  breakFolder(inside('sdc', 'sia'));
  await assert.rejects(projects.sendProject(person(rajesh, 'Another role'), 'SDC', { version: versionOf('SDC') }), {
    code: 'RULE-PRJ-14',
  });
  const { action, role } = entry();
  assert.deepEqual([action, role], ['project_prepare_folders', 'Project admin']);
});
