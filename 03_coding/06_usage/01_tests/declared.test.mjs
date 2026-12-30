// What the module declares at its start, its tables, and what it does with all its rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTokenLog, usageService } from '../02_code/sia/server/service.mjs';
import * as store from '../02_code/sia/server/store.mjs';
import { HAIKU, meera, NEW_MODEL, paul, TABLES, usageOf } from './place.mjs';

const LINE = [
  'date,from,to,activity_type,activity_subtype,activity_text,provider,model,model_version,customer,application,use_case,requests,input,cache_write,cache_read,output,tokens_consumed,cost_usd,source,session,note',
  '2026-12-24,2026-12-24T18:00:00Z,2026-12-24T19:00:00Z,Coding,x,Built it,,,,,,,1,1,0,0,1,2,,measured,s,',
  '',
].join('\n');
/** One for each action. A new action without one here fails the test. */
const TRIES = {
  model_load: () => {}, // the start did it
  model_add: ({ addModel }) => addModel(NEW_MODEL),
  model_update: ({ changeModel }) => changeModel(HAIKU, { offered: false }),
  usage_load: ({ usage }) => usage.loadTokenLog('SDC', readTokenLog(LINE).entries, { reason: 'Decided' }),
};

test('BR-ACT-01: each declared action has a try, and gives an entry that never goes to RAM', async (t) => {
  const declared = [];
  const nothing = { declareFeatures() {}, onCustomerChange() {}, register() {}, rolesInProject: [] };
  const activity = { declare: (list) => declared.push(...list.map(({ action }) => action)) };
  usageService({ activity, access: nothing, projects: nothing, runs: nothing });
  assert.deepEqual(declared.sort(), Object.keys(TRIES).sort());
  for (const [action, act] of Object.entries(TRIES)) {
    const place = await usageOf(t);
    await act(place);
    const entry = place.modelEntries().at(-1);
    assert.deepEqual([entry.action, entry.ram_type], [action, null]);
  }
});

test('BR-PRJ-04, RULE-USE-07: with another customer the usage goes with the project, and nothing else changes', async (t) => {
  const { count, rows, saveProject, create, approve, person, send, cookies, usage, change } = await usageOf(t);
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  const body = { purpose: 'One', replaces: null };
  await send('POST', '/projects/OTHER/runs', { cookie: cookies[meera], key: 'key-of-the-other-run', body });
  count();
  count({ code: 'OTHER' });
  usage.loadTokenLog('SDC', readTokenLog(LINE).entries, { reason: 'Decided' });
  const before = TABLES.map((table) => rows(table));
  assert.deepEqual(
    rows().map(({ org_id: org }) => org),
    [2, 2, 2],
  );
  // Paul of the earlier customer has a role, so he has to leave first.
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [paul]));
  saveProject({ description: 'x', customer: 'SOFTSMITH' });
  const [models, prices, usages] = before;
  assert.deepEqual(
    TABLES.map((table) => rows(table)),
    [...[models, prices], usages.map((row) => (row.project_id === usages[0].project_id ? { ...row, org_id: 1 } : row))],
  );
  assert.deepEqual(usage.lostRows(), []);
});

test('RULE-USE-07: no function of the store changes or removes an entry, except its organization', async () => {
  const statements = Object.values(store).map(String).join('\n');
  const changes = [...statements.matchAll(/(?:UPDATE|DELETE FROM|INTO)\s+usage\b[^`']*/g)].map(([one]) =>
    one.replace(/\s+/g, ' ').slice(0, 36),
  );
  assert.deepEqual(changes, ['INTO usage ( org_id, project_id, run', 'UPDATE usage SET org_id = :org WHERE']);
});

test('S04-2: every night the rows of usage that point to nothing are named', async (t) => {
  const { usage, change, count } = await usageOf(t);
  count();
  count();
  assert.deepEqual(usage.lostRows(), []);
  const found = (...changes) => {
    let lost;
    const undo = new Error('undo');
    try {
      change((transaction) => {
        for (const sql of changes) transaction.run(sql);
        lost = usage.lostRows();
        throw undo;
      });
    } catch (error) {
      if (error !== undo) throw error;
    }
    return lost.map(({ table, column, rows }) => `${table}.${column} ${rows}`);
  };
  for (const [table, column] of [
    ...TABLES.flatMap((name) => ['org_id', 'created_by', 'changed_by'].map((part) => [name, part])),
    ['usage', 'project_id'],
    ['usage', 'run_number'],
    ['usage', 'price_id'],
    ['model_price', 'model_id'],
  ]) {
    const update = `UPDATE ${table} SET ${column} = 99 WHERE id = 1`;
    assert.deepEqual(found(update), [`${table}.${column} 1`]);
    // A model that is not offered any more is in use all the same.
    const after = table === 'language_model' ? [`${table}.${column} 1`] : [];
    assert.deepEqual(found(update, `UPDATE ${table} SET is_active = 0 WHERE id = 1`), after, table);
  }
  assert.deepEqual(found('UPDATE usage SET org_id = 98, run_number = 98'), ['usage.org_id 2', 'usage.run_number 2']);
});

test('S04-3: what identifies a model, a price and an entry is there once', async (t) => {
  const { count, rows, add } = await usageOf(t);
  count();
  for (const table of TABLES) {
    const { id: _id, ...row } = rows(table)[0];
    assert.throws(() => add(table, row), /UNIQUE/, table);
  }
});

test('RULE-USE-04, S04-9: no column holds a prompt, an answer or a name of a person', async (t) => {
  const { database } = await usageOf(t);
  const columns = database.all("SELECT name FROM pragma_table_info('usage')").map(({ name }) => name);
  assert.deepEqual(
    columns.filter((name) => /prompt|answer|user|person|email/.test(name)),
    ['prompt_characters', 'answer_characters'],
  );
});
