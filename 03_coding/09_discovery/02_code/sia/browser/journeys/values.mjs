// What the pages of plan and journeys say and send, as plain values: what a save changes, which texts leave, the next step, and the
// answers to questions about a chunk. Nothing here knows the page. The server decides everything, and checks it again (AD-3).
import { lookOfText } from '../../../../../00_foundation/02_code/packages/browser/looks.mjs';
import { listOf } from '../../../../../00_foundation/02_code/packages/browser/words.mjs';

export const PLAN = 'PLAN';
const MOST_ANSWERS = 10; // as in the contract, for one chunk

/* ---- What a save does to other chunks ---- */
export const isMockup = (chunk) => chunk.startsWith('SCR-');
const startsLarge = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const marked = (chunk) => {
  if (chunk === PLAN) return 'the plan';
  return isMockup(chunk) ? `the mockup of ${chunk}` : chunk;
};
/** kind: [the words for these chunks, one or several]. In this order, so what is new comes first and what gets worse last. */
const SENTENCES = {
  new: (names, isOne) => `${names} ${isOne ? 'is' : 'are'} new.`,
  comes_back: (names, isOne) =>
    `${names} ${isOne ? 'comes back, with its text if it had one' : 'come back, with their texts if they had some'}.`,
  leaves: (names, isOne) => `${names} ${isOne ? 'leaves' : 'leave'} the plan.`,
  needs_regeneration: (names) => `${startsLarge(names)} will need regeneration.`,
};
/** changes: of checkJourneyAnswer. "UJ-03 is new. UJ-02 will need regeneration.", or nothing (RULE-DIS-26, RULE-DIS-42). */
export const changesText = (changes) =>
  Object.entries(SENTENCES)
    .map(([kind, words]) => {
      const chunks = changes.filter(({ change }) => change === kind).map(({ chunk }) => chunk);
      const names = kind === 'needs_regeneration' ? chunks.map(marked) : chunks;
      return chunks.length > 0 && words(listOf(names), chunks.length === 1);
    })
    .filter(Boolean)
    .join(' ');

/**
 * What the page keeps of a check of this text, and what it knows about the text that it shows: a list, or undefined when nobody
 * checked exactly this one.
 */
export const readOf = ({ data: { changes } }, text) => ({ changes: { of: text, list: changes } });
export const knownChanges = ({ changes }, text) =>
  changes?.of === text && Array.isArray(changes.list) ? changes.list : undefined;
const inOrder = (changes) => changes.map(({ chunk, change }) => `${chunk} ${change}`).sort();
/** Whether a save would change something that the person did not see yet. */
export const isNews = (changes, seen = []) => changes.length > 0 && inOrder(changes).join() !== inOrder(seen).join();

const NO_TEXT = 'not_started';
/** data: of readJourneys. The journeys and mockups that leave and have a text: ["UJ-02 Archive a project"]. */
export const textsThatLeave = (changes, { journeys, screens }) =>
  changes
    .filter(({ change }) => change === 'leaves')
    .flatMap(({ chunk }) => {
      const one = [...journeys, ...screens].find(({ id }) => id === chunk);
      if (!one || (one.mockup ?? one).status === NO_TEXT) return [];
      return [isMockup(chunk) ? `the mockup of ${chunk} ${one.name}` : `${chunk} ${one.name}`];
    });
/** For the question before such a save. */
export function leavingText(names) {
  const isOne = names.length === 1;
  return `${startsLarge(listOf(names))} ${isOne ? 'has a text and leaves' : 'have a text and leave'} the plan. ${
    isOne ? 'It is' : 'They are'
  } no longer part of the document then. The text comes back when the plan has the same id again, and earlier revisions keep it.`;
}

/* ---- The next step ---- */
const WAITS = [NO_TEXT, 'needs_regeneration', 'rework'];
/** data: of readJourneys. { chunk, isAgain }: what has to be drafted next, or undefined. The plan comes first (RULE-DIS-25). */
export function nextStep({ plan, journeys, screens = [], not_planned: lost }) {
  if (WAITS.includes(plan.status) || lost.length > 0) return { chunk: PLAN, isAgain: plan.status !== NO_TEXT };
  const next = journeys.find(({ status }) => WAITS.includes(status));
  if (next) return { chunk: next.id, isAgain: next.status !== NO_TEXT };
  const unseen = screens.find(({ summary, mockup }) => summary !== null && WAITS.includes(mockup.status));
  return unseen && { chunk: unseen.id, isAgain: unseen.mockup.status !== NO_TEXT };
}

/* ---- A pasted answer ---- */
/** Only the text that was read can be saved. A problem that is known already is said first. */
export const whyNotRead = ({ pasted, isRead, isBlocked }) =>
  pasted.trim() !== '' && !isRead && !isBlocked
    ? 'The pasted answer was not read yet. Read it first, or empty its field.'
    : undefined;
/**
 * After something changed that the prompt was made from: the text stays, and the next answer belongs to the new prompt. The questions
 * of the earlier answer stay too, with everything that was typed into them, because nothing of it was sent yet.
 */
export const withNewPrompt = (state) => ({
  ...state,
  ...{ pasted: '', made_from: undefined, isRead: false, call: undefined, from: undefined },
  ...{ copied: undefined, checks: undefined, isBlocked: false, changes: undefined },
});

/* ---- Answers to questions about a chunk ---- */
const isSameQuestion = (one, other) => lookOfText(one.question) === lookOfText(other.question);
/** All answers of a chunk are saved together. A question that was answered before gets the new answer, in its place. */
export const withAnswers = (saved, added) => [
  ...saved.map((one) => added.find((other) => isSameQuestion(one, other)) ?? one),
  ...added.filter((one) => !saved.some((other) => isSameQuestion(one, other))),
];
export const problemOfCount = (answers) =>
  answers.length > MOST_ANSWERS
    ? `SIA keeps up to ${MOST_ANSWERS} answers about one chunk. Remove some under "Answered already" first.`
    : undefined;
/**
 * What saveChunkAnswers gets. sending: of a save without an answer, { version, answers }. The same again has to be exactly the
 * same, so that it is saved only once (S03-4).
 */
export function answersToSend({ version, sending }, saved, added) {
  const isSame = sending && JSON.stringify(withAnswers(sending.answers, added)) === JSON.stringify(sending.answers);
  return isSame ? sending : { version, answers: withAnswers(saved, added) };
}
/** The place of each answer that the server found wrong: { name of its field: what is wrong }. body: what was sent. */
export const fieldsOf = (fields, body, added) =>
  Object.fromEntries(
    Object.entries(fields ?? {}).flatMap(([name, text]) => {
      const sent = body.answers[Number(/^answers\.(\d+)\.answer$/.exec(name)?.[1])];
      const mine = sent && added.find((one) => isSameQuestion(one, sent));
      return mine ? [[mine.name, text]] : [];
    }),
  );
