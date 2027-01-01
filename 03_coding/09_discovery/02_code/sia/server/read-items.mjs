// Reading what an assistant answered to the translation (RULE-DIS-13). An answer is only text: nothing in it starts an action,
// and nothing of it is saved without a person.
import Ajv from 'ajv/dist/2020.js';
import {
  END,
  ITEMS,
  isFrame,
  linesOf,
  NOT_COMPLETE,
  NOT_READ,
  QUESTIONS,
  questionsIn,
  TEXT,
} from '../../../../00_foundation/02_code/packages/answer.mjs';
import { cleanLine, cleanText } from '../../../../00_foundation/02_code/packages/text.mjs';
import schema from './translation-answer.schema.json' with { type: 'json' };

const DIVIDING = [ITEMS, QUESTIONS, END];
const ALL = [TEXT, ...DIVIDING];
const OTHER_PROMPT = 'This answers another prompt. Paste the answer to the prompt that translates expectations.';
const NO_LIST = 'The list of requirements could not be read. Copy the answer again, or ask the assistant to repeat it.';
const fits = new Ajv({ strict: false }).compile(schema);

const oneLine = (text) => cleanLine(cleanText(text).replaceAll('\n', ' '));
/** Every text of the list in one line, as it would be saved. Everything else stays, and the schema says what is wrong. */
const cleaned = (value) => {
  if (typeof value === 'string') return oneLine(value);
  if (Array.isArray(value)) return value.map(cleaned);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([name, part]) => [name, cleaned(part)]));
};

/** What does not have the agreed form, with its place. The schema tries each form of a requirement, so it says only where. */
function wrongForm(list) {
  const [, item, , requirement] = fits.errors[0].instancePath.split('/');
  if (item === undefined) return NO_LIST;
  const given = list[item]?.expectation;
  const isCode = typeof given === 'string' && /^EXP-\d{3,4}$/.test(given); // anything else can be very long
  const name = isCode ? given : `Entry ${Number(item) + 1}`;
  const place = requirement === undefined ? name : `${name}, requirement ${Number(requirement) + 1}`;
  return `${place}: this does not have the form that the prompt asks for. Ask the assistant to repeat it.`;
}

/** { items: as in translation-answer.schema.json, questions: [{ expectation, question, why, recommended }], warnings }, or { problem }. */
export function readItems(content) {
  const lines = linesOf(content);
  const places = lines.flatMap((line, index) => (ALL.includes(line.trim()) ? [index] : []));
  const names = places.map((place) => lines[place].trim());
  if (names.includes(TEXT)) return { problem: OTHER_PROMPT };
  if (names.join() !== DIVIDING.join()) return { problem: NOT_COMPLETE };
  const [start, middle, end] = places;
  const between = (from, to) =>
    lines
      .slice(from + 1, to)
      .filter((line) => !isFrame(line))
      .join('\n');
  let items;
  try {
    items = cleaned(JSON.parse(between(start, middle)));
  } catch {
    return { problem: NO_LIST };
  }
  if (!fits(items)) return { problem: wrongForm(items) };
  const placeOf = ({ expectation }) => ({ expectation: typeof expectation === 'string' ? expectation.trim() : '' });
  const { questions, warnings, isUnreadable } = questionsIn(between(middle, end), placeOf);
  // An expectation can have only a question, so nobody may miss one.
  return isUnreadable ? { problem: NOT_READ } : { items, questions, warnings };
}
