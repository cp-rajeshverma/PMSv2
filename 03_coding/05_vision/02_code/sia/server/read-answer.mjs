// Reading what an assistant answered (RULE-VIS-11, 12, 14). Pure functions. An answer is only text: nothing in it starts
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
const NOT_COMPLETE =
  'The answer is not complete. Copy it again with the copy button of the code block, from the first line to the last.';
const OTHER_PROMPT =
  'This answers the prompt of a chunk. Paste the answer to the prompt that asks for what is missing.';
const NOT_READ = 'The questions could not be read. Copy the answer again, or ask the assistant to repeat it.';

const blocking = (text) => ({ questions: [], checks: [{ result: 'blocking', text }] });
const linesOf = (content) =>
  withoutHidden(content.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n').replaceAll('\t', ' ')).split('\n');
/** One line of a frame that some assistants put around the questions. It is never a part of the questions. */
const isFrame = (line) => /^\s*```\w*\s*$/.test(line);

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
  return readQuestions(inside.join('\n'), sections);
}

function readQuestions(text, sections) {
  const list = parsed(text);
  if (!Array.isArray(list)) return blocking(NOT_READ);
  const usable = list.filter((one) => saysSomething(textIn(one?.question)));
  if (usable.length === 0 && list.length > 0) return blocking(NOT_READ); // otherwise it would look as if nothing is missing
  let isCut = false;
  const cut = (value, longest) => {
    const letters = [...value];
    if (letters.length <= longest) return value;
    isCut = true;
    return letters.slice(0, longest).join('').trimEnd();
  };
  const questions = usable.slice(0, MOST).map(({ section, question, why, recommended }) => ({
    section: sectionIn(section, sections),
    question: cut(oneLine(question), LONGEST_QUESTION),
    why: cut(oneLine(why), LONGEST_QUESTION),
    recommended: cut(cleanText(textIn(recommended)), LONGEST_LATER),
  }));
  const warnings = [
    usable.length < list.length && 'A question without a text was left out.',
    usable.length > MOST && `The answer has ${usable.length} questions. Only the first ${MOST} count.`,
    isCut && 'A text was too long, so its end was cut off.',
  ].filter(Boolean);
  const checks = [
    ...warnings.map((warning) => ({ result: 'warning', text: warning })),
    { result: 'passed', text: 'The answer is complete.' },
  ];
  return { questions, checks };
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

/** "§5", 5 and "5. Objectives" are section 5, and 12.2 is a part of 12. An unknown one becomes the introduction. */
function sectionIn(value, sections) {
  const number = /^\s*§?\s*0?(\d{1,2})(?!\d)/.exec(textIn(value))?.[1];
  return sections.includes(number) ? number : '2';
}
