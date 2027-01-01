// How requirements and expectations are called on the pages. Plain values, without the page.
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';

/** status of an expectation: [the look of this status, its word]. */
export const STATUS = {
  to_confirm: ['in_review', 'To confirm'],
  draft: ['draft', 'Draft'],
  confirmed: ['validated', 'Confirmed'],
  declined: ['archived', 'Declined'],
};
const STATE = {
  ...{ to_confirm: 'To confirm', confirmed: 'Confirmed', replaced: 'Replaced' },
  ...{ ended: 'No longer wanted', declined: 'Declined' },
};
export const KIND = { business: 'Business', technical: 'Technical' };
const PLACE = { application: 'Whole application', new_feature: 'New feature', none: '' };
/** Where a requirement belongs, or nothing for a technical one. */
export const placeOf = ({ place, feature }) => (place === 'feature' ? feature : PLACE[place]);

/** A new feature waits for its own decision (RULE-DIS-16). One that was decided before counts like all others. */
export const isNewFeature = ({ relation, waits, requirement }) =>
  waits && relation === 'brings' && requirement.place === 'new_feature';
/** What "Yes, confirm" means: everything that waits, without new features. */
export const toConfirm = ({ requirements }) => requirements.filter((link) => link.waits && !isNewFeature(link));
export const isWaiting = ({ requirements }) => requirements.some(({ waits }) => waits);
/** The question that the next translation waits for (RULE-DIS-12), or undefined. */
export const openQuestion = ({ answers }) => answers.find(({ question, answer }) => question !== '' && answer === '');

/** "The plan and UJ-01 will need regeneration.", or nothing. affects: codes of chunks. */
export function affectedText(affects) {
  if (affects.length === 0) return '';
  const names = listOf(affects.map((code) => (code === 'PLAN' ? 'the plan' : code)));
  return `${names[0].toUpperCase()}${names.slice(1)} will need regeneration.`;
}

/** What became of an expectation, for the list: "NT-0004 To confirm", "Covered by NT-0009". */
export function becameText({ relation, waits, requirement: { id, state } }) {
  if (relation === 'covers') return `Covered by ${id}${waits ? ', to confirm' : ''}`;
  if (relation === 'ends') return `Ends ${id}${waits ? ', to confirm' : ''}`;
  return `${id} ${STATE[state]}`;
}

/** What one requirement of an answer does, before anybody confirmed it. */
export function actionText({ action, of }) {
  return { new: 'New', replace: `Replaces ${of}`, end: `${of} is no longer wanted`, same: `Already covered by ${of}` }[
    action
  ];
}
