// The prompt of the plan and of one journey, filled with what is confirmed and saved now (RULE-DIS-40), and what each was made from. Pure
// functions. part: of partOf in journey-state.mjs. parts: see inputsOfPart.
import { fill, hashOf, projectText, rulesText } from '../../../../00_foundation/02_code/packages/prompt.mjs';
import { tableText } from '../../../../00_foundation/02_code/packages/tables.mjs';
import { describedIn, rolesOf, screenOf } from './journey-texts.mjs';
import { allowedText } from './mockup-text.mjs';
import { inputsOfRequirements, quoted, requirementsText } from './prompts.mjs';

const NONE = 'None';
const WHOLE_PLAN = 'The plan of all journeys and screens';
const NOT_ANSWERED = 'Not answered';

const byId = ([a], [b]) => (a < b ? -1 : 1);
/** RULE-DIS-43: only id and name. So another word about what a user does is no change. */
const markOfNames = (names) => hashOf(JSON.stringify([...names].sort(byId)));

/** RULE-DIS-42: what the plan says about one journey: title, person, requirements, and its screens with what it does with each. */
export function planMark(plan, id) {
  const journey = plan.journeys.find((one) => one.id === id);
  if (!journey) return undefined;
  const names = new Map(plan.screens.map((one) => [one.id, one.name]));
  const { describes } = rolesOf(plan, journey);
  return hashOf(
    JSON.stringify([
      ...[journey.name, journey.who, [...journey.requirements].sort()],
      journey.screens.map((screen) => [screen, names.get(screen) ?? '', describes.includes(screen)]).sort(byId),
    ]),
  );
}
/** RULE-DIS-42, RULE-DIS-44: everything that a mockup is made from. readOf(journey): of readJourney. */
export const screenMark = (plan, screen, readOf) =>
  hashOf(JSON.stringify([plan.screens.find(({ id }) => id === screen)?.name ?? '', screenOf(plan, screen, readOf)]));

const fieldRows = ({ fields }) =>
  fields.map(({ field, control, needed, comes_from }) => [field, control, needed, comes_from]);
const actionRows = ({ actions }) => actions.map(({ action, who, screen }) => [action, who, screen ?? 'Stays']);
function screenText({ id, name }, journey, summary) {
  const title = `${id} ${name}, described in ${journey}`;
  if (!summary) return `${title}\nNot written yet`;
  const fields = fieldRows(summary);
  return [
    ...[title, summary.purpose],
    ...(fields.length > 0 ? [tableText({ columns: ['Field', 'Control', 'Needed', 'Comes from'], rows: fields })] : []),
    tableText({ columns: ['Action', 'Who', 'Leads to'], rows: actionRows(summary) }),
    `States: ${summary.states || 'Not stated'}`,
  ].join('\n');
}
/** The same as its journey has it, for its mockup, with what other journeys add (RULE-DIS-33). */
const summaryText = (title, summary) =>
  [
    ...[`### ${title}`, summary.purpose],
    ...(summary.fields.length > 0
      ? ['**Fields**', tableText({ columns: ['Field', 'Control', 'Needed', 'Comes from'], rows: fieldRows(summary) })]
      : []),
    ...(summary.actions.length > 0
      ? ['**Actions**', tableText({ columns: ['Action', 'Who', 'Leads to'], rows: actionRows(summary) })]
      : []),
    `**States:** ${summary.states || 'Not stated'}`,
  ]
    .filter(Boolean)
    .join('\n\n');
const thisScreenText = ({ screen: { id, name }, summary, additions }) =>
  [
    summaryText(`${id} ${name}`, summary),
    ...additions.map((one) => summaryText(`${id} In addition, for ${one.journey}`, one)),
  ].join('\n\n');

/** The screens of this journey that an earlier one describes. */
function otherScreensText({ plan, journey, readOf }) {
  if (!journey) return NONE;
  const first = describedIn(plan);
  return (
    rolesOf(plan, journey)
      .adds.map((id) => {
        const screen = plan.screens.find((one) => one.id === id) ?? { id, name: '' };
        return screenText(screen, first.get(id), screenOf(plan, id, readOf).summary);
      })
      .join('\n\n') || NONE
  );
}

const listText = (ids) => ids.join(', ') || 'none';
function thisText({ plan, journey }) {
  if (!journey) return WHOLE_PLAN;
  const { describes, adds } = rolesOf(plan, journey);
  return [
    `${journey.id} ${journey.name}, ${journey.who}, requirements ${listText(journey.requirements)}`,
    `Describes: ${listText(describes)}`,
    `Only adds to: ${listText(adds)}`,
  ].join('\n');
}

/** What a person wrote never looks like the next question (S05-9). */
const answersText = (answers) =>
  answers.map(({ question, answer }) => `Question: ${question}\nAnswer: ${quoted(answer)}`).join('\n\n') || NONE;
/** questions: as the run module gives them, of the whole document. */
const questionsText = (questions) =>
  questions
    .map(({ question, chunk, section, state, text, answer }) => {
      const place = [chunk, section && `section ${section}`].filter(Boolean).join(' ');
      return `${question}, ${place}, ${state}: ${text}\n${answer ? quoted(answer) : NOT_ANSWERED}`;
    })
    .join('\n\n') || NONE;

/**
 * As "inputs" in the contract. The saved plan is no input of its own next prompt: saving it would make it look outdated at once, and who
 * was faster is seen by its version. parts: { plan: readPlan of the saved one, planText: or null, journey: its row there, or undefined for the
 * plan, requirements: rows that this part gets, vision: of vision.mjs, answers, readOf: see screenMark }. For a mockup: see screenPartOf.
 */
export function inputsOfPart(parts) {
  const { plan, journey, screen, requirements, vision, answers, readOf } = parts;
  if (screen)
    return Object.fromEntries([
      ...inputsOfRequirements(requirements),
      ['summary', screenMark(plan, screen.id, readOf)],
      ...(answers.length > 0 ? [['answers', hashOf(JSON.stringify(answers))]] : []),
    ]);
  // Only what is said about them. Their names, and which journey says it, are of the plan and belong to its mark.
  const saidOf = (id) => ({ ...screenOf(plan, id, readOf).summary, journey: undefined });
  const others = journey ? rolesOf(plan, journey).adds.map((id) => [id, saidOf(id)]) : [];
  return Object.fromEntries([
    ...inputsOfRequirements(requirements),
    ['users', markOfNames(vision.users)],
    ...(journey ? [['plan', planMark(plan, journey.id)]] : [['features', markOfNames(vision.features)]]),
    ...(others.length === 0 ? [] : [['summary', hashOf(JSON.stringify(others.sort(byId)))]]),
    ...(answers.length > 0 ? [['answers', hashOf(JSON.stringify(answers))]] : []),
  ]);
}

/** mark: random characters, new for each prompt (S05-9). rules: of rulesFor of the library. chunk: of the template. */
export const journeyPrompt = ({ template, chunk, project, questions, rules, mark, ...parts }) =>
  fill(template.draft, {
    MARK: mark,
    PROJECT: projectText(project),
    USERS: parts.vision.userTable.rows.length > 0 ? tableText(parts.vision.userTable) : NONE,
    PLAN: parts.planText?.trimEnd() ?? NONE,
    THIS_ONE: thisText(parts),
    REQUIREMENTS: requirementsText(parts.requirements),
    OTHER_SCREENS: otherScreensText(parts),
    ANSWERS: answersText(parts.answers),
    OPEN_QUESTIONS: questionsText(questions),
    PACK_RULES: rulesText(rules),
    INSTRUCTIONS: chunk.instructions,
    TEMPLATE: chunk.text.trimEnd(),
  });

/** The prompt of one mockup. ALLOWED: what the check lets through, so both can never differ. The others: see journeyPrompt. */
export const mockupPrompt = ({ template, chunk, project, questions, rules, mark, ...parts }) =>
  fill(template.draft, {
    MARK: mark,
    PROJECT: projectText(project),
    THIS_ONE: thisScreenText(parts),
    REQUIREMENTS: requirementsText(parts.requirements),
    ANSWERS: answersText(parts.answers),
    OPEN_QUESTIONS: questionsText(questions),
    PACK_RULES: rulesText(rules),
    INSTRUCTIONS: chunk.instructions,
    TEMPLATE: chunk.text.trimEnd(),
    ALLOWED: allowedText,
  });

const isRequirement = (id) => /^(?:NT|T)-/.test(id);
/**
 * What changed since a prompt was made and is only a warning, because the design marks the text with "Needs regeneration" for it
 * (RULE-DIS-41 to 43), in words that begin a sentence. ids: of changedIn.
 */
export const warningsOfChange = (ids) =>
  [
    ids.some(isRequirement) && 'The confirmed requirements',
    ids.includes('users') && 'The users of the vision',
    ids.includes('features') && 'The features of the vision',
    ids.includes('plan') && 'The plan of this journey',
  ].filter(Boolean);
