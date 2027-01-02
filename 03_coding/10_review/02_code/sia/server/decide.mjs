// Sending a chunk for review, and deciding about it for one role (BR-REV-01 to BR-REV-06). The run module sets the status and locks the
// text. This module decides when, and keeps who decided what.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import {
  cleanLine,
  cleanText,
  keyOf,
  problemOf,
  saysSomething,
} from '../../../../00_foundation/02_code/packages/text.mjs';
import { inSentence, revisionNumber } from '../../../../00_foundation/02_code/packages/words.mjs';
import { REVIEW_FEATURE, SEND_FEATURE } from './features.mjs';
import { notThere } from './read.mjs';
import * as store from './store.mjs';
import { endingOf, IN_REVIEW, noChecksText, SENT_BACK, titleOf, VALIDATED } from './words.mjs';

const VALIDATE = 'review_validate';
/** The last role, and sending back, have the entry of the run module (RULE-ACT-01). */
export const ACTIONS = [{ action: VALIDATE, area: 'stage', ramType: 'review' }];

// The same limits as in the contract. Cleaning can make a text longer than what the contract has counted.
const LONGEST_COMMENT = 1000;
const LONGEST_NAME = 60;
const LOST_ROLE = {
  [SEND_FEATURE]: 'You cannot send chunks for review here any more. Ask a project admin.',
  [REVIEW_FEATURE]: 'You need a reviewer role in this project. A project admin can give it to you.',
};
/** Ends a change that was made already, so nothing is written a second time (S03-4). */
const DONE_ALREADY = new Error('This was decided already');

const wrongInput = (fields) => {
  throw new Refusal(400, 'wrong_input', 'Some fields are not filled in correctly.', { fields });
};
/** Whether it is the own name, whatever the capital letters, and also with a sign in it that nobody can see. */
const isName = (name, person) => {
  const [one, other] = [name, person.name].map((text) => keyOf(text.replace(/[\u200c\u200d]/g, '')));
  return one === other;
};
const refuse = (code, message) => {
  throw new Refusal(422, code, message);
};

/** access, projects, runs: the services of these modules. stageOf(type): see service.mjs. reading: of read.mjs. */
export function deciding({ now, activity, access, projects, runs, stageOf, reading }) {
  const { readChunkReview, roleNames } = reading;

  /** The role that allows it now, for the entry. The check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10). */
  const roleFor = (person, code, run, feature) => {
    const role = access.roleWith(person.id, feature, projects.findProject(code));
    if (!role) throw new Refusal(403, 'not_allowed', LOST_ROLE[feature]);
    runs.placeOf(code, run); // a run that is not there is said before one that is not active
    return role;
  };
  const stageFor = (type) => stageOf(type) ?? refuse('no_review', 'This document cannot be reviewed.');

  /** RULE-REV-02, RULE-REV-13: against what is saved and confirmed at this moment. nothing: the first words of the refusal. */
  const requireChecks = (stage, where, { rule, nothing }) => {
    let checks;
    try {
      checks = stage.checksOf(where);
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      refuse(rule, `${nothing}. ${noChecksText(error)}`);
    }
    const wrong = checks.find(({ result }) => result === 'blocking');
    if (wrong) refuse(rule, `${nothing}, because a check fails. ${wrong.text}`);
  };

  /** RULE-REV-11: who decided for the same role meanwhile, and when. */
  const decidedMeanwhile = (row, person) => {
    const by = access.nameOfUser(row.created_by);
    const who = row.created_by === person.id ? 'You' : by;
    const did = row.decision === VALIDATED ? 'validated this' : 'sent this back';
    const ending = endingOf(roleNames.get(row.role), row.decided_by).text;
    const text = `${who} ${did} ${ending}${row.decided_by ? ',' : ''} in the meantime, so nothing was done.`;
    return new Refusal(409, 'changed', text, { changed: { at: row.created_at, by } });
  };

  /** What a page sent about a decision, as it is saved. Who decided is looked at inside the change, with the roles of then. */
  const readDecision = ({ comment: typed, decided_by: name, decision }) => {
    const [comment, decidedBy] = [cleanText(typed), cleanLine(name)];
    const wrong = {};
    if (decision === SENT_BACK && !saysSomething(comment)) wrong.comment = 'Say what has to change.'; // RULE-REV-12
    if ([...comment].length > LONGEST_COMMENT) wrong.comment = 'Write a comment of up to 1,000 characters.';
    const problem = decidedBy && problemOf(decidedBy, LONGEST_NAME);
    if (problem) wrong.decided_by = `This ${problem}.`;
    if (Object.keys(wrong).length > 0) wrongInput(wrong);
    return { comment, decidedBy };
  };

  /**
   * RULE-REV-06 to RULE-REV-08: { role: the one of this person that allows it, by its name, decidedBy: '' when it is this person }. The
   * own name is the same person, whatever the capital letters.
   */
  const whoDecides = (person, project, { role, decidedBy }) => {
    const mine = access.reviewRoles(person.id, project);
    const own = mine.find((one) => one.role === role);
    const isMe = isName(decidedBy, person);
    if (own && (decidedBy === '' || isMe)) return { role: own.name, decidedBy: '' };
    if (decidedBy === '') wrongInput({ decided_by: 'Name the person who decided.' });
    if (isMe) wrongInput({ decided_by: 'You do not have this role. Name the person who decided.' });
    return { role: mine[0].name, decidedBy };
  };

  const nameIn = (role) => inSentence(roleNames.get(role));
  const seenNothing = () =>
    new Refusal(409, 'changed', 'The decision that this page showed does not count any more, so nothing was done.');

  /** Whether this person entered exactly this already, as the last decision of this role, and only the answer was lost (S03-4). */
  const isSame = (row, { decision, comment, decidedBy, person }) => {
    const isMe = decidedBy === '' || isName(decidedBy, person);
    const isSamePerson = row.decided_by === decidedBy || (row.decided_by === '' && isMe);
    return row.created_by === person.id && row.decision === decision && row.comment === comment && isSamePerson;
  };

  /** A role that is not the last one leaves the status as it is, so nobody else who decides is disturbed. */
  const writeEntry = (transaction, { by, active, document, title, stage, ending }) => {
    activity.write(transaction, {
      ...{ action: VALIDATE, person: by, stage, run: active.number, text: `validated ${title} ${ending.text}` },
      project: { id: active.project.id, code: active.project.code },
      item: { kind: 'document', code: document },
      ramText: `${title} was validated ${ending.ramText}`,
      ramItem: { kind: 'document', code: document },
    });
    runs.countChange(transaction, active.id);
  };

  return {
    /** given: { version: of the chunk that the page saw }. */
    sendForReview(person, code, run, document, chunk, { version }) {
      runs.change((transaction) => {
        const role = roleFor(person, code, run, SEND_FEATURE);
        const by = { id: person.id, name: person.name, role };
        // First, because it finds a repeat and a conflict. When a check fails afterwards, the whole change is taken back.
        const state = runs.setStatus(transaction, by, code, { run, document, chunk, status: IN_REVIEW, version });
        const stage = stageFor(runs.documentsIn(code, run).find((one) => one.code === document).type);
        requireChecks(stage, { code, run, chunk }, { rule: 'RULE-REV-02', nothing: 'Nothing was sent' });
        const { id, project } = runs.requireActive(code, run);
        store.addRequest(transaction, {
          ...{ org: project.org_id, run: id, document, chunk, roles: stage.rolesOf(chunk) },
          ...{ revision: revisionNumber(state.text_revision), at: timeText(now()), by: person.id },
        });
        return state;
      });
      return readChunkReview(person, code, run, document, chunk);
    },

    /** given: as in the contract { version, role, seen, decision, comment, decided_by }. */
    reviewChunk(person, code, run, document, chunk, { version, role, seen, decision, ...typed }) {
      const read = readDecision({ ...typed, decision });
      const work = (transaction) => {
        roleFor(person, code, run, REVIEW_FEATURE);
        const active = runs.requireActive(code, run);
        const request = store.newestRequest(transaction, { run: active.id, document, chunk });
        const all = request ? store.reviewsOf(transaction, [request.id]) : []; // the oldest first
        const last = all.findLast((row) => row.role === role);
        if (last && isSame(last, { ...read, decision, person })) throw DONE_ALREADY;

        const from = decision === SENT_BACK ? [IN_REVIEW, VALIDATED] : [IN_REVIEW]; // RULE-REV-10
        const state = runs.requireChunk(transaction, person, code, { run, document, chunk, version, from });
        if (!request) throw notThere();
        const roles = JSON.parse(request.roles);
        if (!roles.includes(role)) refuse('RULE-REV-04', `The ${nameIn(role)} does not decide about this chunk.`);
        if ((last?.id ?? null) !== seen) throw last ? decidedMeanwhile(last, person) : seenNothing();
        if (last && decision === VALIDATED)
          refuse('RULE-REV-14', `The ${nameIn(role)} has validated this already. It can only be sent back.`);

        const who = whoDecides(person, active.project, { role, decidedBy: read.decidedBy });
        const stage = stageFor(state.type);
        if (decision === VALIDATED)
          requireChecks(stage, { code, run, chunk }, { rule: 'RULE-REV-13', nothing: 'Nothing was validated' });
        store.addReview(transaction, {
          ...{ org: active.project.org_id, request: request.id, role, decision, decidedBy: who.decidedBy },
          ...{ comment: read.comment, isOwnText: +(state.saved_by === person.id), at: timeText(now()), by: person.id },
        });

        const by = { id: person.id, name: person.name, role: who.role };
        const ending = endingOf(roleNames.get(role), who.decidedBy);
        const where = { run, document, chunk, version, ending };
        const validated = new Set([...all.map((row) => row.role), role]);
        if (decision === SENT_BACK)
          runs.setStatus(transaction, by, code, { ...where, status: 'rework', reason: read.comment });
        else if (roles.every((one) => validated.has(one)))
          runs.setStatus(transaction, by, code, { ...where, status: VALIDATED }); // RULE-REV-05, RULE-REV-16
        else
          writeEntry(transaction, { by, active, document, title: titleOf(state, chunk), stage: state.stage, ending });
      };
      try {
        runs.change(work);
      } catch (error) {
        if (error !== DONE_ALREADY) throw error;
      }
      return readChunkReview(person, code, run, document, chunk);
    },
  };
}
