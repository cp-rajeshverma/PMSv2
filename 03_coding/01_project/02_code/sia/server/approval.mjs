// The steps of the approval: send, withdraw, send back, approve. The project service uses them, and nobody else.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { missingIn, revisionText, whyNoStep } from './answer.mjs';
import { readComment } from './profile.mjs';
import * as store from './store.mjs';

const STATUS = 'Status';
const STATUS_NAMES = { draft: 'Draft', in_review: 'In review', approved: 'Approved' };
/** By the word in the table. to: the status afterwards. text: what the entry says after the name of the person. */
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
};
/** The comment of sending back is the reason of its entry (BR-PRJ-12). */
export const STEP_ACTIONS = Object.values(STEPS).map(({ action }) => ({
  ...{ action, area: 'setup', fields: [STATUS] },
  needsReason: action === STEPS.sent_back.action,
}));

/** Ends a change in which the step was taken already, or was only tried. */
const NOTHING_TO_DO = new Error('This step wrote nothing');

export function approvalSteps({ database, now, activity, access }) {
  /**
   * Takes one step inside one change. given: { version: the one that the page saw, comment }. isTry: says no as the step
   * would, and writes nothing. Gives whether the step was a repeat (S03-4).
   */
  const take = (person, code, step, { version, comment = '' }, { isTry = false } = {}) => {
    const { action, feature, to, text } = STEPS[step];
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
        const stamp = { at: timeText(now()), by: person.id };
        store.setStatus(transaction, { project: project.id, status: to, ...stamp });
        if (step === 'approved') store.approveRevision(transaction, { revision: project.revision_id, at: stamp.at });
        store.addStep(transaction, {
          ...{ org: project.org_id, project: project.id, revision: project.revision_id, step, comment },
          ...stamp,
        });
        activity.write(transaction, {
          ...{ action, person: { id: person.id, name: person.name, role }, reason: comment },
          text: text(project, revisionText(project.revision), person),
          project: { id: project.id, code },
          item: { kind: 'project', code },
          changed: [{ field: STATUS, before: STATUS_NAMES[project.status], after: STATUS_NAMES[to] }],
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
const wasTaken = (last, project, { step, version, comment }, person) =>
  last !== undefined &&
  project.version === version + 1 &&
  project.project_changed_by === person.id &&
  last.created_by === person.id &&
  last.created_at === project.project_changed_at &&
  last.step === step &&
  last.comment === comment;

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
