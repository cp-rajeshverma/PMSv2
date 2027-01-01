// How requirements and expectations are called on the pages. Plain values, without the page.

/** status of an expectation: [the look of this status, its word]. */
export const STATUS = {
  to_confirm: ['in_review', 'To confirm'],
  draft: ['draft', 'Draft'],
  confirmed: ['validated', 'Confirmed'],
  declined: ['archived', 'Declined'],
};
/** Of a requirement. */
export const STATE = {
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

const PLAN = 'PLAN';
/**
 * What follows from a change, in pieces: a text, or { chunk, text } for something that can be opened. "Journey UJ-01 names
 * NT-0011. The plan and UJ-01 will need regeneration.", or nothing. affects: codes of chunks. earlier: the id of the requirement
 * that the journeys name (RULE-DIS-19, RULE-DIS-41), or nothing for a new one.
 */
export function affectedPieces(affects, earlier) {
  if (affects.length === 0) return [];
  const journeys = affects.filter((code) => code !== PLAN);
  const isPlanToo = journeys.length < affects.length;
  const joined = (pieces) =>
    pieces.flatMap((one, index) => {
      if (index === 0) return [one];
      return [index === pieces.length - 1 ? ' and ' : ', ', one];
    });
  const links = journeys.map((chunk) => ({ chunk, text: chunk }));
  const isOne = journeys.length === 1;
  const naming =
    earlier && journeys.length > 0
      ? [isOne ? 'Journey ' : 'Journeys ', ...joined(links), ` ${isOne ? 'names' : 'name'} ${earlier}. `]
      : [];
  if (naming.length > 0 && !isPlanToo) return [...naming, `${isOne ? 'It' : 'They'} will need regeneration.`];
  const plan = isPlanToo ? [{ chunk: PLAN, text: 'The plan' }] : [];
  // Each has its link once.
  const again = naming.length > 0 ? journeys : links;
  return [...naming, ...joined([...plan, ...again]), ' will need regeneration.'];
}
/** The same as one text. */
export const affectedText = (affects, earlier) =>
  affectedPieces(affects, earlier)
    .map((one) => one.text ?? one)
    .join('');
/** The confirmed requirement that a link would replace or end, by its id, or undefined. */
export const earlierOf = ({ relation, requirement, today }) => (relation === 'ends' ? requirement.id : today?.id);

/** What became of an expectation, for the list: "NT-0004 To confirm", "Covered by NT-0009". */
export function becameText({ relation, waits, requirement: { id, state } }) {
  if (relation === 'covers') return `Covered by ${id}${waits ? ', to confirm' : ''}`;
  if (relation === 'ends') return `Ends ${id}${waits ? ', to confirm' : ''}`;
  return `${id} ${STATE[state]}`;
}

/** Whether a link leads to the requirement packs, where everybody reads what counts now. */
export const isInPack = ({ waits, requirement }) => !waits && requirement.state === 'confirmed';

/** What one requirement of an answer does, before anybody confirmed it. */
export function actionText({ action, of }) {
  return { new: 'New', replace: `Replaces ${of}`, end: `${of} is no longer wanted`, same: `Already covered by ${of}` }[
    action
  ];
}
