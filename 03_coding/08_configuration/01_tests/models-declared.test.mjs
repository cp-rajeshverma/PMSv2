// What models and calls declare at the start, their tables, and what happens to all their rows.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { findScripts } from '../../00_foundation/02_code/packages/database.mjs';
import { modulesOf } from '../../00_foundation/02_code/sia/modules.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';
import { modelService } from '../02_code/sia/server/service.mjs';
import { BROKEN, modelsOf, OPUS, paul, said, TABLES } from './models-place.mjs';

/** One for each action. A new action without one here fails the test. */
const TRIES = {
  routing_load: () => {}, // the start did it
  routing_save: ({ configure }) =>
    configure(({ models }) => {
      models[0].effort = 'high';
    }),
  call_limit: ({ setLimit }) => setLimit(5),
  call_models: ({ exclude }) => exclude(OPUS),
  model_ask: ({ start }) => start(),
};

test('BR-ACT-01, RULE-ACT-22: each declared action has a try, and gives an entry that never goes to RAM', async (t) => {
  const declared = [];
  const nothing = { declareFeatures() {}, onCustomerChange() {}, register() {} };
  const activity = { declare: (list) => declared.push(...list.map(({ action }) => action)) };
  modelService({ activity, access: nothing, projects: nothing, runs: nothing });
  assert.deepEqual(declared.sort(), Object.keys(TRIES).sort());
  for (const [action, act] of Object.entries(TRIES)) {
    const place = await modelsOf(t);
    await act(place);
    const entry = place.callEntries().findLast((one) => one.action === action);
    assert.equal(entry?.ram_type, null, action);
    assert.doesNotMatch(entry.text + entry.changed, /\$|SIA_KEY|\d{3}/, action);
  }
});

test('BR-PRJ-04, RULE-CFG-54: with another customer limit, exclusions and calls go with the project', async (t) => {
  const { rows, start, exclude, change, saveProject, models } = await modelsOf(t);
  await exclude(OPUS);
  await start('vision/A', { model: 'claude-sonnet-5-6' });
  const orgs = () => ['project_call_setting', 'model_call'].map((table) => rows(table).map(({ org_id }) => org_id));
  assert.deepEqual(orgs(), [[2], [2]]);
  // Paul of the earlier customer has a role, so he has to leave first.
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [paul]));
  saveProject({ description: 'x', customer: 'SOFTSMITH' });
  assert.deepEqual(orgs(), [[1], [1]]);
  assert.deepEqual([rows('project_call_setting')[0].excluded_models, models.lostRows()], [JSON.stringify([OPUS]), []]);
});

test('S04-2: every night the rows that point to nothing are named', async (t) => {
  const { models, change, start } = await modelsOf(t);
  await start();
  assert.deepEqual(models.lostRows(), []);
  const found = (sql) => {
    let lost;
    const undo = new Error('undo');
    try {
      change((transaction) => {
        transaction.run(sql);
        lost = models.lostRows();
        throw undo;
      });
    } catch (error) {
      if (error !== undo) throw error;
    }
    return lost.map(({ table, column, rows }) => `${table}.${column} ${rows}`);
  };
  for (const [table, column] of [
    ...TABLES.flatMap((name) => ['org_id', 'created_by', 'changed_by'].map((part) => [name, part])),
    ...[
      ['project_call_setting', 'project_id'],
      ['model_call', 'project_id'],
      ['model_call', 'run_id'],
    ],
    ...[
      ['model_call', 'revision_id'],
      ['model_configuration', 'revision'],
    ],
  ])
    assert.deepEqual(found(`UPDATE ${table} SET ${column} = 99`), [`${table}.${column} 1`]);
  assert.deepEqual(found('UPDATE model_configuration_revision SET configuration_id = 99').sort(), [
    'model_configuration.revision 1',
    'model_configuration_revision.configuration_id 1',
  ]);
});

test('RULE-CFG-34, S04-9: after a call no table has the prompt, and after it was discarded none has the answer', async (t) => {
  const { open, asked, sender, discard, rows, database } = await modelsOf(t);
  open();
  sender.plan(BROKEN, said('An answer that nobody else reads'));
  const { call } = await asked();
  assert.equal(rows()[0].prompt, null);
  await discard(call);
  const names = database.all("SELECT name FROM pragma_table_list WHERE type = 'table'").map(({ name }) => name);
  const everything = names
    .filter((name) => !name.startsWith('sqlite_'))
    .map((name) => JSON.stringify(database.all(`SELECT * FROM ${name}`)));
  assert.ok(!everything.join().includes('nobody else reads'));
  assert.ok(!everything.join().includes('=== SIA TEXT ===\\n<')); // only prompts ask for this form
});

test('S04-6, S08-3, BR-CFG-09: an installation that runs already gets the tables after a backup, and the first models with its start', async (t) => {
  const at = installation(t);
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const isNew = ({ module, number }) => number === 2 && ['06_usage', '08_configuration'].includes(module);
  const before = await at.open({ scripts: scripts.filter((one) => !isNew(one)) });
  const AT = { created_at: '2026-12-27T09:00:00Z', changed_at: '2026-12-27T09:00:00Z' };
  before.housekeeping((transaction) => {
    insert(transaction, 'organization', {
      id: 1,
      org_id: 1,
      code: 'softsmith',
      name: 'SOFTSMITH',
      is_platform_owner: 1,
      ...AT,
    });
    insert(transaction, 'usage', {
      ...{ org_id: 1, project_id: 1, stage: 0, activity_type: 'x', activity_subtype: 'x', activity_text: 'x', ...AT },
      ...{ started_at: 'x', ended_at: 'x', source: 'measured', requests: 1, input: 1, cache_write: 0, cache_read: 0 },
      ...{ output: 1, session: 'x', mark: 'x' },
    });
  });
  before.close();
  const database = await at.open();
  assert.equal(at.backups().length, 1);
  assert.equal(database.get('SELECT is_call FROM usage').is_call, 0);
  const settings = { ADDRESS: 'https://sia.example.com', OWN_COMPANY: 'SOFTSMITH' };
  const { access, usage, models } = modulesOf({ database, now: at.now, settings, log: at.log });
  assert.ok(access.saveFeatures().includes('model.call'));
  assert.equal(models.configurationOf(), undefined);
  usage.loadFirst();
  models.loadFirst();
  models.loadFirst(); // each start does it
  assert.equal(models.configurationOf().revision, 'r0.1');
});

test('S05-1, BR-CFG-15: who can do what with models at first, and what no admin can give away', async (t) => {
  const { database } = await modelsOf(t);
  const rolesOf = (feature) =>
    database
      .all(
        `SELECT r.code FROM role_feature_map m JOIN role r ON r.id = m.role_id JOIN feature f ON f.id = m.feature_id
         WHERE f.code = ? AND m.is_active = 1 ORDER BY r.code`,
        [feature],
      )
      .map(({ code }) => code);
  const locked = database.all("SELECT code FROM feature WHERE code LIKE 'model.%' AND is_locked = 1 ORDER BY code");
  assert.deepEqual(
    locked.map(({ code }) => code),
    ['model.configure', 'model.limit'],
  );
  assert.deepEqual([rolesOf('model.limit'), rolesOf('model.configure')], [['platform_admin'], ['platform_admin']]);
  assert.deepEqual(rolesOf('model.allow'), ['platform_admin', 'project_admin']);
  assert.deepEqual(rolesOf('model.call'), [
    ...['business_analyst', 'platform_admin', 'product_owner', 'project_admin', 'sponsor', 'team_member'],
  ]);
});
