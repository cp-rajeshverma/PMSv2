// Starts SIA and RAM as they are started on a server: as a process of their own.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash, scryptSync } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { Database } from 'node:sqlite';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { folderWith } from './folder.mjs';
import { code, settings, start } from './process.mjs';

test('S10-6: SIA and RAM run side by side, and one stops without the other', async (t) => {
  const apps = ['sia', 'ram'].map((app) => start(app, settings(t, app)));
  const [sia, ram] = apps;
  const [siaUp, ramUp] = await Promise.all(apps.map((app) => app.line('started')));
  assert.equal(siaUp.app, 'sia');
  assert.equal(ramUp.app, 'ram');
  assert.equal(siaUp.build, 'development');
  const health = async ({ address }) => (await (await fetch(`${address}/health`)).json()).data;
  assert.deepEqual(await health(siaUp), { ok: true, parts: { database: true, exchange: true, folders: true } });
  assert.deepEqual(await health(ramUp), { ok: true, parts: { database: true, exchange: true } });

  ram.child.send('stop');
  assert.equal(await ram.ended, 0);
  assert.equal(ram.lines.at(-1).event, 'stopped');
  assert.equal((await fetch(`${siaUp.address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('Backup: after the start each application makes the backup it has missed, in the same folder', async (t) => {
  const env = settings(t, 'sia');
  const apps = [start('sia', env), start('ram', { ...settings(t, 'ram'), BACKUP_DIR: env.BACKUP_DIR })];
  for (const app of apps) await app.line('job_done', { kind: 'foundation_backup' });
  const names = readdirSync(env.BACKUP_DIR).filter((name) => name !== '.keep');
  assert.deepEqual(names.map((name) => name.replace(/\d+-\d+/, 'time')).sort(), [
    'ram-time-nightly.db',
    'sia-time-nightly.db',
  ]);
  for (const app of apps) {
    app.child.send('stop');
    assert.equal(await app.ended, 0);
  }
});

test('S08-5: a missing folder for backups is a warning, and the server works', async (t) => {
  const env = settings(t, 'sia');
  const sia = start('sia', { ...env, BACKUP_DIR: join(env.BACKUP_DIR, 'gone') });
  assert.equal((await sia.line('folder_missing')).level, 'warn');
  assert.match((await sia.line('job_repeats')).error, /gone.*does not exist/);
  assert.equal((await fetch(`${(await sia.line('started')).address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('S08-5, S08-6: without its folders the server works, warns, and uses them when they are back', async (t) => {
  const env = settings(t, 'sia');
  for (const name of ['WORKSPACE_DIR', 'EXCHANGE_DIR']) rmSync(env[name], { recursive: true });
  const sia = start('sia', env);
  const { address } = await sia.line('started');
  const missing = sia.lines.filter(({ event }) => event === 'folder_missing');
  assert.deepEqual(missing.map(({ level, setting }) => `${level} ${setting}`).sort(), [
    'warn EXCHANGE_DIR',
    'warn WORKSPACE_DIR',
  ]);
  const answer = await fetch(`${address}/health`);
  assert.equal(answer.status, 503);
  assert.deepEqual((await answer.json()).data.parts, { database: true, exchange: false, folders: false });
  for (const name of ['WORKSPACE_DIR', 'EXCHANGE_DIR']) mkdirSync(env[name]);
  assert.equal((await fetch(`${address}/health`)).status, 200);
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
});

test('RULE-PRJ-10: SIA does not start when the workspace and the platform are not apart', async (t) => {
  const env = settings(t, 'sia');
  const code = resolve(import.meta.dirname, '../..');
  const wrong = {
    [dirname(env.BACKUP_DIR)]: 'BACKUP_DIR',
    [dirname(env.DATABASE_FILE)]: 'DATABASE_FILE',
    [join(env.EXCHANGE_DIR, 'a')]: 'EXCHANGE_DIR',
    [code]: 'the code',
  };
  await Promise.all(
    Object.entries(wrong).map(async ([WORKSPACE_DIR, named]) => {
      const sia = start('sia', { ...env, WORKSPACE_DIR });
      const started = sia.line('started').then(
        () => 'started',
        () => sia.ended,
      );
      assert.equal(await started, 1, named);
      const { event, problems } = sia.lines.at(-1);
      assert.equal(event, 'settings_wrong');
      assert.ok(
        problems.some((problem) => problem.includes(`apart from ${named}`)),
        problems.join(),
      );
    }),
  );
  assert.deepEqual(readdirSync(dirname(env.DATABASE_FILE)), ['.keep']);
});

test('S08-5: without a needed setting it does not start, and names it', async () => {
  const both = ['PORT', 'ADDRESS', 'DATABASE_FILE', 'BACKUP_DIR', 'EXCHANGE_DIR', 'OWN_COMPANY'];
  for (const [app, names] of [
    ['sia', [...both, 'WORKSPACE_DIR']],
    ['ram', both],
  ]) {
    const { ended, lines } = start(app, {});
    assert.equal(await ended, 1);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].level, 'error');
    assert.equal(lines[0].event, 'settings_wrong');
    assert.deepEqual(lines[0].problems.toSorted(), names.map((name) => `${name} is missing`).sort());
  }
});

test('S08-5: an installation of RAM without OWN_COMPANY does not start, and its database is not touched', async (t) => {
  const { OWN_COMPANY: _company, ...env } = settings(t, 'ram');
  const { ended, lines } = start('ram', env);
  assert.equal(await ended, 1);
  assert.deepEqual([lines.length, lines[0].problems], [1, ['OWN_COMPANY is missing']]);
  assert.deepEqual(readdirSync(dirname(env.DATABASE_FILE)), ['.keep']);
});

test('what a module begins starts once the server listens, and a stop waits for its end before the database is closed', async (t) => {
  const frame = JSON.stringify(pathToFileURL(join(code, 'packages/application.mjs')).href);
  const root = folderWith(t, {
    'start.mjs': `import { runApplication } from ${frame};
await runApplication('ram', ({ log, database }) => ({
  begin() {
    log.info('test', 'began');
    return async () => {
      await new Promise((done) => setTimeout(done, 300));
      log.info('test', 'ended', { open: database.get('SELECT 1 AS one').one === 1 });
    };
  },
}));`,
  });
  const ram = start('ram', settings(t, 'ram'), [], join(root, 'start.mjs'));
  await ram.line('began');
  ram.child.send('stop');
  assert.equal(await ram.ended, 0);
  const events = ram.lines.map(({ event }) => event).filter((event) => !/^(job|backup|nightly|script)/.test(event));
  assert.deepEqual(events, ['started', 'began', 'stopping', 'ended', 'stopped']);
  assert.equal(ram.lines.find(({ event }) => event === 'ended').open, true);
});

test('S08-5: when the port is taken it does not start, and says so', async (t) => {
  const other = createServer();
  t.after(() => other.close());
  await new Promise((done) => other.listen(0, '127.0.0.1', done));
  const sia = start('sia', settings(t, 'sia', { PORT: String(other.address().port) }));
  assert.equal(await sia.ended, 1);
  assert.equal(sia.lines.at(-1).event, 'start_failed');
  assert.match(sia.lines.at(-1).error, /EADDRINUSE/);
});

test('S06-2: an error that nobody expected is in the log, and the server ends', async (t) => {
  const later = "process.on('message', (m) => m === 'crash' && setTimeout(() => { throw new Error('unexpected') }))";
  const sia = start('sia', settings(t, 'sia'), ['--import', `data:text/javascript,${encodeURIComponent(later)}`]);
  await sia.line('started');
  sia.child.send('crash');
  assert.equal(await sia.ended, 1);
  const crashed = sia.lines.find((line) => line.event === 'crashed');
  assert.equal(crashed.level, 'error');
  assert.match(crashed.error, /unexpected/);
  assert.equal(sia.lines.at(-1).event, 'stopped');
});

test('S08-4, S08-5: the database is closed at the end. A second server on it does not start', async (t) => {
  const env = settings(t, 'sia');
  const first = start('sia', env);
  await first.line('started');
  const second = start('sia', env);
  assert.equal(await second.ended, 1);
  assert.match((await second.line('start_failed')).error, /in use by another/);
  first.child.send('stop');
  assert.equal(await first.ended, 0);
  assert.deepEqual(readdirSync(dirname(env.DATABASE_FILE)).sort(), ['.keep', 'sia.db']);
  const third = start('sia', env);
  await third.line('started');
  third.child.send('stop');
  assert.equal(await third.ended, 0);
});

/** Runs the command for the first person, and gives this person a password, as the link will do. */
async function withAna(env, password) {
  const args = ['--email', 'ana@softsmith.example', '--name', 'Ana Ruiz'];
  const child = fork(`${code}/sia/first-person.mjs`, args, {
    env: { SystemRoot: process.env.SystemRoot, ...env },
    silent: true,
  });
  assert.equal(await new Promise((done) => child.on('close', done)), 0);
  const hash = scryptSync(password, 'salt', 32, { N: 1024, r: 8, p: 1 }).toString('base64url');
  const database = new Database(env.DATABASE_FILE);
  database
    .prepare('UPDATE user SET password_hash = ?')
    .run(`scrypt$1024$8$1$${btoa('salt').replaceAll('=', '')}$${hash}`);
  const at = '2026-01-01T00:00:00Z';
  database
    .prepare(`INSERT INTO user_session (org_id, user_id, token_hash, last_used_at, expires_at, created_at, changed_at)
      VALUES (1, 1, 'of last year', ?1, ?1, ?1, ?1), (1, 99, 'of nobody', ?2, '2099', ?1, ?1)`)
    .run(at, new Date().toISOString());
  database.close();
}

test('RULE-ACC-18, RULE-ACC-20: the started SIA signs in and out, removes ended sessions and counts by network', async (t) => {
  const password = 'correct horse battery';
  const env = settings(t, 'sia', { WEB_SERVER: '127.0.0.1' });
  await withAna(env, password);
  const sia = start('sia', env);
  const { address } = await sia.line('started');
  const send = (method, { body, cookie, network = '203.0.113.9' } = {}) =>
    fetch(`${address}/api/v1/session`, {
      method,
      headers: {
        origin: env.ADDRESS,
        'x-forwarded-for': network,
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const answer = await send('POST', { body: { email: 'Ana@Softsmith.example', password } });
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).data.name, 'Ana Ruiz');
  const cookie = answer.headers.get('set-cookie').split(';')[0];
  // AD-7: the check of user access is connected.
  const account = (headers) => fetch(`${address}/api/v1/account`, { headers });
  assert.equal((await account({})).status, 401);
  assert.equal((await (await account({ cookie })).json()).data.email, 'ana@softsmith.example');
  assert.equal((await send('DELETE', { cookie })).status, 200);

  // Two networks behind the same web server are counted apart.
  const body = { email: 'nobody@x.example', password: 'x' };
  const many = await Promise.all(Array.from({ length: 12 }, () => send('POST', { body })));
  assert.ok(many.some(({ status }) => status === 429));
  const other = await send('POST', { body: { email: 'ana@softsmith.example', password }, network: '203.0.113.10' });
  assert.notEqual(other.status, 429);

  // S04-2: the nightly job, which runs after this start, names the session of nobody.
  assert.equal((await sia.line('rows_point_to_nothing')).table, 'user_session');
  await sia.line('job_done', { kind: 'foundation_backup' });
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  t.after(() => database.isOpen && database.close());
  const hashes = database
    .prepare('SELECT token_hash FROM user_session')
    .all()
    .map((row) => row.token_hash);
  database.close();
  assert.ok(!hashes.includes('of last year'));
  const secret = cookie.split('=')[1];
  assert.ok(hashes.includes('of nobody') && !hashes.includes(secret));
  assert.ok(hashes.includes(createHash('sha256').update(secret).digest('hex')));
  for (const text of [secret, password, 'ana@', '203.0.113'])
    assert.ok(!JSON.stringify(sia.lines).includes(text), text);
});

test('BR-PRJ-02, BR-PRJ-09, BR-PRJ-11, BR-PRJ-14: in the started SIA a new project is approved, archived and restored, RAM gets each list, and its creator has the role', async (t) => {
  const password = 'correct horse battery';
  const env = settings(t, 'sia');
  await withAna(env, password);
  const profile = {
    ...{ title: 'Shop Orders', description: 'A web shop.', customer: 'AISMITH', compliance_owner: '' },
    ...{ primary_domain: 'retail', other_domain: '', secondary_domain: null, sub_domains: ['online-store'] },
    ...{ other_sub_domains: '', regions: ['in'], data_types: ['personal'], packs: ['dpdp'], packs_removed: ['wcag'] },
    ...{ repository_folder: '', output_folder: '' },
  };
  const first = start('sia', env);
  const { address } = await first.line('started');
  const post = (path, body, headers = {}) =>
    fetch(`${address}/api/v1${path}`, {
      method: 'POST',
      headers: { origin: env.ADDRESS, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  const signedIn = await post('/session', { email: 'ana@softsmith.example', password });
  const cookie = signedIn.headers.get('set-cookie').split(';')[0];
  const key = { cookie, 'request-key': 'a-key-of-this-form' };
  // The start hands over the project folders, and the platform itself is none of them.
  const workspace = realpathSync.native(env.WORKSPACE_DIR);
  Object.assign(profile, { repository_folder: join(workspace, 'shop'), output_folder: join(workspace, 'shop', 'sia') });
  assert.equal((await post('/projects', { code: 'SHO', profile }, key)).status, 201);
  // It hands over the library too.
  const options = await (await fetch(`${address}/api/v1/project-options`, { headers: { cookie } })).json();
  assert.deepEqual([options.data.packs.length, options.data.workspace], [12, workspace]);
  const { customer, title, description, regions, data_types, packs, packs_removed } = profile;
  const chosen = { title, description, customer, regions, data_types, packs, packs_removed };
  const wanted = { ...chosen, code: 'SHO', primary_domain: 'retail', secondary_domain: null };
  const suggested = (await (await post('/project-suggestions', wanted, { cookie })).json()).data;
  const ticks = suggested.packs.filter(({ group }) => group === 'suggested').map(({ id, chosen: isOn }) => [id, isOn]);
  assert.deepEqual(ticks, [
    ['dpdp', true],
    ['wcag', false],
  ]);
  assert.deepEqual(readdirSync(join(workspace, 'shop')), ['01_mockup', '02_design', '03_coding', 'docs', 'sia']);
  const step = async (name, version) =>
    (await (await post(`/projects/SHO/${name}`, { version }, { cookie })).json()).data.status;
  assert.deepEqual([await step('send', 1), await step('approve', 2)], ['in_review', 'approved']);
  // The start hands over the jobs and the exchange folder.
  const listed = async (sia, number) => {
    const file = `project-list-0000000${number}.json`;
    await sia.line('exchange_written', { file });
    return JSON.parse(readFileSync(join(env.EXCHANGE_DIR, 'from-sia', file), 'utf8')).projects;
  };
  const line = { code: 'SHO', title: 'Shop Orders', customer: 'AISMITH' };
  assert.deepEqual(await listed(first, 1), [{ ...line, status: 'approved' }]);
  assert.equal(await step('archive', 3), 'archived');
  assert.deepEqual(await listed(first, 2), [{ ...line, status: 'archived' }]);
  first.child.send('stop');
  assert.equal(await first.ended, 0);

  const second = start('sia', env);
  const again = (await second.line('started')).address;
  const read = async (path) => (await (await fetch(`${again}/api/v1${path}`, { headers: { cookie } })).json()).data;
  assert.equal((await read('/projects/SHO')).status, 'archived');
  const restored = await fetch(`${again}/api/v1/projects/SHO/restore`, {
    method: 'POST',
    headers: { origin: env.ADDRESS, 'content-type': 'application/json', cookie },
    body: JSON.stringify({ version: 4 }),
  });
  assert.equal(restored.status, 200);
  assert.deepEqual(await listed(second, 3), [{ ...line, status: 'approved' }]);
  const saved = await read('/projects/SHO');
  assert.deepEqual([saved.profile, saved.folders.map(({ result }) => result)], [profile, ['passed', 'passed']]);
  assert.deepEqual([saved.status, saved.last_step.step, saved.last_step.by], ['approved', 'approved', 'Ana Ruiz']);
  assert.deepEqual((await read('/account')).projects, [
    { project: 'SHO', title: 'Shop Orders', roles: [{ role: 'project_admin', name: 'Project admin' }] },
  ]);
  second.child.send('stop');
  assert.equal(await second.ended, 0);
});

test('S04-9: ended sessions are removed at each start, also when the nightly job has already run', async (t) => {
  const env = settings(t, 'sia');
  await withAna(env, 'correct horse battery');
  const database = new Database(env.DATABASE_FILE);
  const now = new Date().toISOString();
  database
    .prepare(`INSERT INTO job (kind, input, status, most_attempts, repeatable, created_at, ended_at)
      VALUES ('foundation_backup', '{}', 'done', 1, 1, ?1, ?1)`)
    .run(`${now.slice(0, 19)}Z`);
  database.close();
  const sia = start('sia', env);
  await sia.line('started');
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
  assert.ok(!sia.lines.some(({ event, kind }) => event === 'job_started' && kind === 'foundation_backup'));
  const after = new Database(env.DATABASE_FILE, { readOnly: true });
  t.after(() => after.isOpen && after.close());
  const hashes = after
    .prepare('SELECT token_hash FROM user_session')
    .all()
    .map((row) => row.token_hash);
  after.close();
  assert.deepEqual(hashes, ['of nobody']);
});

test('S08-6: without its pages an application starts, says so, and its API works', async (t) => {
  const frame = JSON.stringify(pathToFileURL(join(code, 'packages/application.mjs')));
  const root = folderWith(t, {
    'start.mjs': `import { runApplication } from ${frame};\nawait runApplication('ram', () => ({ pages: import.meta.dirname }));`,
  });
  const ram = start('ram', settings(t, 'ram'), [], join(root, 'start.mjs'));
  const { address } = await ram.line('started');
  assert.equal(ram.lines.find(({ event }) => event === 'pages_missing').level, 'warn');
  assert.equal((await fetch(`${address}/health`)).status, 200);
  assert.equal((await fetch(`${address}/`)).status, 404);
  ram.child.send('stop');
  assert.equal(await ram.ended, 0);
});
