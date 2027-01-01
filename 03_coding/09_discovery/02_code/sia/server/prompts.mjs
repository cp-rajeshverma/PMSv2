// The prompt that translates expectations, filled with what is saved now (RULE-DIS-07, RULE-DIS-40). Pure functions.
// expectations: [{ code, text, raised_by, answers: [{ question, answer }], decided: requirements of it that somebody decided }].
// requirements: those in force, as rows of requirement. vision: of vision.mjs.
import { fill, hashOf, projectText, rulesText } from '../../../../00_foundation/02_code/packages/prompt.mjs';
import { tableText } from '../../../../00_foundation/02_code/packages/tables.mjs';
import { requirementCode } from './codes.mjs';

const WHOLE = 'Whole application';
const NEW_FEATURE = 'New feature';
const EVERYBODY = 'Everybody';
const NONE = 'None';

const visionText = ({ tables }) =>
  tables
    .map(({ title, rows, columns, none }) => `${title}\n${rows.length > 0 ? tableText({ columns, rows }) : none}`)
    .join('\n\n') || NONE;

/** "FEAT-01 Apply for leave", or an empty text. */
export const featureText = ({ feature_code: code, feature_name: name }) => `${code} ${name}`.trim();
export const userText = ({ user_code: code, user_name: name }) => `${code} ${name}`.trim();
const placeText = (one) => (one.place === 'new_feature' ? NEW_FEATURE : featureText(one) || WHOLE);

export const requirementsText = (requirements) =>
  requirements.length === 0
    ? NONE
    : tableText({
        columns: ['Id', 'Requirement', 'Feature', 'User'],
        rows: requirements.map((one) => [requirementCode(one), one.text, placeText(one), userText(one) || EVERYBODY]),
      });

/** Every further line of a person begins with a sign, so none looks like the next expectation (S05-9). */
export const quoted = (text) => text.replaceAll('\n', '\n> ');
const answerText = ({ question, answer }) =>
  question ? `Question: ${question}\nAnswer: ${quoted(answer)}` : `Explained again by the person: ${quoted(answer)}`;
/** So the model does not bring it twice. */
const decidedText = (one) =>
  `Decided already, do not bring it again: ${requirementCode(one)}, ${one.state.replace('_', ' ')}: ${one.text}`;
/** What people said: the words, the name and the answers. */
const saidText = ({ code, text, raised_by, answers }) =>
  [`${code} raised by ${raised_by}`, quoted(text), ...answers.map(answerText)].join('\n');
const expectationText = (one) => [saidText(one), ...one.decided.map(decidedText)].join('\n');

/** mark: random characters, new for each prompt (S05-9). rules: of rulesFor of the library. */
export const translationPrompt = ({ template, project, vision, requirements, expectations, rules, mark }) =>
  fill(template.draft, {
    MARK: mark,
    PROJECT: projectText(project),
    VISION: visionText(vision),
    REQUIREMENTS: requirementsText(requirements),
    EXPECTATIONS: expectations.map(expectationText).join('\n'),
    PACK_RULES: rulesText(rules),
  });

/** One hash for each requirement that a prompt has. */
export const inputsOfRequirements = (requirements) =>
  requirements.map((one) => [requirementCode(one), hashOf(JSON.stringify([one.text, placeText(one), userText(one)]))]);

const VISION = 'vision';
/**
 * What the prompt is made from, as "inputs" in the contract: a hash for each expectation, each requirement and the vision. That of
 * an expectation is only about what people said. What was decided about it is a requirement.
 */
export const inputsOf = ({ vision, requirements, expectations }) =>
  Object.fromEntries([
    ...expectations.map((one) => [one.code, hashOf(saidText(one))]),
    [VISION, hashOf(visionText(vision))],
    ...inputsOfRequirements(requirements),
  ]);

export const isExpectation = (name) => name.startsWith('EXP-');
/**
 * What changed since a prompt was made and is only a warning, in words that begin a sentence. ids: of changedIn. An expectation is
 * not among them: then the answer is about other words (RULE-DIS-05).
 */
export const changesIn = (ids) => [
  ...(ids.includes(VISION) ? ['The vision'] : []),
  ...(ids.some((id) => /^(?:NT|T)-/.test(id)) ? ['The confirmed requirements'] : []),
];
