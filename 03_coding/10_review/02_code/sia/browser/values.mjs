// What the pages of the reviews decide, as plain values. Nothing here knows the page. The server decides everything, and checks it again (AD-3).
import { rolesText } from './words.mjs';

const LONGEST_COMMENT = 1000; // as in the contract, like the next one
const LONGEST_NAME = 60;
const isTooLong = (text, most) => [...text].length > most;

/* ---- Section review. data: of readSectionReview ---- */
/** Reviews and requirements to confirm together, as in the navigation. */
export const countsOf = ({ reviews, requirements }) => ({
  mine: reviews.mine + requirements.mine,
  all: reviews.all + requirements.all,
});
export const bothText = (reviews, requirements) =>
  `${reviews} ${reviews === 1 ? 'review' : 'reviews'}, ${requirements} ${requirements === 1 ? 'requirement' : 'requirements'} to confirm`;
/** Also nothing that could be sent. */
export const isNothingWaiting = (data) => countsOf(data).all === 0 && data.not_ready.length === 0;

/* ---- The form ---- */
/** typed: { role: a code, person, comment }. Role and person are undefined until somebody chose or typed them. */
export const keptFrom = (kept) =>
  typeof kept?.comment === 'string'
    ? { role: kept.role, person: kept.person, comment: kept.comment }
    : { role: undefined, person: undefined, comment: '' };

/**
 * What the form shows: { role: of the chunk, hasDecided: it has validated, person: who decided, for a role of somebody else }. It begins with
 * an own role that has not decided, then with any that has not.
 */
export function choiceOf(roles, { role: code, person }) {
  const isOpen = ({ review }) => review === null;
  const role =
    roles.find((one) => one.role === code) ??
    roles.find((one) => one.is_mine && isOpen(one)) ??
    roles.find(isOpen) ??
    roles.find((one) => one.is_mine) ??
    roles[0];
  return { role, hasDecided: !isOpen(role), person: role.is_mine ? '' : (person ?? role.people[0] ?? '') };
}

/** { field: what is wrong }, named as in the contract. */
export function problemsOf({ decision, isMine, person, comment }) {
  const wrong = {};
  if (!isMine && person.trim() === '') wrong.decided_by = 'Name the person who decided.';
  else if (!isMine && isTooLong(person.trim(), LONGEST_NAME)) wrong.decided_by = 'Write a name of up to 60 characters.';
  if (decision === 'sent_back' && !/[\p{L}\p{N}]/u.test(comment)) wrong.comment = 'Say what has to change.';
  else if (isTooLong(comment.trim(), LONGEST_COMMENT)) wrong.comment = 'Write a comment of up to 1,000 characters.';
  return wrong;
}

/** What reviewChunk gets. data: of readChunkReview. role: one of its roles. RULE-REV-11: with what the page showed. */
export const bodyOf = ({ version }, { role, decision, person, comment }) => ({
  ...{ version, role: role.role, seen: role.review?.number ?? null, decision },
  ...{ comment: comment.trim(), decided_by: role.is_mine ? '' : person.trim() },
});

const LATE = 'Your decision was saved. The chunk was changed since, so it does not count any more.';
/**
 * data: as it is after the decision. role: the code of the one for which it was made. When an answer was lost and the same is sent again, the
 * chunk can be another one by now.
 */
export function saidAfter({ title, roles, status }, decision, role) {
  const isMade = roles.find((one) => one.role === role)?.review?.decision === decision;
  if (decision === 'sent_back' ? status !== 'rework' : !isMade) return LATE;
  if (decision === 'sent_back')
    return 'Sent back. Everybody who can write reads your comment on the page of the chunk.';
  const left = roles.filter(({ review }) => review === null).map(({ name }) => name);
  if (left.length === 0) return `${title} is validated.`;
  return `Validated. ${rolesText(left)} still ${left.length === 1 ? 'has' : 'have'} to decide.`;
}
