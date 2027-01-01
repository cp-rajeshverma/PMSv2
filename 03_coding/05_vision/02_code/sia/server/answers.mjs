// The answers of a run: how they are cleaned, compared and counted. Pure functions, without a database.
// content: as it is stored, { answers: { Q01: { text, does_not_apply } }, volumes: [{ id, what, who, normal, busiest,
// when }], growth, later: [{ id, section, question, answer }] }. set: the questions of the library.
import {
  LONGEST_ANSWER as LONGEST_LATER,
  LONGEST_QUESTION,
} from '../../../../00_foundation/02_code/packages/answer.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, cleanText, problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';

// The same limits as in the contract. Cleaning can make a text longer than what the contract has counted.
const LONGEST_ANSWER = 4000;
const LONGEST_LINE = 200;
const MOST_LATER = 40;
const HIGHEST_NUMBER = 999; // of a row or an answer given later, because their ids have at most three digits
const LINES = ['what', 'who', 'when'];

const idOf = (prefix) => (number) => `${prefix}-${String(number).padStart(2, '0')}`;
const volumeId = idOf('VOL');
const laterId = idOf('LA');
const numberOf = (id) => Number(id.split('-')[1]);

/** All questions in their order. */
export const questionsOf = (set) => set.steps.flatMap(({ questions }) => questions);

/** What is there before the first save. */
export const preparedContent = (set) => ({
  answers: {},
  volumes: set.volumes.map(({ id, name }) => ({ id, what: name, who: '', normal: null, busiest: null, when: '' })),
  growth: set.growth,
  later: [],
});
/** RULE-VIS-10: the ids that the library has used already. */
export const lastPrepared = (set) => Math.max(0, ...set.volumes.map(({ id }) => numberOf(id)));

/** RULE-VIS-02. A later library can have taken the possibility away. Then it is no answer any more. */
export const isLeftOut = ({ id, may_not_apply }, { answers }) =>
  may_not_apply === true && !!answers[id]?.does_not_apply;

/** RULE-VIS-01: a figure in the row of the library answers its question too. */
export const isInVolumes = ({ answered_by_volume: row }, { volumes }) =>
  row !== undefined && volumes.some(({ id, normal }) => id === row && normal !== null);

const isAnswered = (question, content) =>
  !!content.answers[question.id]?.text || isLeftOut(question, content) || isInVolumes(question, content);

/** RULE-VIS-01: { answered, questions, missing: the ids of those that the draft needs }. */
export function progressOf(set, content) {
  const questions = questionsOf(set);
  const open = questions.filter((question) => !isAnswered(question, content));
  return {
    answered: questions.length - open.length,
    questions: questions.length,
    missing: open.filter(({ needed }) => needed).map(({ id }) => id),
  };
}

const wrongInput = (fields) => {
  throw new Refusal(400, 'wrong_input', 'Some fields are not filled in correctly.', { fields });
};
const refuse = (code, message, field) => {
  throw new Refusal(422, code, message, field ? { fields: { [field]: message } } : {});
};

/** What a page sent, as it would be saved. Nothing is refused here, so a repeat can be recognized first. */
export const cleanInput = ({ answers, volumes, growth, later }) => ({
  answers: answers.map((one) => ({ ...one, text: cleanText(one.text) })),
  volumes: volumes.map((row) => ({ ...row, ...Object.fromEntries(LINES.map((name) => [name, cleanLine(row[name])])) })),
  growth,
  later: later.map(({ id, answer }) => ({ id, answer: cleanText(answer) })),
});

/** What the contract cannot see, because it counts before the text is cleaned. Named like the fields of the contract. */
function checkTexts({ answers, volumes, later }) {
  const wrong = {};
  answers.forEach(({ text }, index) => {
    if ([...text].length > LONGEST_ANSWER) wrong[`answers.${index}.text`] = 'This has more than 4,000 characters.';
  });
  volumes.forEach((row, index) => {
    for (const name of LINES) {
      const problem = row[name] && problemOf(row[name], LONGEST_LINE);
      if (problem) wrong[`volumes.${index}.${name}`] = `This ${problem}.`;
    }
  });
  later.forEach(({ answer }, index) => {
    if (!isLaterAnswer(answer)) wrong[`later.${index}.answer`] = NO_LATER_ANSWER;
  });
  if (Object.keys(wrong).length > 0) wrongInput(wrong);
}
const isLaterAnswer = (text) => text !== '' && [...text].length <= LONGEST_LATER;
const NO_LATER_ANSWER = 'Write an answer of up to 2,000 characters.';

const OLD_PAGE = 'Load the page again.';
/** Every id has to be known, and there once. lastVolume: the highest number that this run has used. */
function checkIds({ answers, volumes, later }, { set, saved, lastVolume }) {
  const questions = new Map(questionsOf(set).map((question) => [question.id, question]));
  const once = (list, name) => {
    const ids = list.map(({ id }) => id).filter((id) => id !== null);
    const index = ids.findIndex((id, place) => ids.indexOf(id) !== place);
    if (index >= 0) refuse('sent_twice', `${ids[index]} was sent twice. ${OLD_PAGE}`, name);
  };
  once(answers, 'answers');
  once(volumes, 'volumes');
  once(later, 'later');
  answers.forEach(({ id, text, does_not_apply }, index) => {
    const question = questions.get(id);
    if (!question) refuse('unknown_question', `The question ${id} does not exist any more. ${OLD_PAGE}`, 'answers');
    if (!does_not_apply) return;
    const field = `answers.${index}.does_not_apply`;
    if (!question.may_not_apply) refuse('RULE-VIS-02', `"Does not apply" is not possible for ${id}.`, field);
    if (text) refuse('RULE-VIS-02', `${id} has an answer and "Does not apply". Choose one of them.`, field);
  });
  // Also a removed row can come back with its own id: after a conflict a person can keep the text that still has it.
  const isUsed = (id) => volumeId(numberOf(id)) === id && numberOf(id) >= 1 && numberOf(id) <= lastVolume;
  const unknown = volumes.find(({ id }) => id !== null && !isUsed(id));
  if (unknown) refuse('RULE-VIS-10', `The row ${unknown.id} does not exist. ${OLD_PAGE}`, 'volumes');
  const gone = later.find(({ id }) => !saved.later.some((one) => one.id === id));
  if (gone) refuse('unknown_answer', `The later answer ${gone.id} does not exist any more. ${OLD_PAGE}`, 'later');
}

/** Answers without a text and without "Does not apply" are not stored. The order in the text is always the same. */
const answersIn = (list) =>
  Object.fromEntries(
    list
      .filter(({ text, does_not_apply }) => text || does_not_apply)
      .map(({ id, text, does_not_apply }) => [id, { text, does_not_apply }])
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** The page does not know a question that has left the library, so its answer stays, and comes back with the question. */
function keptAnswers({ answers }, set) {
  const known = new Set(questionsOf(set).map(({ id }) => id));
  return Object.entries(answers)
    .filter(([id]) => !known.has(id))
    .map(([id, answer]) => ({ id, ...answer }));
}

/** The content that a save makes. input: of cleanInput. saved: the content of now. New rows keep the id null. */
const contentOf = (input, { set, saved }) => ({
  answers: answersIn([...keptAnswers(saved, set), ...input.answers]),
  volumes: input.volumes,
  growth: input.growth,
  // Section and question never change, so the page sends only the answer.
  later: saved.later.flatMap((one) => {
    const kept = input.later.find(({ id }) => id === one.id);
    return kept ? [{ ...one, answer: kept.answer }] : [];
  }),
});

const rowText = ({ id, what, who, normal, busiest, when }) => JSON.stringify([id, what, who, normal, busiest, when]);

/** Whether a save sends exactly what is saved now. A new row has no id yet, so it is compared without it. */
export function isSaved(input, { set, saved }) {
  const wanted = contentOf(input, { set, saved });
  return (
    input.later.length === wanted.later.length &&
    JSON.stringify([wanted.answers, wanted.growth, wanted.later]) ===
      JSON.stringify([saved.answers, saved.growth, saved.later]) &&
    wanted.volumes.length === saved.volumes.length &&
    wanted.volumes.every((row, index) => {
      const now = saved.volumes[index];
      return rowText(row) === rowText(row.id === null ? { ...now, id: null } : now);
    })
  );
}

/** Checks a save and gives { content, lastVolume }, with the ids of new rows (RULE-VIS-10). */
export function readSave(input, { set, saved, lastVolume }) {
  checkTexts(input);
  checkIds(input, { set, saved, lastVolume });
  let last = lastVolume;
  const { volumes, ...content } = contentOf(input, { set, saved });
  const numbered = volumes.map(({ id, ...row }) => {
    if (id !== null) return { id, ...row };
    last += 1;
    return { id: volumeId(last), ...row };
  });
  if (last > HIGHEST_NUMBER) refuse('RULE-VIS-10', 'This run had too many rows. Change a row instead of adding one.');
  return { content: { ...content, volumes: numbered }, lastVolume: last };
}

/** The answers to questions that came back, added to the saved ones. sections: the numbers that the template has. */
export function readLater(given, { saved, lastLater, sections }) {
  const read = given.map(({ section, question, answer }) => ({
    ...{ section, question: cleanLine(cleanText(question).replaceAll('\n', ' ')), answer: cleanText(answer) },
  }));
  const wrong = {};
  read.forEach(({ question, answer }, index) => {
    if (question === '' || [...question].length > LONGEST_QUESTION)
      wrong[`answers.${index}.question`] = 'This question cannot be read.';
    if (!isLaterAnswer(answer)) wrong[`answers.${index}.answer`] = NO_LATER_ANSWER;
  });
  if (Object.keys(wrong).length > 0) wrongInput(wrong);
  const unknown = read.find(({ section }) => !sections.includes(section));
  if (unknown) refuse('unknown_section', `The vision has no section ${unknown.section}. ${OLD_PAGE}`, 'answers');
  if (saved.later.length + read.length > MOST_LATER)
    refuse(
      'too_many_answers',
      `There can be ${MOST_LATER} later answers. Put some into the answers of the questions, and remove them there.`,
    );
  const last = lastLater + read.length;
  if (last > HIGHEST_NUMBER)
    refuse('too_many_answers', 'This run had too many later answers. Change one instead of adding one.');
  const added = read.map((one, index) => ({ id: laterId(lastLater + index + 1), ...one }));
  return { content: { ...saved, later: [...saved.later, ...added] }, lastLater: last };
}

/** For the entry in the activity log: which ids differ, without any text: { questions, volumes }, as texts. */
export function differences(before, after) {
  const idsOf = (textsOf) => {
    const [then, now] = [before, after].map((content) => new Map(textsOf(content)));
    const ids = [...new Set([...then.keys(), ...now.keys()])];
    return ids.filter((id) => then.get(id) !== now.get(id)).sort();
  };
  const questions = idsOf(({ answers, later }) => [
    ...Object.entries(answers).map(([id, answer]) => [id, JSON.stringify(answer)]),
    ...later.map(({ id, answer }) => [id, answer]),
  ]);
  const volumes = idsOf(({ volumes: rows }) => rows.map((row) => [row.id, rowText(row)]));
  if (before.growth !== after.growth) volumes.push('growth');
  return { questions: questions.join(', '), volumes: volumes.join(', ') };
}
