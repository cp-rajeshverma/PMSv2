// Publishing a run for RAM (BR-RUN-09 to BR-RUN-11). A person decides it, and the run is frozen in that moment. A job
// writes the file into the exchange folder, so nobody waits for the folder or for RAM (RULE-RUN-17, AD-6, AD-10).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runCode } from './codes.mjs';
import { comparedParts } from './configuration.mjs';
import { listDocuments } from './document-store.mjs';
import { revisionText } from './documents.mjs';
import * as publishes from './publish-store.mjs';
import { KIND, PUBLISH_FEATURE } from './published.mjs';
import schema from './published-run.schema.json' with { type: 'json' };
import { lastQuestionChange } from './question-store.mjs';
import * as store from './store.mjs';
import { runOf } from './switch.mjs';

const PUBLISH = 'run_publish';
const FAIL = 'run_publish_fail';
const CHECK = 'run_publish_check';
const HOUR = 5;
const FORMAT = 1;
export const PUBLISH_ACTIONS = [
  { action: PUBLISH, area: 'runs', ramType: 'status_change' },
  { action: FAIL, area: 'runs', needsReason: true }, // never for RAM, which still shows the earlier data
];

const NOTHING = 'so nothing was done.';
/** Problems of the folder that another attempt cannot solve. */
const FINAL = {
  number_taken: 'The exchange folder already has a file with this number, or with a higher one.',
  unreadable: 'The content does not fit what RAM can read.',
};
const NO_ATTEMPT_LEFT = 'The file could not be written into the exchange folder, also not in the last attempt.';
const NO_JOB = 'The server ended before the file was written.';

/** Ends a change that was made already, so nothing is written a second time. */
const NOTHING_TO_DO = new Error('This run is published already');

/**
 * parts: of publish-parts.mjs. later: of later-modules.mjs. published: of published.mjs. switching, reading: the parts of the run service with these
 * names. exchange, jobs, log: only the server has them. A command publishes nothing.
 */
export function publishing(given) {
  const { database, now, activity, access, projects, exchange, jobs, log } = given;
  const { parts, later, published, switching, reading, partsNow } = given;

  const conflict = (text, at, by) =>
    new Refusal(409, 'changed', `${text} in the meantime, ${NOTHING}`, at ? { changed: { at, by } } : {});
  const whoDid = (id, person) => {
    const name = id === null ? 'SIA' : access.nameOfUser(id);
    return { name, who: id === person.id ? 'You' : name };
  };

  /** BR-RUN-10: somebody saved a chunk, changed its status, an open question or something of a later module since the dialog was opened. */
  const savedSince = (row, person) => {
    const own = [
      [publishes.lastChunkChange(database, row.id), 'a chunk'],
      [lastQuestionChange(database, row.id), 'an open question'],
    ].flatMap(([change, text]) => (change ? [{ at: change.changed_at, by: change.changed_by, text }] : []));
    // The newest one. With the same time the later one of this list, because times have whole seconds.
    const [last] = [...own, ...later.changesOf(row.id)].reverse().sort((a, b) => (a.at > b.at ? -1 : +(a.at < b.at)));
    if (!last) return conflict(`${runCode(row.number)} changed`);
    const { name, who } = whoDid(last.by, person);
    return conflict(`${who} changed ${last.text} of ${runCode(row.number)}`, last.at, name);
  };

  /** Another publish since the dialog was opened: RAM shows it, or it is on its way. shown: of the store, or undefined. */
  const publishedSince = (shown, replaces, person) => {
    if (!shown) return new Refusal(409, 'changed', `RAM does not show ${replaces} any more, ${NOTHING}`);
    const { name, who } = whoDid(shown.created_by, person);
    return conflict(`${who} published ${runCode(shown.number)}`, shown.created_at, name);
  };

  /** The run as it is now, for RAM (RULE-RUN-13). Without the parts of later modules. */
  const contentOf = (transaction, { run, code, sequence, at, person }) => {
    const chunks = Map.groupBy(publishes.chunksWithText(transaction, run.id), (chunk) => chunk.document_id);
    const configuration = comparedParts(store.configurationOf(transaction, run.id), partsNow(code));
    return {
      ...{ format: FORMAT, kind: KIND, sequence, time: at, project: code, published_by: person.name },
      run: {
        ...{ code: runCode(run.number), purpose: run.purpose },
        ...{ started_at: run.created_at, started_by: access.nameOfUser(run.created_by) },
      },
      configuration: configuration.map(({ part, at_start, changed }) => ({ part, at_start, changed })),
      documents: listDocuments(transaction, run.id).map((document) => ({
        ...{ code: document.code, type: document.type, title: document.title, stage: document.stage },
        revision: revisionText(document.revision),
        chunks: chunks.get(document.id).map((chunk) => ({
          ...{ code: chunk.code, title: chunk.title, status: chunk.status, reason: chunk.status_reason },
          revision: chunk.revision === null ? null : revisionText(chunk.revision),
          ...{ saved_at: chunk.saved_at, text: chunk.text },
        })),
      })),
    };
  };

  /** What a later module gets about a publish. earlier: only what was written, because RAM never showed the others. */
  const forParts = (from, { project, run, sequence, at }) => ({
    ...{ sequence, at, project, run },
    earlier: publishes.writtenPublishes(from, project.id),
  });

  /** Inside a change: the entry, then the frozen run, then the job. project: { id, org_id, code }. person: with the role. */
  const freeze = (transaction, { project, run, person }) => {
    const { id, org_id: org, code } = project;
    const at = timeText(now());
    // After a restore the folder can be ahead of the database. A number is never used again, also not one that failed.
    const sequence = Math.max(publishes.highestSequence(transaction, id), published.highestInFolder(code)) + 1;
    const values = { org, project: id, run: run.id, sequence, changes: run.changes, at, by: person.id };
    const publish = publishes.addPublish(transaction, values);
    // First the entry, so the history that a part freezes has it.
    activity.write(transaction, {
      ...{ action: PUBLISH, person, text: 'published the run', project: { id, code }, run: run.number },
      ramText: `${runCode(run.number)} was published`,
      ramItem: { kind: 'run', code: runCode(run.number) },
    });
    const about = forParts(transaction, { project, run: run.number, sequence, at });
    const content = {
      ...contentOf(transaction, { run, code, sequence, at, person }),
      parts: parts.freeze(transaction, about),
    };
    const missing = parts.needsSecondStep() ? null : '[]';
    const job = jobs.start(transaction, PUBLISH, { publish });
    publishes.setContent(transaction, { id: publish, content: JSON.stringify(content), missing, job });
  };

  /**
   * The content with the second steps of the parts. It is saved before it is written: when the server ends in between, the
   * next attempt has to write exactly the same, otherwise its number would count as taken.
   */
  const completed = async (row, signal) => {
    const content = JSON.parse(row.content);
    if (row.parts_missing !== null) return content;
    const project = { id: row.project_id, org_id: row.org_id, code: content.project };
    const about = forParts(database, { project, run: row.number, sequence: row.sequence, at: row.created_at });
    const { parts: done, missing } = await parts.complete(about, content.parts, signal);
    const whole = { ...content, parts: done };
    database.housekeeping((transaction) =>
      publishes.setContent(transaction, {
        ...{ id: row.id, job: row.job_id, content: JSON.stringify(whole), missing: JSON.stringify(missing) },
      }),
    );
    return whole;
  };

  /**
   * Without it nobody could publish or delete any more. change: of the database or of a job. row: { id, project_id, number }.
   * error: what exactly was wrong, only for the server log.
   */
  const fail = (change, row, reason, error) => {
    change((transaction) => {
      publishes.setFailed(transaction, { id: row.id, at: timeText(now()) });
      const { code } = projects.projectWithId(row.project_id);
      activity.write(transaction, {
        ...{ action: FAIL, person: null, text: 'could not publish the run', reason },
        ...{ project: { id: row.project_id, code }, run: row.number },
      });
    });
    log.error('runs', 'publish_failed', { publish: row.id, reason, error: error?.message });
  };

  /** What RAM may show by now. When the folder does not answer, the last look counts. */
  const lookIfPossible = () => published.look().catch(() => {});

  /** Also when the project was archived or the run deactivated since: it was published before. */
  const write = async ({ input, lastAttempt, signal, change }) => {
    const row = publishes.findPublish(database, input.publish);
    if (row?.state !== 'waiting') return; // an earlier attempt wrote it, and the server ended before the job could say so
    try {
      await exchange.write(await completed(row, signal), { [FORMAT]: schema });
    } catch (error) {
      if (signal.aborted) throw error;
      const final = FINAL[error.reason];
      if (!final && !lastAttempt) throw error;
      await lookIfPossible(); // the file can be there, although writing it has failed
      if (signal.aborted) throw error; // the look can take a while, and the server can have stopped meanwhile
      fail(final ? change : database.change, row, final ?? NO_ATTEMPT_LEFT, error);
      if (final) return;
      throw error; // so the job has failed too, and the log has the reason
    }
    // No entry: "published the run" is there already. An attempt that ends here finds the same file and comes back.
    database.housekeeping((transaction) => publishes.setWritten(transaction, { id: row.id, at: timeText(now()) }));
  };

  /** At each start and every night: a publish that nobody writes any more, and a later one in the folder. */
  const check = async () => {
    let problem; // of one publish: it must not hide the others
    for (const row of publishes.waitingPublishes(database)) {
      if (jobs.isOpen(database, PUBLISH, row.job_id)) continue;
      try {
        fail(database.change, row, NO_JOB);
      } catch (error) {
        problem ??= error;
      }
    }
    await published.look();
    if (problem) throw problem;
  };
  jobs?.declare({ kind: PUBLISH, run: write });
  jobs?.declare({ kind: CHECK, run: check, hour: HOUR, eachStart: true });

  return {
    /**
     * Freezes a run as it is now, and gives it back. A job writes the file. given: { version, changes: what the page showed,
     * replaces: the run that RAM shows, as the dialog named it, or null }.
     */
    async publishRun(person, code, run, { version, changes, replaces }) {
      await lookIfPossible(); // before the change, which cannot wait for a folder
      try {
        database.change((transaction) => {
          const found = projects.findProject(code);
          // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
          const role = access.roleWith(person.id, PUBLISH_FEATURE, found);
          if (!role) throw new Refusal(403, 'not_allowed', 'You cannot publish a run any more. Ask a project admin.');
          const row = runOf(transaction, found, run);
          if (published.isRepeat(found, code, row, { changes, person })) throw NOTHING_TO_DO;
          if (row.version !== version) throw switching.changed(row, person); // RULE-RUN-09
          if (row.changes !== changes) throw savedSince(row, person);
          const shown = published.shownRun(found);
          if ((shown ? runCode(shown.number) : null) !== replaces) throw publishedSince(shown, replaces, person);
          const project = projects.requireApproved(code); // RULE-RUN-01, RULE-RUN-10
          const why = published.whyNot(found, code, row); // RULE-RUN-13, RULE-RUN-15
          // The button is off while one is on its way, so the page of this person has not seen it.
          if (why?.[0] === 'publish_on_its_way')
            throw publishedSince(publishes.newestPublish(transaction, found.id), replaces, person);
          if (why) throw new Refusal(422, ...why);
          freeze(transaction, { project, run: row, person: { id: person.id, name: person.name, role } });
        });
      } catch (error) {
        if (error !== NOTHING_TO_DO) throw error;
      }
      return reading.getRun(person, code, run);
    },
  };
}
