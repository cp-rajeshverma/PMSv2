// What a module that is built later adds to a published run. The one here is only in this test and never in a build.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { laterModules } from '../02_code/sia/server/later-modules.mjs';
import { publishParts } from '../02_code/sia/server/publish-parts.mjs';
import { NOT_ACTIVE, publishesOf } from './publishing.mjs';

const SCHEMA = {
  type: 'object',
  required: ['notes'],
  additionalProperties: false,
  properties: { notes: { type: 'array', items: { type: 'string' } } },
};
/** What the run module adds itself, and 06_usage for a project without usage. */
const OWN = { 'open-questions': { questions: [] }, usage: { entries: [], other_runs: null } };
const NOTICE = 'RAM has no new notes, because they could not be read.';
const part = (more) => ({ name: 'notes', schema: SCHEMA, freeze: () => ({ notes: ['frozen'] }), ...more });
const slow = (complete, more) => part({ complete, notice: NOTICE, ...more });

test('S01-4: a part of a later module is frozen with the run, after the entry, and knows the earlier publishes', async (t) => {
  const { runs, published, save, started, accepted, outside, allAttempts, ofRam, projectId } = await publishesOf(t);
  const got = [];
  runs.register({
    publish: part({
      freeze(transaction, publish) {
        const { text } = transaction.get('SELECT text FROM activity ORDER BY id DESC LIMIT 1');
        got.push(publish);
        return { notes: [text] };
      },
    }),
  });
  await published();
  assert.deepEqual((await ofRam()).parts, { ...OWN, notes: { notes: ['published the run'] } });
  await move(outside('exchange'), outside('gone'));
  save('A', 'Two');
  await accepted(); // number 2, which fails, so RAM never shows it
  await allAttempts();
  await move(outside('gone'), outside('exchange'));
  await started('Second', 'RUN-001');
  save('A', 'Other', { run: 'RUN-002' });
  await published('RUN-002');
  save('A', 'More', { run: 'RUN-002' });
  await published('RUN-002');
  const project = { id: projectId('SDC'), org_id: 2, code: 'SDC' };
  assert.deepEqual(
    got.map(({ at: _at, ...publish }) => ({ ...publish, earlier: publish.earlier.map((one) => ({ ...one })) })),
    [
      { sequence: 1, project, run: 1, earlier: [] },
      { sequence: 2, project, run: 1, earlier: [{ run: 1, sequence: 1 }] },
      { sequence: 3, project, run: 2, earlier: [{ run: 1, sequence: 1 }] },
      {
        ...{ sequence: 4, project, run: 2 },
        earlier: [
          { run: 1, sequence: 1 },
          { run: 2, sequence: 3 },
        ],
      },
    ],
  );
  assert.ok(got.every(({ at }) => /^2026-12-27T.*Z$/.test(at)));
});

test('BR-RUN-11: a part that cannot be frozen, or does not fit its schema, publishes nothing', async (t) => {
  for (const freeze of [
    () => ({ notes: [7] }),
    () => undefined,
    () => {
      throw new Error('broken');
    },
  ]) {
    const { runs, publish, everything, lines } = await publishesOf(t);
    runs.register({ publish: part({ freeze }) });
    const before = everything();
    assert.equal((await publish()).status, 500);
    assert.deepEqual(everything(), before);
    assert.match(lines.join(''), /does not fit its schema|broken/);
  }
});

test('AD-10: the second step of a part runs in the job, before the file is written', async (t) => {
  const { runs, accepted, runJobs, ofRam, said, publishRows } = await publishesOf(t);
  const got = [];
  runs.register({
    publish: slow(async (publish, frozen) => {
      got.push([publish.sequence, publish.run, publish.project.code, publish.earlier]);
      return { notes: [...frozen.notes, 'read'] };
    }),
  });
  await accepted();
  assert.deepEqual([got, publishRows()[0].parts_missing], [[], null]); // nobody waited for it
  await runJobs();
  assert.deepEqual(got, [[1, 1, 'SDC', []]]);
  assert.deepEqual((await ofRam()).parts, { ...OWN, notes: { notes: ['frozen', 'read'] } });
  assert.deepEqual((await said()).notices, []);
});

test('BR-RUN-11: when the second step fails, the file is written without its result, and the run says so while RAM shows it', async (t) => {
  for (const [name, complete, seconds] of [
    [
      'throws after it changed something',
      (_publish, frozen) => {
        frozen.notes.push('half');
        throw new Error('no repository');
      },
    ],
    ['gives something wrong', async () => ({ notes: 7 })],
    ['never ends', () => new Promise(() => {}), 0.01],
  ]) {
    const { runs, published, ofRam, said, save, started, lines, publishRows } = await publishesOf(t);
    let work = complete;
    runs.register({ publish: slow((...given) => work(...given), { seconds }) });
    await published();
    assert.deepEqual((await ofRam()).parts, { ...OWN, notes: { notes: ['frozen'] } }, name);
    assert.deepEqual([(await said()).notices, (await said()).state], [[NOTICE], 'idle'], name);
    assert.deepEqual([publishRows()[0].parts_missing, publishRows()[0].content], ['["notes"]', null]);
    assert.match(lines.join(''), /"publish_part_failed","part":"notes"/);
    await started('Second', 'RUN-001');
    assert.deepEqual((await said('RUN-002')).notices, []); // it is about the run that RAM shows
    work = async (_publish, frozen) => frozen;
    save('A', 'Two', { run: 'RUN-002' });
    await published('RUN-002');
    assert.deepEqual((await said('RUN-001')).notices, [NOT_ACTIVE], name);
    assert.deepEqual((await said('RUN-002')).notices, [], name);
  }
});

test('AD-10: a stop after the second step writes the same content again, although the step would give another one now', async (t) => {
  const { runs, accepted, exchange, runJobs, wait, ofRam, publishRows, numbers } = await publishesOf(t);
  let count = 0;
  runs.register({
    publish: slow(async () => {
      count += 1;
      return { notes: [`attempt ${count}`] };
    }),
  });
  await accepted();
  const { write } = exchange;
  exchange.write = async (...given) => {
    await write(...given);
    if (given[0].kind === 'run') throw new Error('the server ended');
  };
  await runJobs();
  exchange.write = write;
  wait(1);
  await runJobs();
  assert.deepEqual([publishRows()[0].state, numbers(), count], ['written', [1], 1]);
  assert.deepEqual((await ofRam()).parts.notes, { notes: ['attempt 1'] });
});

test('AD-10: a stop during the second step is no failure of it', async (t) => {
  const { runs, accepted, jobs, publishRows, jobsOf, names, lines } = await publishesOf(t);
  let begun;
  const began = new Promise((done) => {
    begun = done;
  });
  runs.register({
    publish: slow(async (_publish, _frozen, { signal }) => {
      begun();
      return new Promise((_, stop) => signal.addEventListener('abort', () => stop(new Error('stopped'))));
    }),
  });
  await accepted();
  jobs.open();
  await began;
  await jobs.close({ seconds: 0.01 });
  await new Promise((done) => setImmediate(done));
  // The next start does the step again.
  const [{ state, parts_missing, content }] = publishRows();
  assert.deepEqual([state, parts_missing, names(), jobsOf()[0].status], ['waiting', null, [], 'waiting']);
  assert.ok(content);
  assert.doesNotMatch(lines.join(''), /publish_part_failed/);
});

test('AD-10: a second step that takes too long is told to stop', async (t) => {
  const { runs, published, said } = await publishesOf(t);
  let given;
  const never = (_publish, _frozen, { signal }) => {
    given = signal;
    return new Promise(() => {});
  };
  runs.register({ publish: slow(never, { seconds: 0.01 }) });
  await published();
  assert.deepEqual([given.aborted, (await said()).notices], [true, [NOTICE]]);
});

test('S01-4: only a complete part can be registered, and only once', () => {
  const refused = (given, message) => {
    const later = laterModules({ parts: publishParts({}) });
    later.register({ publish: part({ name: 'other' }) });
    assert.throws(() => later.register(given), message);
  };
  refused({ publish: part({ name: 'other' }) }, /registered twice/);
  refused({ publish: part({ name: 'Notes 1' }) }, /cannot have the name/);
  refused({ publish: part({ freeze: undefined }) }, /no "freeze"/);
  refused({ publish: part({ complete: () => {} }) }, /"complete" and "notice" together/);
  refused({ publish: part({ notice: NOTICE }) }, /"complete" and "notice" together/);
  refused({ publish: part({ schema: { type: 'nothing' } }) }, /schema/);
  refused({ publish: part(), tokens: () => {} }, /"tokens"/);
  refused({}, /Nothing can be registered/);
});
