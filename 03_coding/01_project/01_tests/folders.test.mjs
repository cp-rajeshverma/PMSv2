// The folders of a project, on the server and with real folders in a temporary workspace.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { fits, fitsCheck, fitsFolders, form, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const onWindows = process.platform === 'win32';
const STANDARD = ['01_mockup', '02_design', '03_coding', 'docs'];
const USED = 'nother project already uses this folder, or one inside or above it.';
const PASSED = [
  ['repository', 'passed', 'Application repository: found. SIA may only read it.'],
  ['output', 'passed', 'SIA output folder: SIA can write here, and nowhere else.'],
];
const rowsOf = (lines) => lines.map(({ folder, result, text }) => [folder, result, text]);

/** SIA with everybody signed in, and requests as the page sends them. */
async function place(t, options) {
  const sia = await siaOf(t, options);
  const { send, signIn, inside, database, person, giveRole, projectId } = sia;
  const cookies = Object.fromEntries(Object.values(PEOPLE).map((id) => [id, signIn(id)]));
  const pair = (...names) => ({ repository_folder: inside(...names), output_folder: inside(...names, 'sia') });
  let key = 0;
  const post = (given, { by = meera, key: own } = {}) => {
    key += 1;
    return send('POST', '/projects', { body: form(given), cookie: cookies[by], key: own ?? `key-of-this-form-${key}` });
  };
  const get = async (code = 'SDC', by = meera) =>
    (await send('GET', `/projects/${code}`, { cookie: cookies[by] })).body.data;
  const put = async (given, { by = meera, code = 'SDC', as = 'update', version } = {}) => {
    const seen = version ?? database.get('SELECT version FROM project WHERE code = ?', [code]).version;
    const body = { version: seen, save: as, profile: form(given).profile };
    return send('PUT', `/projects/${code}`, { cookie: cookies[by], body });
  };
  const check = async (given, by = meera) => {
    const { status, body } = await send('POST', '/folder-checks', { cookie: cookies[by], body: given });
    assert.equal(status, 200, JSON.stringify(body));
    assert.ok(fitsCheck(body), JSON.stringify(fitsCheck.errors));
    return { passed: body.data.passed, texts: body.data.lines.map(({ text }) => text), lines: body.data.lines };
  };
  const list = async (near, by = meera) => {
    const query = near === undefined ? '' : `?near=${encodeURIComponent(near)}`;
    const { status, body } = await send('GET', `/folders${query}`, { cookie: cookies[by] });
    assert.equal(status, 200, JSON.stringify(body));
    assert.ok(fitsFolders(body), JSON.stringify(fitsFolders.errors));
    return { ...body.data, names: body.data.folders.map(({ name }) => name) };
  };
  const suggest = async (given, by = meera) => {
    const { title, description, customer } = form().profile;
    const empty = { primary_domain: null, secondary_domain: null, regions: [], data_types: [], packs: [] };
    const body = { title, description, customer, ...empty, packs_removed: [], ...given };
    const answer = await send('POST', '/project-suggestions', { cookie: cookies[by], body });
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    return answer.body.data;
  };
  const admin = (id, code) => giveRole(id, 'project_admin', projectId(code));
  const asAdmin = person(meera, 'Platform admin');
  return { ...sia, cookies, pair, post, get, put, check, list, suggest, admin, asAdmin };
}

test('BR-PRJ-07, RULE-PRJ-09, RULE-PRJ-22: a project gets its default folders, and they pass the check', async (t) => {
  const { suggest, post, get, inside, check, entries } = await place(t);
  const { repository_folder, output_folder, folders_problem } = await suggest({
    title: 'Shop Orders',
    customer: 'AISMITH',
  });
  assert.deepEqual(
    [repository_folder, output_folder, folders_problem],
    [inside('aismith', 'shop-orders'), inside('aismith', 'shop-orders', 'sia'), null],
  );
  const given = { title: 'Shop Orders', customer: 'AISMITH', repository_folder, output_folder };
  assert.deepEqual((await check({ repository_folder, output_folder })).texts, [
    'Application repository: not there yet. SIA creates it with the standard folders when you save.',
    'SIA output folder: not there yet. SIA creates it when you save.',
  ]);
  assert.ok(!existsSync(inside('aismith'))); // the check creates nothing
  const first = await post(given);
  assert.equal(first.status, 201);
  assert.deepEqual(first.body.data.folders, []); // saved before the folders exist (S03-5)
  assert.deepEqual(readdirSync(repository_folder), [...STANDARD, 'sia']);
  const now = await get();
  assert.ok(fits({ data: now, can: first.body.can }), JSON.stringify(fits.errors));
  assert.deepEqual(rowsOf(now.folders), PASSED);
  assert.ok(!now.missing.includes('a passed folder check'));
  assert.equal(now.version, 1); // a page that is open can still save
  assert.deepEqual([now.profile.repository_folder, now.profile.output_folder], [repository_folder, output_folder]);
  const entry = entries().at(-1);
  assert.deepEqual([entry.action, entry.user_name], ['project_prepare_folders', 'Meera Shah']);
  assert.deepEqual(JSON.parse(entry.changed), [['Folder check', 'Not checked yet', 'Passed']]);
});

test('RULE-PRJ-09: names of default folders', async (t) => {
  const { suggest, inside } = await place(t);
  const nameFor = async (title, more = {}) => {
    const { repository_folder } = await suggest({ title, customer: 'AISMITH', ...more });
    return repository_folder.slice(inside('aismith').length + 1);
  };
  assert.equal(await nameFor('  Crème & Café -- 24! '), 'creme-cafe-24');
  for (const name of ['CON', 'nul', 'Com1', 'LPT9']) assert.equal(await nameFor(name), `${name.toLowerCase()}-project`);
  assert.equal(await nameFor('../../platform'), 'platform');
  assert.equal(await nameFor('x'.repeat(80)), 'x'.repeat(60));
  assert.equal(await nameFor(`${'x'.repeat(59)} y`), 'x'.repeat(59));
  // Nothing is left of the title: the code.
  assert.equal(await nameFor('李雷'), '');
  assert.equal(await nameFor('李雷', { chosen_code: 'LEI' }), 'lei');
  assert.equal((await suggest({ title: 'Shop', customer: '李雷' })).repository_folder, '');
  assert.equal((await suggest({ title: 'Shop', customer: '' })).repository_folder, '');
  const { repository_folder } = await suggest({ title: 'Shop', customer: ' Münch & Söhne ' });
  assert.equal(repository_folder, inside('munch-sohne', 'shop'));
});

test('RULE-PRJ-09: a default that is used already gets the code, and one that cannot be free is left out', async (t) => {
  const { suggest, post, pair, inside, setProject, put } = await place(t);
  await post({ code: 'OLD', title: 'Other', ...pair('aismith', 'shop-orders') });
  setProject('is_active = 0', 'OLD');
  const wanted = { title: 'Shop Orders', customer: 'AISMITH' };
  assert.equal((await suggest(wanted)).repository_folder, inside('aismith', 'shop-orders-sor'));
  assert.equal(
    (await suggest({ ...wanted, chosen_code: 'MINE' })).repository_folder,
    inside('aismith', 'shop-orders-mine'),
  );
  setProject('is_active = 1', 'OLD');
  const whole = await put({ title: 'Other', ...pair('aismith') }, { code: 'OLD' });
  assert.equal(whole.status, 200);
  assert.equal((await suggest(wanted)).repository_folder, '');
  await put({ title: 'Other', ...pair('aismith', 'shop-orders') }, { code: 'OLD' });
  const long = { title: 'y'.repeat(80), customer: 'AISMITH', chosen_code: 'LONGER' };
  await post({ code: 'LONG', title: 'Long', ...pair('aismith', 'y'.repeat(60)) });
  assert.equal((await suggest(long)).repository_folder, inside('aismith', `${'y'.repeat(53)}-longer`));
  // The own folder is no other one, for who may open the project.
  assert.equal((await suggest({ ...wanted, code: 'OLD' })).repository_folder, inside('aismith', 'shop-orders'));
});

test('the output folder follows a repository that the person chose, without a look at the disk', async (t) => {
  const { suggest, inside, outside } = await place(t);
  const outputOf = async (repository_folder) =>
    (await suggest({ title: '', customer: '', repository_folder })).output_folder;
  assert.equal(await outputOf(inside('a', 'b')), inside('a', 'b', 'sia'));
  assert.equal(await outputOf('shop'), '');
  await move(inside(), outside('away'));
  assert.equal(await outputOf(inside('a')), inside('a', 'sia'));
});

test('RULE-PRJ-10: no project uses a folder of another one, or one inside or above it, also of an archived one', async (t) => {
  const { post, put, check, pair, inside, setProject, all } = await place(t);
  await post({ code: 'OLD', title: 'Old', repository_folder: inside('a', 'shop'), output_folder: inside('b', 'docs') });
  setProject('is_active = 0', 'OLD');
  await post({ code: 'SDC' });
  const before = all().slice(0, 6);
  const free = inside('free');
  for (const taken of [
    ['a', 'shop'],
    ['A', 'SHOP'],
    ['a'],
    ['a', 'shop', 'src'],
    ['b', 'docs'],
    ['b'],
    ['b', 'docs', 'x'],
  ]) {
    if (!onWindows && taken[0] === 'A') continue;
    const path = inside(...taken);
    for (const [given, field] of [
      [{ repository_folder: path, output_folder: join(free, 'sia') }, 'repository_folder'],
      [{ repository_folder: free, output_folder: path }, 'output_folder'],
    ]) {
      for (const answer of [await put(given), await post({ code: 'NEW', title: 'New', ...given })]) {
        assert.deepEqual([answer.status, answer.body.code], [422, 'RULE-PRJ-10'], path);
        assert.deepEqual(answer.body.fields, { [field]: `A${USED}` });
      }
      const { passed, texts } = await check(given);
      assert.equal(passed, false);
      assert.ok(texts.some((text) => text.endsWith(`: a${USED}`)));
    }
  }
  assert.deepEqual(all().slice(0, 6), before);
  assert.ok(!existsSync(free));
  assert.equal((await put(pair('a', 'shop-2'))).status, 200); // a name that only begins the same
});

test('RULE-PRJ-10: two people save the same folder at the same time, and one is told at the field', async (t) => {
  const { post, pair, inside, admin, database } = await place(t);
  await post({ code: 'OLD', title: 'Old' });
  admin(rajesh, 'OLD');
  const answers = await Promise.all([
    post({ code: 'ONE', title: 'One', ...pair('shop') }),
    post({ code: 'TWO', title: 'Two', ...pair('shop') }, { by: rajesh }),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 422]);
  const { body } = answers.find(({ status }) => status === 422);
  assert.deepEqual(body.fields, { repository_folder: `A${USED}`, output_folder: `A${USED}` });
  assert.equal(database.get('SELECT count(*) AS n FROM project WHERE repository_key IS NOT NULL').n, 1);
  assert.deepEqual(readdirSync(inside('shop')), [...STANDARD, 'sia']);
});

test('RULE-PRJ-10: after the first approval the earlier folders of a project stay its own', async (t) => {
  const { post, put, pair, approve, check, list, admin } = await place(t);
  await post({ customer: 'AISMITH', description: 'x', ...pair('first') });
  await put({ customer: 'AISMITH', description: 'x', ...pair('second') });
  assert.equal((await check(pair('first'))).passed, true); // nothing was written there by a run
  approve();
  const other = await put({ customer: 'AISMITH', description: 'x', ...pair('third') });
  assert.equal(other.status, 200, JSON.stringify(other.body));
  // r0.2 is in force without an approval of its own, so other folders start another revision there too.
  const last = await put({ customer: 'AISMITH', description: 'x', ...pair('fourth') });
  assert.equal(last.body.data.revision, 'r0.3');
  for (const name of ['second', 'third']) assert.equal((await check(pair(name))).passed, false, name);
  await post({ code: 'NEW', title: 'New' });
  admin(rajesh, 'NEW');
  assert.deepEqual((await list(undefined, rajesh)).names, ['first']);
  assert.equal((await put({ customer: 'AISMITH', description: 'x', ...pair('second') })).status, 200); // back to the own one
});

test('RULE-PRJ-11, RULE-PRJ-12: what is no folder of the workspace is refused at its field, and nothing is touched', async (t) => {
  const { post, put, check, inside, outside, all, get } = await place(t, { files: { 'beside/a.md': '' } });
  await post({ code: 'SDC' });
  symlinkSync(outside('beside'), inside('out'), 'junction');
  symlinkSync(outside('gone'), inside('nowhere'), 'junction');
  const before = all().slice(0, 6);
  const wrong = {
    shop: 'RULE-PRJ-11',
    [`${inside()}/a/../../platform`]: 'RULE-PRJ-11',
    [inside()]: 'RULE-PRJ-11',
    [outside('beside')]: 'RULE-PRJ-11',
    [outside('platform')]: 'RULE-PRJ-11',
    [inside('out')]: 'RULE-PRJ-11',
    [inside('out', 'new')]: 'RULE-PRJ-11',
    [inside('nowhere', 'new')]: 'RULE-PRJ-11',
    [inside('nul')]: 'RULE-PRJ-11',
    [inside('a.')]: 'RULE-PRJ-11',
    [inside('sh\u200bop')]: 'RULE-PRJ-11',
    [inside('.keep', 'x')]: 'RULE-PRJ-11',
    [inside('n'.repeat(256))]: 'RULE-PRJ-11',
    ...(onWindows
      ? {
          '\\shop': 'RULE-PRJ-11',
          'C:shop': 'RULE-PRJ-11',
          '\\\\?\\C:\\shop': 'RULE-PRJ-11',
          '\\\\sdlcpipe-no-such-computer\\share\\shop': 'RULE-PRJ-11',
        }
      : {}),
  };
  const began = Date.now();
  for (const [path, rule] of Object.entries(wrong)) {
    const given = { repository_folder: path, output_folder: inside('fine') };
    const { status, body } = await put(given);
    assert.deepEqual([status, body.code, Object.keys(body.fields)], [422, rule, ['repository_folder']], path);
    const { lines } = await check(given);
    assert.deepEqual([lines[0].result, lines[1].result], ['blocking', 'passed'], path);
    assert.equal(lines[0].text.toLowerCase(), `application repository: ${body.fields.repository_folder.toLowerCase()}`);
  }
  assert.ok(Date.now() - began < 10_000); // no computer was asked
  assert.deepEqual(all().slice(0, 6), before);
  assert.deepEqual(readdirSync(outside('beside')), ['a.md']);
  assert.ok(!existsSync(inside('fine')));
  assert.equal((await get()).profile.repository_folder, '');
});

test('AD-11: the project keeps the real path, however it was typed', async (t) => {
  const { post, put, get, inside, all } = await place(t, { files: { 'workspace/Aismith/Shop/x.js': '' } });
  symlinkSync(inside('Aismith'), inside('short'), 'junction');
  const typed = onWindows ? ` ${inside('short', 'SHOP').replaceAll('\\', '/')}/ ` : inside('short', 'Shop');
  const given = { repository_folder: typed, output_folder: `${typed.trim()}/sia` };
  assert.equal((await post(given)).status, 201);
  const { profile, folders } = await get();
  assert.equal(profile.repository_folder, inside('Aismith', 'Shop'));
  assert.equal(profile.output_folder, inside('Aismith', 'Shop', 'sia'));
  assert.deepEqual(rowsOf(folders), PASSED);
  assert.deepEqual(readdirSync(inside('Aismith', 'Shop')), ['sia', 'x.js']); // it has content, so nothing else is added
  const before = all();
  assert.equal((await put(given)).body.data.version, 1); // the same folders in another form are no difference
  assert.deepEqual(all(), before);
});

test('RULE-PRJ-13: the output folder is neither the repository nor above it', async (t) => {
  const { post, put, check, inside } = await place(t);
  await post({ code: 'SDC' });
  const text = 'hoose a folder of its own, for example a sia folder inside the repository.';
  for (const output of [inside('a', 'b'), inside('a')]) {
    const given = { repository_folder: inside('a', 'b'), output_folder: output };
    const { status, body } = await put(given);
    assert.deepEqual([status, body.code, body.fields], [422, 'RULE-PRJ-13', { output_folder: `C${text}` }]);
    assert.equal((await check(given)).texts[1], `SIA output folder: c${text}`);
  }
  assert.equal((await put({ repository_folder: inside('a', 'b'), output_folder: inside('c') })).status, 200);
  // Only the repository changes, and then the output folder is above it.
  const later = await put({ repository_folder: inside('c', 'd'), output_folder: inside('c') });
  assert.deepEqual(Object.keys(later.body.fields), ['output_folder']);
});

test('a project can be saved with one folder or none, and then its check is missing', async (t) => {
  const { post, put, get, inside, check, pair } = await place(t);
  await post({ repository_folder: inside('a') });
  const { missing, folders, profile } = await get();
  assert.ok(missing.includes('a passed folder check'));
  assert.deepEqual([folders, profile.repository_folder], [[], inside('a')]);
  assert.ok(!existsSync(inside('a')));
  const { passed, texts } = await check({ code: 'SDC', repository_folder: inside('a'), output_folder: ' ' });
  assert.deepEqual(
    [passed, texts[1]],
    [false, 'SIA output folder: enter the full path of a folder inside the workspace.'],
  );
  await put(pair('a'));
  assert.deepEqual(rowsOf((await get()).folders), PASSED);
  const { body } = await put({});
  assert.deepEqual([body.data.folders, body.data.missing.at(-1)], [[], 'a passed folder check']);
  assert.ok(existsSync(inside('a'))); // SIA removes no folder
});

test('the check says "found", "without content", or that a file is in the way, and leaves nothing behind', async (t) => {
  const { check, inside, pair } = await place(t, {
    files: { 'workspace/full/x.js': '', 'workspace/full/sia/a.md': '', 'workspace/file': '' },
  });
  assert.deepEqual(rowsOf((await check(pair('full'))).lines), PASSED);
  assert.deepEqual(readdirSync(inside('full', 'sia')), ['a.md']);
  mkdirSync(inside('empty'));
  assert.equal(
    (await check(pair('empty'))).texts[0],
    'Application repository: found, without content. SIA adds the standard folders when you save.',
  );
  const reach = 'the SIA server cannot reach this folder. Check that it is a folder and that the server may read it.';
  assert.deepEqual(
    (await check({ repository_folder: inside('file'), output_folder: inside('file') })).texts[0],
    `Application repository: ${reach}`,
  );
  assert.equal(
    (await check({ repository_folder: inside('x'), output_folder: inside('file') })).texts[1],
    `SIA output folder: ${reach}`,
  );
});

test('RULE-PRJ-13: when creating fails the project stays saved, says why, and the next save tries it again', async (t) => {
  const { post, put, get, inside, pair, entries, all } = await place(t, { files: { 'workspace/shop/x.js': '' } });
  writeFileSync(inside('shop', 'sia'), 'a file in the way');
  assert.equal((await post(pair('shop'))).status, 201);
  const now = await get();
  assert.deepEqual(rowsOf(now.folders), [
    PASSED[0],
    [
      'output',
      'blocking',
      'SIA output folder: the SIA server cannot reach this folder. Check that it is a folder and that the server may read it.',
    ],
  ]);
  assert.ok(now.missing.includes('a passed folder check'));
  const before = all();
  assert.deepEqual((await put(pair('shop'))).body.data.folders, now.folders);
  assert.deepEqual(all(), before); // the same result again is no change
  rmSync(inside('shop', 'sia'));
  const { body } = await put(pair('shop'));
  assert.deepEqual([rowsOf(body.data.folders), body.data.version], [PASSED, 1]);
  assert.equal(entries().at(-1).action, 'project_prepare_folders');
  assert.ok(!entries().at(-1).changed.includes(inside())); // the entry holds the result and no path
});

test('AD-11: a folder that becomes a link after the check is neither filled nor tried', async (t) => {
  const { post, put, get, inside, outside, pair, change } = await place(t, {
    files: { 'workspace/other/a.md': '', 'beside/a.md': '' },
  });
  await post(pair('shop'));
  for (const target of [inside('other'), outside('beside')]) {
    await move(inside('shop'), outside('moved'));
    symlinkSync(target, inside('shop'), 'junction');
    change((transaction) => transaction.run('UPDATE project_revision SET folders_passed_at = NULL'));
    const { body } = await put(pair('shop'));
    assert.deepEqual(
      body.data.folders.map(({ result }) => result),
      ['blocking', 'blocking'],
      JSON.stringify(body.data.folders),
    );
    assert.match(body.data.folders[0].text, /is a link/);
    assert.deepEqual(readdirSync(target), ['a.md']);
    rmSync(inside('shop'));
    await move(outside('moved'), inside('shop'));
  }
  assert.equal((await get()).version, 1);
});

test('S08-6: without the workspace everything else works, and what needs it says so', async (t) => {
  const { post, put, get, check, suggest, send, cookies, inside, outside, pair } = await place(t);
  await post({ customer: 'AISMITH', ...pair('shop') });
  await move(inside(), outside('away'));
  const text = 'he SIA server cannot reach the workspace at the moment. Try again later, or tell a platform admin.';
  const { passed, texts } = await check(pair('new'));
  assert.deepEqual([passed, texts], [false, [`Application repository: t${text}`, `SIA output folder: t${text}`]]);
  const { status, body } = await send('GET', '/folders', { cookie: cookies[meera] });
  assert.deepEqual([status, body.message], [503, 'The folders could not be listed. Try again later.']);
  const none = await suggest({ title: 'Shop Orders', customer: 'AISMITH' });
  assert.deepEqual([none.code, none.repository_folder, none.output_folder], ['SOR', '', '']);
  assert.equal(none.folders_problem, `There is no default now: t${text}`);
  // What has its folders already is saved, and a new project without folders too.
  const saved = await put({ customer: 'AISMITH', description: 'Changed', ...pair('shop') });
  assert.deepEqual([saved.status, rowsOf(saved.body.data.folders)], [200, PASSED]);
  assert.equal((await post({ code: 'NEW', title: 'New' })).status, 201);
  const other = await put({ title: 'New', ...pair('other') }, { code: 'NEW' });
  assert.deepEqual(other.body.fields, { repository_folder: `T${text}`, output_folder: `T${text}` });
  assert.ok(!existsSync(inside()));
  assert.equal((await get('NEW')).version, 1);
});

test('RULE-PRJ-14: an approved project keeps its folders and the passed check', async (t) => {
  const { post, put, get, approve, pair, inside, database, entries } = await place(t, {
    files: { 'workspace/blocked/x.js': '', 'workspace/blocked/sia': 'a file' },
  });
  const full = { description: 'x', customer: 'AISMITH' };
  await post({ ...full, ...pair('shop') });
  approve();
  const lost = await put(full);
  assert.deepEqual(
    [lost.status, lost.body.code, Object.keys(lost.body.fields)],
    [422, 'RULE-PRJ-14', ['repository_folder', 'output_folder']],
  );
  const before = entries().length;
  const blocked = await put({ ...full, ...pair('blocked') });
  assert.deepEqual(
    [blocked.status, blocked.body.code, Object.keys(blocked.body.fields)],
    [422, 'RULE-PRJ-14', ['output_folder']],
  );
  // Nothing is created for a save that is refused for another reason.
  assert.equal((await put({ ...full, title: 'Other', ...pair('late') }, { version: 1 })).status, 409);
  assert.equal((await put({ customer: 'AISMITH', ...pair('late') })).status, 422);
  assert.ok(!existsSync(inside('late')));
  assert.equal(entries().length, before);
  const { status, body } = await put({ ...full, ...pair('new') });
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual([body.data.revision, rowsOf(body.data.folders)], ['r0.2', PASSED]);
  assert.deepEqual(readdirSync(inside('new')), [...STANDARD, 'sia']);
  const [first] = database.all('SELECT * FROM project_revision ORDER BY number');
  assert.deepEqual([first.repository_folder, first.folders_passed_at !== null], [inside('shop'), true]);
  assert.equal(
    (await put({ ...full, title: 'Third', ...pair('new') })).body.data.missing.includes('a passed folder check'),
    false,
  );
  assert.equal((await get()).revision, 'r0.2');
});

test('RULE-PRJ-18: a new revision takes over the folders and their check, and other folders are checked again', async (t) => {
  const { post, put, pair, entries, database } = await place(t);
  await post(pair('shop'));
  const next = await put(pair('shop'), { as: 'revision' });
  assert.deepEqual([next.body.data.revision, rowsOf(next.body.data.folders)], ['r0.2', PASSED]);
  const other = await put(pair('shop-2'), { as: 'revision' });
  assert.deepEqual(rowsOf(other.body.data.folders), PASSED);
  const save = entries().find(({ text }) => text.endsWith('r0.3'));
  assert.deepEqual(JSON.parse(save.changed), [
    ['Revision', 'r0.2', 'r0.3'],
    ['Application repository', pair('shop').repository_folder, pair('shop-2').repository_folder],
    ['SIA output folder', pair('shop').output_folder, pair('shop-2').output_folder],
  ]);
  const { repository_key } = database.get('SELECT repository_key FROM project');
  assert.equal(
    repository_key,
    onWindows ? pair('shop-2').repository_folder.toLowerCase() : pair('shop-2').repository_folder,
  );
});

test('the result of a check never counts for other folders that were saved meanwhile', async (t) => {
  const { post, projects, asAdmin, pair, save, database } = await place(t);
  await post({});
  const row = () => database.get('SELECT repository_folder, folders_passed_at FROM project_revision');
  const given = { version: 1, save: 'update', profile: form(pair('shop')).profile };
  const first = projects.saveWithFolders(asAdmin, 'SDC', given);
  while (row().repository_folder === '') await new Promise((done) => setImmediate(done));
  assert.equal(row().folders_passed_at, null); // it is still being made
  save({});
  await first;
  assert.deepEqual({ ...row() }, { repository_folder: '', folders_passed_at: null });
});

test('S03-5, S03-4: a repeat creates nothing twice, and the page can read the result', async (t) => {
  const { post, get, put, pair, entries, all, database } = await place(t);
  const key = 'one-key-for-this-form';
  const answers = await Promise.all([post(pair('shop'), { key }), post(pair('shop'), { key })]);
  assert.deepEqual(answers[0].body, answers[1].body);
  assert.equal(entries().filter(({ action }) => action === 'project_prepare_folders').length, 1);
  const before = all();
  assert.deepEqual((await post(pair('shop'), { key })).body, answers[0].body);
  assert.deepEqual(all(), before);
  assert.deepEqual(rowsOf((await get()).folders), PASSED);
  const save = { title: 'Other', ...pair('shop-2') };
  const first = await put(save, { version: 1 });
  assert.deepEqual((await put(save, { version: 1 })).body, first.body);
  assert.equal(database.get('SELECT version FROM project').version, 2);
});

test('PRJ-15, BR-PRJ-08: the list starts at the workspace and cannot leave it', async (t) => {
  const { list, inside, outside, check } = await place(t, { files: { 'workspace/aismith/shop/x.js': '' } });
  const top = await list();
  assert.deepEqual([top.path, top.up, top.usable, top.names, top.more], [inside(), null, false, ['aismith'], false]);
  for (const near of [
    outside('platform'),
    dirname(inside()),
    `${inside()}/..`,
    'x',
    '\\\\sdlcpipe-no-such-computer\\a\\b',
  ])
    assert.deepEqual(await list(near), top, near);
  const shop = await list(inside('aismith', 'shop', 'gone', 'deeper'));
  assert.deepEqual(
    [shop.path, shop.up, shop.usable, shop.names],
    [inside('aismith', 'shop'), inside('aismith'), true, []],
  );
  const { passed } = await check({ repository_folder: shop.path, output_folder: join(shop.path, 'sia') });
  assert.ok(passed);
});

test('the list has at most 500 folders and says when there are more', async (t) => {
  const { list, inside } = await place(t);
  for (let i = 0; i < 501; i += 1) mkdirSync(inside(`f${String(i).padStart(3, '0')}`));
  const { names, more } = await list();
  assert.deepEqual([names.length, names[0], more], [500, 'f000', true]);
});

test('BR-ACC-02: the list shows no folder that holds only projects this person may not open', async (t) => {
  const { list, post, pair, inside, admin } = await place(t, {
    files: { 'workspace/rv-tech/notes/x': '', 'workspace/free/x': '' },
  });
  await post({ code: 'SDC', customer: 'AISMITH', ...pair('aismith', 'shop') });
  await post({ code: 'HID', title: 'Hidden', customer: 'AISMITH', ...pair('aismith', 'secret') });
  await post({
    code: 'OCP',
    title: 'Other',
    customer: 'RV Tech',
    repository_folder: inside('rv-tech', 'ocp'),
    output_folder: inside('papers', 'ocp'),
  });
  admin(elena, 'SDC');
  const seen = await list(undefined, elena);
  assert.deepEqual(seen.names, ['aismith', 'free']);
  assert.deepEqual((await list(inside('aismith'), elena)).names, ['shop']);
  assert.deepEqual((await list(inside('aismith', 'secret', 'docs'), elena)).path, inside('aismith'));
  // The same answer, whether something is there or not.
  writeFileSync(inside('aismith', 'secret', 'a.md'), '');
  symlinkSync(inside('free'), inside('aismith', 'secret', 'link'), 'junction');
  for (const name of ['a.md', 'link', 'gone'])
    assert.equal((await list(inside('aismith', 'secret', name, 'x'), elena)).path, inside('aismith'), name);
  // The same answer as for a folder that does not exist.
  for (const near of [
    ['rv-tech'],
    ['rv-tech', 'ocp'],
    ['rv-tech', 'ocp', 'docs'],
    ['rv-tech', 'notes'],
    ['papers', 'ocp'],
    ['gone'],
  ])
    assert.deepEqual(await list(inside(...near), elena), seen, near.join('/'));
  assert.deepEqual((await list()).names, ['aismith', 'free', 'papers', 'rv-tech']);
});

test('BR-ACC-02: a customer folder with only projects of other companies is closed for people of a customer', async (t) => {
  const files = { 'workspace/rv-tech/payroll-merger/x': '' };
  const { check, post, put, pair, admin, suggest, list, inside } = await place(t, { files });
  await post({ code: 'SDC', customer: 'AISMITH' });
  await post({ code: 'OCP', title: 'Other', customer: 'RV Tech', ...pair('rv-tech', 'ocp') });
  await post({ code: 'HID', title: 'Hidden', customer: 'AISMITH', ...pair('aismith', 'hidden') });
  admin(elena, 'SDC');
  for (const name of ['payroll-merger', 'gone']) {
    assert.ok((await check(pair('rv-tech', name), elena)).texts[0].endsWith(`: a${USED}`), name);
    const answer = await put({ customer: 'AISMITH', ...pair('rv-tech', name) }, { by: elena });
    assert.deepEqual([answer.status, answer.body.code], [422, 'RULE-PRJ-10'], name);
  }
  assert.deepEqual((await list(inside('rv-tech'), elena)).names, []); // nothing is there that she may see
  // The own company stays open, also when somebody else has the only project there.
  assert.equal(
    (await suggest({ title: 'Shop', customer: 'AISMITH' }, elena)).repository_folder,
    inside('aismith', 'shop'),
  );
  assert.equal((await put({ customer: 'AISMITH', ...pair('aismith', 'shop') }, { by: elena })).status, 200);
  // Who works for the platform can have projects of every customer.
  admin(rajesh, 'SDC');
  assert.equal((await check(pair('rv-tech', 'gone'), rajesh)).passed, true);
});

test('nobody learns from the check what is in the folder of another project, also not with its code', async (t) => {
  const { check, suggest, post, pair, inside, outside, admin } = await place(t);
  await post({ code: 'SDC', customer: 'AISMITH' });
  await post({ code: 'OCP', title: 'Other', customer: 'RV Tech', ...pair('rv-tech', 'ocp') });
  writeFileSync(inside('rv-tech', 'ocp', 'secret.md'), '');
  symlinkSync(inside('rv-tech', 'gone'), inside('rv-tech', 'ocp', 'dead'), 'junction');
  symlinkSync(outside('platform'), inside('rv-tech', 'ocp', 'out'), 'junction');
  symlinkSync(inside('rv-tech', 'ocp'), inside('alias'), 'junction');
  admin(elena, 'SDC');
  const text = `Application repository: a${USED}`;
  for (const code of [undefined, 'SDC', 'OCP', 'NOPE']) {
    for (const names of [
      ['rv-tech', 'ocp'],
      ['rv-tech', 'ocp', 'secret.md', 'x'],
      ['rv-tech', 'ocp', 'gone', 'x'],
      ['rv-tech', 'ocp', 'dead', 'x'], // a link that leads nowhere
      ['alias', 'secret.md', 'x'],
      ['alias', 'gone', 'x'],
      ['alias', 'dead', 'x'],
      ['alias', 'out', 'x'],
    ]) {
      const given = { ...(code ? { code } : {}), repository_folder: inside(...names), output_folder: inside('free') };
      assert.equal((await check(given, elena)).texts[0], text, `${code} ${names.join('/')}`);
    }
  }
  const given = { title: 'ocp', customer: 'RV Tech', code: 'OCP' };
  assert.equal((await suggest(given, elena)).repository_folder, ''); // closed for her
  assert.equal((await suggest(given)).repository_folder, inside('rv-tech', 'ocp')); // Meera may open it
  assert.equal((await check({ code: 'OCP', ...pair('rv-tech', 'ocp') })).passed, true);
});

test('S05-2, S05-3: only who may prepare a project lists and checks folders', async (t) => {
  const { send, cookies, post, admin, giveRole, projectId, pair, all, inside } = await place(t);
  await post({ customer: 'AISMITH' });
  admin(elena, 'SDC');
  giveRole(tom, 'team_member', projectId('SDC'));
  const before = all();
  const requests = [
    ['GET', '/folders', {}],
    ['POST', '/folder-checks', { body: pair('shop') }],
  ];
  for (const [method, url, more] of requests) {
    assert.equal((await send(method, url, more)).status, 401);
    for (const id of [paul, tom]) {
      const { status, body } = await send(method, url, { ...more, cookie: cookies[id] });
      assert.deepEqual([status, body.code], [403, 'not_allowed']);
      assert.ok(!JSON.stringify(body).includes('workspace'));
    }
    assert.equal((await send(method, url, { ...more, cookie: cookies[elena] })).status, 200);
  }
  for (const body of [
    {},
    { ...pair('a'), more: 1 },
    { ...pair('a'), output_folder: 7 },
    { ...pair('a'), output_folder: 'x'.repeat(401) },
  ])
    assert.equal((await send('POST', '/folder-checks', { body, cookie: cookies[meera] })).status, 400);
  assert.equal((await send('GET', `/folders?near=${'x'.repeat(401)}`, { cookie: cookies[meera] })).status, 400);
  assert.deepEqual(all(), before);
  assert.ok(!existsSync(inside('shop')));
});

test('RULE-ACC-10: who lost the role gets neither a save nor a folder', async (t) => {
  const { post, projects, person, pair, change, admin, inside } = await place(t);
  await post({ customer: 'AISMITH' });
  admin(rajesh, 'SDC');
  const checked = person(rajesh);
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [rajesh]));
  const given = { version: 1, save: 'update', profile: form({ customer: 'AISMITH', ...pair('shop') }).profile };
  await assert.rejects(projects.saveWithFolders(checked, 'SDC', given), { status: 403 });
  await assert.rejects(
    projects.createWithFolders(checked, form({ code: 'NEW', title: 'New', ...pair('shop') }), () => assert.fail()),
    /./,
  );
  assert.ok(!existsSync(inside('shop')));
});

test('S06-4: the log of the server never holds a path', async (t) => {
  const { post, put, check, list, lines, inside, outside, pair } = await place(t);
  await post(pair('rajesh-private'));
  await put({ repository_folder: outside('rajesh-private'), output_folder: 'x' });
  await check(pair('rajesh-private', 'nul'));
  await list(inside('rajesh-private'));
  await move(inside(), outside('away'));
  await put(pair('rajesh-private-2'));
  await list().catch(() => {});
  assert.ok(lines.length > 5);
  assert.ok(!lines.join('').includes('rajesh-private') && !lines.join('').includes('workspace\\\\'));
});
