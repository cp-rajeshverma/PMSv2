// The steps that people take with a project: send, withdraw, send back, approve, archive, restore. The project service
// uses them, and nobody else.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { missingIn, revisionText, wasSaved, whyNoStep } from './answer.mjs';
import { readComment } from './profile.mjs';
import * as store from './store.mjs';

const STATUS = 'Status';
const STATUS_NAMES = { draft: 'Draft', in_review: 'In review', approved: 'Approved' };
const nameOfStatus = (project) => (project.is_active === 0 ? 'Archived' : STATUS_NAMES[project.status]);
/**
 * By the word in the table. to: the status afterwards. text: what the entry says after the name of the person.
 * isActive: instead of "to", for a step that is no part of the approval. The status stays then (RULE-PRJ-20).
 */
const STEPS = {
  sent: {
    ...{ action: 'project_send', feature: 'project.send', to: 'in_review' },
    text: ({ title }, revision) => `sent the project ${title} for approval in ${revision}`,
  },
  withdrawn: {
    ...{ action: 'project_withdraw', feature: 'project.send', to: 'draft' },
    text: ({ title }) => `withdrew the project ${title} from the approval`,
  },
  sent_back: {
    ...{ action: 'project_send_back', feature: 'project.approve', to: 'draft' },
    text: ({ title }, revision) => `sent the project ${title} back in ${revision}`,
  },
  approved: {
    ...{ action: 'project_approve', feature: 'project.approve', to: 'approved' },
    // RULE-PRJ-16
    text: ({ title, project_created_by }, revision, person) =>
      `approved the project ${title} in ${revision}${project_created_by === person.id ? ', an own project' : ''}`,
  },
  // RULE-PRJ-19
  archived: {
    ...{ action: 'project_archive', feature: 'project.archive', isActive: 0 },
    text: ({ title }) => `archived the project ${title}`,
  },
  restored: {
    ...{ action: 'project_restore', feature: 'project.archive', isActive: 1 },
    text: ({ title }) => `restored the project ${title}`,
  },
};
/** The comment of sending back is the reason of its entry (BR-PRJ-12). */
export const STEP_ACTIONS = Object.values(STEPS).map(({ action }) => ({
  ...{ action, area: 'setup', fields: [STATUS] },
  needsReason: action === STEPS.sent_back.action,
}));

/** Ends a change in which the step was taken already, or was only tried. */
const NOTHING_TO_DO = new Error('This step wrote nothing');

/**
 * list: the project list for RAM. onArchived(transaction, { project, person }): what other modules do when a project is
 * archived, inside the same change.
 */
export function approvalSteps({ database, now, activity, access, list, onArchived }) {
  /** What the step changes in the project, without its entry. */
  const write = (transaction, project, { step, comment, stamp }) => {
    const { to, isActive } = STEPS[step];
    if (isActive !== undefined) {
      store.setActive(transaction, { project: project.id, isActive, ...stamp });
      return;
    }
    store.setStatus(transaction, { project: project.id, status: to, ...stamp });
    if (step === 'approved') store.approveRevision(transaction, { revision: project.revision_id, at: stamp.at });
    store.addStep(transaction, {
      ...{ org: project.org_id, project: project.id, revision: project.revision_id, step, comment },
      ...stamp,
    });
  };

  /**
   * Takes one step inside one change. given: { version: the one that the page saw, comment }. isTry: says no as the step
   * would, and writes nothing. Gives whether the step was a repeat (S03-4).
   */
  const take = (person, code, step, { version, comment = '' }, { isTry = false } = {}) => {
    const { action, feature, text } = STEPS[step];
    let isRepeat = false;
    try {
      database.change((transaction) => {
        const project = store.findProject(transaction, code);
        // Again: a role that was taken away while the request was on its way counts at once (RULE-ACC-10).
        const role = access.roleWith(person.id, feature, project);
        if (!role) throw new Refusal(403, 'not_allowed', 'Your role in this project does not include this any more.');
        isRepeat = wasTaken(store.lastStep(transaction, project.id), project, { step, version, comment }, person);
        if (isRepeat) throw NOTHING_TO_DO;
        if (project.version !== version) throw changed(project, person, access);
        const why = whyNoStep(project, step);
        if (why) throw new Refusal(422, why[0], withMissing(why[1], step === 'sent' ? missingIn(project) : []));
        if (isTry) throw NOTHING_TO_DO;
        write(transaction, project, { step, comment, stamp: { at: timeText(now()), by: person.id } });
        const after = store.findProject(transaction, code);
        const who = { id: person.id, name: person.name, role };
        if (step === 'archived') {
          onArchived(transaction, { project: { id: project.id, org_id: project.org_id, code }, person: who });
        }
        list.startIfOther(transaction, project, after);
        activity.write(transaction, {
          ...{ action, person: who, reason: comment },
          text: text(project, revisionText(project.revision), person),
          project: { id: project.id, code },
          item: { kind: 'project', code },
          changed: [{ field: STATUS, before: nameOfStatus(project), after: nameOfStatus(after) }],
        });
      });
    } catch (error) {
      if (error !== NOTHING_TO_DO) throw error;
    }
    return isRepeat;
  };

  return {
    take,
    /** The comment as it is kept, or refused at its field. */
    sendBack: (person, code, { version, comment }) =>
      take(person, code, 'sent_back', { version, comment: readComment(comment) }),
  };
}

/**
 * Whether this person took this step before, as the last change, and only the answer was lost. last: the newest step.
 * A step and the project get the same stamp, and every change raises the version by one.
 */
function wasTaken(last, project, { step, version, comment }, person) {
  if (project.version !== version + 1 || project.project_changed_by !== person.id) return false;
  const wasStep = last?.created_by === person.id && last.created_at === project.project_changed_at;
  // Nothing changes an archived project, so its last change was the archiving.
  if (step === 'archived') return project.is_active === 0;
  // Restoring has no row of its own. It was the last change when that was neither a step nor a save.
  if (step === 'restored') return project.is_active === 1 && !wasStep && !wasSaved(project);
  return wasStep && last.step === step && last.comment === comment;
}

const withMissing = (text, missing) =>
  missing.length > 0 ? `${text.replace(/\.$/, '')}: ${missing.join(', ')}.` : text;

/** AD-9: who changed it and when. Nobody typed a text here, so the page can show the project as it is now. */
function changed(project, person, access) {
  const by = access.nameOfUser(project.project_changed_by);
  const who = project.project_changed_by === person.id ? 'You' : by;
  return new Refusal(409, 'changed', `${who} changed this project in the meantime, so nothing was done.`, {
    changed: { at: project.project_changed_at, by },
  });
}
