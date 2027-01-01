// What the page of the translation keeps, as plain values: the pasted answer, what SIA found in it, and the answers of the person
// to the questions that came back. Nothing here knows the page.

import { lookOfText } from '../../../../00_foundation/02_code/packages/browser/looks.mjs';
import { isMarks } from '../../../../00_foundation/02_code/packages/browser/prompt.mjs';

const isText = (value) => typeof value === 'string';
const LONGEST = 2000; // as in the contract, for one answer
const NO_ANSWER = { pasted: '', made_from: undefined, call: undefined, from: undefined, found: undefined };

/**
 * { copied, pasted, made_from, call, from: see prompt.mjs of the foundation, found: of checkTranslation, answers: as they stand in
 * the fields, key: of taking the requirements over, sending: { 'EXP-003': key } of the answers, added: the expectations whose
 * answers are saved already, isSent: taking over was sent, and no answer came }. copied stays: the prompt that was copied can still be answered.
 */
export const emptyState = (copied) => ({ ...NO_ANSWER, copied, answers: [], sending: {}, added: [], isSent: false });

/** kept: what the browser has stored, which can be of another version of this page. */
export function stateFrom(kept) {
  const copied = isMarks(kept?.copied) ? kept.copied : undefined;
  const isFound = ({ found, answers }) =>
    found === undefined ||
    (Array.isArray(found?.data?.checks) &&
      Array.isArray(found.data.items) &&
      Array.isArray(found.data.questions) &&
      typeof found.can?.save?.ok === 'boolean' &&
      Array.isArray(answers) &&
      answers.length === found.data.questions.length &&
      answers.every(isText));
  const isRight = isText(kept?.pasted) && isMarks(kept.made_from) && isFound(kept);
  return isRight ? { ...emptyState(copied), ...structuredClone(kept), copied } : emptyState(copied);
}
export const hasText = ({ pasted, found }) => pasted.trim() !== '' || found !== undefined;

/** found: of checkTranslation. The recommended answers are filled in (RULE-DIS-12). */
export const withFound = (state, found) => ({
  ...state,
  ...{ found, readFrom: state.pasted, key: crypto.randomUUID(), sending: {}, added: [], isSent: false },
  answers: found.data.questions.map(({ recommended }) => recommended),
});
export const withoutFound = (state) => ({
  ...{ ...state, found: undefined, answers: [], sending: {}, added: [], isSent: false },
});
/** Whether the page still shows what was found in exactly this text. Otherwise nobody knows what would be taken over (RULE-DIS-13). */
export const isReadAsItIs = ({ found, pasted, readFrom }) => found !== undefined && pasted === readFrom;
/** Whether a later look at the same answer says something else, for example because a colleague changed an expectation. */
export const saysOther = (found, again) => JSON.stringify(found.data.checks) !== JSON.stringify(again.data.checks);

const isOther = ({ recommended }, answer) => lookOfText(recommended) !== lookOfText(answer);
/** The requirements assume the recommended answers, so another one needs another translation. */
export const hasOtherAnswers = ({ found, answers }) =>
  found?.data.questions.some((one, index) => isOther(one, answers[index])) === true;
/** Whether an answer that comes by itself would replace something that the person wrote. */
export const mayLose = (state) =>
  (state.pasted.trim() !== '' && state.pasted !== state.readFrom) || hasOtherAnswers(state);

export const problemOfAnswer = (answer) =>
  [...answer.replace(/\r\n?/g, '\n')].length > LONGEST ? 'Write an answer of up to 2,000 characters.' : undefined;
/** What is sent: one request for each expectation, [{ id, answers: [{ question, answer }] }]. An empty field skips its question. */
export function answersToSend({ found, answers, added }) {
  const used = found.data.questions
    .map(({ expectation, question }, index) => ({ expectation, question, answer: answers[index].trim() }))
    .filter(({ answer, expectation }) => answer !== '' && !added.includes(expectation));
  return [...Map.groupBy(used, ({ expectation }) => expectation)].map(([id, list]) => ({
    id,
    answers: list.map(({ question, answer }) => ({ question, answer })),
  }));
}
