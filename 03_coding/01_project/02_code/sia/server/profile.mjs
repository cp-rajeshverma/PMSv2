// What a person entered about a project: as it is saved, or refused with a text at each wrong field.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, problemOf, withoutHidden } from '../../../../00_foundation/02_code/packages/text.mjs';

// The same lengths as in the contract.
const LONGEST = { title: 80, customer: 80, compliance_owner: 80, description: 500 };
/** Nothing checks these yet, so nothing of them is saved. The story with the library takes them out. */
const NOT_BUILT = [
  'primary_domain',
  'other_domain',
  'secondary_domain',
  'sub_domains',
  'other_sub_domains',
  'regions',
  'data_types',
  'packs',
  'packs_removed',
];

/** Several lines are allowed here. */
const cleanText = (text) =>
  withoutHidden(text.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n').replace(/\t/g, ' '))
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim()
    .normalize('NFC');

/** Gives { title, description, customer, compliance_owner, repository_folder, output_folder }. What was left out is ''. */
export function readProfile(given) {
  const values = {
    title: cleanLine(given.title),
    description: cleanText(given.description),
    customer: cleanLine(given.customer),
    compliance_owner: cleanLine(given.compliance_owner),
    // As typed: a name on the disk can have two spaces. The folders module says what is wrong with a path.
    repository_folder: given.repository_folder.trim(),
    output_folder: given.output_folder.trim(),
  };
  const wrong = {};
  if (!values.title) wrong.title = 'Give your idea a title.'; // RULE-PRJ-01
  for (const name of ['title', 'customer', 'compliance_owner']) {
    const problem = values[name] && problemOf(values[name], LONGEST[name]);
    if (problem) wrong[name] = `This ${problem}.`;
  }
  if ([...values.description].length > LONGEST.description)
    wrong.description = `This has more than ${LONGEST.description} characters.`; // RULE-PRJ-04
  if (Object.keys(wrong).length > 0)
    throw new Refusal(400, 'wrong_input', 'Some fields are not filled in correctly.', { fields: wrong });

  const early = NOT_BUILT.filter((name) => given[name]?.length > 0);
  if (early.length > 0) {
    const text = 'This cannot be saved yet.';
    throw new Refusal(422, 'not_built', text, { fields: Object.fromEntries(early.map((name) => [name, text])) });
  }
  return values;
}
