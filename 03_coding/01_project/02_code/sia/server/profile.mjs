// What a person entered about a project: as it is saved, or refused with a text at each wrong field.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, problemOf, withoutHidden } from '../../../../00_foundation/02_code/packages/text.mjs';
import { cleanChoices } from './choices.mjs';

// The same lengths as in the contract.
const LINES = { title: 80, customer: 80, compliance_owner: 80, other_domain: 80, other_sub_domains: 200 };
const LONGEST_DESCRIPTION = 500;

/** Several lines are allowed here. */
const cleanText = (text) =>
  withoutHidden(text.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n').replace(/\t/g, ' '))
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim()
    .normalize('NFC');

const LONGEST_COMMENT = 1000;
/** What has to change, when a project is sent back (BR-PRJ-12). */
export function readComment(given) {
  const comment = cleanText(given);
  const wrong = [
    [!comment, 'Say what has to change.'],
    // Another way to write the same letters can be longer than what the contract has counted.
    [[...comment].length > LONGEST_COMMENT, `This has more than ${LONGEST_COMMENT} characters.`],
  ].find(([isWrong]) => isWrong)?.[1];
  if (wrong) throw new Refusal(422, 'wrong_comment', wrong, { fields: { comment: wrong } });
  return comment;
}

/** Gives the whole profile. The ids of the library are not looked up here. */
export function readProfile(given) {
  const values = {
    ...Object.fromEntries(Object.keys(LINES).map((name) => [name, cleanLine(given[name])])),
    description: cleanText(given.description),
    // As typed: a name on the disk can have two spaces. The folders module says what is wrong with a path.
    repository_folder: given.repository_folder.trim(),
    output_folder: given.output_folder.trim(),
    ...cleanChoices(given),
  };
  const wrong = {};
  if (!values.title) wrong.title = 'Give your idea a title.'; // RULE-PRJ-01
  for (const [name, longest] of Object.entries(LINES)) {
    const problem = values[name] && problemOf(values[name], longest);
    if (problem) wrong[name] = `This ${problem}.`;
  }
  if ([...values.description].length > LONGEST_DESCRIPTION)
    wrong.description = `This has more than ${LONGEST_DESCRIPTION} characters.`; // RULE-PRJ-04
  if (Object.keys(wrong).length > 0)
    throw new Refusal(400, 'wrong_input', 'Some fields are not filled in correctly.', { fields: wrong });
  return values;
}
