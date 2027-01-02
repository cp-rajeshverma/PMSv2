// Reading what an assistant answered to the prompt of a stage, and a text that a person corrected. Pure functions. An answer is
// only text: nothing in it starts an action, and nothing of it is saved without a person.
import { cleanLine, cleanText, saysSomething, withoutHidden } from './text.mjs';

export const TEXT = '=== SIA TEXT ===';
export const ITEMS = '=== SIA ITEMS ===';
export const QUESTIONS = '=== SIA QUESTIONS ===';
export const END = '=== SIA END ===';
const DIVIDING = [TEXT, QUESTIONS, END];

/** As in the contracts of the stages. */
export const LONGEST_QUESTION = 500;
export const LONGEST_ANSWER = 2000;
const MOST = 4; // questions that one answer can bring
export const NOT_COMPLETE =
  'The answer is not complete. Copy it again with the copy button of the code block, from the first line to the last.';
export const NO_MARKS = 'The headings have no "#", so the page of the assistant was copied and not its code block.';
export const NOT_READ = 'The questions could not be read. Copy the answer again, or ask the assistant to repeat it.';

/** The lines of an answer whose inside is not kept as it is. */
export const linesOf = (content) =>
  withoutHidden(content.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n').replaceAll('\t', ' ')).split('\n');
/** One line of a frame that some assistants put around a part. It is never a part of the answer. */
export const isFrame = (line) => /^\s*```\w*\s*$/.test(line);

/** A text as the run module keeps it, so what is checked is exactly what is saved. Without empty lines around it. */
export function cleanDraft(content) {
  const lines = content
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n')
    .split('\t')
    .map(withoutHidden)
    .join('\t')
    .split('\n');
  const isEmpty = (line) => line.trim() === '';
  const from = lines.findIndex((line) => !isEmpty(line));
  if (from < 0) return '';
  return `${lines.slice(from, lines.findLastIndex((line) => !isEmpty(line)) + 1).join('\n')}\n`;
}

/** The first line that belongs around a text and not into it, or undefined. */
export const dividingLineIn = (lines) => lines.map((line) => line.trim()).find((line) => DIVIDING.includes(line));

/** Whether the headings of these sections are there without their "#". */
export function hasPlainHeadings(lines, sections) {
  const plain = new Set(sections.flatMap(({ number, title }) => [`${number}. ${title}`, `${number} ${title}`]));
  return !lines.some((line) => line.startsWith('##')) && lines.some((line) => plain.has(line.trim()));
}

/**
 * The answer to the prompt of a chunk: { text, questions, warnings }, or { problem }. When only the questions cannot be
 * read, the text still counts. sections: [{ number, title }] of the chunk. Without any the text is one code block with a sentence, whose
 * frame belongs to it, and a question has no section.
 */
export function readDraft(content, sections) {
  const lines = cleanDraft(content).split('\n');
  const places = lines.flatMap((line, index) => (DIVIDING.includes(line.trim()) ? [index] : []));
  if (places.length !== 3 || places.some((place, index) => lines[place].trim() !== DIVIDING[index]))
    return { problem: hasPlainHeadings(lines, sections) ? `${NOT_COMPLETE} ${NO_MARKS}` : NOT_COMPLETE };
  const [start, middle, end] = places;
  const numbers = sections.map(({ number }) => number);
  const list = lines.slice(middle + 1, end).filter((line) => !isFrame(line));
  const { questions, warnings, isUnreadable } = questionsIn(list.join('\n'), ({ section }) => ({
    section: sectionIn(section, numbers, numbers[0] ?? ''),
  }));
  return {
    text: (sections.length > 0 ? withoutFrame : ownLines)(lines.slice(start + 1, middle)),
    questions,
    warnings: isUnreadable ? [NOT_READ] : warnings,
  };
}

const ownLines = (lines) => cleanDraft(lines.join('\n'));
/** Some assistants put a frame around the text too. */
function withoutFrame(lines) {
  const inner = cleanDraft(lines.join('\n')).trimEnd().split('\n');
  const isFramed = inner.length > 1 && isFrame(inner[0]) && isFrame(inner.at(-1));
  return cleanDraft((isFramed ? inner.slice(1, -1) : inner).join('\n'));
}

/**
 * The list of questions in an answer: { questions: [{ ...its place, question, why, recommended }], warnings, isUnreadable }.
 * placeOf(one): what a question is about, for example { section: '5' }.
 */
export function questionsIn(text, placeOf) {
  const list = parsed(text);
  const usable = Array.isArray(list) ? list.filter((one) => saysSomething(textIn(one?.question))) : [];
  if (!Array.isArray(list) || (usable.length === 0 && list.length > 0))
    return { questions: [], warnings: [], isUnreadable: true };
  let isCut = false;
  const cut = (value, longest) => {
    const letters = [...value];
    if (letters.length <= longest) return value;
    isCut = true;
    return letters.slice(0, longest).join('').trimEnd();
  };
  const questions = usable.slice(0, MOST).map((one) => ({
    ...placeOf(one),
    question: cut(oneLine(one.question), LONGEST_QUESTION),
    why: cut(oneLine(one.why), LONGEST_QUESTION),
    recommended: cut(cleanText(textIn(one.recommended)), LONGEST_ANSWER),
  }));
  const warnings = [
    usable.length < list.length && 'A question without a text was left out.',
    usable.length > MOST && `The answer has ${usable.length} questions. Only the first ${MOST} count.`,
    isCut && 'A text was too long, so its end was cut off.',
  ].filter(Boolean);
  return { questions, warnings, isUnreadable: false };
}

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined; // the caller says it in words for the person
  }
}

const textIn = (value) => (['string', 'number'].includes(typeof value) ? String(value) : '');
const oneLine = (value) => cleanLine(cleanText(textIn(value)).replaceAll('\n', ' '));

/** "§5", 5 and "5. Objectives" are section 5, and 12.2 is a part of 12. An unknown one becomes the other. */
export function sectionIn(value, sections, other) {
  const number = /^(?:§\s*)?0?(\d{1,2})(?!\d)/.exec(textIn(value).trimStart())?.[1];
  return sections.includes(number) ? number : other;
}
