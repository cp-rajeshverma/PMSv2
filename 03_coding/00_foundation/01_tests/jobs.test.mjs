import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createJobs, lastTime } from '../02_code/packages/jobs.mjs';
import { installation, quiet, until } from './installation.mjs';

const MINUTE = 60_000;

/** An installation with jobs. Time passes only with "wait", for the clock and for the timers. */
async function place(t, start) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const at = installation(t, start);
  const database = await at.open();
  const jobsWith = (...kinds) => {
    const jobs = createJobs({ database, now: at.now, log: at.log });
    for (const kind of kinds) jobs.declare(kind);
    return jobs;
  };
  const wait = async (minutes) => {
    at.later(minutes);
    t.mock.timers.tick(minutes * MINUTE);
    await quiet();
  };
  const rows = () => database.all('SELECT * FROM job ORDER BY id').map((row) => ({ ...row }));
  const add = (jobs, kind, input) => database.housekeeping((transaction) => jobs.start(transaction, kind, input));
  const states = () => rows().map((row) => row.status);
  return { ...at, at, database, jobsWith, wait, rows, add, states };
}
/** Leaves a job as a server leaves it that was killed. */
const killed = (database, { repeatable = 1, attempts = 1, most = 3, kind = 'mail' } = {}) =>
  database.housekeeping((transaction) =>
    transaction.run(
      `INSERT INTO job (kind, input, status, attempts, most_attempts, repeatable, created_at, started_at)
       VALUES (?, '{}', 'running', ?, ?, ?, '2026-12-27T09:00:00Z', '2026-12-27T09:00:00Z')`,
      [kind, attempts, most, repeatable],
    ),
  );
const hanging = () => new Promise(() => {});

test('AD-10: a job runs after the change that started it, with its input', async (t) => {
  const { database, jobsWith, states, rows } = await place(t);
  const got = [];
  const jobs = jobsWith({ kind: 'mail', run: ({ input }) => got.push(input) });
  jobs.open();
  database.change((transaction) => {
    jobs.start(transaction, 'mail', { invitation: 7 });
    transaction.entryWritten();
    assert.deepEqual(got, []); // the request that starts it does not wait for it
  });
  await until(() => states()[0] === 'done');
  assert.deepEqual(got, [{ invitation: 7 }]);
  const [{ attempts, last_error, created_at, started_at, ended_at }] = rows();
  assert.equal(attempts, 1);
  assert.equal(last_error, null);
  assert.deepEqual([created_at, started_at, ended_at], Array(3).fill('2026-12-27T10:00:00Z'));
});

test('AD-10: a change that is taken back takes its job with it', async (t) => {
  const { database, jobsWith, rows } = await place(t);
  const jobs = jobsWith({ kind: 'mail', run: () => assert.fail('it ran') });
  jobs.open();
  const failing = (transaction) => {
    jobs.start(transaction, 'mail');
    throw new Error('rule not met');
  };
  assert.throws(() => database.change(failing), /rule not met/);
  await quiet();
  assert.deepEqual(rows(), []);
});

test('S08-2: a repeat waits longer each time and stops after the agreed number', async (t) => {
  const { jobsWith, add, wait, rows, states } = await place(t);
  let runs = 0;
  const jobs = jobsWith({
    kind: 'mail',
    run: async () => {
      runs++;
      throw new Error(`no answer ${runs}`);
    },
  });
  jobs.open();
  add(jobs, 'mail');
  await until(() => rows()[0].last_error === 'no answer 1');
  assert.equal(rows()[0].next_attempt_at, '2026-12-27T10:01:00Z');
  await wait(0.5);
  assert.equal(runs, 1);
  await wait(0.5);
  assert.equal(runs, 2);
  assert.equal(rows()[0].next_attempt_at, '2026-12-27T10:06:00Z');
  await wait(4);
  assert.equal(runs, 2);
  await wait(1);
  assert.equal(runs, 3);
  assert.deepEqual(states(), ['failed']);
  assert.equal(rows()[0].last_error, 'no answer 3');
  await wait(600);
  assert.equal(runs, 3);
});

test('S08-2: a kind has its own waits, and they become longer', async (t) => {
  const { jobsWith, add, states, wait } = await place(t);
  const failing = () => Promise.reject(new Error('no'));
  const jobs = jobsWith({ kind: 'once', waits: [], run: failing }, { kind: 'twice', waits: [2], run: failing });
  jobs.open();
  add(jobs, 'once');
  add(jobs, 'twice');
  await until(() => states()[0] === 'failed');
  await wait(2);
  assert.deepEqual(states(), ['failed', 'failed']);
  for (const waits of [[5, 5], [5, 1], [0]]) {
    assert.throws(() => jobs.declare({ kind: 'wrong', waits, run: failing }), /S08-2/, JSON.stringify(waits));
  }
  assert.throws(() => jobs.declare({ kind: 'once', run: failing }), /twice/);
  for (const kind of [undefined, '']) assert.throws(() => jobs.declare({ kind, run: failing }), /no name/);
  assert.throws(() => add(jobs, 'unknown'), /unknown.*not declared/);
});

test('S06-5: start, end, attempts and last error are in the log, and the input is not', async (t) => {
  const { jobsWith, add, wait, lines } = await place(t);
  let runs = 0;
  const run = () => {
    runs++;
    if (runs < 3) throw new Error('mail server away');
  };
  const jobs = jobsWith({ kind: 'mail', run }, { kind: 'bad', waits: [], run: () => Promise.reject(new Error('no')) });
  jobs.open();
  add(jobs, 'mail', { secret: 'asha@example.com' });
  await quiet();
  await wait(1);
  await wait(5);
  const seen = (level, event, attempt, more = {}) => ({ level, event, job: 1, kind: 'mail', attempt, ...more });
  const withoutTime = lines
    .filter((line) => line.job)
    .map(({ duration, ...line }) => {
      assert.equal(line.event === 'job_started', duration === undefined, 'every end has a duration');
      return line;
    });
  const error = 'mail server away';
  assert.deepEqual(withoutTime, [
    seen('info', 'job_started', 1),
    seen('warn', 'job_repeats', 1, { error, next: '2026-12-27T10:01:00Z' }),
    seen('info', 'job_started', 2),
    seen('warn', 'job_repeats', 2, { error, next: '2026-12-27T10:06:00Z' }),
    seen('info', 'job_started', 3),
    seen('info', 'job_done', 3),
  ]);
  add(jobs, 'bad');
  await quiet();
  const { duration, ...last } = lines.at(-1);
  assert.deepEqual(last, { level: 'error', event: 'job_failed', job: 2, kind: 'bad', attempt: 1, error: 'no' });
  assert.equal(JSON.stringify(lines).includes('asha'), false);
});

test('AD-10: after a restart open jobs continue, also one that was running', async (t) => {
  const { database, jobsWith, add, states, rows } = await place(t);
  const before = jobsWith({ kind: 'mail', run: () => {} });
  add(before, 'mail'); // was never opened: the server ended before it could run
  killed(database, { kind: 'list' });
  const ran = [];
  const jobs = jobsWith(
    { kind: 'mail', run: () => ran.push('mail') },
    { kind: 'list', run: ({ attempt }) => ran.push(attempt) },
  );
  jobs.open();
  await until(() => states().every((status) => status === 'done'));
  assert.deepEqual(ran.toSorted(), [2, 'mail']);
  assert.equal(rows()[1].attempts, 2);
});

test('AD-10: a job that may not be repeated is failed after a restart, but only if it was running', async (t) => {
  const { database, jobsWith, add, states, rows, events } = await place(t);
  killed(database, { kind: 'model', repeatable: 0 });
  let runs = 0;
  const jobs = jobsWith({ kind: 'model', repeatable: false, run: () => runs++ });
  add(jobs, 'model');
  jobs.open();
  await until(() => states()[1] === 'done');
  assert.equal(runs, 1);
  assert.equal(states()[0], 'failed');
  assert.match(rows()[0].last_error, /server ended/);
  assert.equal(events('job_failed')[0].job, 1);
});

test('AD-10: after an error a job that may not be repeated still gets its further attempts', async (t) => {
  const { jobsWith, add, wait, states } = await place(t);
  let runs = 0;
  const run = () => {
    runs++;
    if (runs === 1) throw new Error('busy');
  };
  const jobs = jobsWith({ kind: 'model', repeatable: false, run });
  jobs.open();
  add(jobs, 'model');
  await quiet();
  await wait(1);
  assert.deepEqual(states(), ['done']);
});

test('a job that ends the server every time is not started forever', async (t) => {
  const { database, jobsWith, rows } = await place(t);
  killed(database, { attempts: 3, most: 3 });
  jobsWith({ kind: 'mail', run: () => assert.fail('it ran') }).open();
  await quiet();
  assert.equal(rows()[0].status, 'failed');
  assert.match(rows()[0].last_error, /server ended/);
});

test('a job of a kind that this build does not have is failed, and says so', async (t) => {
  const { database, jobsWith, rows, events } = await place(t);
  killed(database, { kind: 'gone' });
  jobsWith().open();
  await quiet();
  assert.equal(rows()[0].status, 'failed');
  assert.match(rows()[0].last_error, /gone/);
  assert.equal(events('job_failed').length, 1);
});

test('AD-8: a job writes its change and its end together, so a repeat never writes it twice', async (t) => {
  const { database, jobsWith, add, states } = await place(t);
  const key = `INSERT INTO request_key (user_id, request_key, route, content_hash, status, answer, created_at)
    VALUES (1, 'k', 'r', '${'a'.repeat(64)}', 200, '{}', '2026-12-27T10:00:00Z')`;
  const seen = [];
  const run = ({ change }) => {
    change((transaction) => {
      transaction.run(key);
      transaction.entryWritten();
      seen.push(transaction.get('SELECT status FROM job').status);
    });
    seen.push(states()[0]); // before the job itself has come back
    assert.throws(() => change(() => {}), /once/);
  };
  const jobs = jobsWith({ kind: 'list', run });
  jobs.open();
  add(jobs, 'list');
  await until(() => seen.length === 2);
  await quiet();
  assert.deepEqual(seen, ['running', 'done']);
  assert.deepEqual(states(), ['done']);
  assert.equal(database.all('SELECT id FROM request_key').length, 1);
});

test('AD-8: a change of a job without an entry is taken back, and the job is not done', async (t) => {
  const { jobsWith, add, rows } = await place(t);
  const jobs = jobsWith({ kind: 'list', waits: [], run: ({ change }) => change(() => {}) });
  jobs.open();
  add(jobs, 'list');
  await until(() => rows()[0].status === 'failed');
  assert.match(rows()[0].last_error, /AD-8/);
});

test('an error after the change of a job is in the log. The job stays done', async (t) => {
  const { jobsWith, add, events, states } = await place(t);
  const run = ({ change }) => {
    change((transaction) => transaction.entryWritten());
    throw new Error('too late');
  };
  const jobs = jobsWith({ kind: 'list', run });
  jobs.open();
  add(jobs, 'list');
  await until(() => events('job_error_after_end').length === 1);
  assert.equal(events('job_error_after_end')[0].level, 'error');
  assert.deepEqual(states(), ['done']);
});

test('jobs of one kind run one after the other, different kinds side by side', async (t) => {
  const { jobsWith, add, states } = await place(t);
  const ends = [];
  const slow = () => new Promise((end) => ends.push(end));
  const jobs = jobsWith({ kind: 'list', run: slow }, { kind: 'mail', run: () => {} });
  jobs.open();
  for (const kind of ['list', 'list', 'mail', 'mail']) add(jobs, kind);
  await until(() => states()[3] === 'done');
  assert.deepEqual(states(), ['running', 'waiting', 'done', 'done']);
  ends[0]();
  await until(() => ends.length === 2);
  assert.deepEqual(states(), ['done', 'running', 'done', 'done']);
});

test('S08-4: a stop lets running jobs finish and starts no new ones', async (t) => {
  const { jobsWith, add, states } = await place(t);
  let end;
  const jobs = jobsWith({ kind: 'list', run: () => new Promise((done) => (end = done)) });
  jobs.open();
  add(jobs, 'list');
  add(jobs, 'list');
  await until(() => end);
  const closed = jobs.close({ seconds: 10 });
  end();
  await closed;
  await quiet();
  assert.deepEqual(states(), ['done', 'waiting']);
});

test('S08-4: a job that takes too long goes back to waiting without losing an attempt, or is failed', async (t) => {
  const { jobsWith, add, rows, states, events } = await place(t);
  let signal;
  let late;
  const jobs = jobsWith(
    {
      kind: 'list',
      run: (job) => {
        ({ signal } = job);
        late = () => job.change((transaction) => transaction.entryWritten());
        return hanging();
      },
    },
    { kind: 'model', repeatable: false, run: hanging },
  );
  jobs.open();
  add(jobs, 'list');
  add(jobs, 'model');
  await until(() => states().every((status) => status === 'running'));
  const closed = jobs.close({ seconds: 10 });
  await quiet();
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(10_000);
  await closed;
  assert.equal(signal.aborted, true);
  assert.deepEqual(states(), ['waiting', 'failed']);
  assert.equal(rows()[0].attempts, 0);
  assert.match(rows()[1].last_error, /server was stopped/);
  assert.equal(events('job_cut_off').length, 1);
  assert.equal(events('job_failed').length, 1);
  assert.throws(late, /ended/); // what still goes on cannot save anything
  assert.deepEqual(states(), ['waiting', 'failed']);
});

test('S08-2: when the server ends because of an error, the attempt counts, so a job cannot do that forever', async (t) => {
  const { jobsWith, add, rows } = await place(t);
  let runs = 0;
  const kind = {
    kind: 'list',
    run: () => {
      runs++;
      return hanging();
    },
  };
  add(jobsWith(kind), 'list');
  for (let start = 1; start <= 5; start++) {
    const jobs = jobsWith(kind);
    jobs.open();
    await quiet();
    const closed = jobs.close({ seconds: 10, crashed: true });
    t.mock.timers.tick(10_000);
    await closed;
  }
  assert.equal(runs, 3);
  assert.equal(rows()[0].status, 'failed');
  assert.match(rows()[0].last_error, /server ended/);
});

test('a job whose end could not be saved is not forgotten', async (t) => {
  const { database, at, add, rows, events, wait } = await place(t);
  let full = false;
  const housekeeping = (work) => {
    if (full) throw new Error('disk is full');
    return database.housekeeping(work);
  };
  const jobs = createJobs({ database: { ...database, housekeeping }, now: at.now, log: at.log });
  const run = () => {
    full = rows()[0].attempts === 1;
  };
  jobs.declare({ kind: 'list', run });
  jobs.open();
  add(jobs, 'list');
  await until(() => events('jobs_unavailable').length > 0);
  assert.equal(rows()[0].status, 'running');
  await wait(5);
  assert.equal(events('jobs_unavailable').length, 1); // not again and again
  full = false;
  await wait(0.5);
  assert.equal(rows()[0].next_attempt_at, '2026-12-27T10:06:30Z'); // it waits, as after an error
  await wait(1);
  await until(() => rows()[0].status === 'done');
  assert.equal(rows()[0].attempts, 2);
  assert.equal(events('jobs_available').length, 1);
});

test('a daily job starts at its hour, once, and at the start when one was missed', async (t) => {
  const { jobsWith, wait, rows, at } = await place(t, new Date(2026, 11, 27, 10).toISOString());
  const daily = { kind: 'daily', waits: [], hour: 2, run: () => {} };
  const first = jobsWith(daily);
  first.open();
  await quiet();
  assert.equal(rows().length, 1, 'there was none since the last 02:00');
  await wait(15 * 60); // 01:00
  assert.equal(rows().length, 1);
  await wait(60); // 02:00
  assert.equal(rows().length, 2);
  await wait(60);
  assert.equal(rows().length, 2);
  await first.close({ seconds: 10 });

  at.later(20 * 60); // 23:00, off for some hours but not at 02:00
  const second = jobsWith(daily);
  second.open();
  await quiet();
  assert.equal(rows().length, 2);
  await second.close({ seconds: 10 });

  at.later(5 * 24 * 60); // five nights were missed
  jobsWith(daily).open();
  await quiet();
  assert.equal(rows().length, 3);
});

test('a job with "eachStart" runs at every start and at its hour, but never twice at the same time', async (t) => {
  const { jobsWith, wait, rows, states, add } = await place(t, new Date(2026, 11, 27, 10).toISOString());
  const look = { kind: 'look', waits: [], hour: 5, eachStart: true, run: () => {} };
  const jobs = jobsWith(look);
  jobs.open();
  await quiet();
  await wait(60);
  assert.equal(rows().length, 1); // only the start counts, not each look at the jobs
  await jobs.close({ seconds: 1 });
  const second = jobsWith(look);
  second.open();
  await quiet();
  assert.equal(rows().length, 2);
  await wait(18 * 60 + 1); // 05:01
  assert.deepEqual(states(), ['done', 'done', 'done']);
  await second.close({ seconds: 1 });
  const third = jobsWith(look);
  add(third, 'look');
  third.open();
  await quiet();
  assert.equal(rows().length, 4);
  assert.throws(() => jobsWith({ kind: 'x', eachStart: true, run: () => {} }), /needs an hour/);
});

test('a job is open while it waits or runs, and not without its row', async (t) => {
  const { jobsWith, add, rows, database } = await place(t);
  let end;
  const run = () =>
    new Promise((done) => {
      end = done;
    });
  const jobs = jobsWith({ kind: 'mail', run }, { kind: 'other', run: () => {} });
  const id = add(jobs, 'mail');
  const isOpen = (kind = 'mail', number = id) => jobs.isOpen(database, kind, number);
  assert.deepEqual([isOpen(), isOpen('other'), isOpen('mail', 99), isOpen('mail', null)], [true, false, false, false]);
  jobs.open();
  await until(() => end);
  assert.deepEqual([rows()[0].status, isOpen()], ['running', true]);
  end();
  await until(() => rows()[0].status === 'done');
  assert.equal(isOpen(), false);
});

test('a daily job that failed is tried again at the next start or the next night', async (t) => {
  const { jobsWith, wait, states, rows } = await place(t, new Date(2026, 11, 27, 10).toISOString());
  const failing = { kind: 'daily', waits: [], hour: 2, run: () => Promise.reject(new Error('no')) };
  const first = jobsWith(failing);
  first.open();
  await quiet();
  await wait(60);
  assert.deepEqual(states(), ['failed']);
  await first.close({ seconds: 10 });
  jobsWith(failing).open();
  await quiet();
  assert.equal(rows().length, 2);
  await wait(16 * 60);
  assert.equal(rows().length, 3);
});

test('a daily job whose newest attempt failed is tried again at the next start, also after one that was done today', async (t) => {
  const { jobsWith, add, states, wait } = await place(t);
  let isAway = false;
  const run = () => {
    if (isAway) throw new Error('away');
  };
  const list = { kind: 'list', waits: [], hour: 3, run };
  const jobs = jobsWith(list);
  jobs.open();
  await until(() => states()[0] === 'done');
  isAway = true;
  add(jobs, 'list'); // somebody changed something
  await until(() => states()[1] === 'failed');
  await wait(60);
  assert.deepEqual(states(), ['done', 'failed']); // not again and again
  await jobs.close({ seconds: 1 });
  isAway = false;
  const next = jobsWith(list);
  next.open();
  await until(() => states()[2] === 'done');
  await next.close({ seconds: 1 });
  jobsWith(list).open();
  await quiet();
  assert.deepEqual(states(), ['done', 'failed', 'done']);
});

test('a daily job is not forgotten when the clock was wrong and is set back', async (t) => {
  const { jobsWith, wait, rows, at } = await place(t, new Date(2027, 5, 1, 10).toISOString());
  const jobs = jobsWith({ kind: 'daily', waits: [], hour: 2, run: () => {} });
  jobs.open();
  await quiet();
  at.time = new Date(2026, 11, 27, 10);
  await wait(1);
  assert.equal(rows().length, 2);
  await wait(1);
  assert.equal(rows().length, 2);
});

test('a job that waits is not stuck when the clock was wrong and is set back', async (t) => {
  const { jobsWith, wait, rows, at } = await place(t, new Date(2027, 5, 1, 10).toISOString());
  let runs = 0;
  const run = () => {
    runs++;
    if (runs === 1) throw new Error('no');
  };
  const jobs = jobsWith({ kind: 'daily', hour: 2, run });
  jobs.open();
  await quiet();
  assert.equal(rows()[0].status, 'waiting');
  at.time = new Date(2026, 11, 27, 10);
  await wait(1);
  assert.equal(rows()[0].status, 'done');
});

test('the last time of an hour is right on the days on which the clocks change', (t) => {
  const zone = process.env.TZ;
  t.after(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });
  process.env.TZ = 'Europe/Berlin';
  const last = (now) => lastTime(2, new Date(now)).toISOString();
  assert.equal(last('2027-03-27T23:00:10Z'), '2027-03-27T01:00:00.000Z'); // 02:00 the day before, not 03:00
  assert.equal(last('2027-03-28T05:00:00Z'), '2027-03-28T01:00:00.000Z'); // 03:00, because 02:00 does not exist
});

test('the last time of an hour is today or yesterday', () => {
  const at = (...parts) => new Date(2026, 11, ...parts);
  assert.deepEqual(lastTime(2, at(27, 2)), at(27, 2));
  assert.deepEqual(lastTime(2, at(27, 1, 59)), at(26, 2));
  assert.deepEqual(lastTime(2, at(1, 0)), new Date(2026, 10, 30, 2));
});

test('a kind can say how many of it run at once, and the next one waits for its turn', async (t) => {
  const { jobsWith, add, states } = await place(t);
  const ends = [];
  const jobs = jobsWith({ kind: 'call', atOnce: 2, run: () => new Promise((end) => ends.push(end)) });
  jobs.open();
  for (let number = 0; number < 4; number += 1) add(jobs, 'call');
  await until(() => ends.length === 2);
  await quiet();
  assert.deepEqual(states(), ['running', 'running', 'waiting', 'waiting']);
  ends[1]();
  await until(() => ends.length === 3);
  assert.deepEqual(states(), ['running', 'done', 'running', 'waiting']);
  for (const atOnce of [0, 1.5, '2'])
    assert.throws(() => jobsWith({ kind: 'x', run: () => {}, atOnce }), /whole number in "atOnce"/);
});
