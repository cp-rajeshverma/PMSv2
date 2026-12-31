// RAM takes over what SIA published, whole or not at all, and by itself.
import assert from 'node:assert/strict';
import { renameSync } from 'node:fs';
import { test } from 'node:test';
import { entry, example, line, ramOf, runFile, SDC, SIARAM, USAGE } from './place.mjs';

const BEFORE = 'You see what was published before.';
const DAMAGED = 'Newer records could not be read.';
const NO_FOLDER = 'RAM cannot look for newer records at the moment.';
const usageOf = (...tokens) => ({ entries: tokens.map((count) => entry({ tokens: count })), other_runs: null });
/** The tokens of a project, as the rows have them. */
const tokensOf = ({ rows, idOf }, code) =>
  rows('published_usage')
    .filter(({ project_id }) => project_id === idOf(code))
    .map(({ tokens }) => tokens);

test('BR-DSH-01, BR-DSH-03, RULE-DSH-01, RULE-RUN-14, S03-10: list and run appear, exactly as in the contract', async (t) => {
  const place = await ramOf(t);
  const { publishList, publishRun, look, good, overview, rows } = place;
  assert.deepEqual(await good('/projects'), { data: [], notices: [] });
  await publishList(SIARAM);
  await look();
  assert.deepEqual(await good('/projects'), example('07_dashboard', 'listShownProjects'));
  assert.deepEqual(await overview('SIARAM'), example('07_dashboard', 'readOverview-nothing'));
  await publishRun('SIARAM', 7, { usage: USAGE });
  await look();
  assert.deepEqual(await overview('SIARAM'), example('07_dashboard', 'readOverview'));
  const audit = { is_active: 1, created_at: '2026-12-27T10:00:00Z', created_by: null };
  const changed = { changed_at: '2026-12-27T10:00:00Z', changed_by: null };
  assert.deepEqual(rows('project'), [
    { id: 1, org_id: 1, code: 'SIARAM', title: 'AI SDLC Pipe Platform', ...audit, ...changed },
  ]);
  assert.deepEqual(rows('published_run'), [
    {
      ...{ id: 1, org_id: 1, project_id: 1, sequence: 7, published_at: '2026-12-24T13:00:00Z', run_number: 3 },
      ...{ published_by: 'Rajesh V', purpose: 'BRD with one use case per chunk' },
      ...{ run_started_at: '2026-12-18T03:35:00Z', ...audit, ...changed },
    },
  ]);
});

test('RULE-DSH-02, RULE-RUN-17: only the file with the highest number counts, also after RAM was stopped', async (t) => {
  const { publishList, publishRun, look, shown, restart, events } = await ramOf(t);
  await publishList(SIARAM);
  for (const [sequence, run] of [
    [1, 'RUN-001'],
    [2, 'RUN-002'],
    [3, 'RUN-004'],
  ])
    await publishRun('SIARAM', sequence, { run });
  await look();
  assert.deepEqual(await shown('SIARAM'), ['RUN-004']);
  await look();
  assert.equal(events('run_taken_over').length, 1, 'the same file is read once');
  restart();
  await look();
  assert.equal(events('run_taken_over').length, 2, 'and once more after a start');
  assert.equal(events('list_taken_over').length, 2);
});

test('BR-DSH-01, RULE-DSH-02: ten seconds after a look RAM looks again, until it stops', async (t) => {
  const { publishList, modules, codes, events } = await ramOf(t);
  const until = async (is) => {
    while (!is()) await new Promise((done) => setImmediate(done));
  };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await publishList(SIARAM);
  const end = modules().dashboard.begin();
  await until(() => events('list_taken_over').length === 1);
  // The look has to end before its timer is there.
  for (let turn = 0; turn < 200; turn += 1) await new Promise((done) => setImmediate(done));
  await publishList(SIARAM, SDC);
  t.mock.timers.tick(9_999);
  for (let turn = 0; turn < 50; turn += 1) await new Promise((done) => setImmediate(done));
  assert.deepEqual(await codes(), ['SIARAM']);
  t.mock.timers.tick(1);
  await until(() => events('list_taken_over').length === 2);
  assert.deepEqual(await codes(), ['SIARAM', 'SDC']);
  await end();
  await publishList(SIARAM);
  t.mock.timers.tick(60_000);
  for (let turn = 0; turn < 50; turn += 1) await new Promise((done) => setImmediate(done));
  assert.equal(events('list_taken_over').length, 2);
});

for (const kind of ['project-list', 'run'])
  test(`BR-DSH-02: a stop waits for the file that is read, and nothing of it is saved afterwards: ${kind}`, async (t) => {
    const place = await ramOf(t);
    const { publishList, publishRun, exchangeOf, restart, look, rows } = place;
    await publishList(SIARAM);
    await look();
    await publishRun('SIARAM', 1);
    const before = [rows('project'), rows('published_run')];
    await publishList(SIARAM, SDC);
    if (kind === 'run') before[0] = undefined; // the list comes first, and is complete by then
    const real = exchangeOf('ram');
    let goOn;
    const held = new Promise((done) => {
      goOn = done;
    });
    let isReading;
    const reading = new Promise((done) => {
      isReading = done;
    });
    const read = async (file, schemas) => {
      if (file.kind !== kind) return real.read(file, schemas);
      isReading();
      await held;
      return real.read(file, schemas);
    };
    const end = restart({ exchange: { ...real, read } }).dashboard.begin();
    await reading;
    let hasEnded = false;
    const ended = end().then(() => {
      hasEnded = true;
    });
    await new Promise((done) => setImmediate(done));
    assert.equal(hasEnded, false);
    goOn();
    await ended;
    const after = [kind === 'run' ? undefined : rows('project'), rows('published_run')];
    assert.deepEqual(after, before);
  });

test('RULE-DSH-03, BR-DSH-02: a publish replaces everything of the project in one step, and nothing of others', async (t) => {
  const place = await ramOf(t);
  const { publishList, publishRun, look, shown, restart, lines } = place;
  await publishList(SIARAM, SDC);
  await publishRun('SIARAM', 1, { usage: usageOf(1, 2, 3) });
  await publishRun('SDC', 1, { usage: usageOf(9) });
  await look();
  await publishRun('SIARAM', 2, { run: 'RUN-004', usage: usageOf(4) });
  await look();
  assert.deepEqual([tokensOf(place, 'SIARAM'), tokensOf(place, 'SDC')], [[4], [9]]);

  // Something goes wrong after the run and the usage were written: nothing of the publish stays.
  const { dashboard } = restart();
  const fail = () => {
    throw new Error('the disk is full');
  };
  dashboard.register({ name: 'later', schema: { type: 'object' }, replace: fail });
  await publishRun('SIARAM', 3, { run: 'RUN-005', usage: usageOf(5) });
  await look();
  assert.deepEqual(tokensOf(place, 'SIARAM'), [4]);
  assert.deepEqual(await shown('SIARAM'), ['RUN-004', `${DAMAGED} ${BEFORE}`]);
  const failed = lines.filter(({ event, project }) => event === 'not_taken_over' && project === 'SIARAM');
  assert.deepEqual(
    failed.map(({ level, number, error }) => [level, number, error]),
    [['error', 3, 'the disk is full']],
  );
});

test('RULE-DSH-03: every registered part is replaced, one that nobody knows is ignored, and none is asked for in vain', async (t) => {
  const { publishList, publishRun, look, modules, idOf } = await ramOf(t);
  const got = [];
  const replace = (_transaction, project, part, publish) => got.push([project, part, publish]);
  modules().dashboard.register({ name: 'quality', schema: { type: 'object', required: ['score'] }, replace });
  const again = { name: 'quality', schema: {}, replace };
  assert.throws(() => modules().dashboard.register(again), /quality is registered twice/);
  await publishList(SIARAM);
  await publishRun('SIARAM', 1, { parts: { quality: { score: 1 }, unknown: { x: 1 } } });
  await look();
  await publishRun('SIARAM', 2);
  await look();
  const project = { id: idOf('SIARAM'), org_id: 1, code: 'SIARAM' };
  const publish = { at: '2026-12-24T13:00:00Z', run: 'RUN-003' };
  assert.deepEqual(got, [
    [project, { score: 1 }, { sequence: 1, ...publish }],
    [project, undefined, { sequence: 2, ...publish }],
  ]);
});

test('RULE-DSH-04, BR-DSH-04, S03-9: another format changes nothing, and the notice names both, as in the contract', async (t) => {
  const { publishList, publishRun, put, look, overview, shown, restart } = await ramOf(t);
  await publishList(SIARAM);
  await publishRun('SIARAM', 7);
  await look();
  put('run-SIARAM-00000008.json', runFile('SIARAM', 8, { format: 2, run: 'RUN-009' }));
  await look();
  assert.deepEqual(await overview('SIARAM'), example('07_dashboard', 'readOverview-unreadable'));
  restart();
  await look();
  assert.equal((await shown('SIARAM')).length, 2, 'the first look after a start finds it again');
  // A newer one that can be read takes the notice away.
  await publishRun('SIARAM', 9, { run: 'RUN-010' });
  await look();
  assert.deepEqual(await shown('SIARAM'), ['RUN-010']);
});

test('RULE-DSH-04: a damaged file is never replaced by an older one, is read once, and stops no other project', async (t) => {
  const { publishList, publishRun, put, look, shown, events } = await ramOf(t);
  await publishList(SIARAM, SDC);
  await publishRun('SIARAM', 1, { run: 'RUN-001' });
  await publishRun('SDC', 1, { run: 'RUN-001' });
  await look();
  const damaged = [
    '{"format": 1',
    { ...runFile('SIARAM', 2), run: undefined },
    { ...runFile('SIARAM', 2), format: 'two' },
    { ...runFile('SIARAM', 2), format: undefined },
    runFile('SIARAM', 2, { usage: { entries: [{}], other_runs: null } }), // only the part does not fit
  ];
  for (const [index, content] of damaged.entries()) {
    put('run-SIARAM-00000002.json', content);
    await publishRun('SDC', index + 2, { run: `RUN-01${index}` });
    await look();
    assert.deepEqual(await shown('SIARAM'), ['RUN-001', `${DAMAGED} ${BEFORE}`], String(index));
    assert.deepEqual(await shown('SDC'), [`RUN-01${index}`]);
  }
  const part = events('not_taken_over');
  assert.deepEqual(
    part.map(({ error }) => error),
    ["The part usage does not fit its contract: /entries/0 must have required property 'from'"],
  );
  await look();
  assert.equal(events('not_taken_over').length, 1);
});

test('BR-DSH-04, RULE-DSH-04: without an earlier publish the notice does not speak of one', async (t) => {
  const { publishList, put, look, shown } = await ramOf(t);
  await publishList(SIARAM);
  put('run-SIARAM-00000001.json', '{');
  await look();
  assert.deepEqual(await shown('SIARAM'), [null, DAMAGED]);
});

test('RULE-DSH-04: a list that cannot be read concerns every project, and their runs still come', async (t) => {
  const { publishList, publishRun, put, look, shown, good, codes } = await ramOf(t);
  put('project-list-00000001.json', { format: 3 });
  await look();
  const text = (format) =>
    `Newer records cannot be read. They use format ${format}, and this RAM reads format 1. Update RAM, or publish again from a matching SIA.`;
  assert.deepEqual((await good('/projects')).notices, [{ kind: 'bad', text: text(3) }]);
  await publishList(SIARAM, SDC).catch(() => {}); // number 1 is taken
  await publishList(SIARAM, SDC);
  await look();
  assert.deepEqual((await good('/projects')).notices, []);
  put('project-list-00000003.json', { projects: [SIARAM, SIARAM] });
  await publishRun('SIARAM', 1);
  await look();
  assert.deepEqual(await shown('SIARAM'), ['RUN-003', `${DAMAGED} ${BEFORE}`]);
  assert.deepEqual(await shown('SDC'), [null, DAMAGED]);
  assert.deepEqual((await good('/projects')).notices, [{ kind: 'warn', text: `${DAMAGED} ${BEFORE}` }]);
  const about = { format: 1, kind: 'project-list', sequence: 4, time: '2026-12-27T10:00:00Z', project: null };
  put('project-list-00000004.json', { ...about, projects: [SIARAM, SIARAM] });
  await look();
  assert.deepEqual(await shown('SDC'), [null, DAMAGED], 'the same project twice');
  assert.deepEqual(await codes(), ['SIARAM', 'SDC']);
});

test('RULE-DSH-05: a run waits until its project is in the list, and comes without a new file', async (t) => {
  const { publishList, publishRun, look, shown, codes, events, rows } = await ramOf(t);
  await publishRun('SDC', 1);
  await publishList(SIARAM);
  await look();
  await look();
  assert.deepEqual([await codes(), rows('published_run')], [['SIARAM'], []]);
  assert.deepEqual(
    events('run_waits').map(({ project, number }) => [project, number]),
    [['SDC', 1]],
    'in the log once',
  );
  await publishList(SIARAM, SDC);
  await look();
  assert.deepEqual(await shown('SDC'), ['RUN-003']);
});

test('RULE-DSH-06, BR-DSH-05: archived, missing in the list and restored', async (t) => {
  const place = await ramOf(t);
  const { publishList, publishRun, look, shown, codes, get, idOf, modules, restart } = place;
  await publishList(SIARAM, SDC);
  await publishRun('SDC', 1, { usage: usageOf(9) });
  await look();
  const id = idOf('SDC');
  const paths = ['overview', 'usage', 'usage/sessions'].map((page) => `/projects/SDC/${page}`);
  const isGone = async () => {
    assert.deepEqual(await codes(), ['SIARAM']);
    for (const path of paths) assert.equal((await get(path)).status, 404, path);
    const { findProject, projectWithId, publishOf } = modules().dashboard;
    assert.deepEqual([findProject('SDC'), publishOf('SDC')], [undefined, null]);
    assert.equal(projectWithId(id).code, 'SDC', 'roles still point to it');
  };
  await publishList(SIARAM, { ...SDC, status: 'archived' });
  await look();
  await isGone();
  // Meanwhile SIA publishes. Nothing of it is shown, and it is there at once when the project is back.
  await publishRun('SDC', 2, { run: 'RUN-007', usage: usageOf(8) });
  await look();
  await isGone();
  assert.deepEqual(tokensOf(place, 'SDC'), [9]);
  await publishList(SIARAM, SDC);
  await look();
  assert.deepEqual([await shown('SDC'), tokensOf(place, 'SDC'), idOf('SDC')], [['RUN-007'], [8], id]);
  await publishList(SIARAM);
  await look();
  await isGone();
  restart();
  await look();
  await isGone();
  await publishList(SIARAM, { ...SDC, title: 'Another title' });
  await look();
  assert.deepEqual(await shown('SDC'), ['RUN-007']);
  assert.equal((await place.overview('SDC')).data.title, 'Another title');
});

test('RULE-DSH-06: a project that was archived before RAM saw it is not there', async (t) => {
  const { publishList, look, rows, customerId } = await ramOf(t);
  await publishList({ ...SDC, status: 'archived' });
  await look();
  assert.deepEqual([rows('project'), customerId('AISMITH')], [[], undefined]);
});

test('RULE-DSH-07: another customer takes everything of the project along, in the same change', async (t) => {
  const place = await ramOf(t);
  const { publishList, publishRun, look, rows, overview, customerId, modules } = place;
  await publishList(
    SIARAM,
    SDC,
    line('OWN'),
    line('SAME', { customer: ' softsmith ' }),
    line('BLANK', { customer: ' ' }),
  );
  await publishRun('SDC', 1, { usage: USAGE });
  await look();
  const orgs = () => Object.fromEntries(rows('project').map(({ code, org_id }) => [code, org_id]));
  const customer = customerId('AISMITH');
  assert.deepEqual(orgs(), { SIARAM: 1, SDC: customer, OWN: 1, SAME: 1, BLANK: 1 });
  assert.equal((await overview('OWN')).data.customer, 'SOFTSMITH');
  assert.deepEqual(
    rows('organization').map(({ name }) => name),
    ['SOFTSMITH', 'AISMITH'],
  );
  const everywhere = () => [
    ...new Set(['published_run', 'published_usage'].flatMap((table) => rows(table).map(({ org_id }) => org_id))),
  ];
  assert.deepEqual(everywhere(), [customer]);

  const fail = () => {
    throw new Error('no');
  };
  await publishList({ ...SDC, customer: 'RV Tech' });
  await look();
  const other = customerId('RV Tech');
  assert.deepEqual([orgs().SDC, everywhere()], [other, [other]]);
  assert.deepEqual(modules().dashboard.projectsOfCustomer(other), [place.idOf('SDC')]);
  modules().dashboard.onCustomerChange(fail);
  await publishList({ ...SDC, customer: 'Fourth' });
  await look();
  assert.deepEqual([orgs().SDC, everywhere(), customerId('Fourth')], [other, [other], undefined]);
});

test('RULE-DSH-08, BR-DSH-04, S08-5: without the folder RAM shows what it has with a notice, until it is back', async (t) => {
  const { publishList, publishRun, look, shown, good, folder, events } = await ramOf(t);
  const [away, isAway] = [`${folder}-away`, (to) => (to ? renameSync(folder, away) : renameSync(away, folder))];
  isAway(true);
  await look();
  assert.deepEqual(await good('/projects'), example('07_dashboard', 'listShownProjects-no-folder'));
  isAway(false);
  await publishList(SIARAM);
  await publishRun('SIARAM', 1);
  await look();
  assert.deepEqual(await shown('SIARAM'), ['RUN-003']);
  isAway(true);
  await look();
  await look();
  assert.deepEqual(await shown('SIARAM'), ['RUN-003', `${NO_FOLDER} ${BEFORE}`]);
  assert.equal(events('folder_unreachable').length, 2, 'once for each time');
  isAway(false);
  await look();
  assert.deepEqual(await shown('SIARAM'), ['RUN-003']);
  assert.equal(events('folder_back').length, 2);
  assert.equal(events('run_taken_over').length, 1);
});

test('RULE-DSH-08: a folder that does not answer costs one look, and not all that follow', async (t) => {
  const { exchangeOf, restart, look, good } = await ramOf(t);
  const real = exchangeOf('ram');
  let isSlow = true;
  const newest = (kind) => (isSlow ? new Promise(() => {}) : real.newest(kind));
  restart({ exchange: { ...real, newest } });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const looking = look();
  await new Promise((done) => setImmediate(done));
  t.mock.timers.tick(5000);
  await looking;
  assert.equal((await good('/projects')).notices.length, 1);
  isSlow = false;
});

test('RULE-DSH-08, BR-DSH-04: a file that does not answer has its notice, costs one wait, and does not hold the other projects', async (t) => {
  const { publishList, publishRun, exchangeOf, restart, look, shown } = await ramOf(t);
  await publishList(SIARAM, SDC);
  for (const code of ['SDC', 'SIARAM']) await publishRun(code, 1);
  await look();
  for (const code of ['SDC', 'SIARAM']) await publishRun(code, 2, { run: 'RUN-004' });
  const real = exchangeOf('ram');
  let isSlow = true;
  let asked = 0;
  let end;
  const read = (file, schemas) => {
    if (file.project !== 'SDC' || !isSlow) return real.read(file, schemas);
    asked += 1;
    return new Promise((done) => {
      end = done;
    });
  };
  restart({ exchange: { ...real, read } });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const soon = () => new Promise((done) => setImmediate(done));
  const looking = look();
  while (asked === 0) await soon();
  t.mock.timers.tick(30_000);
  await looking;
  await look(); // SDC fails at once, and SIARAM has its turn
  assert.equal(asked, 1);
  assert.deepEqual(await shown('SDC'), ['RUN-003', `RAM cannot look for newer records at the moment. ${BEFORE}`]);
  assert.deepEqual(await shown('SIARAM'), ['RUN-004']);
  // The late answer is not used. The next look reads the file again.
  isSlow = false;
  end();
  await soon();
  await look();
  assert.deepEqual(await shown('SDC'), ['RUN-004']);
});

test('RULE-DSH-02: a file that is gone or locked is tried again, and one problem does not hold the others', async (t) => {
  const { publishList, publishRun, exchangeOf, restart, look, shown } = await ramOf(t);
  await publishList(SIARAM, SDC);
  await publishRun('SIARAM', 1);
  await publishRun('SDC', 1);
  const real = exchangeOf('ram');
  let reason = 'missing';
  const read = (file, schemas) => {
    if (reason && file.project === 'SDC') return Promise.reject(Object.assign(new Error('x'), { reason }));
    return real.read(file, schemas);
  };
  restart({ exchange: { ...real, read } });
  await look();
  assert.deepEqual([await shown('SDC'), await shown('SIARAM')], [[null], ['RUN-003']]);
  reason = 'unreachable';
  await look();
  assert.deepEqual([await shown('SDC'), await shown('SIARAM')], [[null, NO_FOLDER], ['RUN-003']]);
  reason = undefined;
  await look();
  assert.deepEqual(await shown('SDC'), ['RUN-003']);
});

test('RULE-DSH-02, RULE-DSH-08: after the folder was lost its numbers begin again, and RAM follows', async (t) => {
  const { publishList, publishRun, put, look, shown, codes, loseFolder } = await ramOf(t);
  await publishList(SIARAM);
  await publishList(SIARAM);
  await publishRun('SIARAM', 40);
  await look();
  put('run-SIARAM-00000041.json', '{');
  await look();
  assert.equal((await shown('SIARAM')).length, 2);
  loseFolder();
  await look();
  assert.deepEqual([await codes(), await shown('SIARAM')], [['SIARAM'], ['RUN-003']]);
  await publishList(SIARAM, SDC);
  await publishRun('SIARAM', 1, { run: 'RUN-005' });
  await look();
  assert.deepEqual([await codes(), await shown('SIARAM')], [['SIARAM', 'SDC'], ['RUN-005']]);
});

test('RULE-DSH-07, S04-2: before the first person RAM takes over nothing, and afterwards everything', async (t) => {
  const { publishList, publishRun, look, rows, firstPerson, restart, shown, lines, customerId } = await ramOf(t, {
    isNew: true,
  });
  await publishList(SIARAM, SDC);
  await publishRun('SDC', 1, { usage: USAGE });
  await look();
  assert.deepEqual([rows('organization'), rows('project'), rows('published_run')], [[], [], []]);
  firstPerson();
  restart();
  await look();
  assert.deepEqual(await shown('SDC'), ['RUN-003']);
  assert.deepEqual([customerId('SOFTSMITH'), customerId('AISMITH')], [1, 2]);
  assert.deepEqual(
    lines.filter(({ level }) => level !== 'info'),
    [],
  );
});

test('S04-2: rows that point to nothing are found', async (t) => {
  const { publishList, publishRun, look, modules, change } = await ramOf(t);
  await publishList(SIARAM, SDC);
  await publishRun('SDC', 1, { usage: usageOf(1, 2) });
  await look();
  const lost = () => [...modules().dashboard.lostRows(), ...modules().usage.lostRows()];
  assert.deepEqual(lost(), []);
  change((transaction) => {
    for (const table of ['project', 'published_run', 'published_usage'])
      transaction.run(`UPDATE ${table} SET org_id = 77 WHERE org_id = 2`);
    for (const table of ['published_run', 'published_usage']) transaction.run(`UPDATE ${table} SET project_id = 88`);
  });
  assert.deepEqual(lost(), [
    { table: 'project', column: 'org_id', rows: 1 },
    { table: 'published_run', column: 'org_id', rows: 1 },
    { table: 'published_run', column: 'project_id', rows: 1 },
    { table: 'published_usage', column: 'org_id', rows: 2 },
    { table: 'published_usage', column: 'project_id', rows: 2 },
  ]);
});

test('RULE-DSH-02, RULE-DSH-03: when saving is not possible at the moment, nothing is changed and the next look tries again', async (t) => {
  const { modules, publishList, publishRun, look, shown, events } = await ramOf(t);
  let isFull = true;
  const replace = () => {
    if (isFull) throw Object.assign(new Error('database or disk is full'), { errcode: 13 });
  };
  modules().dashboard.register({ name: 'later-part', schema: {}, replace });
  await publishList(SIARAM);
  await publishRun('SIARAM', 1);
  await look();
  await look();
  assert.deepEqual(await shown('SIARAM'), [null, 'Newer records could not be read.']);
  assert.equal(events('not_taken_over').length, 1); // and not with every look
  isFull = false;
  await look();
  assert.deepEqual(await shown('SIARAM'), ['RUN-003']);
});
