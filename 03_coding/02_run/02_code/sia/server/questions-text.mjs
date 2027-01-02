// The section "Open questions" at the end of the file of a document (BR-VIS-10). Pure functions.
import { questionCode } from './codes.mjs';

/** An answer can have several lines. The others stand below the first one. */
const point = (name, text) => `- **${name}:** ${text.replaceAll('\n', '\n  ')}`;

/** RULE-VIS-25: what nobody has said yet is said in words, and an answered question stays. */
const questionText = ({ number, section, text, answer, blocks, owner, state }) => {
  const isAnswered = state === 'answered';
  return [
    `### ${questionCode(number)}: ${text}`,
    [
      point('State', isAnswered ? 'Answered' : 'Open'),
      ...(section ? [point('Section', `§${section}`)] : []), // a mockup has none
      point(isAnswered ? 'Answer' : 'Answer used for now', answer || 'None yet'),
      point('Blocks', blocks || 'Not said yet'),
      point('Who answers', owner || 'Nobody yet'),
    ].join('\n'),
  ];
};

/** The blocks of the section, or none when there is no question. questions: rows of the store. */
export const questionsText = (questions) =>
  questions.length === 0 ? [] : ['## Open questions', ...questions.flatMap(questionText)];
