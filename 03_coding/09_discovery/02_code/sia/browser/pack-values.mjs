// The pages of a requirement pack, as plain values. The server gives the next page after the last requirement of the one before
// (S03-7). So the way back is the list of the places where the earlier pages began. Nothing here knows the page.
import { numberOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';

const ON_A_PAGE = 50;
const FROM_THE_BEGINNING = '';

/** isAll: also those that do not count any more. after: for each page until this one, the requirement before it. */
export const firstPage = (isAll) => ({ isAll, after: [FROM_THE_BEGINNING] });
/** turn: later or earlier. */
export function laterPage({ isAll, after, answer }, turn) {
  if (turn === 'earlier') return { isAll, after: after.length > 1 ? after.slice(0, -1) : after };
  return { isAll, after: [...after, answer.data.requirements.at(-1).requirement.id] };
}
/** What readRequirements is asked. */
export function packQuery({ kind, isAll, after }) {
  const last = after.at(-1);
  return new URLSearchParams({
    ...{ kind, which: isAll ? 'all' : 'in_force', limit: String(ON_A_PAGE) },
    ...(last && { after: last }),
  }).toString();
}

/** "51 to 100 of 400". How many there are with the replaced ones nobody says, so then only the place. */
export function rangeText({ isAll, after, answer: { data, more } }) {
  const before = (after.length - 1) * ON_A_PAGE;
  if (data.requirements.length === 0) return 'None on this page'; // they ended since the page before was read
  const here = `${numberOf(before + 1)} to ${numberOf(before + data.requirements.length)}`;
  if (!isAll) return `${here} of ${numberOf(data.in_force)}`;
  return more ? here : `${here} of ${numberOf(before + data.requirements.length)}`;
}

/** answers: of readRequirements. */
export const isEverythingEmpty = (answers) => answers.every(({ data }) => data.requirements.length === 0);
/** Whether the whole pack is shown, and everything in it counts. */
export const isNothingMore = ({ after, answer: { data, more } }) =>
  after.length === 1 && !more && data.requirements.every(({ requirement }) => requirement.state === 'confirmed');
