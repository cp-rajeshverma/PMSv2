// Reading the answer to the prompt for what is missing (RULE-VIS-11, 12, 14). The one for a chunk is read as in every stage.
import {
  END,
  isFrame,
  linesOf,
  NOT_COMPLETE,
  NOT_READ,
  QUESTIONS,
  questionsIn,
  sectionIn,
  TEXT,
} from '../../../../00_foundation/02_code/packages/answer.mjs';

const DIVIDING = [TEXT, QUESTIONS, END];
const INTRODUCTION = '2';
const OTHER_PROMPT =
  'This answers the prompt of a chunk. Paste the answer to the prompt that asks for what is missing.';
const blocking = (text) => ({ questions: [], checks: [{ result: 'blocking', text }] });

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
  const { questions, warnings, isUnreadable } = questionsIn(inside.join('\n'), ({ section }) => ({
    section: sectionIn(section, sections, INTRODUCTION),
  }));
  if (isUnreadable) return blocking(NOT_READ); // otherwise it would look as if nothing is missing
  const checks = [
    ...warnings.map((warning) => ({ result: 'warning', text: warning })),
    { result: 'passed', text: 'The answer is complete.' },
  ];
  return { questions, checks };
}
