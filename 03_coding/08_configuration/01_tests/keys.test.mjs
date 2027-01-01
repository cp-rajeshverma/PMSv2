// RULE-CFG-26 in the started SIA, as a process of its own: an invented key is looked for everywhere, while a server of the
// test in the place of the provider fails in every way.
import assert from 'node:assert/strict';
import { copyFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { answerOf, TEXTS } from '../../05_vision/01_tests/drafting.mjs';
import { meera, modelsOf, OPUS, rajesh } from './models-place.mjs';
import { providerOf } from './provider.mjs';

const MARKED = 'InventedSecretPart47';
const KEY = ['sk', 'ant', `${MARKED}x`].join('-');
const ADDRESS = 'https://sia.example.com';
/** The program asks the fixed address of the provider, and the requests arrive here. Nothing in SIA knows about it. */
const TO_THE_TEST = `const real = globalThis.fetch;
globalThis.fetch = (url, ...given) => {
  if (!String(url).startsWith('https://api.anthropic.com/')) throw new Error('another address');
  return real(String(url).replace('https://api.anthropic.com', process.env.TEST_PROVIDER), ...given);
};`;

/** SIA as a process, with everything that a call needs, and people who are signed in. */
async function startedWith(t, provider, more = {}) {
  const place = await modelsOf(t, { limit: 1000 });
  place.change((transaction) =>
    transaction.run(
      "UPDATE user_session SET created_at = :at, last_used_at = :at, expires_at = '2099-01-01T00:00:00Z'",
      [{ at: timeText(new Date()) }],
    ),
  );
  const copy = await place.database.backup('copy');
  const env = settings(t, 'sia', {
    ...{ SIA_KEY_ANTHROPIC: KEY, TEST_PROVIDER: provider.address, ANTHROPIC_LOG: 'debug' },
    ...{ ANTHROPIC_CUSTOM_HEADERS: 'x-from-the-environment: 1', ...more },
  });
  copyFileSync(join(place.backupFolder, copy), env.DATABASE_FILE);
  const written = [];
  const sia = start('sia', env, ['--import', `data:text/javascript,${encodeURIComponent(TO_THE_TEST)}`]);
  for (const stream of ['stdout', 'stderr']) sia.child[stream].on('data', (data) => written.push(String(data)));
  const { address } = await sia.line('started');
  const answers = [];
  let forms = 0;
  const ask = async (method, path, { by = rajesh, body } = {}) => {
    forms += 1;
    const answer = await fetch(`${address}/api/v1${path}`, {
      method,
      headers: {
        ...{ origin: ADDRESS, cookie: place.cookies[by], 'request-key': `key-of-a-started-form-${forms}` },
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await answer.text();
    answers.push(text, JSON.stringify([...answer.headers]));
    return JSON.parse(text);
  };
  return { env, sia, ask, answers, written };
}

test('BR-CFG-13, RULE-CFG-25, RULE-CFG-26, RULE-CFG-28: a key is in no answer, log, table or backup, whatever the provider does', async (t) => {
  const provider = await providerOf(t);
  const { env, sia, ask, answers, written } = await startedWith(t, provider);
  const CALLS = '/projects/SDC/runs/RUN-001/calls';
  const settled = async (call) => {
    for (;;) {
      const { data } = await ask('GET', `/projects/SDC/calls/${call}`);
      if (['done', 'failed'].includes(data.status)) return data;
      await new Promise((done) => setTimeout(done, 25));
    }
  };
  const good = { text: answerOf(TEXTS.A) };
  const ends = [];
  for (const step of [
    { status: 401 },
    { status: 400 },
    { status: 402 },
    { status: 429 },
    { status: 529 },
    { text: 'Half', how: 'breaks' },
    { text: 'Half', how: 'error' },
    { reason: 'refusal' },
    { to: `${provider.address}/elsewhere` },
    good,
  ]) {
    provider.plan(step);
    const { data } = await ask('POST', CALLS, { body: { prompt: 'vision/A', model: OPUS, trial: null } });
    ends.push((await settled(data.call)).status);
  }
  assert.deepEqual(ends, [...Array(9).fill('failed'), 'done']);
  assert.ok(provider.requests.every(({ headers }) => JSON.stringify(headers).includes(MARKED)));
  assert.ok(provider.requests.every(({ headers }) => !('x-from-the-environment' in headers)));
  provider.plan({ status: 401 });
  const checked = await ask('POST', '/model-configuration/check-key', {
    ...{ by: meera, body: { key_name: 'SIA_KEY_ANTHROPIC', model: OPUS } },
  });
  assert.equal(checked.data.result, 'not_accepted');
  const { data } = await ask('GET', '/model-configuration', { by: meera });
  assert.equal(data.states[0].key, 'not_accepted');
  await ask('GET', '/projects/SDC/usage');
  await ask('GET', '/projects/SDC/calls');
  await ask('GET', `${CALLS}?prompt=vision/A`);
  await sia.line('backup_made');
  await sia.line('key_not_accepted');
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);
  const folders = [env.BACKUP_DIR, join(env.DATABASE_FILE, '..')];
  const files = folders.flatMap((folder) => readdirSync(folder).map((name) => join(folder, name)));
  assert.ok(files.length >= 4, files.join());
  const everywhere = [...answers, ...written, ...files.map((file) => readFileSync(file, 'latin1'))];
  assert.ok(everywhere.some((text) => text.includes('StaffDesk'))); // so the search finds what is there
  assert.ok(!everywhere.some((text) => text.includes(MARKED)));
  assert.ok(!written.join('').includes('StaffDesk')); // S06-4
});

test('RULE-CFG-33, S08-4: when SIA is stopped while a model writes, the call has failed at the next start, and nothing is asked again', async (t) => {
  const provider = await providerOf(t, { text: 'Half', how: 'hangs' });
  const { env, sia, ask } = await startedWith(t, provider);
  const { data } = await ask('POST', '/projects/SDC/runs/RUN-001/calls', {
    body: { prompt: 'vision/A', model: OPUS, trial: null },
  });
  await provider.arrived(1);
  sia.child.kill(); // as when the computer loses its power
  await sia.ended;
  const again = start('sia', env, ['--import', `data:text/javascript,${encodeURIComponent(TO_THE_TEST)}`]);
  const { address } = await again.line('started');
  const cookie = `__Host-sia_session=${String(rajesh).repeat(43)}`;
  const answer = await fetch(`${address}/api/v1/projects/SDC/calls/${data.call}`, { headers: { cookie } });
  const { data: call } = await answer.json();
  assert.deepEqual([call.status, call.models[0].state], ['failed', 'broken']);
  assert.match(call.text, /^SIA was stopped while the model was writing/);
  assert.equal(provider.requests.length, 1);
});

test('S08-5, RULE-CFG-26: with an empty or broken key SIA does not start, and names only the variable', async (t) => {
  for (const [value, text] of [
    ['', /^SIA_KEY_ANTHROPIC is empty/],
    [`${MARKED} `, /^SIA_KEY_ANTHROPIC has a space/],
  ]) {
    const { ended, lines } = start('sia', settings(t, 'sia', { SIA_KEY_ANTHROPIC: value, PORT: 'x' }));
    assert.equal(await ended, 1);
    const [line] = lines;
    assert.equal(line.event, 'settings_wrong');
    assert.match(line.problems[0], text);
    assert.match(line.problems[1], /^PORT /); // everything at once
    assert.doesNotMatch(JSON.stringify(lines), new RegExp(MARKED));
  }
});
