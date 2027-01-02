// What the module declares at its start, its tables, and what it does with all its rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discoveryService } from '../02_code/sia/server/service.mjs';
import {
  answerOf,
  business,
  discoveryOf,
  elena,
  item,
  meera,
  paul,
  question,
  rajesh,
  TABLES,
  technical,
  tom,
  wish,
} from './place.mjs';

const TWO = { run: 'RUN-002' };
const swapped = async (place, decision) => {
  const { withOwner, say, translate, decide, good } = place;
  withOwner();
  await say(['Swap']);
  await translate([item('EXP-001', [business('Swap.', { belongs_to: 'new' })])]);
  await good(decide('NT-0001', { version: 1, decision, reason: decision === 'decline' ? 'Later' : '' }, { by: elena }));
};
/** One for each action. A new action without one here fails the test. */
const TRIES = {
  expectation_save: ({ say }) => say(['One']),
  expectation_save_revision: ({ post, good }) => good(post({ as: 'revision', added: [wish('One')] })),
  expectation_take_over: async ({ say, started, takeOver, good }) => {
    await say(['One']);
    await started('Attempt 2', 'RUN-001');
    await good(takeOver('RUN-001', TWO));
  },
  expectation_translate: async ({ say, translate }) => {
    await say(['One']);
    await translate([item('EXP-001', [business('One.')])]);
  },
  expectation_answer: async ({ say, answer, good }) => {
    await say(['One']);
    await good(answer('EXP-001', { version: 1, answers: [{ question: 'Who?', answer: 'We' }] }));
  },
  requirement_change: async ({ say, translate, word, good }) => {
    await say(['One']);
    await translate([item('EXP-001', [business('One.')])]);
    await good(word('NT-0001', { version: 1, text: 'Other' }));
  },
  requirement_confirm: ({ agreed }) => agreed([business('One.')]),
  feature_confirm: (place) => swapped(place, 'confirm'),
  feature_decline: (place) => swapped(place, 'decline'),
  chunk_answers_save: async ({ agreed, ask, good }) => {
    await agreed([business('One.')]);
    const body = { version: 0, answers: [{ question: 'Who?', answer: 'We' }] };
    await good(ask('PUT', '/journeys/PLAN/answers', { body }));
  },
};

test('BR-ACT-01, BR-DIS-17: each declared action has a try, and gives one entry in the stage. Only decisions are for RAM', async (t) => {
  const declared = [];
  const nothing = { declareFeatures() {}, onCustomerChange() {}, register() {}, onNamesChange() {} };
  const activity = { declare: (list) => declared.push(...list) };
  discoveryService({ activity, access: nothing, projects: nothing, runs: nothing, vision: nothing });
  assert.deepEqual(declared.map(({ action }) => action).sort(), Object.keys(TRIES).sort());
  for (const [action, act] of Object.entries(TRIES)) {
    const place = await discoveryOf(t);
    await act(place);
    const entry = place.ownEntries().at(-1);
    const isDecision = ['requirement_confirm', 'feature_confirm', 'feature_decline'].includes(action);
    assert.deepEqual(
      [entry.action, entry.area, entry.created_by, entry.run_number, entry.ram_type],
      [
        action,
        'stage_1',
        action.startsWith('feature') ? elena : tom,
        action.endsWith('over') ? 2 : 1,
        isDecision ? 'decision' : null,
      ],
    );
  }
});

test('S06-4: what people write, prompts and answers are in no line of the server log, and in no entry', async (t) => {
  const {
    say,
    readPrompt,
    checkIt,
    saveIt,
    madeFrom,
    good,
    post,
    refused,
    answer,
    word,
    yes,
    withOwner,
    decide,
    lines,
    database,
    confirm,
    one,
  } = await discoveryOf(t);
  withOwner();
  await say([wish('Secret wish', 'Secret name'), 'Secret two']);
  await good(readPrompt());
  const made_from = await madeFrom();
  const content = answerOf(
    [
      item(
        'EXP-001',
        [business('Secret requirement.'), business('Secret feature.', { belongs_to: 'new' })],
        'Secret playback.',
      ),
      item('EXP-002', []),
    ],
    [question('EXP-002', 'Secret question?', 'Secret recommendation')],
  );
  await good(checkIt({ content, made_from }));
  await good(checkIt({ content: 'Secret pasted text', made_from }));
  await refused(() => saveIt({ content: content.replace('FEAT-01', 'FEAT-09'), made_from }));
  await good(saveIt({ content, made_from }));
  await refused(() => post({ changed: [{ id: 'EXP-001', version: 1, ...wish('Secret change') }] }));
  await refused(() => post({ added: [wish('Secret'.repeat(1000))] }));
  await good(word('NT-0001', { version: 1, text: 'Secret wording' }));
  await refused(() => confirm('EXP-001', { version: 1, requirements: [{ id: 'NT-0001', version: 1 }] }));
  await yes('EXP-001');
  await good(decide('NT-0002', { version: 1, decision: 'decline', reason: 'Not now' }, { by: elena }));
  await good(answer('EXP-002', { version: 2, answers: [{ question: 'Secret question?', answer: 'Secret answer' }] }));
  await good(answer('EXP-001', { version: (await one('EXP-001')).version, explanation: 'Secret explanation' }));
  const entries = JSON.stringify(database.all('SELECT * FROM activity'));
  assert.ok(entries.includes('explained EXP-001 again') && lines.length > 8);
  for (const list of [entries, lines.join('')]) assert.doesNotMatch(list, /secret|SIA ITEMS|You turn what people/i);
});

/** Two projects of AISMITH, each with rows in every table. */
async function filled(t) {
  const place = await discoveryOf(t);
  const { create, approve, person, started, agreed, say, translate, add, database, ask, good } = place;
  await agreed([business('Leave.'), technical('Folders.')]);
  await say(['Two']);
  await translate([
    item('EXP-002', [{ action: 'same', of: 'T-0001' }, business('By phone.', { action: 'replace', of: 'NT-0001' })]),
  ]);
  await say(['Three']);
  await translate([item('EXP-003', [])], [question('EXP-003')]);
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  const body = { version: 0, answers: [{ question: 'Who?', answer: 'We' }] };
  await good(ask('PUT', '/journeys/PLAN/answers', { body }));
  await started('There', null, { by: meera, code: 'OTHER' });
  const [org_id, other] = [2, { id: 2 }];
  const { id: project_id } = database.get("SELECT id FROM project WHERE code = 'OTHER'");
  add('expectation_list', { org_id, project_id, run_id: other.id, run_number: 1 });
  add('expectation', { id: 77, org_id, run_id: other.id, number: 1 });
  add('expectation_text', { org_id, expectation_id: 77, revision: 1, text: 'x', raised_by: 'x' });
  add('expectation_answer', { org_id, expectation_id: 77, question: 'x', answer: 'x' });
  add('requirement', {
    id: 77,
    org_id,
    run_id: other.id,
    kind: 'business',
    number: 1,
    text: 'x',
    place: 'application',
  });
  add('expectation_requirement_map', { org_id, expectation_id: 77, requirement_id: 77, relation: 'brings' });
  add('requirement_number', { org_id, project_id });
  add('discovery_draft', { org_id, project_id, run_id: other.id, chunk: 'PLAN' });
  return { ...place, project_id };
}
const isOther = (row, project_id) =>
  [row.run_id === 2, row.expectation_id === 77, row.project_id === project_id].some(Boolean);

test('BR-PRJ-04, S04-4: with another customer org_id changes in every row of the project, and in nothing else', async (t) => {
  const { saveProject, ownRows, discovery, change, project_id } = await filled(t);
  // Paul is of the earlier customer, and nobody of them can stay.
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [paul]));
  const before = Object.fromEntries(TABLES.map((table) => [table, ownRows(table)]));
  saveProject({ description: 'x', customer: 'SOFTSMITH' });
  for (const table of TABLES) {
    const others = before[table].filter((row) => isOther(row, project_id));
    assert.ok(others.length === 1 && others.length < before[table].length, table);
    assert.deepEqual(
      ownRows(table),
      before[table].map((row) => (isOther(row, project_id) ? row : { ...row, org_id: 1 })),
      table,
    );
  }
  assert.deepEqual(discovery.lostRows(), []);
});

test('BR-RUN-12, RULE-DIS-04: when a run is deleted everything of it goes in the same change, and only the numbers stay', async (t) => {
  const { runs, send, cookies, ownRows, started, everything, project_id } = await filled(t);
  await started('Attempt 2', 'RUN-001');
  const remove = () => send('DELETE', '/projects/SDC/runs/RUN-001?version=2', { cookie: cookies[rajesh] });
  const before = everything();
  let isBroken = true;
  runs.register({
    remove() {
      if (isBroken) throw new Error('disk full');
    },
  });
  assert.equal((await remove()).status, 500);
  assert.deepEqual(everything(), before);
  isBroken = false;
  const wanted = TABLES.map((table) =>
    ownRows(table).filter((row) => table === 'requirement_number' || isOther(row, project_id)),
  );
  assert.equal((await remove()).status, 200);
  assert.deepEqual(TABLES.map(ownRows), wanted);
});

test('S04-2: every night the rows that point to nothing are named', async (t) => {
  const { discovery, change } = await filled(t);
  assert.deepEqual(discovery.lostRows(), []);
  const found = (...changes) => {
    let lost;
    const undo = new Error('undo');
    try {
      change((transaction) => {
        for (const sql of changes) transaction.run(sql);
        lost = discovery.lostRows();
        throw undo;
      });
    } catch (error) {
      if (error !== undo) throw error;
    }
    return lost.map(({ table, column, rows }) => `${table}.${column} ${rows}`);
  };
  for (const [table, column] of [
    ...['project_id', 'run_id'].map((part) => ['expectation_list', part]),
    ['requirement_number', 'project_id'],
    ...['project_id', 'run_id'].map((part) => ['discovery_draft', part]),
    ['expectation', 'run_id'],
    ...['run_id', 'confirmed_by', 'replaces_id'].map((part) => ['requirement', part]),
    ['expectation_text', 'expectation_id'],
    ['expectation_answer', 'expectation_id'],
    ...['expectation_id', 'requirement_id', 'confirmed_by'].map((part) => ['expectation_requirement_map', part]),
    ...TABLES.flatMap((name) => ['org_id', 'created_by', 'changed_by'].map((part) => [name, part])),
  ]) {
    const update = `UPDATE ${table} SET ${column} = 99 WHERE id = 1`;
    assert.deepEqual(found(update), [`${table}.${column} 1`]);
    assert.deepEqual(found(update, `UPDATE ${table} SET is_active = 0 WHERE id = 1`), [], table);
  }
  assert.deepEqual(found("UPDATE run SET deleted_at = 'x' WHERE id = 2"), [
    ...['discovery_draft.run_id 1', 'expectation.run_id 1', 'expectation_list.run_id 1', 'requirement.run_id 1'],
  ]);
});

test('S04-3: a run has one list, an expectation its number once, and a revision its words once', async (t) => {
  const { add, ownRows } = await filled(t);
  for (const table of TABLES.filter((name) => !['expectation_answer', 'expectation_requirement_map'].includes(name))) {
    const { id: _, ...row } = ownRows(table)[0];
    assert.throws(() => add(table, row), /UNIQUE/, table);
  }
  assert.throws(
    () => add('requirement', { ...ownRows('requirement')[0], id: 900, number: 900, state: 'other' }),
    /CHECK/,
  );
});

test('S07-1, S07-2: a run of the largest size is read and changed in time, with an index for every table', async (t) => {
  const { change, database, say, translate, open, good, confirm, one, post, discovery, person } = await discoveryOf(t);
  await say(['First']);
  change((transaction) => {
    for (let run = 1; run <= 20; run += 1)
      for (let index = 2; index <= 300; index += 1) {
        const id = run * 1000 + index;
        transaction.run(
          `INSERT INTO expectation (id, org_id, run_id, number, is_to_translate, created_at, changed_at) VALUES (?, 2, ?, ?, 0, 'x', 'x')`,
          [id, run, index],
        );
        transaction.run(
          `INSERT INTO expectation_text (expectation_id, org_id, revision, text, raised_by, created_at, changed_at) VALUES (?, 2, 1, ?, 'Meera Shah', 'x', 'x')`,
          [id, `Wish ${index} `.repeat(150)],
        );
        for (let part = 0; part < 3; part += 1) {
          const own = id * 10 + part;
          transaction.run(
            `INSERT INTO requirement (id, org_id, run_id, kind, number, text, place, state, replaces_id, created_at, changed_at)
             VALUES (?, 2, ?, 'business', ?, ?, 'application', ?, ?, 'x', 'x')`,
            [
              own,
              run,
              index * 3 + part,
              `${'Requirement with words '.repeat(20)}${own}`,
              part === 2 ? 'to_confirm' : 'confirmed',
              part === 2 ? own - 1 : null,
            ],
          );
          transaction.run(
            `INSERT INTO expectation_requirement_map (org_id, expectation_id, requirement_id, relation, created_at, changed_at) VALUES (2, ?, ?, 'brings', 'x', 'x')`,
            [id, own],
          );
        }
      }
  });
  const timed = async (work) => {
    const begun = performance.now();
    const result = await work();
    return [result, performance.now() - begun];
  };
  const [page, ofPage] = await timed(() => open());
  assert.equal(page.data.expectations.length, 100);
  const [, direct] = await timed(() => discovery.readExpectations(person(tom), 'SDC', 'RUN-001'));
  const card = (await one('EXP-002')) ?? page.data.expectations[0];
  const shown = card.requirements
    .filter(({ waits }) => waits)
    .map(({ requirement: { id, version } }) => ({ id, version }));
  const [, ofConfirm] = await timed(() => good(confirm(card.id, { version: card.version, requirements: shown })));
  const [, ofSave] = await timed(() => good(post({ changed: [{ id: 'EXP-001', version: 1, ...wish('Another') }] })));
  const [, ofTranslation] = await timed(() => translate([item('EXP-001', [technical('New.')])]));
  // S07-1 wants 1 second, and the design 200 ms. Other tests run beside this one, so it is compared with the standard.
  for (const [name, time] of Object.entries({ ofPage, direct, ofConfirm, ofSave, ofTranslation }))
    assert.ok(time < 1000, `${name} took ${Math.round(time)} ms`);
  t.diagnostic(
    `page ${Math.round(ofPage)}, service ${Math.round(direct)}, confirm ${Math.round(ofConfirm)}, save ${Math.round(ofSave)}, translation ${Math.round(ofTranslation)} ms`,
  );
  const store = await import('../02_code/sia/server/store.mjs');
  const asked = [];
  const listening = {
    get: (sql, values) => void asked.push([sql, values]),
    all: (sql, values) => void asked.push([sql, values]),
  };
  for (const read of ['findList', 'expectationsOf', 'answersOf', 'requirementsOf', 'mapsOf', 'lastRequirementChange'])
    store[read](listening, 1);
  store.findNumbers(listening, 1);
  store.draftsOf(listening, 1);
  store.findDraft(listening, 1, 'PLAN');
  store.earlierList(listening, { project: 1, number: 2 });
  for (const [sql, values] of asked) {
    const steps = database.all(`EXPLAIN QUERY PLAN ${sql}`, values).map(({ detail }) => detail);
    assert.ok(!steps.some((step) => /^SCAN/.test(step)), steps.join('\n'));
  }
});
