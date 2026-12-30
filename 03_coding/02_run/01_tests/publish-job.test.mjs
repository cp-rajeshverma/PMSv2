// Writing a published run into the exchange folder: what happens when something goes wrong, after a restore, and when the
// server ends at any moment.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { quiet, until } from '../../00_foundation/01_tests/installation.mjs';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { lastTime } from '../../00_foundation/02_code/packages/jobs.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { CHECK, LATER, NOT_ACTIVE, publishesOf, SCHEMAS } from './publishing.mjs';
import { DOCUMENT } from './stage.mjs';

const { meera, tom } = PEOPLE;
const NOT_WRITTEN = 'This run was not published, because its file could not be written.';
const LAST = 'The file could not be written into the exchange folder, also not in the last attempt.';
const TAKEN = 'The exchange folder already has a file with this number, or with a higher one.';
const NO_JOB = 'The server ended before the file was written.';
const failures = (entries) => entries.filter(({ action }) => action === 'run_publish_fail');

test('BR-RUN-11, RULE-RUN-17: without the exchange folder the run is published, waits, and fails after the third attempt', async (t) => {
  const { accepted, save, published, outside, runJobs, wait, said, jobsOf, publishRows, ofRam, entries, lines } =
    await publishesOf(t);
  await published();
  save('A', 'Two');
  await move(outside('exchange'), outside('gone'));
  await accepted();
  for (const minutes of [1, 5]) {
    await runJobs();
    assert.deepEqual([(await said()).state, failures(entries())], ['waiting', []]);
    wait(minutes);
  }
  await runJobs();
  const { state, notices, in_ram, publish } = await said();
  assert.deepEqual([state, in_ram, publish], ['failed', true, { ok: true }]);
  assert.deepEqual(notices, [`${NOT_WRITTEN} RAM still shows it as it was published before.`]);
  const row = publishRows()[1];
  assert.deepEqual([row.state, row.content, row.written_at, row.changed_by], ['failed', null, null, null]);
  const job = jobsOf().at(-1);
  assert.deepEqual([job.status, job.attempts], ['failed', 3]);
  for (const text of [lines.join(''), job.last_error]) assert.ok(!text.includes(outside()), 'S06-4');
  await move(outside('gone'), outside('exchange'));
  assert.equal((await ofRam()).documents[0].chunks[0].text, 'One'); // RAM has the earlier data completely
  // "Try again" is a new publish with a new number.
  await published();
  const after = await said();
  assert.deepEqual([after.state, after.notices, after.changes_since], ['idle', [], 0]);
  const file = await ofRam();
  assert.deepEqual([file.sequence, file.documents[0].chunks[0].text], [3, 'Two']);
});

test('RULE-RUN-17: SIA works on while the exchange folder is away, and without RAM, which has never been there', async (t) => {
  const place = await publishesOf(t);
  const { outside, save, set, started, activate, deactivate, switched, readDocument, compare, runJobs, step } = place;
  const { accepted, said, ofRam, listNotices } = place;
  await move(outside('exchange'), outside('gone'));
  assert.equal(save('B', 'Goals').status, 'draft');
  assert.equal(set('A', 'validated').status, 'validated');
  await accepted();
  await runJobs();
  assert.equal((await said()).state, 'waiting');
  // The publish waits, and nobody else does.
  await started('Second', 'RUN-001');
  assert.equal(save('A', 'Other', { run: 'RUN-002' }).status, 'draft');
  assert.equal((await compare('RUN-001/RUN-002')).status, 200);
  await switched(activate, 'RUN-001');
  assert.equal(save('C', 'Risks').status, 'draft');
  await switched(deactivate, 'RUN-001');
  assert.equal((await readDocument('RUN-001', DOCUMENT)).body.data.chunks[2].text, 'Risks');
  assert.equal((await step('archive')).status, 200);
  assert.deepEqual(await listNotices(), [
    'This project is archived. Its runs can be read, and nothing about them changes.',
  ]);
  await move(outside('gone'), outside('exchange'));
  assert.equal(existsSync(outside('exchange', 'from-ram')), false);
  place.wait(1);
  await runJobs();
  // RAM finds it whenever it looks.
  assert.deepEqual(
    (await ofRam()).documents[0].chunks.map(({ text }) => text),
    ['One', 'Goals', null],
  );
});

test('BR-RUN-14, RULE-ACT-05: a failed publish has an entry of its own, without a person, with a reason, and never for RAM', async (t) => {
  const { accepted, outside, allAttempts, entries, get, projectId } = await publishesOf(t);
  await accepted();
  await move(outside('exchange'), outside('gone'));
  await allAttempts();
  const [entry, ...more] = failures(entries());
  assert.deepEqual(more, []);
  assert.deepEqual(
    [entry.text, entry.reason, entry.created_by, entry.role, entry.run_number, entry.project_id, entry.project_code],
    ['could not publish the run', LAST, null, null, 1, projectId('SDC'), 'SDC'],
  );
  assert.deepEqual([entry.ram_type, entry.ram_text, entry.ram_item_kind], [null, null, null]);
  const { activity } = (await get('/RUN-001')).body.data;
  assert.deepEqual([activity[0].by, activity[0].text], ['SIA', 'could not publish the run']);
});

test('BR-RUN-11: the notice about a failure says what RAM shows, also when that run is not active any more, and until the next publish', async (t) => {
  const { accepted, published, outside, allAttempts, said, save, started, activate, switched, runJobs, step } =
    await publishesOf(t);
  const breakFolder = async (work) => {
    await move(outside('exchange'), outside('gone'));
    await work();
    await allAttempts();
    await move(outside('gone'), outside('exchange'));
  };
  await breakFolder(() => accepted());
  assert.deepEqual((await said()).notices, [`${NOT_WRITTEN} RAM shows nothing of this project yet.`]);
  await accepted();
  assert.deepEqual([(await said()).notices, (await said()).state], [[], 'waiting']);
  await runJobs();
  await started('Second', 'RUN-001');
  save('A', 'Two', { run: 'RUN-002' });
  await breakFolder(() => accepted('RUN-002'));
  assert.deepEqual((await said('RUN-002')).notices, [`${NOT_WRITTEN} RAM still shows RUN-001.`]);
  assert.deepEqual([(await said('RUN-001')).state, (await said('RUN-001')).notices], ['idle', [NOT_ACTIVE]]);
  await switched(activate, 'RUN-001');
  const failed = async (...others) => {
    const { state, notices, publish } = await said('RUN-002');
    assert.deepEqual(
      [state, notices, publish.ok],
      ['failed', [...others, `${NOT_WRITTEN} RAM still shows RUN-001.`], false],
    );
  };
  await failed(NOT_ACTIVE);
  assert.deepEqual((await said('RUN-001')).notices, []); // it is active now, but the failed one was another
  assert.equal((await step('archive')).status, 200);
  await failed('This project is archived. Its runs can be read, and nothing about them changes.');
  assert.equal((await step('restore')).status, 200);
  await failed('No run is active. Documents can be read, but drafts can only be saved into an active run.');
  await switched(activate, 'RUN-001');
  save('A', 'Three');
  await published('RUN-001');
  assert.equal((await said('RUN-002')).state, 'idle');
});

test('BR-RUN-11: after a failure the same person can try again although nothing changed', async (t) => {
  const { accepted, published, outside, allAttempts, numbers } = await publishesOf(t);
  const seen = { version: 1, changes: 1, replaces: null };
  await accepted('RUN-001', seen);
  await move(outside('exchange'), outside('gone'));
  await allAttempts();
  await move(outside('gone'), outside('exchange'));
  await published('RUN-001', seen); // which is no repeat
  assert.deepEqual(numbers(), [2]);
});

test('AD-6: the number is one higher than the highest in the database and in the exchange folder', async (t) => {
  const { published, save, putLater, numbers, pathOf, publishRows } = await publishesOf(t);
  await published();
  await putLater(41);
  await putLater(77, { project: 'OTHER' });
  writeFileSync(pathOf('run-SDC-00000090.json.unfinished'), 'x');
  save('A', 'Two');
  await published();
  assert.deepEqual(
    publishRows()
      .map(({ sequence }) => sequence)
      .sort(),
    [1, 42],
  );
  assert.deepEqual(numbers().sort(), [1, 41, 42, 77]);
  await move(pathOf(), pathOf('..', 'lost')); // an empty folder does not start again with 1
  save('A', 'Three');
  await published();
  assert.deepEqual(numbers(), [43]);
});

test('AD-6: without the folder the number of the database is used, and a taken one fails at once', async (t) => {
  const place = await publishesOf(t);
  const { published, accepted, save, putLater, outside, runJobs, said, jobsOf, entries, numbers, publishRows, lines } =
    place;
  await published();
  await putLater(2, { published_by: 'Somebody' });
  save('A', 'Two');
  await move(outside('exchange'), outside('gone'));
  await accepted();
  assert.equal(publishRows()[1].sequence, 2);
  await move(outside('gone'), outside('exchange'));
  await runJobs();
  const job = jobsOf().at(-1);
  assert.deepEqual([job.status, job.attempts], ['done', 1]);
  assert.doesNotMatch(lines.join(''), /job_error_after_end/);
  assert.equal(failures(entries())[0].reason, TAKEN);
  // It does not say what RAM shows, because SIA does not know it.
  const { state, notices } = await said();
  assert.deepEqual([state, notices], ['failed', [NOT_WRITTEN, LATER]]);
  await published();
  assert.deepEqual([numbers(), (await said()).notices], [[1, 2, 3], []]);
});

test('S08-6: an exchange folder that does not answer holds up nobody for long', async (t) => {
  const { publish, exchange, runs, projects, publishRows } = await publishesOf(t);
  const { highestOfEach } = exchange;
  let answer;
  exchange.highestOfEach = () =>
    new Promise((done) => {
      answer = () => done(new Map([['SDC', 7]]));
    });
  const began = Date.now();
  assert.equal((await publish()).status, 202);
  assert.ok(Date.now() - began < 6000);
  assert.equal(publishRows()[0].sequence, 1);
  // Who comes next does not wait at all.
  const next = Date.now();
  const why = await runs.whyNoDeletion(projects.findProject('SDC'), 'SDC');
  assert.equal(why[0], 'folder_unreachable');
  assert.ok(Date.now() - next < 1000);
  answer(); // late, and it still counts
  await new Promise((done) => setImmediate(done));
  exchange.highestOfEach = highestOfEach;
  assert.equal(publishRows().length, 1);
});

test('BR-RUN-11: a publish that waits without an open job fails at the next start, and every night', async (t) => {
  for (const [name, spoil] of [
    [
      'failed',
      "UPDATE job SET status = 'failed', ended_at = 'x', next_attempt_at = NULL, last_error = 'x' WHERE id = ?",
    ],
    ['done', "UPDATE job SET status = 'done', ended_at = 'x', next_attempt_at = NULL WHERE id = ?"],
    ['removed after 30 days', 'DELETE FROM job WHERE id = ?'],
  ]) {
    const { accepted, change, jobsOf, runJobs, said, entries, names, publishRows, published } = await publishesOf(t);
    await accepted();
    change((transaction) => transaction.run(spoil, [jobsOf()[0].id]));
    await runJobs();
    assert.deepEqual([(await said()).state, names()], ['failed', []], name);
    assert.deepEqual(
      failures(entries()).map(({ reason, created_by }) => [reason, created_by]),
      [[NO_JOB, null]],
    );
    assert.equal(publishRows()[0].content, null);
    await runJobs();
    assert.equal(failures(entries()).length, 1);
    await published();
    assert.equal((await said()).state, 'idle');
  }
});

test('BR-RUN-11: a publish whose job still waits is not marked as failed at a start', async (t) => {
  const { accepted, outside, runJobs, said, entries } = await publishesOf(t);
  await accepted();
  await move(outside('exchange'), outside('gone'));
  await runJobs();
  await runJobs();
  assert.deepEqual([(await said()).state, failures(entries())], ['waiting', []]);
});

test('AD-10: SIA looks at 05:00 every night, and at each start', async (t) => {
  const { runJobs, jobsOf, now, wait, published, putLater, said, jobs, change, database } = await publishesOf(t);
  await published();
  const count = () => jobsOf(CHECK).length;
  const before = count();
  await putLater(5);
  await runJobs(); // a start on the same day
  assert.deepEqual([count(), (await said()).notices], [before + 1, [LATER]]);
  // From here on SIA runs all the time. Another job that starts makes it look at what is due.
  const something = async () => {
    change((transaction) => jobs.start(transaction, 'run_file_check'));
    await until(() => !database.all('SELECT status FROM job').some(({ status }) => status !== 'done'));
  };
  jobs.open();
  await something();
  const next = new Date(lastTime(5, now()));
  next.setDate(next.getDate() + 1);
  wait((next - now()) / 60_000 - 1); // 04:59
  await something();
  assert.equal(count(), before + 2); // only the second start
  wait(1);
  await something();
  assert.equal(count(), before + 3);
  await jobs.close({ seconds: 1 });
});

test('RULE-RUN-18, RULE-RUN-15: after a restore the list and every run say that RAM may show a later publish, until the next one is written', async (t) => {
  const place = await publishesOf(t, { count: 2 });
  const { published, putLater, runJobs, said, listNotices, accepted, publish, numbers, everything, refused } = place;
  await published();
  await putLater(6, { published_by: 'Somebody' });
  assert.deepEqual([await listNotices(), (await said('RUN-001')).notices], [[], [NOT_ACTIVE]]);
  await runJobs(); // the next start
  assert.deepEqual(await listNotices(), [LATER]);
  for (const by of [meera, tom]) {
    assert.deepEqual((await said('RUN-001', { by })).notices, [NOT_ACTIVE, LATER]);
    assert.deepEqual((await said('RUN-002', { by })).notices, [LATER]);
  }
  // The same person can publish the same run again, although nothing has changed since.
  assert.deepEqual((await said('RUN-002')).publish, { ok: true });
  const seen = { version: 1, changes: 1, replaces: 'RUN-002' };
  await accepted('RUN-002', seen);
  assert.deepEqual([await listNotices(), (await said('RUN-001')).notices], [[], [NOT_ACTIVE]]); // it is on its way
  const before = everything();
  assert.equal((await publish('RUN-002', seen)).status, 202); // a repeat, while it waits
  assert.deepEqual(everything(), before);
  await runJobs();
  assert.deepEqual([numbers(), await listNotices(), (await said('RUN-002')).notices], [[1, 6, 7], [], []]);
  assert.equal((await refused(() => publish('RUN-002', { ...seen, by: meera })))[1], 'RULE-RUN-15');
  await runJobs();
  assert.deepEqual(await listNotices(), []);
});

test('RULE-RUN-18: when publishing again fails, the notice comes back', async (t) => {
  const { published, accepted, putLater, runJobs, said, exchange, allAttempts } = await publishesOf(t);
  await published();
  await putLater(6);
  await runJobs();
  await accepted();
  const { write } = exchange;
  exchange.write = async (content, schemas) => {
    if (content.kind === 'run') throw new Error('the disk is full');
    return write(content, schemas);
  };
  await allAttempts();
  assert.deepEqual((await said()).notices, [NOT_WRITTEN, LATER]);
});

test('RULE-RUN-18: a project without any known publish says so too, and another project does not', async (t) => {
  const { published, putLater, runJobs, listNotices, create, approve, person, get } = await publishesOf(t);
  create({ code: 'OTHER', title: 'Other' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await published();
  await putLater(3, { project: 'OTHER' });
  await runJobs();
  assert.deepEqual(await listNotices(), []);
  assert.deepEqual(
    (await get('', { by: meera, code: 'OTHER' })).body.notices.map(({ kind, text }) => [kind, text]),
    [['warn', LATER]],
  );
});

test('RULE-RUN-18: before a deletion SIA looks into the folder at that moment, and says why nothing can be deleted', async (t) => {
  const { published, putLater, runs, projects, outside, accepted, save, runJobs, listNotices } = await publishesOf(t);
  const why = () => runs.whyNoDeletion(projects.findProject('SDC'), 'SDC');
  assert.equal(await why(), undefined);
  save('A', 'Two');
  await accepted();
  const onItsWay = ['publish_on_its_way', 'RUN-001 is being published. Delete the run after that.'];
  assert.deepEqual(await why(), onItsWay);
  await runJobs();
  assert.equal(await why(), undefined);
  await move(outside('exchange'), outside('gone'));
  assert.equal((await why())[0], 'folder_unreachable');
  await move(outside('gone'), outside('exchange'));
  await putLater(9);
  assert.deepEqual(await why(), ['RULE-RUN-18', `${LATER} Until then no run can be deleted.`]);
  assert.deepEqual(await listNotices(), [LATER]); // what was found now is said everywhere
  await published();
  assert.equal(await why(), undefined);
});

/** What a stop of the server leaves: the job runs in the database, but nowhere else. */
const killed = (change) =>
  change((transaction) =>
    transaction.run(
      "UPDATE job SET status = 'running', next_attempt_at = NULL, ended_at = NULL WHERE kind = 'run_publish'",
    ),
  );

test('BR-RUN-11, AD-10: a stop after the file was written, and before SIA noted it, is repaired by the next start', async (t) => {
  const { accepted, exchange, change, runJobs, said, names, ofRam, publishRows, entries } = await publishesOf(t);
  await accepted();
  const { write } = exchange;
  exchange.write = async (...given) => {
    await write(...given);
    if (given[0].kind === 'run') throw new Error('the server ended');
  };
  await runJobs();
  assert.deepEqual([names(), publishRows()[0].state], [['run-SDC-00000001.json'], 'waiting']);
  killed(change);
  exchange.write = write;
  const file = await ofRam();
  await runJobs();
  assert.deepEqual([names(), publishRows()[0].state], [['run-SDC-00000001.json'], 'written']);
  assert.deepEqual([await ofRam(), (await said()).notices, failures(entries())], [file, [], []]);
  // The same when SIA noted it already, and only the job could not say so.
  killed(change);
  await runJobs();
  assert.deepEqual([publishRows()[0].state, failures(entries())], ['written', []]);
});

test('BR-RUN-11: a file that was written in the last attempt without SIA noting it gives both notices', async (t) => {
  const { accepted, exchange, allAttempts, said, names, published, numbers } = await publishesOf(t);
  await accepted();
  const { write, highestOfEach } = exchange;
  // The look at the start comes too early to find the file, so the one after the failure has to.
  exchange.highestOfEach = async () => {
    throw new Error('too early');
  };
  let attempts = 0;
  exchange.write = async (...given) => {
    if (given[0].kind !== 'run') return write(...given);
    attempts += 1;
    if (attempts < 3) throw new Error('away');
    await write(...given);
    exchange.highestOfEach = highestOfEach;
    throw new Error('the folder went away');
  };
  await allAttempts();
  assert.equal(names().length, 1);
  assert.deepEqual((await said()).notices, [NOT_WRITTEN, LATER]);
  exchange.write = write;
  await published();
  assert.deepEqual([numbers(), (await said()).notices], [[1, 2], []]);
});

const PATIENCE = { timeout: 150_000 }; // it starts SIA six times, and starting a program can be slow
test(
  'BR-RUN-11, S08-3: SIA is killed at any moment of a publish: no half file, and the next start ends right',
  PATIENCE,
  async (t) => {
    const { accepted, save, set, database, backupFolder, publishRows, jobsOf } = await publishesOf(t);
    // Large, so that writing takes time.
    set('A', 'validated');
    for (const chunk of ['A', 'B', 'C']) save(chunk, `${chunk}${'long text '.repeat(150_000)}`);
    await accepted();
    const content = publishRows()[0].content;
    assert.equal(jobsOf()[0].status, 'waiting');
    const name = await database.backup('copy');
    const file = 'run-SDC-00000001.json';
    /** Ends the process as soon as it is there, without telling it. */
    const kill = async (env, isTime) => {
      const sia = start('sia', env);
      await isTime(sia, join(env.EXCHANGE_DIR, 'from-sia'));
      sia.child.kill('SIGKILL');
      await sia.ended;
    };
    const appears = async (folder, ...wanted) => {
      while (!readdirSync(folder).some((one) => wanted.includes(one))) await new Promise((done) => setImmediate(done));
    };
    const moments = {
      'the job has started': (sia) => sia.line('job_started', { kind: 'run_publish' }),
      'the file is being written': async (sia, folder) => {
        await sia.line('started');
        await appears(folder, `${file}.unfinished`, file);
      },
      'the file has its name': async (sia, folder) => {
        await sia.line('started');
        await appears(folder, file);
      },
    };
    await Promise.all(
      Object.entries(moments).map(async ([moment, isTime]) => {
        const env = settings(t, 'sia');
        writeFileSync(env.DATABASE_FILE, readFileSync(join(backupFolder, name)));
        await kill(env, isTime);
        const folder = join(env.EXCHANGE_DIR, 'from-sia');
        const files = () => readdirSync(folder).filter((one) => one.startsWith('run-'));
        const isWhole = () => readFileSync(join(folder, file), 'utf8') === content;
        // RAM looks only at complete names. Such a file is whole, or not there.
        if (files().includes(file)) assert.ok(isWhole(), moment);
        const sia = start('sia', env);
        await sia.line('job_done', { kind: 'run_publish' });
        assert.deepEqual(files(), [file], moment);
        assert.ok(isWhole(), moment);
        assert.equal(sia.lines.filter(({ event }) => event === 'publish_failed').length, 0, moment);
        sia.child.send('stop');
        assert.equal(await sia.ended, 0);
      }),
    );
  },
);

test('AD-10: a stop of the server during the last attempt is no failure', async (t) => {
  const { accepted, exchange, jobs, runJobs, wait, publishRows, jobsOf, entries } = await publishesOf(t);
  await accepted();
  const { write } = exchange;
  exchange.write = async () => {
    throw new Error('away');
  };
  for (const minutes of [1, 5]) {
    await runJobs();
    wait(minutes);
  }
  let end;
  const isWriting = new Promise((begun) => {
    exchange.write = (...given) =>
      given[0].kind !== 'run'
        ? write(...given)
        : new Promise((_, stop) => {
            end = stop;
            begun();
          });
  });
  jobs.open();
  await isWriting;
  await jobs.close({ seconds: 0.01 });
  exchange.highestOfEach = async () => new Map(); // answers at once, so nothing is left to wait for below
  end(new Error('cut off'));
  await quiet();
  assert.deepEqual([publishRows()[0].state, jobsOf()[0].status, failures(entries())], ['waiting', 'waiting', []]);
});

test('AD-10: a stop while SIA looks into the folder after the last attempt is no failure either', async (t) => {
  const { accepted, exchange, jobs, runJobs, wait, publishRows, jobsOf, entries } = await publishesOf(t);
  await accepted();
  const { write } = exchange;
  exchange.write = async (...given) => {
    if (given[0].kind !== 'run') return write(...given);
    throw new Error('away');
  };
  for (const minutes of [1, 5]) {
    await runJobs();
    wait(minutes);
  }
  let answer;
  const isLooking = new Promise((begun) => {
    exchange.highestOfEach = () =>
      new Promise((done) => {
        answer = done;
        begun();
      });
  });
  jobs.open();
  await isLooking;
  await jobs.close({ seconds: 0.01 });
  answer(new Map());
  await quiet();
  assert.deepEqual([publishRows()[0].state, jobsOf()[0].status, failures(entries())], ['waiting', 'waiting', []]);
});

test('S03-10: content that does not fit the contract fails at once, and only the log says what is wrong', async (t) => {
  const { change, accepted, runJobs, said, jobsOf, names, entries, lines } = await publishesOf(t);
  await accepted();
  const wrong = "UPDATE run_publish SET content = json_set(content, '$.documents[0].stage', 12)";
  change((transaction) => transaction.run(wrong));
  await runJobs();
  assert.deepEqual([(await said()).state, jobsOf()[0].attempts, names()], ['failed', 1, []]);
  assert.deepEqual(
    failures(entries()).map(({ reason }) => reason),
    ['The content does not fit what RAM can read.'],
  );
  assert.match(lines.join(''), /"publish_failed".*\/documents\/0\/stage must be <= 8/);
});

test('AD-11: a half of the exchange folder that is a link gets nothing, and the publish fails', async (t) => {
  const { accepted, outside, allAttempts, said } = await publishesOf(t);
  mkdirSync(outside('elsewhere'));
  symlinkSync(outside('elsewhere'), outside('exchange', 'from-sia'), 'junction');
  await accepted();
  await allAttempts();
  assert.deepEqual([(await said()).state, readdirSync(outside('elsewhere'))], ['failed', []]);
});

test('S08-2: when the state cannot be saved after writing, the next attempt finds the same file', async (t) => {
  const { accepted, database, runJobs, wait, publishRows, numbers, ofRam } = await publishesOf(t);
  await accepted();
  const { housekeeping } = database;
  let isFull = true;
  database.housekeeping = (work) =>
    housekeeping((transaction) => {
      const { run } = transaction;
      return work({
        ...transaction,
        run: (sql, values) => {
          if (isFull && sql.includes("state = 'written'")) throw new Error('the disk is full');
          return run(sql, values);
        },
      });
    });
  await runJobs();
  assert.deepEqual([publishRows()[0].state, numbers()], ['waiting', [1]]);
  isFull = false;
  wait(1);
  await runJobs();
  assert.deepEqual([publishRows()[0].state, numbers()], ['written', [1]]);
  assert.ok(SCHEMAS[1] && (await ofRam()));
});
