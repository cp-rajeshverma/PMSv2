// The token log of this project becomes its usage. token-log-95.csv has its first 95 lines, because the file itself grows.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { folderWith } from '../../00_foundation/01_tests/folder.mjs';
import { code as CODE, settings } from '../../00_foundation/01_tests/process.mjs';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';
import { previewText, readTokenLog } from '../02_code/sia/server/service.mjs';
import { dayOf, example, meera, usageOf } from './place.mjs';

const FILE = join(import.meta.dirname, 'token-log-95.csv');
const TEXT = readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n');
const LINES = TEXT.trimEnd().split('\n');
const [HEAD, FIRST, SECOND, THIRD] = LINES;
const REASON = { reason: 'Decided by the platform admin' };
const read = (text) => {
  const { entries, mistakes } = readTokenLog(text);
  assert.deepEqual(mistakes, []);
  return entries;
};
/** One line of the log, with these values in their columns. */
const COLUMNS = HEAD.split(',');
const VALUES = {
  ...{ date: '2026-12-24', from: '2026-12-24T18:00:00.941Z', to: '2026-12-24T19:30:00.000Z', activity_type: 'Coding' },
  ...{ activity_subtype: 'Story 1', activity_text: 'Built it', provider: 'Anthropic', model: 'Claude Opus' },
  ...{ model_version: '5.6', customer: 'x.example', application: 'app', use_case: 'Foundation', requests: '2' },
  ...{ input: '1', cache_write: '2', cache_read: '3', output: '4', tokens_consumed: '10', cost_usd: '1.25' },
  ...{ source: 'measured', session: 'session-1', note: '' },
};
const quoted = (text) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
const lineOf = (more = {}) => COLUMNS.map((name) => quoted({ ...VALUES, ...more }[name])).join(',');
const logOf = (...lines) => `${[HEAD, ...lines].join('\n')}\n`;

test('BR-USE-13, RULE-USE-26: the 95 lines give exactly the stages of the BRD, and their exact sum', async (t) => {
  const { usage, listAll, list, rows } = await usageOf(t);
  usage.loadTokenLog('SDC', read(TEXT), REASON);
  const { sum, stages, runs, all } = (await list()).body;
  assert.deepEqual(
    [sum.entries, sum.tokens, sum.cost.text, sum.without_price, sum.tokens_estimated],
    [95, 639_130_367, '$461.02', 0, 0],
  );
  assert.equal(all, 95);
  const found = [];
  for (const { stage } of stages) {
    const { entries, tokens, cost } = (await list({ stage })).body.sum;
    found.push([stage, entries, tokens, cost.text]);
  }
  assert.deepEqual(found, [
    [0, 16, 24_906_616, '$18.43'],
    [1, 9, 14_463_194, '$14.95'],
    [2, 4, 5_332_553, '$4.64'],
    [3, 13, 35_989_712, '$42.56'],
    [5, 53, 558_438_292, '$380.45'],
  ]);
  assert.deepEqual(
    runs.map(({ run }) => run),
    [null],
  ); // from no run
  assert.deepEqual([...new Set(rows().map((row) => row.created_by))], [null]); // and from no person
  assert.equal((await listAll()).body.sum.entries, 95);
});

test('RULE-USE-24, BR-USE-13: loading 90 lines and then all adds 5, and loading again adds none', async (t) => {
  const { usage, rows, modelEntries, everything } = await usageOf(t);
  const load = (lines) => {
    const { added, known, different } = usage.loadTokenLog(
      'SDC',
      read(`${LINES.slice(0, lines + 1).join('\n')}\n`),
      REASON,
    );
    return [added.length, known, different, rows().length];
  };
  assert.deepEqual(load(90), [90, 0, [], 90]);
  assert.deepEqual(load(95), [5, 90, [], 95]);
  const before = everything();
  assert.deepEqual(load(95), [0, 95, [], 95]);
  assert.deepEqual(everything(), before); // no entry in the activity log either
  assert.deepEqual(
    modelEntries()
      .slice(1)
      .map((one) => [one.action, one.area, one.user_name, one.text, one.reason, one.project_code, one.run_number]),
    [90, 5].map((number) => [
      'usage_load',
      'setup',
      'SIA',
      `loaded ${number} entries of the token log`,
      REASON.reason,
      'SDC',
      null,
    ]),
  );
});

test('RULE-USE-24: a line that is there with other content stays as it is, and is named', async (t) => {
  const { usage, rows } = await usageOf(t);
  usage.loadTokenLog('SDC', read(logOf(lineOf(), lineOf({ session: 'session-2' }))), REASON);
  const before = rows();
  const changes = [
    ...[{ activity_text: 'Other' }, { cost_usd: '' }, { note: 'x' }, { activity_type: 'Design' }, { use_case: '' }],
    ...[{ requests: '3' }, { source: 'estimated' }, { activity_subtype: 'x' }],
    { input: '2', tokens_consumed: '11' },
  ];
  for (const change of changes) {
    const { added, different } = usage.loadTokenLog(
      'SDC',
      read(logOf(lineOf(change), lineOf({ session: 'session-2' }))),
      REASON,
    );
    assert.deepEqual([added.length, different, rows()], [0, [2], before], JSON.stringify(change));
  }
  // Date, customer and application are not kept, so another one there is no other content.
  const same = lineOf({ date: '2026-12-25', customer: 'y.example', cost_usd: '1.250000' });
  assert.deepEqual(usage.previewTokenLog('SDC', read(logOf(same))).different, []);
  // Any other session, time or model is another line.
  for (const change of [
    ...[{ session: 'session-3' }, { from: '2026-12-24T18:00:00.942Z' }, { to: '2026-12-24T19:30:00Z' }],
    ...[{ provider: 'x' }, { model: 'x' }, { model_version: '5' }],
  ])
    assert.equal(usage.previewTokenLog('SDC', read(logOf(lineOf(change)))).added.length, 1, JSON.stringify(change));
});

test('RULE-USE-25: the entries are of the named project and its customer, whatever the file says, and keep their session', async (t) => {
  const { usage, rows, list, projectId } = await usageOf(t);
  const evil = '=1+1 <script>alert(1)</script>\n"quoted", and a comma';
  usage.loadTokenLog(
    'SDC',
    read(logOf(lineOf({ activity_text: evil, model: '', model_version: '', provider: '' }))),
    REASON,
  );
  const [row] = rows();
  assert.deepEqual(
    [row.org_id, row.project_id, row.run_number, row.created_by, row.session, row.activity_text, row.price_id],
    [2, projectId('SDC'), null, null, 'session-1', evil, null],
  );
  assert.deepEqual([row.started_at, row.ended_at], ['2026-12-24T18:00:00Z', '2026-12-24T19:30:00Z']);
  const [entry] = (await list()).body.data;
  assert.deepEqual(
    [entry.by, entry.run, entry.model, entry.text, entry.estimate, entry.rates],
    [null, null, null, evil, null, null],
  );
});

test('BR-USE-06, S03-10: with two lines of the token log the day of the BRD is the whole example of the contract', async (t) => {
  const { usage, list, listAll, work, deleteSecond, count, at } = await dayOf(t);
  await deleteSecond();
  work();
  usage.loadTokenLog('SIARAM', read(logOf(SECOND, THIRD)), REASON);
  assert.deepEqual((await list({}, { code: 'SIARAM' })).body, example('listUsage'));
  const wanted = example('listUsage-run');
  assert.deepEqual((await list({ run: 'RUN-003', source: 'estimated' }, { code: 'SIARAM', by: meera })).body, wanted);
  at('2026-12-26T10:00:00Z');
  count({ model: null });
  assert.deepEqual((await listAll()).body, example('listProjectUsage'));
});

test('RULE-USE-23: with one wrong line nothing is loaded, and every mistake is named with its line', () => {
  const wrong = [
    [{ from: '2026-12-24 18:00' }, /"from" is no time/],
    [{ to: '2026-02-30T25:00:00Z' }, /"to" is no time/],
    [{ from: '2026-02-30T10:00:00Z', to: '2026-03-04T10:00:00Z' }, /"from" is no time/], // no such day
    [{ to: '2026-12-24T24:00:00Z' }, /"to" is no time/],
    [{ to: '2026-12-24T17:00:00Z' }, /"to" is before "from"/],
    [{ requests: '0' }, /"requests" is 0/],
    [{ requests: '1.5' }, /"requests" is no whole number/],
    [{ input: '-1' }, /"input" is no whole number/],
    [{ output: '' }, /"output" is no whole number/],
    [{ tokens_consumed: '11' }, /not the sum of its four kinds, 10/],
    [{ cost_usd: '1.2345678' }, /"cost_usd" is no amount/],
    [{ cost_usd: '1,25' }, /"cost_usd" is no amount/],
    [{ source: 'guessed' }, /"source" is not/],
    [{ session: ' ' }, /"session" is empty/],
    [{ activity_text: '' }, /"activity_text" is empty/],
    [{ activity_type: 'Dancing' }, /the type "Dancing" has no stage/],
    [{ activity_type: 'toString' }, /has no stage/],
    [{ activity_type: 'coding' }, /has no stage/],
  ];
  for (const [change, message] of wrong) {
    const { mistakes } = readTokenLog(logOf(lineOf({ session: 'other' }), lineOf(change)));
    assert.equal(mistakes.length, 1, JSON.stringify(mistakes));
    assert.match(mistakes[0], /^Line 3: /);
    assert.match(mistakes[0], message);
  }
  const { mistakes } = readTokenLog(
    logOf(lineOf({ activity_text: 'two\nlines' }), lineOf({ input: 'x', source: '' }), 'a,b'),
  );
  assert.deepEqual(mistakes, [
    'Line 4: "input" is no whole number.',
    'Line 4: "source" is not "measured" or "estimated".',
    'Line 5: it has 2 values, not 22.',
  ]);
  assert.deepEqual(readTokenLog(logOf(lineOf(), lineOf({ note: 'x' }))).mistakes, [
    'Line 3: it is there already, in line 2.',
  ]);
});

test('RULE-USE-23: another table, half a file or signs in the wrong place are refused', () => {
  const first = (text) => readTokenLog(text).mistakes[0];
  for (const text of [
    '',
    '\n',
    'a,b\n',
    HEAD.replace('note', 'notes'),
    `${HEAD},more`,
    HEAD.split(',').reverse().join(),
  ])
    assert.match(first(text), /^Line 1: a token log has these columns/, text.slice(0, 20));
  assert.equal(first(`${HEAD}\n"half`), 'Line 2: a quotation mark has no end.');
  assert.match(first(`${HEAD}\n${lineOf()}x"y`), /^Line 2: .*wrong place/);
  assert.match(first(`${HEAD}\n"a"b`), /^Line 2: .*wrong place/);
  assert.match(first(TEXT.slice(0, -120)), /^Line \d+: /);
  for (const good of [`\n${logOf(lineOf())}\n\n`, logOf(lineOf()).replaceAll('\n', '\r\n'), `${HEAD}\n`])
    assert.deepEqual(readTokenLog(good).mistakes, []);
  // Cut off inside the last note it would look complete, and what is loaded once never changes.
  assert.match(
    first(logOf(lineOf({ note: 'Logged afterwards' })).slice(0, -8)),
    /^Line 2: the file ends without a line break/,
  );
});

test('S07-1: no text keeps the reader busy, whatever is repeated in it', () => {
  const many = 5_000_000;
  for (const part of ['"', '""', ',', '\n', '\r', 'a', '"a', '",', '"\n', ' '])
    for (const start of ['', `${HEAD}\n`, `${HEAD}\n"`]) {
      const begin = performance.now();
      readTokenLog(start + part.repeat(many / part.length / 5));
      assert.ok(performance.now() - begin < 2000, JSON.stringify([part, start.length]));
    }
});

test('RULE-USE-23, RULE-USE-25: the project has to exist and must not be archived, and needs no approval', async (t) => {
  const { usage, create, person, archive, everything, rows } = await usageOf(t);
  const entries = read(logOf(FIRST));
  assert.throws(() => usage.previewTokenLog('NONE', entries), /There is no project NONE/);
  create({ code: 'NEW', title: 'New' }, person(meera, 'Platform admin'));
  assert.equal(usage.loadTokenLog('NEW', entries, REASON).added.length, 1);
  archive();
  const before = everything();
  assert.throws(() => usage.previewTokenLog('SDC', entries), /SDC is archived/);
  for (const reason of ['', '  ', '...', 'x'.repeat(1001)])
    assert.throws(() => usage.loadTokenLog('NEW', read(logOf(SECOND)), { reason }), /reason/i);
  assert.throws(() => usage.loadTokenLog('SDC', entries, REASON), /SDC is archived/);
  assert.deepEqual([everything(), rows().length], [before, 1]);
});

test('AD-8: when a line cannot be written, none of them is', async (t) => {
  const { usage, everything } = await usageOf(t);
  const entries = read(TEXT);
  entries[50].row.source = 'x'; // which the database refuses
  const before = everything();
  assert.throws(() => usage.loadTokenLog('SDC', entries, REASON), /CHECK/);
  assert.deepEqual(everything(), before);
});

test('RULE-USE-23: before loading a person sees what is new for each stage, and whose log it is', async (t) => {
  const { usage, everything } = await usageOf(t);
  const before = everything();
  const show = (text) => previewText(usage.previewTokenLog('SDC', read(text)));
  assert.equal(
    show(TEXT),
    `Project:   SDC, Software Development Center, customer AISMITH
The file:  shiksharth.com, sdlcpipe

New:       95 entries, 639,130,367 tokens, $461.02
  0 Initiation & Governance: 16 entries, 24,906,616 tokens, $18.43
  1 Discovery & UX: 9 entries, 14,463,194 tokens, $14.95
  2 Business Requirements: 4 entries, 5,332,553 tokens, $4.64
  3 Solution Design: 13 entries, 35,989,712 tokens, $42.56
  5 Build: 53 entries, 558,438,292 tokens, $380.45
There already: 0 entries`,
  );
  assert.deepEqual(everything(), before);
  usage.loadTokenLog('SDC', read(logOf(lineOf())), REASON);
  assert.match(
    show(logOf(lineOf({ note: 'x' }), lineOf({ session: 'b', cost_usd: '' }), lineOf({ session: 'c', customer: '' }))),
    /The file: {2}x\.example, app; no customer, app\n\nNew: {7}2 entries, 20 tokens, \$1\.25, 1 without a price\n.*\nThere already: 1 entry\n {2}With other content, and they stay as they are: line 2$/s,
  );
  assert.match(show(logOf(lineOf())), /New: {7}nothing\nThere already: 1 entry$/);
  assert.match(show(logOf(lineOf({ session: 'd', cost_usd: '' }))), /1 entry, 10 tokens, no price\n/);
});

/** An installation with the project SIARAM, and the command as a process of its own. */
async function installed(t) {
  const env = settings(t, 'sia');
  const start = (script, args) =>
    new Promise((done) => {
      const options = { env: { SystemRoot: process.env.SystemRoot, ...env } };
      execFile(process.execPath, [join(CODE, 'sia', script), ...args], options, (error, stdout, stderr) =>
        done({ code: error?.code ?? 0, stdout, stderr }),
      );
    });
  const work = async (act) => {
    const log = { info() {}, warn() {}, error() {} };
    const scripts = findScripts({ root: join(CODE, '../..'), app: 'sia' });
    const place = { app: 'sia', file: env.DATABASE_FILE, backupFolder: env.BACKUP_DIR };
    const database = await openDatabase({ ...place, scripts, now: () => new Date(), log });
    try {
      return act(database);
    } finally {
      database.close();
    }
  };
  return { env, start, work };
}

// Each of these starts a few programs only, because that can take seconds on a computer that checks every program.
const PROJECT = ['--project', 'SIARAM', '--file'];
/** What the command says when it does nothing. No database is made, and nobody sees a stack. */
async function refusals(t, given) {
  const { start } = await installed(t);
  const answers = await Promise.all(given.map(([args]) => start('token-log.mjs', args)));
  for (const [index, { code, stdout, stderr }] of answers.entries()) {
    assert.deepEqual([code, stdout], [1, ''], String(index));
    assert.match(stderr, given[index][1]);
    assert.doesNotMatch(stderr, /\n\s+at /);
  }
}

test('RULE-USE-23: the command says what is missing or unknown, and does nothing', (t) =>
  refusals(t, [
    [[...PROJECT, FILE], /There is no database yet/],
    [['--project', 'SIARAM'], /--project SIARAM --file/],
    [[...PROJECT, FILE, '--imports'], /--project SIARAM --file/],
    [[...PROJECT, FILE, '--import'], /needs a reason/],
  ]));

test('RULE-USE-23: the command reads the file before it opens the database, and names what is wrong with it', (t) => {
  const files = { 'wrong.csv': logOf(lineOf({ source: 'x' })), 'large.csv': 'x'.repeat(20_000_001) };
  const folder = folderWith(t, files);
  writeFileSync(join(folder, 'latin.csv'), Buffer.from([0xe9, 0x0a]));
  return refusals(t, [
    [[...PROJECT, join(folder, 'none.csv')], /no such file/],
    [[...PROJECT, join(folder, 'wrong.csv')], /mistakes:\nLine 2: "source"/],
    [[...PROJECT, join(folder, 'large.csv')], /more than 20 MB/],
    [[...PROJECT, join(folder, 'latin.csv')], /no text in UTF-8/],
  ]);
});

test('RULE-USE-23, BR-USE-13: the command shows what is new, loads it with a reason, and can be repeated', async (t) => {
  const { start, work } = await installed(t);
  const times = "'2026-12-27T10:00:00Z', '2026-12-27T10:00:00Z'";
  await work((database) =>
    database.housekeeping((transaction) => {
      transaction.run(
        `INSERT INTO organization (id, org_id, code, name, is_platform_owner, created_at, changed_at)
         VALUES (1, 1, 'softsmith', 'SOFTSMITH', 1, ${times})`,
      );
      transaction.run(
        `INSERT INTO project (org_id, code, title_key, status, created_at, changed_at)
         VALUES (1, 'SIARAM', 'x', 'draft', ${times})`,
      );
      transaction.run(
        `INSERT INTO project_revision (org_id, project_id, number, title, created_at, changed_at)
         VALUES (1, 1, 1, 'AI SDLC Pipe Platform', ${times})`,
      );
    }),
  );
  const count = () => work((database) => database.get('SELECT count(*) AS n FROM usage').n);
  const preview = await start('token-log.mjs', [...PROJECT, FILE]);
  assert.equal(preview.code, 0, preview.stderr);
  assert.match(preview.stdout, /^Project: {3}SIARAM, AI SDLC Pipe Platform, customer not named\n/);
  assert.match(preview.stdout, /95 entries, 639,130,367 tokens, \$461\.02\n.*Nothing was changed\. To add them/s);
  assert.equal(await count(), 0);
  const load = [...PROJECT, FILE, '--import', '--reason', 'Decided by Ana Ruiz'];
  assert.match((await start('token-log.mjs', load)).stdout, /Added: 95\.\n$/);
  assert.match((await start('token-log.mjs', load)).stdout, /There already: 95 entries\n\nNothing was added\.\n$/);
  const entry = await work((database) => database.get("SELECT reason, text FROM activity WHERE action = 'usage_load'"));
  assert.deepEqual(
    [{ ...entry }, await count()],
    [{ reason: 'Decided by Ana Ruiz', text: 'loaded 95 entries of the token log' }, 95],
  );
});
