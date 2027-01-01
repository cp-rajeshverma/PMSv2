// Slow work runs in the background, and is not lost at a restart (AD-10).
import { daysBefore, timeText } from './database.mjs';

const WAITS = [1, 5];
const LOOK_EVERY = 10_000;
const DAYS_KEPT = 30;
const NEVER_ENDED = 'The server ended while it ran, or its result could not be saved';

/** The last time it was this full hour, on the clock of the server. */
export function lastTime(hour, now) {
  const time = new Date(now);
  time.setHours(hour, 0, 0, 0);
  if (time > now) {
    time.setDate(time.getDate() - 1);
    time.setHours(hour); // again, because the hour can be missing on the day on which the clocks change
  }
  return time;
}

/** For the nightly job. What is still open stays. */
export const removeOldJobs = (transaction, now) =>
  transaction.run('DELETE FROM job WHERE ended_at <= ?', [timeText(daysBefore(now, DAYS_KEPT))]);

const setJob = (transaction, job, status, { attempts = job.attempts, next, error, started, ended }) =>
  transaction.run(
    `UPDATE job SET status = ?, attempts = ?, next_attempt_at = ?, last_error = coalesce(?, last_error),
       started_at = coalesce(?, started_at), ended_at = ? WHERE id = ?`,
    [status, attempts, next ?? null, error ?? null, started ?? null, ended ?? null, job.id],
  );

/**
 * Runs the jobs of one application. Jobs of one kind run one after the other, if the kind does not say how many can run at
 * once. Different kinds run side by side.
 * Gives { declare, start, open, close }.
 */
export function createJobs({ database, now, log }) {
  const kinds = new Map();
  const running = new Map(); // id: what is known about the attempt
  let isOpen = false;
  let timer;
  let broken = false;

  const text = () => timeText(now());
  const about = ({ id, kind, attempts }) => ({ job: id, kind, attempt: attempts });
  // Once and not every ten seconds, for example while the disk is full.
  const unavailable = (error) => {
    if (!broken) log.error('jobs', 'jobs_unavailable', { error: error.message });
    broken = true;
  };

  /** The state of a job has no activity entry. What a job changes has one, see changeOf. */
  const save = (...given) => database.housekeeping((transaction) => setJob(transaction, ...given));

  const fail = (job, error, more) => {
    save(job, 'failed', { error, ended: text() });
    log.error('jobs', 'job_failed', { ...about(job), error, ...more });
  };

  const inMinutes = (minutes) => timeText(new Date(now().getTime() + minutes * 60_000));
  const nextAttempt = ({ kind, attempts }) => {
    const waits = kinds.get(kind)?.waits ?? WAITS;
    return inMinutes(waits[attempts - 1] ?? waits.at(-1) ?? WAITS[0]); // an earlier build can have had more attempts
  };
  /** Also when it would wait longer than its kind ever does: then the clock was wrong, and has been set back. */
  const isDue = ({ kind, next_attempt_at }) =>
    next_attempt_at <= text() || next_attempt_at > inMinutes(Math.max(...(kinds.get(kind)?.waits ?? []), WAITS[0]));

  /** Jobs that are running in the database, but not here. After a restart they continue at once. */
  const continueInterrupted = (atStart) => {
    const rows = database.all("SELECT * FROM job WHERE status = 'running' ORDER BY id");
    for (const job of rows.filter(({ id }) => !running.has(id))) {
      if (!job.repeatable || job.attempts >= job.most_attempts) {
        fail(job, NEVER_ENDED);
        continue;
      }
      const next = atStart ? text() : nextAttempt(job);
      save(job, 'waiting', { next, error: NEVER_ENDED });
      log.warn('jobs', 'job_interrupted', about(job));
    }
  };

  /**
   * A time in the future does not count: then the clock was wrong, and has been set back. One that was done does not count
   * when a later one failed: a kind can also be started by a change, and its last result is what matters.
   */
  const startDaily = (atStart) => {
    for (const { kind, hour, eachStart } of kinds.values()) {
      if (hour === undefined) continue;
      const span = [timeText(lastTime(hour, now())), text()];
      const known = database.get(
        `SELECT id FROM job WHERE kind = ? AND (status IN ('waiting', 'running')
           OR (? = 0 AND status = 'done' AND ended_at BETWEEN ? AND ? AND NOT EXISTS (
             SELECT 1 FROM job later WHERE later.kind = job.kind AND later.id > job.id AND later.status = 'failed'))
           OR (? = 0 AND created_at BETWEEN ? AND ?)) LIMIT 1`,
        [kind, atStart && eachStart ? 1 : 0, ...span, atStart ? 1 : 0, ...span],
      );
      if (!known) database.housekeeping((transaction) => start(transaction, kind));
    }
  };

  const startDue = () => {
    const waiting = database.all("SELECT * FROM job WHERE status = 'waiting' ORDER BY next_attempt_at, id");
    for (const job of waiting.filter(isDue)) {
      if (!kinds.has(job.kind)) fail(job, `This build has no job "${job.kind}"`);
      else if ([...running.values()].filter(({ kind }) => kind === job.kind).length < kinds.get(job.kind).atOnce)
        begin(job);
    }
  };

  const look = (atStart = false) => {
    if (!isOpen) return;
    try {
      continueInterrupted(atStart);
      startDaily(atStart);
      startDue();
    } catch (error) {
      unavailable(error);
      return;
    }
    if (broken) log.info('jobs', 'jobs_available');
    broken = false;
  };
  const lookSoon = () => setImmediate(() => look());

  const begin = (row) => {
    const job = { ...row, attempts: row.attempts + 1 };
    save(job, 'running', { started: text() });
    log.info('jobs', 'job_started', about(job));
    const attempt = { ...job, began: now(), stop: new AbortController(), isSaved: false, isOver: false };
    running.set(job.id, attempt);
    attempt.finished = execute(attempt);
  };

  /** The change of a job, with its end in the same transaction. So a job that is repeated has not changed anything. */
  const changeOf = (attempt) => (work) => {
    if (attempt.isOver) throw new Error('This attempt has ended');
    if (attempt.isSaved) throw new Error('A job can save only once with "change"');
    const result = database.change((transaction) => {
      const given = work(transaction);
      setJob(transaction, attempt, 'done', { ended: text() });
      return given;
    });
    attempt.isSaved = true;
    return result;
  };

  const execute = async (attempt) => {
    const { id, kind, attempts, most_attempts, stop } = attempt;
    let error;
    try {
      const input = JSON.parse(attempt.input);
      const lastAttempt = attempts >= most_attempts;
      const change = changeOf(attempt);
      await kinds.get(kind).run({ input, attempt: attempts, lastAttempt, signal: stop.signal, change });
    } catch (thrown) {
      error = String(thrown?.message ?? thrown).slice(0, 1000);
    }
    if (attempt.isOver) return;
    attempt.isOver = true;
    try {
      end(attempt, error);
    } catch (problem) {
      unavailable(problem);
    }
    running.delete(id);
    lookSoon();
  };

  const end = (attempt, error) => {
    const { attempts, most_attempts, began, isSaved } = attempt;
    const duration = now() - began;
    if (error !== undefined && isSaved) {
      log.error('jobs', 'job_error_after_end', { ...about(attempt), error, duration });
    } else if (error === undefined) {
      if (!isSaved) {
        save(attempt, 'done', { ended: text() });
      }
      log.info('jobs', 'job_done', { ...about(attempt), duration });
    } else if (attempts >= most_attempts) {
      fail(attempt, error, { duration });
    } else {
      const next = nextAttempt(attempt);
      save(attempt, 'waiting', { next, error });
      log.warn('jobs', 'job_repeats', { ...about(attempt), error, next, duration });
    }
  };

  const start = (transaction, kind, input = {}) => {
    const declared = kinds.get(kind);
    if (!declared) throw new Error(`The job "${kind}" is not declared`);
    const { lastInsertRowid } = transaction.run(
      `INSERT INTO job (kind, input, most_attempts, repeatable, next_attempt_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [kind, JSON.stringify(input), declared.waits.length + 1, declared.repeatable ? 1 : 0, text(), text()],
    );
    lookSoon(); // after the transaction, which cannot wait for anything
    return Number(lastInsertRowid);
  };

  /** What is still running after the time to stop. */
  const cutOff = (attempt, crashed) => {
    attempt.isOver = true;
    attempt.stop.abort(new Error('The server was stopped'));
    // After a crash it stays "running", as when the server is killed. It can be the cause, so the attempt has to count.
    if (attempt.isSaved || crashed) return;
    if (!attempt.repeatable) {
      fail(attempt, 'The server was stopped while it ran');
      return;
    }
    const attempts = attempt.attempts - 1; // nothing went wrong, so this one does not count
    save(attempt, 'waiting', { attempts, next: text() });
    log.warn('jobs', 'job_cut_off', about(attempt));
  };

  return {
    /**
     * Makes a kind of job known, before "open".
     * run({ input, attempt, lastAttempt, signal, change }): the work. It fails when it throws. "change" is the one of the
     * database and also ends the job, so it is the last step. "signal" says that the server does not wait any longer.
     * waits: minutes before each further attempt, so [1, 5] means three attempts.
     * repeatable: false when it costs something to do it twice. hour: starts it every day at this hour of the server.
     * atOnce: how many of this kind can run at the same time.
     * eachStart: with an hour, also at each start of the server, and not only at one that comes after a missed hour.
     */
    declare({ kind, run, waits = WAITS, repeatable = true, hour, eachStart = false, atOnce = 1 }) {
      if (!kind) throw new Error('A declared job has no name in "kind"');
      if (kinds.has(kind)) throw new Error(`The job "${kind}" is declared twice`);
      if (waits.some((minutes, index) => !(minutes > (waits[index - 1] ?? 0)))) {
        throw new Error(`S08-2 the job "${kind}" has to wait longer each time`);
      }
      if (eachStart && hour === undefined) throw new Error(`The job "${kind}" needs an hour too`);
      if (!(Number.isInteger(atOnce) && atOnce > 0))
        throw new Error(`The job "${kind}" needs a whole number in "atOnce"`);
      kinds.set(kind, { kind, run, waits, repeatable, hour, eachStart, atOnce });
    },
    /** Whether a job still waits or runs. Without its row it has ended long ago. from: the database or a transaction. */
    isOpen: (from, kind, id) =>
      from.get("SELECT id FROM job WHERE id = ? AND kind = ? AND status IN ('waiting', 'running')", [id, kind]) !==
      undefined,
    /** Adds a job inside a change or housekeeping, and gives its id. The input holds only ids. */
    start,
    /** Continues what is open and starts what was missed. From then on jobs run. */
    open() {
      isOpen = true;
      timer = setInterval(() => look(), LOOK_EVERY);
      look(true);
    },
    /**
     * Starts no more jobs and lets the running ones finish (S08-4). The rest continues after the next start.
     * crashed: the server ends because of an error that nobody expected.
     */
    async close({ seconds, crashed = false }) {
      isOpen = false;
      clearInterval(timer);
      let limit;
      const tooLong = new Promise((over) => {
        limit = setTimeout(over, seconds * 1000);
      });
      await Promise.race([tooLong, Promise.all([...running.values()].map(({ finished }) => finished))]);
      clearTimeout(limit);
      for (const attempt of running.values()) {
        try {
          cutOff(attempt, crashed);
        } catch (error) {
          unavailable(error); // it stays "running", so the next start takes care of it
        }
      }
    },
  };
}
