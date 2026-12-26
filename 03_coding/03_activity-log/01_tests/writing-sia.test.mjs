import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityService } from '../02_code/sia/server/service.mjs';
import { databaseOf } from './place.mjs';

const ACTIONS = [
  { action: 'project_save', area: 'setup', fields: ['Title', 'Compliance packs'] },
  { action: 'run_publish', area: 'runs', ramType: 'status_change' },
  { action: 'run_deactivate', area: 'runs', ramType: 'status_change', fields: ['Status'] },
  { action: 'review_validate', area: 'stage', ramType: 'review', fields: ['Status'] },
  { action: 'review_send_back', area: 'stage', ramType: 'review', fields: ['Status'], needsReason: true },
  { action: 'access_change_role', area: 'people', fields: ['Role'] },
  { action: 'access_wait', area: 'people' },
  { action: 'template_save', area: 'platform' },
];
const RAJESH = { id: 1, name: 'Rajesh V', role: 'Project admin' };
const RAVI = { id: 2, name: 'Ravi Menon', role: 'Product owner' };
const SIARAM = { id: 7, code: 'SIARAM' };
const SAVE = { action: 'project_save', person: RAJESH, text: 'changed the project', project: SIARAM };
const VALIDATE = {
  action: 'review_validate',
  person: RAVI,
  text: 'validated journey UJ-02',
  stage: 1,
  project: SIARAM,
  run: 3,
  item: { kind: 'document', code: 'SIARAM-UXJ-PROJECT' },
  changed: [{ field: 'Status', before: 'In review', after: 'Validated' }],
  ramText: 'Journey UJ-02 was validated',
  ramItem: { kind: 'document', code: 'SIARAM-UXJ-PROJECT' },
};

async function sia(t) {
  const place = await databaseOf(t, 'sia');
  const activity = activityService({ now: () => new Date('2026-12-27T10:30:15.900Z') });
  activity.declare(ACTIONS);
  const write = (...entries) =>
    place.database.change((transaction) => {
      for (const entry of entries) activity.write(transaction, entry);
    });
  return { ...place, activity, write };
}

test('BR-ACT-03: an entry holds who, in which role, what, when, project, run and item', async (t) => {
  const { write, entries } = await sia(t);
  write(VALIDATE);
  assert.deepEqual(entries(), [
    {
      id: 1,
      at: '2026-12-27T10:30:15Z',
      person_id: 2,
      person_name: 'Ravi Menon',
      role: 'Product owner',
      action: 'review_validate',
      text: 'validated journey UJ-02',
      reason: '',
      area: 'stage_1',
      project_id: 7,
      project_code: 'SIARAM',
      run_number: 3,
      item_kind: 'document',
      item_code: 'SIARAM-UXJ-PROJECT',
      about_person_id: null,
      changed: '[["Status","In review","Validated"]]',
      ram_type: 'review',
      ram_text: 'Journey UJ-02 was validated',
      ram_item_kind: 'document',
      ram_item_code: 'SIARAM-UXJ-PROJECT',
      search:
        'ravi menon\nproduct owner\nvalidated journey uj-02\njourney uj-02 was validated\n1 discovery & ux\nsiaram\nrun-003\nsiaram-uxj-project',
    },
  ]);
});

test('BR-ACT-03: an entry without project, run and item has none', async (t) => {
  const { write, entries } = await sia(t);
  write({ action: 'template_save', person: RAJESH, text: 'changed the BRD template' });
  const [entry] = entries();
  for (const column of ['project_id', 'project_code', 'run_number', 'item_kind', 'about_person_id', 'ram_type']) {
    assert.equal(entry[column], null, column);
  }
  assert.equal(entry.changed, '[]');
  assert.equal(entry.search, 'rajesh v\nproject admin\nchanged the brd template\ntemplates, packs and models');
});

test('BR-ACT-02, RULE-ACT-02: a change and its entry are saved together', async (t) => {
  const { database, activity, addThing, things, entries } = await sia(t);
  const result = database.change((transaction) => {
    addThing(transaction, 'one');
    activity.write(transaction, SAVE);
    return 'saved';
  });
  assert.equal(result, 'saved');
  assert.deepEqual(things(), ['one']);
  assert.equal(entries().length, 1);
});

test('BR-ACT-02: when the entry cannot be written, the change is not made either', async (t) => {
  const { database, activity, addThing, things, entries } = await sia(t);
  const tooLong = { ...SAVE, text: 'x'.repeat(301) }; // refused by the database
  const unknown = { ...SAVE, action: 'project_unknown' }; // refused by the service
  for (const wrong of [tooLong, unknown]) {
    const change = (transaction) => {
      addThing(transaction, 'one');
      activity.write(transaction, wrong);
    };
    assert.throws(() => database.change(change));
    const silent = (transaction) => {
      addThing(transaction, 'one');
      try {
        activity.write(transaction, wrong);
      } catch {}
    };
    assert.throws(() => database.change(silent), /AD-8/);
  }
  assert.deepEqual(things(), []);
  assert.deepEqual(entries(), []);
});

test('RULE-ACT-09: a refused action has no entry', async (t) => {
  const { database, activity, entries } = await sia(t);
  const refused = (transaction) => {
    activity.write(transaction, SAVE);
    throw new Error('rule not met');
  };
  assert.throws(() => database.change(refused), /rule not met/);
  assert.deepEqual(entries(), []);
});

test('RULE-ACT-01, RULE-ACT-16: another run that is affected has its own entry. The order stays in one second', async (t) => {
  const { write, entries } = await sia(t);
  const deactivate = {
    action: 'run_deactivate',
    person: RAJESH,
    text: 'deactivated the run, because RUN-1000 was started',
    project: SIARAM,
    run: 999,
    changed: [{ field: 'Status', before: 'Active', after: 'Inactive' }],
    ramText: 'RUN-999 was deactivated',
    ramItem: { kind: 'run', code: 'RUN-999' },
  };
  const publish = {
    action: 'run_publish',
    person: RAJESH,
    text: 'published the run',
    project: SIARAM,
    run: 1000,
    ramText: 'RUN-1000 was published',
  };
  write(deactivate, publish);
  assert.deepEqual(
    entries().map(({ id, at, run_number: run }) => [id, at, run]),
    [
      [1, '2026-12-27T10:30:15Z', 999],
      [2, '2026-12-27T10:30:15Z', 1000],
    ],
  );
  assert.ok(entries()[1].search.split('\n').includes('run-1000'));
});

test('RULE-ACT-04, RULE-ACT-13: earlier entries keep the role and the name of that moment', async (t) => {
  const { write, entries } = await sia(t);
  write(SAVE);
  write({ ...SAVE, person: { id: 1, name: 'Rajesh Verma', role: 'Platform admin' } });
  assert.deepEqual(
    entries().map((entry) => [entry.person_id, entry.person_name, entry.role]),
    [
      [1, 'Rajesh V', 'Project admin'],
      [1, 'Rajesh Verma', 'Platform admin'],
    ],
  );
});

test('RULE-ACT-05: without a person the entry says SIA, and needs a reason', async (t) => {
  const { write, entries } = await sia(t);
  const wait = { action: 'access_wait', person: null, text: 'made Omar Haddad wait 15 minutes', about: 5 };
  write({ ...wait, reason: '5 wrong passwords' });
  const [entry] = entries();
  assert.deepEqual([entry.person_id, entry.person_name, entry.role], [null, 'SIA', null]);
  assert.equal(entry.about_person_id, 5);
  assert.throws(() => write(wait), /RULE-ACT-05.*access_wait/);
  assert.throws(() => write({ ...wait, reason: '  ' }), /RULE-ACT-05/);
});

test('RULE-ACT-05: a person that was forgotten is not taken for SIA', async (t) => {
  const { write } = await sia(t);
  assert.throws(() => write({ ...SAVE, person: undefined, reason: 'x' }), /person/);
  for (const part of ['id', 'name', 'role']) {
    assert.throws(() => write({ ...SAVE, person: { ...RAJESH, [part]: undefined }, reason: 'x' }), /person/, part);
  }
});

test('BR-ACT-04, RULE-ACT-06: every changed value is kept, before and after', async (t) => {
  const { write, entries } = await sia(t);
  const changed = [
    { field: 'Title', before: '', after: 'SIA and RAM' },
    { field: 'Compliance packs', before: 'DPDP', after: 'DPDP, "ISO27001"' },
  ];
  write({ ...SAVE, changed });
  assert.deepEqual(JSON.parse(entries()[0].changed), [
    ['Title', '', 'SIA and RAM'],
    ['Compliance packs', 'DPDP', 'DPDP, "ISO27001"'],
  ]);
});

test('RULE-ACT-06, RULE-ACT-10: only declared fields are accepted, and the message does not hold the value', async (t) => {
  const { write } = await sia(t);
  const password = { ...SAVE, changed: [{ field: 'Password', before: 'first-value', after: 'second-value' }] };
  assert.throws(
    () => write(password),
    (error) => /RULE-ACT-10.*project_save.*Password/.test(error.message) && !/-value/.test(error.message),
  );
  assert.throws(() => write({ ...SAVE, changed: [{ field: 'Title', before: 'a' }] }), /Title.*text/);
  assert.throws(() => write({ ...SAVE, changed: [{ field: 'Title', before: 1, after: 'b' }] }), /Title.*text/);
});

test('RULE-ACT-07: an action that needs a reason is refused without one, and keeps it', async (t) => {
  const { write, entries } = await sia(t);
  const back = { ...VALIDATE, action: 'review_send_back', text: 'sent journey UJ-02 back' };
  assert.throws(() => write(back), /RULE-ACT-07.*review_send_back/);
  assert.throws(() => write({ ...back, reason: ' \n' }), /RULE-ACT-07/);
  write({ ...back, reason: 'Say what happens to open reviews.' });
  assert.equal(entries()[0].reason, 'Say what happens to open reviews.');
  assert.match(entries()[0].search, /say what happens to open reviews\./);
});

test('an action of a stage names the stage, and no other action does', async (t) => {
  const { write, entries } = await sia(t);
  write({ ...VALIDATE, stage: 0 }, { ...VALIDATE, stage: 8 });
  assert.deepEqual(
    entries().map((entry) => entry.area),
    ['stage_0', 'stage_8'],
  );
  assert.match(entries()[0].search, /0 initiation & governance/);
  for (const stage of [undefined, null, 9, -1, 1.5, '1']) {
    assert.throws(() => write({ ...VALIDATE, stage }), /review_validate.*stage/, String(stage));
  }
  assert.throws(() => write({ ...SAVE, stage: 1 }), /project_save.*stage/);
});

test('RULE-ACT-19, RULE-ACT-22: RAM gets what was declared for it, and nothing in passing', async (t) => {
  const { write } = await sia(t);
  assert.throws(() => write({ ...VALIDATE, ramText: undefined }), /review_validate.*RAM/);
  assert.throws(() => write({ ...SAVE, ramText: 'The project was changed' }), /project_save.*RAM/);
  assert.throws(() => write({ ...SAVE, ramItem: { kind: 'project', code: 'SIARAM' } }), /project_save.*RAM/);
  assert.throws(() => write({ ...SAVE, ramType: 'decision' }), /project_save.*ramType/);
});

test('BR-ACT-01: an action that nobody declared, or a part that does not exist, is refused', async (t) => {
  const { write } = await sia(t);
  assert.throws(() => write({ ...SAVE, action: 'project_unknown' }), /project_unknown.*not declared/);
  assert.throws(() => write({ ...SAVE, action: undefined }), /not declared/);
  assert.throws(() => write({ ...SAVE, reson: 'x' }), /project_save.*reson/);
});

test('RULE-ACT-19: a wrong declaration stops the start', () => {
  const good = { action: 'run_publish', area: 'runs', ramType: 'status_change' };
  for (const [change, expected] of [
    [{ action: '' }, /name/],
    [{ area: 'run' }, /run_publish.*area/],
    [{ area: undefined }, /run_publish.*area/],
    [{ area: 'stage_1' }, /run_publish.*area/],
    [{ area: 'toString' }, /run_publish.*area/],
    [{ ramType: 'gate' }, /run_publish.*type/],
    [{ area: 'people' }, /RULE-ACT-22.*run_publish/],
    [{ area: 'platform' }, /RULE-ACT-22.*run_publish/],
    [{ needReason: true }, /run_publish.*needReason/],
  ]) {
    const declare = () => activityService({ now: Date }).declare([{ ...good, ...change }]);
    assert.throws(declare, expected, JSON.stringify(change));
  }
  const activity = activityService({ now: Date });
  activity.declare([good]);
  assert.throws(() => activity.declare([good]), /run_publish.*twice/);
});

test('BR-ACT-03: a part that is missing or not complete is refused, because nobody can add it later', async (t) => {
  const { write, entries } = await sia(t);
  const role = { action: 'access_change_role', person: RAJESH, text: 'changed the roles of Tom Berg', project: SIARAM };
  assert.throws(() => write(role), /access_change_role.*about/);
  for (const entry of [SAVE, VALIDATE]) assert.throws(() => write({ ...entry, project: undefined }), /project/);
  assert.throws(() => write({ ...SAVE, project: { number: 7 } }), /project_save.*project.*id/);
  assert.throws(() => write({ ...SAVE, item: { type: 'project', id: 7 } }), /project_save.*item.*kind/);
  assert.throws(() => write({ ...VALIDATE, ramItem: { kind: 'document' } }), /review_validate.*ramItem.*code/);
  assert.deepEqual(entries(), []);
  write({ ...role, about: 5, project: undefined }); // an account belongs to no project
});

test('RULE-ACT-12, RULE-ACT-18: work in a run names the run, or RAM would take it for the project', async (t) => {
  const { write, entries } = await sia(t);
  const publish = { action: 'run_publish', person: RAJESH, text: 'published the run', project: SIARAM, ramText: 'x' };
  assert.throws(() => write(publish), /run_publish.*run/);
  assert.throws(() => write({ ...VALIDATE, run: undefined }), /review_validate.*run/);
  assert.deepEqual(entries(), []);
});
