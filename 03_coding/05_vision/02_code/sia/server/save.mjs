// Saving the answers of a run (BR-VIS-03, BR-VIS-04): the whole canvas, those of an earlier run, and answers to questions
// that came back. All of them belong to the run that the page shows, and only while it is active (RULE-VIS-03).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanInput, differences, isSaved, lastPrepared, preparedContent, readLater, readSave } from './answers.mjs';
import { SAVE_FEATURE } from './features.mjs';
import { sectionsOf } from './prompts.mjs';
import { answerFirst, contentIn, NO_EARLIER, NOT_LOADED, neededToAsk, revisionText, runCode } from './read.mjs';
import * as store from './store.mjs';

const REVISION = 'Revision';
const QUESTIONS = 'Questions';
const VOLUMES = 'Volumes';
/** What each button of the save pair does. */
const SAVES = { update: 'vision_save', revision: 'vision_save_revision' };
const TAKE_OVER = 'vision_take_over';
const ANSWER_LATER = 'vision_answer_later';
/** Never for RAM: it does not show answers, and no single save (RULE-ACT-22). */
export const ACTIONS = [...Object.values(SAVES), TAKE_OVER, ANSWER_LATER].map((action) => ({
  ...{ action, area: 'stage', fields: [REVISION, QUESTIONS, VOLUMES] },
}));
const STAGE = 0;
const FIRST_REVISION = 1;

/** Ends a change that was made already, so nothing is written a second time. */
const SAVED_ALREADY = new Error('These answers are saved already');

/** runs: the service of 02_run. reading: of read.mjs. */
export function saving({ now, activity, access, projects, runs, reading }) {
  /**
   * What every change has in common, inside its transaction and in this order: the role, the run, the library. Gives the
   * run, the parts of the library, the answers as they are, and who does it.
   */
  const begin = (transaction, person, code, run) => {
    // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
    const role = access.roleWith(person.id, SAVE_FEATURE, projects.findProject(code));
    if (!role) {
      const message = 'You cannot change the answers of this vision any more. Ask a project admin.';
      throw new Refusal(403, 'not_allowed', message);
    }
    runs.placeOf(code, run); // a run that is not there is said before one that is not active
    const active = runs.requireActive(code, run);
    const parts = reading.loaded();
    if (!parts) throw new Refusal(422, 'not_loaded', `${NOT_LOADED} A platform admin imports the library first.`);
    const row = store.findInput(transaction, active.id);
    return {
      ...{ run: active, ...parts, row, saved: contentIn(row, parts.set) },
      person: { id: person.id, name: person.name, role },
      stamp: { org: active.project.org_id, at: timeText(now()), by: person.id },
    };
  };

  /** AD-9: who saved, and when. */
  const conflict = ({ row, person }) => {
    if (!row) return new Refusal(409, 'changed', 'The answers that this page showed are not there any more.');
    const by = access.nameOfUser(row.changed_by);
    const who = row.changed_by === person.id ? 'You' : by;
    return new Refusal(409, 'changed', `${who} saved the answers in the meantime, so nothing was saved.`, {
      changed: { at: row.changed_at, by },
    });
  };

  /** Writes what was checked, with its entry. numbers: { revision, lastVolume, lastLater }. */
  const write = (transaction, state, { content, ...numbers }, { action, text }) => {
    const { run, row, set, saved, person, stamp } = state;
    const values = { ...stamp, ...numbers, content: JSON.stringify(content) };
    const input =
      row?.id ?? store.addInput(transaction, { ...values, project: run.project.id, run: run.id, number: run.number });
    if (row) store.updateInput(transaction, { ...values, input });
    if (row?.revision === numbers.revision) store.updateRevision(transaction, { ...values, input });
    else store.addRevision(transaction, { ...values, input });
    const [before, after] = [row ? revisionText(row.revision) : '', revisionText(numbers.revision)];
    const { questions, volumes } = differences(row ? saved : preparedContent(set), content);
    const changed = [
      { field: REVISION, before, after },
      { field: QUESTIONS, before: '', after: questions },
      { field: VOLUMES, before: '', after: volumes },
    ];
    activity.write(transaction, {
      ...{ action, person, text, stage: STAGE, run: run.number },
      project: { id: run.project.id, code: run.project.code },
      changed: changed.filter((one) => one.before !== one.after),
    });
  };

  /**
   * Whether this person made this save before, as the last change, and only the answer was lost (S03-4). input: of
   * cleanInput. seen: what the page saw, or null when nothing was saved.
   */
  const isRepeat = ({ row, set, saved, person }, input, { seen, as }) =>
    row !== undefined &&
    row.version === (seen?.version ?? 0) + 1 &&
    row.changed_by === person.id &&
    revisionText(row.revision) === revisionAfter(seen, as) &&
    isSaved(input, { set, saved });

  return {
    /**
     * Saves all answers and volumes. given: as in the contract { seen: { revision, version } or null, as: update or
     * revision, answers, volumes, growth, later }.
     */
    saveAnswers(person, code, run, { seen, as, ...given }) {
      const input = cleanInput(given);
      try {
        runs.change((transaction) => {
          const state = begin(transaction, person, code, run);
          const { row, set, saved } = state;
          if (isRepeat(state, input, { seen, as })) throw SAVED_ALREADY;
          const isSeen = row
            ? seen?.version === row.version && seen.revision === revisionText(row.revision)
            : seen === null;
          if (!isSeen) throw conflict(state); // RULE-VIS-04
          const read = readSave(input, { set, saved, lastVolume: row?.last_volume ?? lastPrepared(set) });
          // The first save makes r0.1, whichever button was used.
          const revision = row ? row.revision + (as === 'revision' ? 1 : 0) : FIRST_REVISION;
          const text = `saved the answers of the vision in ${revisionText(revision)}`;
          write(
            transaction,
            state,
            { ...read, revision, lastLater: row?.last_later ?? 0 },
            { action: SAVES[as], text },
          );
        });
      } catch (error) {
        if (error !== SAVED_ALREADY) throw error;
      }
      return reading.readVision(person, code, run);
    },

    /** RULE-VIS-06. from: the run that the question named. change: the one of the request key. */
    takeOverAnswers: (person, code, run, { from }, change) =>
      change((transaction) => {
        const state = begin(transaction, person, code, run);
        if (state.row) throw conflict(state);
        const { project, number } = state.run;
        const earlier = store.earlierInput(transaction, { project: project.id, number });
        if (!earlier) throw new Refusal(422, 'RULE-VIS-06', NO_EARLIER);
        const newest = runCode(earlier.run_number);
        if (newest !== from) {
          const message = `The newest answers are now those of ${newest}, so nothing was taken over.`;
          throw new Refusal(409, 'changed', message);
        }
        const numbers = { lastVolume: earlier.last_volume, lastLater: earlier.last_later };
        const content = JSON.parse(earlier.content);
        const entry = { action: TAKE_OVER, text: `took over the answers of ${newest}` };
        write(transaction, state, { content, revision: FIRST_REVISION, ...numbers }, entry);
        return reading.readVision(person, code, run);
      }),

    /** Answers to questions that came back, always in the current revision. change: the one of the request key. */
    addLaterAnswers: (person, code, run, { version, answers }, change) =>
      change((transaction) => {
        const state = begin(transaction, person, code, run);
        const { row, set, saved, template } = state;
        const first = neededToAsk(set, saved);
        if (!row && first) throw new Refusal(422, 'RULE-VIS-01', answerFirst([first]));
        if (row?.version !== version) throw conflict(state); // RULE-VIS-04
        const sections = sectionsOf(template).map(({ number }) => number);
        const read = readLater(answers, { saved, lastLater: row.last_later, sections });
        const what = answers.length === 1 ? '1 question' : `${answers.length} questions`;
        const entry = { action: ANSWER_LATER, text: `answered ${what} about what was missing` };
        write(transaction, state, { ...read, revision: row.revision, lastVolume: row.last_volume }, entry);
        return reading.readVision(person, code, run);
      }),
  };
}

/** The revision that a button gives after the one that the page saw. */
const revisionAfter = (seen, as) =>
  seen === null
    ? revisionText(FIRST_REVISION)
    : as === 'update'
      ? seen.revision
      : revisionText(Number(seen.revision.slice('r0.'.length)) + 1);
