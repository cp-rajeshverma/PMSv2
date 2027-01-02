// What a person does with one chunk of a document, in every stage, as plain values: the text that is not saved, the questions that came
// back, and what is sent. Nothing here knows the page. The server decides everything, and checks it again (AD-3).
//
// state: {
//   copied, pasted, made_from, isRead    see prompt.mjs. isRead: the pasted answer is in the text already
//   call, from                           the call of SIA whose answer was read, see prompt.mjs
//   isUntouched                          whether nobody changed anything since an answer was read
//   checks, isBlocked                    of the last check, or checks is undefined
//   questions: [{ section, question, why, answer, what }]    what: use, open or out (RULE-VIS-12)
//   draft: { text, made_from, seen, base }                   the text that is not saved, or undefined. seen, base: revision
//                                                            and version, and the text that was saved when the person began
//   sent: { text, seen, open }           a save without an answer. open: the questions that went with it
//   key, isSent, version                 of sending answers, see the stage
// }
// chunk: the data of readVisionChunk or readJourneyChunk.
import { lookOfText } from '../../../../00_foundation/02_code/packages/browser/looks.mjs';

const LONGEST_TEXT = 60_000; // as in the contract
const LONGEST_OPEN = 1000;
const LONGEST_ADDED = 2000;
const MOST_OPEN = 4;
/** A chunk with one of these can be saved with the text that it has (RULE-VIS-23, RULE-REV-18). */
const SAVED_AS_IT_IS = ['needs_regeneration', 'rework'];

/* ---- What the browser keeps ---- */
const isText = (value) => typeof value === 'string';
const isObject = (value) => typeof value === 'object' && value !== null;
const isQuestion = (one) =>
  ['section', 'question', 'why', 'answer'].every((name) => isText(one?.[name])) &&
  ['use', 'open', 'out'].includes(one.what);
const isSeen = (seen) => seen === null || (isText(seen?.revision) && Number.isInteger(seen.version));
const isDraft = (draft) => isText(draft?.text) && isText(draft.base) && isObject(draft.made_from) && isSeen(draft.seen);
const isSending = (sent) => isText(sent?.text) && isSeen(sent.seen) && Array.isArray(sent.open);
/** What is stored can be of another version of this page. */
const isState = (kept) =>
  isText(kept?.pasted) &&
  (kept.pasted === '' || isObject(kept.made_from)) &&
  Array.isArray(kept.questions) &&
  kept.questions.every(isQuestion) &&
  (kept.checks === undefined ||
    (Array.isArray(kept.checks) && kept.checks.every((one) => isText(one?.result) && isText(one.text)))) &&
  (kept.draft === undefined || isDraft(kept.draft)) &&
  (kept.sent === undefined || isSending(kept.sent));

export const emptyState = (copied) => ({ copied, pasted: '', isRead: false, isBlocked: false, questions: [] });
/** kept: of the store, or nothing. version: of the saved answers now. */
export function stateFrom(kept, version) {
  const copied = isObject(kept?.copied) ? kept.copied : undefined;
  const state = isState(kept) ? { ...structuredClone(kept), copied } : emptyState(copied);
  // Sent without an answer: the same again has to be the same, also its version (S03-5).
  return { ...state, version: state.isSent ? state.version : version };
}
/** Whether the person would miss something of it. The marks of a copied prompt alone are nothing that somebody typed. */
/** Whether an answer that comes by itself would replace something that the person wrote. One that was only read can go. */
export const mayLose = ({ pasted, isRead, isUntouched, draft }) =>
  (draft !== undefined && !isUntouched) || (pasted.trim() !== '' && !isRead);
export const hasTyped = ({ pasted, draft, questions }) =>
  pasted.trim() !== '' || draft !== undefined || questions.length > 0;

/* ---- What is saved, and what is not ---- */
const isSameSeen = (one, other) => one?.revision === other?.revision && one?.version === other?.version;
const isSameText = (one, other) => lookOfText(one ?? '') === lookOfText(other ?? '');

/**
 * The typed text on top of what is saved now (AD-9). Gives { state, how }. how:
 * - undefined: nothing to say. A save of another chunk, or a mark, can have changed what "seen" says, but not the text.
 * - conflict: somebody else saved another text. The person chooses first.
 * - saved: the save without an answer has arrived, and nothing was typed since.
 * - saved_before: it has arrived, and the text was changed since. Its open questions are saved, and not sent again.
 */
export function ontoSaved(state, { seen, text, status }) {
  const { draft, sent } = state;
  if (!draft || isSameSeen(draft.seen, seen)) return { state };
  const current = { ...state, draft: { ...draft, seen, base: text ?? '' } };
  if (sent && status === 'draft' && isSameText(text, sent.text) && !isSameSeen(sent.seen, seen)) {
    const questions = state.questions.filter(({ question }) => !sent.open.includes(question));
    if (isSameText(draft.text, text)) return { state: afterSave(state), how: 'saved' };
    return { state: { ...current, questions, sent: undefined }, how: 'saved_before' };
  }
  if (isSameText(text, draft.base) || isSameText(text, draft.text)) return { state: current };
  return { state, how: 'conflict' };
}
/** The text of the person stays, and replaces the saved one with the next save. */
export const withMine = (state, { seen, text }) => ({
  ...state,
  ...{ draft: { ...state.draft, seen, base: text ?? '' }, sent: undefined },
});
/** What is left after a save: an answer that was pasted and not read yet. */
export function afterSave({ copied, pasted, made_from, isRead, version }) {
  const state = { ...emptyState(copied), version };
  return pasted.trim() === '' || isRead ? state : { ...state, pasted, made_from };
}

/**
 * When SIA made the prompt is only for counting. A saved text has no such time, and is the same with one. Marks that an earlier
 * version of this page kept do not say whose template it was: that of the platform.
 */
const marksOf = ({ at: _at, template_of: of = 'platform', ...marks }) => JSON.stringify([marks, of]);
/** With every change of the text. fallback: marks for a text that SIA knows none of. */
export function withText(state, text, chunk, fallback) {
  const saved = chunk.made_from ?? fallback;
  const draft = state.draft ?? { made_from: saved, seen: chunk.seen, base: chunk.text ?? '' };
  const isAsSaved = text === chunk.text && marksOf(draft.made_from) === marksOf(saved) && !state.sent;
  return { ...state, isUntouched: false, draft: isAsSaved ? undefined : { ...draft, text } };
}

/** After "Read the answer". answer: of checkAnswer. An answer without a text changes no text. */
export function withAnswer(state, { data, can }, { seen, text }) {
  const read = { ...state, isRead: true, isUntouched: true, checks: data.checks, isBlocked: !can.save.ok };
  if (data.text === '') return { ...read, isRead: false };
  // What stays open is not in SIA yet, so no prompt knows it. When it comes back, the decision of the person counts.
  const kept = state.questions.filter(({ what }) => what === 'open');
  const isNew = ({ question }) => !kept.some((one) => isSameText(one.question, question));
  return {
    ...read,
    draft: { text: data.text, made_from: state.made_from, seen, base: text ?? '' },
    questions: [
      ...kept,
      ...data.questions
        .filter(isNew)
        .map(({ recommended, ...question }) => ({ ...question, answer: recommended, what: 'use' })),
    ],
  };
}
/** After the check of a text that was corrected by hand. */
export const withCheck = (state, { data, can }) => ({ ...state, checks: data.checks, isBlocked: !can.save.ok });

/** The answers were added, and the next prompt has them. What stays open waits for the save, or for a sending of its own. */
export const afterAdding = (state) => ({
  ...state,
  ...{ pasted: '', made_from: undefined, isRead: false, call: undefined, from: undefined },
  questions: state.questions.filter(({ what }) => what === 'open'),
});

/* ---- Saving ---- */
/** The text that a save would write, with its marks, or undefined when there is nothing to save. */
function textToSave({ draft }, chunk) {
  if (draft) return { text: draft.text, made_from: draft.made_from };
  // A text that is still right can be saved as it is, which ends the mark.
  return SAVED_AS_IT_IS.includes(chunk.status) && chunk.text !== null
    ? { text: chunk.text, made_from: chunk.made_from }
    : undefined;
}

/** Why the save pair is off although this person could save, or undefined. */
export function whyNotYet(state, chunk) {
  const isThere = state.draft !== undefined || chunk.text !== null;
  if (state.isBlocked)
    return isThere
      ? 'Correct the blocking problem in the text and select "Check the text", or read another answer.'
      : 'Read a complete answer before saving.';
  if (!textToSave(state, chunk)) return isThere ? 'Nothing has changed.' : 'Read the answer before saving.';
  if (state.questions.some(({ what }) => what === 'use'))
    return 'Add your answers and ask again, or keep the question open.';
  if (openOf(state).some(({ answer }) => problemOfOpen(answer)))
    return 'The answer to an open question is too long. It can have up to 1,000 characters.';
  if (openOf(state).length > MOST_OPEN)
    return `One save can keep ${MOST_OPEN} questions open. Answer the others, or leave them out.`;
  return undefined;
}
const openOf = ({ questions }) => questions.filter(({ what }) => what === 'open');

/** What saveVisionChunk and saveJourneyChunk get. as: update or revision. */
export const bodyOf = (state, chunk, as) => ({
  ...{ as, seen: chunk.seen },
  ...textToSave(state, chunk),
  open_questions: openOf(state).map(({ section, question, answer }) => ({ section, question, answer })),
});
/** After a save without an answer: what went with it. */
export const withSent = (state, { text, seen, open_questions }) => ({
  ...state,
  sent: { text, seen, open: open_questions.map(({ question }) => question) },
});

export const problemOfText = (text) => {
  if (text.trim() === '') return 'Write the text first, or read the answer again.';
  return [...text].length > LONGEST_TEXT ? 'Write a text of up to 60,000 characters.' : undefined;
};
export const problemOfOpen = (answer) =>
  [...answer].length > LONGEST_OPEN ? 'Write an answer of up to 1,000 characters.' : undefined;
/** Of an answer that the next prompt gets. */
export const problemOfAdded = (answer) =>
  [...answer].length > LONGEST_ADDED ? 'Write an answer of up to 2,000 characters.' : undefined;
