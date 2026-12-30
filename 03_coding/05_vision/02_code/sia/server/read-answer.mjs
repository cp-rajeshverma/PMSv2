// Reading what an assistant answered (RULE-VIS-11, 12, 14), and a text that a person corrected. Pure functions. An answer is only text: nothing in it starts
// an action, and nothing of it is saved without a person.
import {
  cleanLine,
  cleanText,
  saysSomething,
  withoutHidden,
} from '../../../../00_foundation/02_code/packages/text.mjs';
import { LONGEST_LATER, LONGEST_QUESTION } from './answers.mjs';

const TEXT = '=== SIA TEXT ===';
const QUESTIONS = '=== SIA QUESTIONS ===';
const END = '=== SIA END ===';
const DIVIDING = [TEXT, QUESTIONS, END];

const MOST = 4; // RULE-VIS-11
const INTRODUCTION = '2';
const NOT_COMPLETE =
  'The answer is not complete. Copy it again with the copy button of the code block, from the first line to the last.';
const OTHER_PROMPT =
  'This answers the prompt of a chunk. Paste the answer to the prompt that asks for what is missing.';
export const NO_MARKS = 'The headings have no "#", so the page of the assistant was copied and not its code block.';
const NOT_READ = 'The questions could not be read. Copy the answer again, or ask the assistant to repeat it.';

const blocking = (text) => ({ questions: [], checks: [{ result: 'blocking', text }] });
const linesOf = (content) =>
  withoutHidden(content.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n').replaceAll('\t', ' ')).split('\n');
/** One line of a frame that some assistants put around a part. It is never a part of the answer. */
const isFrame = (line) => /^\s*```\w*\s*$/.test(line);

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
 * read, the text still counts. sections: [{ number, title }] of the chunk.
 */
export function readDraft(content, sections) {
  const lines = cleanDraft(content).split('\n');
  const places = lines.flatMap((line, index) => (DIVIDING.includes(line.trim()) ? [index] : []));
  if (places.length !== 3 || places.some((place, index) => lines[place].trim() !== DIVIDING[index]))
    return { problem: hasPlainHeadings(lines, sections) ? `${NOT_COMPLETE} ${NO_MARKS}` : NOT_COMPLETE };
  const [start, middle, end] = places;
  const numbers = sections.map(({ number }) => number);
  const list = lines.slice(middle + 1, end).filter((line) => !isFrame(line));
  const { questions, warnings, isUnreadable } = questionsIn(list.join('\n'), numbers, numbers[0]);
  return {
    text: withoutFrame(lines.slice(start + 1, middle)),
    questions,
    warnings: isUnreadable ? [NOT_READ] : warnings,
  };
}

/** Some assistants put a frame around the text too. */
function withoutFrame(lines) {
  const inner = cleanDraft(lines.join('\n')).trimEnd().split('\n');
  const isFramed = inner.length > 1 && isFrame(inner[0]) && isFrame(inner.at(-1));
  return cleanDraft((isFramed ? inner.slice(1, -1) : inner).join('\n'));
}

/**
 * The answer to the prompt for what is missing: { questions: [{ section, question, why, recommended }], checks: [{ result,
 * text }] }. sections: the numbers that the template has.
 */
export function readMissing(content, sections) {
  const lines = linesOf(content);
  const names = lines.map((line) => line.trim());
  const places = names.flatMap((name, index) => (DIVIDING.includes(name) ? [index] : []));
  if (places.some((place) => names[place] === TEXT)) return blocking(OTHER_PROMPT);
  const [from, to] = places;
  if (places.length !== 2 || names[from] !== QUESTIONS || names[to] !== END) return blocking(NOT_COMPLETE);
  const inside = lines.slice(from + 1, to).filter((line) => !isFrame(line));
  const { questions, warnings, isUnreadable } = questionsIn(inside.join('\n'), sections, INTRODUCTION);
  if (isUnreadable) return blocking(NOT_READ); // otherwise it would look as if nothing is missing
  const checks = [
    ...warnings.map((warning) => ({ result: 'warning', text: warning })),
    { result: 'passed', text: 'The answer is complete.' },
  ];
  return { questions, checks };
}

/** { questions, warnings, isUnreadable }. other: the section of a question whose own section is not among these. */
function questionsIn(text, sections, other) {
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
  const questions = usable.slice(0, MOST).map(({ section, question, why, recommended }) => ({
    section: sectionIn(section, sections, other),
    question: cut(oneLine(question), LONGEST_QUESTION),
    why: cut(oneLine(why), LONGEST_QUESTION),
    recommended: cut(cleanText(textIn(recommended)), LONGEST_LATER),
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
function sectionIn(value, sections, other) {
  const number = /^(?:§\s*)?0?(\d{1,2})(?!\d)/.exec(textIn(value).trimStart())?.[1];
  return sections.includes(number) ? number : other;
}
