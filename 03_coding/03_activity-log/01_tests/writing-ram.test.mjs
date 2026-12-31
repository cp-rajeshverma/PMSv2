import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityService } from '../02_code/ram/server/service.mjs';
import { databaseOf } from './place.mjs';

const ACTIONS = [
  { action: 'quality_decide_gate', type: 'gate', fields: ['Decision'], needsReason: true },
  { action: 'decision_close', type: 'decision' },
  { action: 'access_invite', fields: ['Role'] },
  { action: 'user_wait', area: 'people' },
  { action: 'feature_update', area: 'platform', fields: ['New features'] },
];
const RAVI = { id: 2, name: 'Ravi Menon', role: 'Product owner' };
const SIARAM = { id: 7, code: 'SIARAM' };
const GATE = {
  action: 'quality_decide_gate',
  person: RAVI,
  text: 'No-go for stage 2, Business Requirements',
  reason: 'Two requirements are not covered.',
  project: SIARAM,
  item: { kind: 'stage', code: 'Stage 2' },
  changed: [{ field: 'Decision', before: 'None', after: 'No-go' }],
};
const INVITE = { action: 'access_invite', person: RAVI, text: 'invited Nina Park', project: SIARAM, about: 9 };

async function ram(t) {
  const place = await databaseOf(t, 'ram');
  const activity = activityService({ now: () => new Date('2026-12-27T10:30:15.900Z') });
  activity.declare(ACTIONS);
  const write = (entry) => place.database.change((transaction) => activity.write(transaction, entry));
  return { ...place, activity, write };
}

test('BR-ACT-03, RULE-ACT-07: RAM keeps its own entries, with the reason of a no-go', async (t) => {
  const { write, entries } = await ram(t);
  write(GATE);
  assert.deepEqual(entries(), [
    {
      id: 1,
      created_at: '2026-12-27T10:30:15Z',
      created_by: 2,
      user_name: 'Ravi Menon',
      role: 'Product owner',
      action: 'quality_decide_gate',
      text: 'No-go for stage 2, Business Requirements',
      reason: 'Two requirements are not covered.',
      type: 'gate',
      project_id: 7,
      project_code: 'SIARAM',
      item_kind: 'stage',
      item_code: 'Stage 2',
      about_user_id: null,
      changed: '[["Decision","None","No-go"]]',
      search:
        'ravi menon\nproduct owner\nno-go for stage 2, business requirements\ntwo requirements are not covered.\ngate\nstage 2',
    },
  ]);
  assert.throws(() => write({ ...GATE, reason: '' }), /RULE-ACT-07/);
});

test('BR-ACT-02: in RAM too, a change without its entry is taken back', async (t) => {
  const { database, activity, addThing, things } = await ram(t);
  assert.throws(() => database.change((transaction) => addThing(transaction, 'one')), /AD-8/);
  const wrong = (transaction) => {
    addThing(transaction, 'one');
    activity.write(transaction, { ...GATE, action: 'unknown' });
  };
  assert.throws(() => database.change(wrong), /not declared/);
  assert.deepEqual(things(), []);
  database.change((transaction) => {
    addThing(transaction, 'two');
    activity.write(transaction, GATE);
  });
  assert.deepEqual(things(), ['two']);
});

test('RULE-ACT-22: an entry about people has no type, and names the person', async (t) => {
  const { write, entries } = await ram(t);
  write(INVITE);
  assert.deepEqual([entries()[0].type, entries()[0].about_user_id], [null, 9]);
  assert.throws(() => write({ ...INVITE, about: undefined }), /RULE-ACT-22.*access_invite/);
  assert.throws(() => write({ ...GATE, about: 9 }), /RULE-ACT-22.*quality_decide_gate/);
  assert.throws(() => write({ ...GATE, project: undefined }), /quality_decide_gate.*project/);
});

test('RULE-ACT-22: what is about RAM itself has no type and names no person, and is about no project', async (t) => {
  const { write, entries } = await ram(t);
  const update = {
    action: 'feature_update',
    person: null,
    text: 'updated the list of what roles can do',
    reason: 'New',
  };
  write(update);
  write({ ...update, person: RAVI });
  write({ ...INVITE, action: 'user_wait', project: undefined });
  assert.deepEqual(
    entries().map(({ type, about_user_id, project_id, user_name }) => [type, about_user_id, project_id, user_name]),
    [
      [null, null, null, 'RAM'],
      [null, null, null, 'Ravi Menon'],
      [null, 9, null, 'Ravi Menon'],
    ],
  );
  assert.throws(() => write({ ...update, about: 9 }), /RULE-ACT-22.*feature_update/);
  assert.throws(() => write({ ...update, project: SIARAM }), /feature_update.*platform/);
  assert.throws(() => write({ ...INVITE, action: 'user_wait', about: undefined }), /RULE-ACT-22.*user_wait/);
  const { declare } = activityService({ now: Date });
  assert.throws(() => declare([{ action: 'a', area: 'people', type: 'gate' }]), /a has either a type or an area/);
});

test('RULE-ACT-05: when RAM acts by itself, the entry says so', async (t) => {
  const { write, entries } = await ram(t);
  write({ ...INVITE, person: null, reason: '5 wrong passwords' });
  assert.deepEqual([entries()[0].user_name, entries()[0].role], ['RAM', null]);
});

test('RULE-ACT-19: what does not exist in RAM is refused', async (t) => {
  const { write } = await ram(t);
  for (const part of ['run', 'stage', 'ramText']) assert.throws(() => write({ ...GATE, [part]: 1 }), new RegExp(part));
  const { declare } = activityService({ now: Date });
  assert.throws(() => declare([{ action: 'a', type: 'review' }]), /a.*type/);
  assert.throws(() => declare([{ action: 'a', area: 'runs' }]), /a.*area/);
});
