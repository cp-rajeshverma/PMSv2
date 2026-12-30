// What RAM shows of a project, as far as SIA knows, and what can be published (BR-RUN-09, RULE-RUN-13 to 15). Only reads.
import { withLimit } from '../../../../00_foundation/02_code/packages/limit.mjs';
import { runCode } from './codes.mjs';
import * as store from './publish-store.mjs';

export const PUBLISH_FEATURE = 'run.publish';
export const DELETE_FEATURE = 'run.delete';
/** The kind of the files in the exchange folder: run-SDC-00000007.json. */
export const KIND = 'run';
const TIME = 3000; // milliseconds. A person waits for it
const LATER = 'RAM may show a later publish than SIA knows. Publish again.';

/** exchange: only the server has it. parts: of publish-parts.mjs. */
export function publishedRuns({ database, access, exchange, parts }) {
  // The highest number of each project in the exchange folder at the last look. It is not stored: every start looks.
  let inFolder = new Map();
  /** One question for all projects, so a folder that does not answer holds up nobody for long. A late answer counts too. */
  const look = withLimit(async () => {
    inFolder = await exchange.highestOfEach(KIND);
  }, TIME);

  /** isBehind: the folder has a later file than SIA has as written, for example after a restore. */
  const stateOf = (project, code) => {
    const newest = store.newestPublish(database, project.id);
    const shown = store.shownPublish(database, project.id);
    const isBehind = (inFolder.get(code) ?? 0) > (shown?.sequence ?? 0);
    return { newest, shown, isBehind, isOnItsWay: newest?.state === 'waiting' };
  };

  /** While one is on its way nobody has to publish again, and in an archived project nobody can. isOpen: it is approved. */
  const noticesOfList = (project, code, isOpen) => {
    const { isBehind, isOnItsWay } = stateOf(project, code);
    return isOpen && isBehind && !isOnItsWay ? [{ kind: 'warn', text: LATER }] : [];
  };

  /** BR-RUN-11: the person is told, and what RAM shows meanwhile. Also when the run is not active any more. */
  const failureOf = (row, { newest, shown, isBehind }) => {
    if (newest?.state !== 'failed' || newest.run_id !== row.id) return [];
    const inRam = !shown
      ? 'RAM shows nothing of this project yet.'
      : `RAM still shows ${shown.run_id === row.id ? 'it as it was published before' : runCode(shown.number)}.`;
    const text = 'This run was not published, because its file could not be written.';
    return [{ kind: 'bad', text: isBehind ? text : `${text} ${inRam}` }];
  };

  /** Why no run of a project can be deleted, as the last look found it: [code, text], or undefined. */
  const whyNoDeletionNow = (project, code) => {
    const { newest, isBehind, isOnItsWay } = stateOf(project, code);
    if (isOnItsWay)
      return ['publish_on_its_way', `${runCode(newest.number)} is being published. Delete the run after that.`];
    if (isBehind) return ['RULE-RUN-18', `${LATER} Until then no run can be deleted.`];
    return undefined;
  };

  /**
   * Why one run cannot be deleted, as [code, text], or undefined: a function for the rows of a project (RULE-RUN-18). While
   * nobody knows what RAM shows, that comes before what SIA knows.
   */
  const deletionIn = (project, code) => {
    const { newest, shown, isOnItsWay } = stateOf(project, code);
    const why = whyNoDeletionNow(project, code);
    return (row) => {
      if (row.is_active === 1) return ['RULE-RUN-18', 'An active run cannot be deleted.'];
      if (isOnItsWay && newest.run_id === row.id)
        return ['publish_on_its_way', `${runCode(row.number)} is being published, and RAM shows it after that.`];
      if (why) return why;
      return shown?.run_id === row.id
        ? ['RULE-RUN-18', `RAM shows ${runCode(row.number)}. It can be deleted after another run was published.`]
        : undefined;
    };
  };

  return {
    look,
    deletionIn,
    /** The highest number of a project in the folder at the last look, or 0. */
    highestInFolder: (code) => inFolder.get(code) ?? 0,
    shownRun: (project) => store.shownPublish(database, project.id),
    noticesOfList,

    /** A function that says whether RAM shows a run. project: { id }. */
    shownIn(project) {
      const shown = store.shownPublish(database, project.id);
      return (row) => shown?.run_id === row.id;
    },

    /**
     * Why a run cannot be published now, as [code, text], or undefined. row: of the store. After a restore the same run can
     * be published again without a change: otherwise nobody could follow the notice.
     */
    whyNot(project, code, row) {
      if (row.is_active !== 1) return ['RULE-RUN-13', 'Only the active run can be published.'];
      if (!store.hasDocument(database, row.id))
        return ['RULE-RUN-15', 'There is nothing to publish before the first document is saved.'];
      const { newest, shown, isBehind, isOnItsWay } = stateOf(project, code);
      if (shown?.run_id === row.id && shown.changes === row.changes && !isBehind)
        return ['RULE-RUN-15', 'Nothing has changed since this run was published.'];
      if (isOnItsWay) {
        const name = newest.run_id === row.id ? 'The run' : runCode(newest.number);
        return ['publish_on_its_way', `${name} is being published.`];
      }
      return undefined;
    },

    /**
     * Whether this person published exactly this before, and only the answer was lost (S03-4). Not when RAM may show
     * something later: then it is the publish that the notice asks for.
     */
    isRepeat(project, code, row, { changes, person }) {
      const { newest, isBehind, isOnItsWay } = stateOf(project, code);
      const isSame = newest?.run_id === row.id && newest.created_by === person.id && newest.changes === changes;
      return isSame && newest.state !== 'failed' && (isOnItsWay || !isBehind);
    },

    /**
     * "published" of the page of a run. state: "waiting" also while another run of the project is on its way, because this
     * one cannot be published meanwhile. "failed" only when the newest publish of the project was of this run.
     */
    ofRun(project, code, row) {
      const { newest, shown, isBehind, isOnItsWay } = stateOf(project, code);
      const isShown = shown?.run_id === row.id;
      const hasFailed = newest?.state === 'failed' && newest.run_id === row.id;
      return {
        in_ram: isShown,
        shown: shown
          ? { run: runCode(shown.number), at: shown.created_at, by: access.nameOfUser(shown.created_by) }
          : null,
        may_be_later: isBehind,
        changes_since: isShown ? row.changes - shown.changes : null,
        state: isOnItsWay ? 'waiting' : hasFailed ? 'failed' : 'idle',
      };
    },

    noticesOfRun(project, code, row, isOpen) {
      const state = stateOf(project, code);
      return [
        ...failureOf(row, state),
        ...noticesOfList(project, code, isOpen),
        ...(state.shown?.run_id === row.id ? parts.noticesOf(state.shown.parts_missing) : []),
      ];
    },

    /**
     * For deleting a run, before its change: looks into the folder at that moment. Gives why no run of the project can be
     * deleted, as [code, text], or undefined (RULE-RUN-18). project: { id }. Whether RAM shows a run by what SIA knows is
     * another question. row: a run. Then also why this one cannot, when the folder has lost what was published later.
     * Inside the change "deletionIn" says the same again without a look, because somebody can have published since.
     */
    async whyNoDeletion(project, code, row) {
      try {
        await look();
      } catch {
        // Whatever is wrong with the folder, nobody knows what RAM shows.
        const text = 'The exchange folder cannot be reached, so SIA does not know what RAM shows. Try again later.';
        return ['folder_unreachable', text];
      }
      const newest = store.findBySequence(database, project.id, inFolder.get(code) ?? 0);
      if (row && newest?.run_id === row.id && store.shownPublish(database, project.id)?.run_id !== row.id) {
        const name = runCode(row.number);
        const text = `The newest file in the exchange folder is of ${name}, so RAM may show it.`;
        return ['RULE-RUN-18', `${text} It can be deleted after another run was published.`];
      }
      return whyNoDeletionNow(project, code);
    },
  };
}
