// Deleting a run (BR-RUN-12, RULE-RUN-18, RULE-RUN-19).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runNumber } from './codes.mjs';
import { DELETE_FEATURE } from './published.mjs';
import * as store from './store.mjs';
import { runOf, STATUS } from './switch.mjs';

const DELETE = 'run_delete';
/** Never for RAM: it does not show a run that can be deleted. */
export const DELETE_ACTIONS = [{ action: DELETE, area: 'runs', fields: [STATUS] }];

/** Ends a change that was made already, so nothing is written a second time. */
const NOTHING_TO_DO = new Error('This run is deleted already');

/** published, switching: the parts of the run service with these names. files: of deleted-files.mjs. later: of later-modules.mjs. */
export const deleting = ({ database, now, activity, access, projects, published, switching, later, files }) => ({
  /**
   * Deletes an inactive run that RAM does not show. Its number, its entries and its publishes stay. A job removes the files.
   * given: { version: the one that the page saw }. Gives which files stay, because a person changed them.
   */
  async deleteRun(person, code, run, { version }) {
    const project = projects.findProject(code);
    const seen = store.findAnyRun(database, project.id, runNumber(run));
    // What needs a folder comes before the change, which cannot wait for one.
    const isThere = seen !== undefined && seen.deleted_at === null;
    const unsafe = isThere ? await published.whyNoDeletion(project, code, seen) : undefined;
    const canBe = isThere && !unsafe && seen.is_active === 0;
    const compared = canBe ? await files.compare(seen.id) : { changed: [], clean: [] };
    try {
      database.change((transaction) => {
        const found = projects.findProject(code);
        // Again: the check was before that, and a role that was taken away counts at once (RULE-ACC-10).
        const role = access.roleWith(person.id, DELETE_FEATURE, found);
        if (!role) throw new Refusal(403, 'not_allowed', 'You cannot delete a run any more. Ask a project admin.');
        const row = store.findAnyRun(transaction, found.id, runNumber(run)) ?? runOf(transaction, found, run);
        if (row.deleted_at !== null && row.version === version + 1 && row.changed_by === person.id) throw NOTHING_TO_DO;
        if (row.deleted_at !== null || row.version !== version) throw switching.changed(row, person); // RULE-RUN-09
        projects.requireApproved(code); // RULE-RUN-01, RULE-RUN-10
        const why = published.deletionIn(found, code)(row) ?? unsafe; // RULE-RUN-18
        if (why) throw new Refusal(422, ...why);
        const stamp = { run: row.id, at: timeText(now()), by: person.id };
        later.remove(transaction, row.id); // first, so it can still read what it belongs to
        store.deleteRun(transaction, stamp);
        files.release(transaction, { ...stamp, compared });
        activity.write(transaction, {
          ...{ action: DELETE, person: { id: person.id, name: person.name, role }, text: 'deleted the run' },
          ...{ project: { id: found.id, code }, run: row.number },
          changed: [{ field: STATUS, before: 'Inactive', after: 'Deleted' }],
        });
      });
    } catch (error) {
      if (error !== NOTHING_TO_DO) throw error;
    }
    const { id } = store.findAnyRun(database, project.id, runNumber(run));
    return { data: { run, deleted: true, ...files.left(id) } };
  },
});
