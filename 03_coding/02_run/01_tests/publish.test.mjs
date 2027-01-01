// Publishing a run, through the API: who may do it, what is refused, and what RAM gets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { treeOf } from './filing.mjs';
import { publishesOf } from './publishing.mjs';
import { DOCUMENT, definitionOf } from './stage.mjs';

const { meera, rajesh, elena, tom } = PEOPLE;
const OLD = 'so nothing was done.';
const NO_CHANGE = 'Nothing has changed since this run was published.';
const BRD = { document: 'SDC-BRD-PROJECT', definition: definitionOf({ type: 'brd', title: 'BRD', stage: 2 }) };

test('BR-RUN-09, RULE-RUN-13, RULE-RUN-16: publishing gives RAM the run as saved, with every status', async (t) => {
  const { save, set, later, accepted, runJobs, ofRam, names, said, publishRows, rows, projectId } =
    await publishesOf(t);
  later(1);
  set('A', 'validated'); // which is no save, so the time of the text stays
  save('B', 'Two\n\n- with "marks"');
  save('A', 'Third', BRD);
  set('A', 'in_review', BRD);
  set('A', 'rework', { ...BRD, reason: 'Too short.' });
  later(1);
  const { data, can } = await accepted('RUN-001', { by: meera });
  assert.deepEqual(data.published, {
    in_ram: false,
    shown: null,
    may_be_later: false,
    changes_since: null,
    state: 'waiting',
  });
  assert.deepEqual(can.publish, { ok: false, why: 'The run is being published.' });
  assert.deepEqual(names(), []);
  await runJobs();
  assert.deepEqual(names(), ['run-SDC-00000001.json']);
  const chunk = (code, title, more = {}) => ({
    ...{ code, title, status: 'not_started', reason: '', revision: null, saved_at: null, text: null },
    ...more,
  });
  const [run] = rows('run');
  const [profile, packs] = rows('run_configuration').map(({ shown }) => shown);
  assert.deepEqual(await ofRam(), {
    ...{
      format: 1,
      kind: 'run',
      sequence: 1,
      time: '2026-12-27T10:03:00Z',
      project: 'SDC',
      published_by: 'Meera Shah',
    },
    run: { code: 'RUN-001', purpose: 'Attempt 1', started_at: run.created_at, started_by: 'Rajesh V' },
    configuration: [
      { part: 'profile', at_start: profile, changed: false },
      { part: 'packs', at_start: packs, changed: false },
      { part: 'models', at_start: 'r0.1', changed: false },
    ],
    documents: [
      {
        ...{ code: 'SDC-VISION-001', type: 'vision', title: 'Vision', stage: 0, revision: 'r0.1' },
        chunks: [
          chunk('A', '§1–§4', {
            ...{ status: 'validated', revision: 'r0.1', saved_at: '2026-12-27T10:01:00Z', text: 'One' },
          }),
          chunk('B', '§5–§7', {
            ...{ status: 'draft', revision: 'r0.1', saved_at: '2026-12-27T10:02:00Z', text: 'Two\n\n- with "marks"' },
          }),
          chunk('C', '§8–§9'),
        ],
      },
      {
        ...{ code: 'SDC-BRD-PROJECT', type: 'brd', title: 'BRD', stage: 2, revision: 'r0.1' },
        chunks: [
          chunk('A', '§1–§4', {
            ...{ status: 'rework', reason: 'Too short.', text: 'Third' },
            ...{ revision: 'r0.1', saved_at: '2026-12-27T10:02:00Z' },
          }),
          chunk('B', '§5–§7'),
          chunk('C', '§8–§9'),
        ],
      },
    ],
    parts: { 'open-questions': { questions: [] }, usage: { entries: [], other_runs: null } },
  });
  assert.deepEqual(await said(), {
    ...{
      in_ram: true,
      shown: { run: 'RUN-001', at: '2026-12-27T10:03:00Z', by: 'Meera Shah' },
      may_be_later: false,
      changes_since: 0,
    },
    ...{ state: 'idle', notices: [], publish: { ok: false, why: NO_CHANGE } },
  });
  const [{ id: _id, job_id, ...row }] = publishRows();
  assert.ok(job_id);
  const at = '2026-12-27T10:03:00Z';
  assert.deepEqual(row, {
    ...{ org_id: 2, project_id: projectId('SDC'), run_id: run.id, sequence: 1, changes: run.changes, state: 'written' },
    ...{ content: null, parts_missing: '[]', written_at: at, is_active: 1 },
    ...{ created_at: at, created_by: meera, changed_at: at, changed_by: null },
  });
});

test('RULE-RUN-16: a run without any validated chunk, sent back and out of date, is published without a question about quality', async (t) => {
  const { save, set, published, ofRam, said } = await publishesOf(t);
  set('A', 'in_review');
  set('A', 'rework', { reason: 'Too short.' });
  save('B', 'Two');
  set('B', 'needs_regeneration', { by: null, reason: 'Vision changed.' });
  assert.deepEqual((await said()).publish, { ok: true });
  await published();
  const [{ chunks }] = (await ofRam()).documents;
  assert.deepEqual(
    chunks.map(({ status, reason }) => [status, reason]),
    [
      ['rework', 'Too short.'],
      ['needs_regeneration', 'Vision changed.'],
      ['not_started', ''],
    ],
  );
});

test('RULE-RUN-13: an earlier text of a chunk goes with its own revision, and the configuration says what changed', async (t) => {
  const { save: saveChunk, person, projects, database, published, ofRam } = await publishesOf(t);
  saveChunk('B', 'Two', { as: 'revision' });
  const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
  const { profile } = projects.getProject(person(meera), 'SDC').data;
  projects.saveProject(person(meera), 'SDC', {
    version,
    save: 'update',
    profile: { ...profile, description: 'Other' },
  });
  await published();
  const { documents, configuration } = await ofRam();
  assert.equal(documents[0].revision, 'r0.2');
  assert.deepEqual(
    documents[0].chunks.map(({ revision, text }) => [revision, text]),
    [
      ['r0.1', 'One'],
      ['r0.2', 'Two'],
      [null, null],
    ],
  );
  assert.deepEqual(
    configuration.map(({ part, changed }) => [part, changed]),
    [
      ['profile', true],
      ['packs', false],
      ['models', false],
    ],
  );
});

test('RULE-RUN-13: the run is frozen, so what is saved while the file is on its way is not in it', async (t) => {
  const { save, accepted, runJobs, ofRam, said } = await publishesOf(t);
  await accepted();
  save('A', 'Later');
  await runJobs();
  assert.equal((await ofRam()).documents[0].chunks[0].text, 'One');
  const { changes_since, publish } = await said();
  assert.deepEqual([changes_since, publish], [1, { ok: true }]);
});

test('BR-RUN-09: saving, starting, activating, deactivating and archiving change nothing in the exchange folder', async (t) => {
  const place = await publishesOf(t);
  const { save, set, started, activate, deactivate, switched, step, runJobs, published, outside, wait, said } = place;
  await published();
  const files = () => Object.entries(treeOf(outside('exchange'))).filter(([name]) => !name.includes('project-list'));
  const before = files();
  assert.equal(before.length, 3); // the half, its file and .keep
  const steps = [
    () => save('A', 'Two'),
    () => set('A', 'validated'),
    () => save('B', 'Three', { as: 'revision' }),
    () => started('Second', 'RUN-001'),
    () => save('A', 'Other', { run: 'RUN-002' }),
    () => switched(activate, 'RUN-001'),
    () => switched(deactivate, 'RUN-001'),
    () => step('archive'),
    () => step('restore'),
    () => wait(24 * 60),
  ];
  for (const act of steps) {
    await act();
    await runJobs();
    assert.deepEqual(files(), before, String(act));
  }
  assert.equal((await said('RUN-001')).in_ram, true); // an inactive run can still be the one in RAM
});

test('RULE-RUN-14: RAM shows the run that was published last, and the pages say which', async (t) => {
  const { published, started, save, activate, switched, ofRam, get, said, numbers } = await publishesOf(t);
  await published();
  await started('Second', 'RUN-001');
  save('A', 'Two', { run: 'RUN-002' });
  assert.equal((await ofRam()).run.code, 'RUN-001');
  assert.deepEqual((await said('RUN-002')).shown.run, 'RUN-001');
  await published('RUN-002');
  assert.equal((await ofRam()).run.code, 'RUN-002');
  const inRam = async () => (await get('')).body.data.map(({ run, in_ram }) => [run, in_ram]);
  assert.deepEqual(await inRam(), [
    ['RUN-002', true],
    ['RUN-001', false],
  ]);
  const first = await said('RUN-001');
  assert.deepEqual([first.in_ram, first.shown.run, first.changes_since], [false, 'RUN-002', null]);
  // Back to the first one, which did not change since its own publish.
  await switched(activate, 'RUN-001');
  await published('RUN-001');
  assert.deepEqual([(await ofRam()).run.code, numbers()], ['RUN-001', [1, 2, 3]]);
});

test('RULE-RUN-14: each project has numbers and a run in RAM of its own', async (t) => {
  const { create, approve, person, started, save, published, said, ofRam, names } = await publishesOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  save('A', 'There', { code: 'OTHER', by: meera, document: 'OTHER-VISION-001' });
  await published();
  await published('RUN-001', { by: meera, code: 'OTHER' });
  assert.deepEqual(names(), ['run-OTHER-00000001.json', 'run-SDC-00000001.json']);
  assert.equal((await ofRam('OTHER')).run.purpose, 'There');
  assert.equal((await said()).shown.by, 'Rajesh V');
});

test('RULE-RUN-13: only the active run can be published', async (t) => {
  const { publish, refused, started, deactivate, switched, said } = await publishesOf(t);
  const say = async (run) => (await refused(() => publish(run))).slice(0, 3);
  const wanted = [422, 'RULE-RUN-13', 'Only the active run can be published.'];
  await started('Second', 'RUN-001');
  assert.deepEqual(await say('RUN-001'), wanted);
  assert.deepEqual((await said('RUN-001')).publish, { ok: false, why: wanted[2] });
  await switched(deactivate, 'RUN-002');
  assert.deepEqual(await say('RUN-002'), wanted);
});

test('RULE-RUN-15: a run without a document, or without a change since its publish, is refused', async (t) => {
  const { publish, refused, save, set, published, said } = await publishesOf(t, { text: null });
  const say = async (given) => (await refused(() => publish('RUN-001', given))).slice(0, 3);
  const empty = 'There is nothing to publish before the first document is saved.';
  assert.deepEqual(await say(), [422, 'RULE-RUN-15', empty]);
  assert.deepEqual((await said()).publish, { ok: false, why: empty });
  save('A', 'One');
  assert.deepEqual((await said()).publish, { ok: true });
  await published();
  assert.deepEqual(await say({ by: meera }), [422, 'RULE-RUN-15', NO_CHANGE]);
  set('A', 'in_review'); // a status counts as a change too
  assert.deepEqual((await said()).publish, { ok: true });
  await published('RUN-001', { by: meera });
});

test('RULE-RUN-01, RULE-RUN-10: in an archived project nothing is published, and the reason comes before the role', async (t) => {
  const { publish, refused, step, said, activate, switched, get } = await publishesOf(t);
  await step('archive');
  const why = 'The project is archived. Restore it first.';
  assert.deepEqual((await refused(() => publish())).slice(0, 3), [422, 'RULE-PRJ-20', why]);
  for (const by of [rajesh, meera, tom]) assert.deepEqual((await said('RUN-001', { by })).publish, { ok: false, why });
  await step('restore');
  assert.equal((await said()).publish.why, 'Only the active run can be published.');
  await switched(activate, 'RUN-001');
  const ask = 'Ask a project admin to publish a run.';
  assert.equal((await said('RUN-001', { by: tom })).publish.why, ask);
  assert.equal((await get('', { by: tom })).body.data[0].can.publish.why, ask);
});

test('BR-RUN-13: a team member and everybody without a role in the project are refused, also as a repeat', async (t) => {
  const { publish, refused, send, accepted } = await publishesOf(t);
  const seen = { version: 1, changes: 1, replaces: null };
  const statusOf = async (by) => (await refused(() => publish('RUN-001', { by, ...seen })))[0];
  const check = async () => assert.deepEqual([await statusOf(tom), await statusOf(elena)], [403, 404]);
  await check();
  await accepted();
  await check();
  assert.equal((await refused(() => send('POST', '/projects/SDC/runs/RUN-001/publish', { body: seen })))[0], 401);
});

test('BR-RUN-13, RULE-ACC-10: a role that is taken away while SIA looks into the folder counts', async (t) => {
  const { publish, refused, exchange, change, everything } = await publishesOf(t);
  const { highestOfEach } = exchange;
  exchange.highestOfEach = async (...given) => {
    change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [rajesh]));
    before = everything();
    return highestOfEach(...given);
  };
  let before;
  const { status, body } = await publish();
  assert.deepEqual([status, body.message], [403, 'You cannot publish a run any more. Ask a project admin.']);
  assert.deepEqual(everything(), before);
  exchange.highestOfEach = highestOfEach;
  assert.equal((await refused(() => publish('RUN-001', { version: 1, changes: 1, replaces: null })))[0], 404);
});

test('S03-2, S03-8: a wrong request or a run that does not exist is refused', async (t) => {
  const { publish, refused } = await publishesOf(t);
  for (const wrong of [{ version: 'x' }, { changes: -1 }, { replaces: 'RUN' }, { other: 1 }])
    assert.equal((await refused(() => publish('RUN-001', wrong)))[0], 400, JSON.stringify(wrong));
  assert.deepEqual((await refused(() => publish('RUN-009'))).slice(0, 2), [404, 'not_found']);
});

test('RULE-RUN-09, BR-RUN-10: publishing something that the person has not seen is refused, with who changed it', async (t) => {
  const place = await publishesOf(t);
  const { publish, refused, save, set, started, activate, switched, later, published, open, saveIn, runs } = place;
  const say = async (given, by = rajesh) => {
    let changed;
    const [status, code, message] = await refused(async () => {
      const answer = await publish('RUN-001', { by, ...given });
      changed = answer.body.changed;
      return answer;
    });
    assert.deepEqual([status, code], [409, 'changed']);
    return [message, changed];
  };
  // Somebody saved, or changed a status.
  save('B', 'Two', { by: tom });
  later(1);
  assert.deepEqual(await say({ changes: 1 }), [
    `Tom Berg changed a chunk of RUN-001 in the meantime, ${OLD}`,
    { at: '2026-12-27T10:01:00Z', by: 'Tom Berg' },
  ]);
  set('A', 'needs_regeneration', { by: null, reason: 'Vision changed.' });
  assert.deepEqual(await say({ changes: 2 }), [
    `SIA changed a chunk of RUN-001 in the meantime, ${OLD}`,
    { at: '2026-12-27T10:02:00Z', by: 'SIA' },
  ]);
  save('C', 'Mine');
  assert.equal((await say({ changes: 3 }))[0], `You changed a chunk of RUN-001 in the meantime, ${OLD}`);
  // A stage saves, and SIA marks another chunk in the same change: the person counts.
  const { seen } = open('C');
  const mark = { run: 'RUN-001', document: DOCUMENT, chunk: 'C', version: seen.version };
  const own = (transaction) =>
    runs.setStatus(transaction, null, 'SDC', { ...mark, status: 'needs_regeneration', reason: 'Vision changed.' });
  saveIn(open('B'), 'Three', { by: tom, own });
  assert.equal((await say({ changes: 4 }))[0], `Tom Berg changed a chunk of RUN-001 in the meantime, ${OLD}`);
  // Somebody switched the run off and on again.
  await started('Second', 'RUN-001', { by: meera });
  await switched(activate, 'RUN-001', { by: meera });
  assert.deepEqual(await say({ version: 1 }), [
    `Meera Shah activated RUN-001 in the meantime, ${OLD}`,
    { at: '2026-12-27T10:02:00Z', by: 'Meera Shah' },
  ]);
  // Somebody published, so RAM shows another run than the dialog named.
  await published('RUN-001', { by: meera });
  save('C', 'More');
  assert.deepEqual(await say({ replaces: null }), [
    `Meera Shah published RUN-001 in the meantime, ${OLD}`,
    { at: '2026-12-27T10:02:00Z', by: 'Meera Shah' },
  ]);
  assert.equal((await say({ replaces: 'RUN-002' }))[0], `Meera Shah published RUN-001 in the meantime, ${OLD}`);
});

test('RULE-RUN-09: a dialog that names a run although RAM shows none is refused', async (t) => {
  const { publish, refused } = await publishesOf(t);
  const [status, , message] = await refused(() => publish('RUN-001', { replaces: 'RUN-007' }));
  assert.deepEqual([status, message], [409, `RAM does not show RUN-007 any more, ${OLD}`]);
});

test('S03-4: a repeat whose answer was lost gets the run and writes nothing, before and after the file is there', async (t) => {
  const { publish, accepted, everything, runJobs, refused, save, get } = await publishesOf(t);
  const seen = { version: 1, changes: 1, replaces: null };
  await accepted('RUN-001', seen);
  const again = async () => {
    const before = everything();
    const { status, body } = await publish('RUN-001', seen);
    assert.deepEqual([status, body], [202, (await get('/RUN-001')).body]);
    assert.deepEqual(everything(), before);
  };
  await again();
  // Of somebody else it is no repeat.
  const other = await refused(() => publish('RUN-001', { ...seen, by: meera }));
  assert.deepEqual(other.slice(0, 3), [
    ...[409, 'changed', 'Rajesh V published RUN-001 in the meantime, so nothing was done.'],
  ]);
  await runJobs();
  await again();
  assert.equal((await refused(() => publish('RUN-001', { ...seen, by: meera })))[0], 409);
  save('A', 'Two');
  assert.equal((await refused(() => publish('RUN-001', { ...seen, changes: 2 })))[0], 409);
  await accepted('RUN-001', { version: 1, changes: 2, replaces: 'RUN-001' });
});

test('BR-RUN-11: only one publish of a project is on its way, also of another run', async (t) => {
  const { accepted, publish, refused, save, started, said, runJobs, numbers } = await publishesOf(t);
  await accepted();
  save('A', 'Two');
  const say = async (run) => (await refused(() => publish(run))).slice(0, 3);
  assert.deepEqual(await say('RUN-001'), [
    409,
    'changed',
    'You published RUN-001 in the meantime, so nothing was done.',
  ]);
  await started('Second', 'RUN-001');
  save('A', 'Two', { run: 'RUN-002' });
  assert.deepEqual(await say('RUN-002'), [
    409,
    'changed',
    'You published RUN-001 in the meantime, so nothing was done.',
  ]);
  const { state, publish: can } = await said('RUN-002');
  assert.deepEqual([state, can.why], ['waiting', 'RUN-001 is being published.']);
  await runJobs();
  await accepted('RUN-002');
  await runJobs();
  assert.deepEqual(numbers(), [1, 2]);
});

test('BR-RUN-11: two people publish at the same moment: one does, and the other reads who did', async (t) => {
  const { publish, publishRows } = await publishesOf(t);
  const seen = { version: 1, changes: 1, replaces: null };
  const answers = await Promise.all([rajesh, meera].map((by) => publish('RUN-001', { by, ...seen })));
  assert.deepEqual(answers.map(({ status }) => status).sort(), [202, 409]);
  const [first, second] = answers[0].status === 202 ? ['Rajesh V', answers[1]] : ['Meera Shah', answers[0]];
  const { message, changed } = second.body;
  assert.equal(message, `${first} published RUN-001 in the meantime, so nothing was done.`);
  assert.equal(changed.by, first);
  assert.equal(publishRows().length, 1);
});

test('RULE-RUN-10, RULE-RUN-13: a publish on its way is written, also when the run is switched off or the project archived', async (t) => {
  for (const stop of ['deactivate', 'archive']) {
    const { accepted, deactivate, step, runJobs, ofRam, said } = await publishesOf(t);
    await accepted();
    assert.equal((await (stop === 'archive' ? step('archive') : deactivate('RUN-001'))).status, 200);
    await runJobs();
    assert.equal((await ofRam()).run.code, 'RUN-001', stop);
    const { in_ram, state } = await said();
    assert.deepEqual([in_ram, state], [true, 'idle'], stop);
  }
});

test('BR-RUN-14: publishing has one entry, with a sentence for RAM, and the job of the publish has only ids', async (t) => {
  const { accepted, added, runJobs, jobsOf, publishRows, projectId, get } = await publishesOf(t);
  const entries = await added(async () => {
    await accepted('RUN-001', { by: meera });
    await runJobs();
  });
  assert.equal(entries.length, 1);
  const [entry] = entries;
  assert.deepEqual(
    [entry.action, entry.text, entry.user_name, entry.role, entry.run_number, entry.project_id, entry.area],
    ['run_publish', 'published the run', 'Meera Shah', 'Platform admin', 1, projectId('SDC'), 'runs'],
  );
  assert.deepEqual(
    [entry.ram_type, entry.ram_text, entry.ram_item_kind, entry.ram_item_code, entry.changed],
    ['status_change', 'RUN-001 was published', 'run', 'RUN-001', '[]'],
  );
  assert.equal((await get('/RUN-001')).body.data.activity[0].text, 'published the run');
  const [job] = jobsOf();
  assert.deepEqual([job.input, job.status], [`{"publish":${publishRows()[0].id}}`, 'done']);
});

test('S04-9: a published file names who started and who published, and nobody else', async (t) => {
  const { save, set, published, pathOf, names } = await publishesOf(t);
  save('B', 'Two', { by: tom });
  set('B', 'validated', { by: tom });
  await published('RUN-001', { by: meera });
  const text = readFileSync(pathOf(names()[0]), 'utf8');
  for (const part of ['Tom Berg', 'softsmith', 'SOFTSMITH', 'AISMITH', '@']) assert.ok(!text.includes(part), part);
  for (const part of ['Meera Shah', 'Rajesh V']) assert.equal(text.split(part).length, 2, part);
});

test('BR-PRJ-04: after another customer a publish on its way belongs to that one, and is written', async (t) => {
  const { accepted, projects, person, database, publishRows, runJobs, ofRam, runs } = await publishesOf(t);
  await accepted();
  const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
  const { profile } = projects.getProject(person(meera), 'SDC').data;
  const given = { version, save: 'update', profile: { ...profile, customer: 'SOFTSMITH', description: 'x' } };
  projects.saveProject(person(meera, 'Platform admin'), 'SDC', given);
  assert.equal(publishRows()[0].org_id, 1);
  await runJobs();
  assert.equal((await ofRam()).run.code, 'RUN-001');
  assert.deepEqual([publishRows()[0].state, runs.lostRows()], ['written', []]);
});
