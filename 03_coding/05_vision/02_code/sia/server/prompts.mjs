// The prompts, filled with what is saved now (BR-VIS-08). Pure functions.
// content, set: see answers.mjs. template: of the library. project: of describe in 01_project.
import { createHash } from 'node:crypto';
import { isInVolumes, isLeftOut, questionsOf } from './answers.mjs';
import { tableOfFirstYear, tableOfFiveYears, tableText } from './volumes.mjs';

const LEFT_OUT = 'Does not apply';
const NOT_ANSWERED = 'Not answered';
const NOT_STATED = 'Not stated';
const NONE = 'None';

/** One pass, so what a person wrote is never searched for a placeholder. A name without a value is a mistake of ours. */
function fill(text, values) {
  return text.replace(/\{\{(\w+)\}\}/g, (_found, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`Nothing is known for the placeholder ${name}`);
    return values[name];
  });
}

/** [{ number: '5', title }] of one chunk. */
export const sectionsIn = ({ first = 1, sections }) =>
  sections.map((title, index) => ({ number: String(first + index), title }));
/** The same of the whole document. */
export const sectionsOf = (template) => template.chunks.flatMap(sectionsIn);
const namesOf = (sections) => sections.map(({ number, title }) => `${number} ${title}`).join(', ');
/** Whether a chunk has the volumes in its text. */
export const hasVolumes = ({ text }) => text.includes('{{VOLUMES_FIRST_YEAR}}');
/** The answers given later that belong to these sections. */
const laterIn = (sections, { later }) =>
  later.filter(({ section }) => sections.some(({ number }) => number === section));

function projectText({ title, description, customer, domains, regions, data_types, packs }) {
  const lines = {
    Title: title,
    Description: description,
    Customer: customer,
    Domains: domains.join(', '),
    Regions: regions.join(', '),
    'Sensitive data': data_types.join(', '),
    'Compliance packs': packs.map(({ short_name }) => short_name).join(', '),
  };
  return Object.entries(lines)
    .map(([name, value]) => `${name}: ${value || NOT_STATED}`)
    .join('\n');
}

function answerText(question, content) {
  if (isLeftOut(question, content)) return LEFT_OUT;
  const { text } = content.answers[question.id] ?? {};
  if (text) return text;
  if (isInVolumes(question, content)) return 'See the volumes';
  return question.empty_means ? `${NOT_ANSWERED}. This means: ${question.empty_means}` : NOT_ANSWERED;
}

const answersText = (questions, content) =>
  questions.map((question) => `${question.id} ${question.text}\n${answerText(question, content)}`).join('\n\n');

const clarificationsText = (later) =>
  later.map(({ section, question, answer }) => `Section ${section}: ${question}\n${answer}`).join('\n\n') || NONE;

const hashOf = (text) => createHash('sha256').update(text).digest('hex');

const byId = ([a], [b]) => (a < b ? -1 : 1); // their order says nothing

const inputsOfAnswers = (questions, content) =>
  questions.flatMap((question) => {
    const text = isLeftOut(question, content) ? LEFT_OUT : content.answers[question.id]?.text;
    return text ? [[question.id, hashOf(text)]] : [];
  });
const inputsOfLater = (later) =>
  later.map(({ id, section, question, answer }) => [id, hashOf(JSON.stringify([section, question, answer]))]);
const inputOfVolumes = ({ volumes, growth }) => {
  const rows = volumes.map(({ id, what, who, normal, busiest, when }) => [id, what, who, normal, busiest, when]);
  return ['volumes', hashOf(JSON.stringify([rows.sort(byId), growth]))];
};
/**
 * RULE-VIS-22: only the id and the name, which is the second column. So another target of a goal is no change. Null for a
 * text that cannot be read any more, which differs from every mark.
 */
export const markOfNames = (rows) => rows && hashOf(JSON.stringify(rows.map(([id, name]) => [id, name]).sort(byId)));

/**
 * What the prompt for what is missing is made from: { Q09: hash, LA-01: hash, volumes: hash }. So SIA can name what
 * changed since, although "Save" overwrites the earlier answer. What has no answer is not in it.
 */
export const inputsOfMissing = (set, content) =>
  Object.fromEntries([
    ...inputsOfAnswers(questionsOf(set), content),
    ...inputsOfLater(content.later),
    inputOfVolumes(content),
  ]);

/**
 * The same for the prompt of one chunk (RULE-VIS-21, RULE-VIS-22). chunk: of the template. earlier: what it names by its id,
 * { goals: { rows } }, from the saved text of the chunks before.
 */
export const inputsOfChunk = ({ chunk, set, content, earlier }) =>
  Object.fromEntries([
    ...inputsOfAnswers(usedIn(chunk, set), content),
    ...inputsOfLater(laterIn(sectionsIn(chunk), content)),
    ...(hasVolumes(chunk) ? [inputOfVolumes(content)] : []),
    ...Object.entries(earlier).map(([name, { rows }]) => [name, markOfNames(rows)]),
  ]);

/** The questions whose answers a chunk gets. */
const usedIn = ({ code }, set) => questionsOf(set).filter(({ used_by }) => used_by.includes(code));

/** The prompt that asks for what is missing. mark: random characters, new for each prompt (S05-9). */
export function missingPrompt({ template, set, content, project, mark }) {
  const { volumes, growth, later } = content;
  return fill(template.missing, {
    MARK: mark,
    SECTION_LIST: namesOf(sectionsOf(template)),
    PROJECT: projectText(project),
    ANSWERS: answersText(questionsOf(set), content),
    VOLUMES: `${tableOfFirstYear(volumes)}\n\n${tableOfFiveYears(volumes, growth)}`,
    CLARIFICATIONS: clarificationsText(later),
  });
}

const earlierText = (earlier) =>
  Object.values(earlier)
    .map(({ title, section, columns, rows }) => `${title}, section ${section}\n${tableText({ columns, rows })}`)
    .join('\n\n') || NONE;

/** questions: as the run module gives them. The same is not asked again, and an answered one has its answer. */
const questionsText = (questions) =>
  questions
    .map(({ question, section, state, text, answer }) =>
      [`${question}, section ${section}, ${state}: ${text}`, answer || NOT_ANSWERED].join('\n'),
    )
    .join('\n\n') || NONE;

/** rules: of rulesFor of the library. */
const rulesText = (rules) =>
  rules
    .map((pack) => [pack.short_name, ...pack.rules.map(({ id, title, text }) => `${id} ${title}: ${text}`)].join('\n'))
    .join('\n\n') || NONE;

/** The prompt that drafts one chunk. earlier: see inputsOfChunk, each with title, section and columns. */
export function chunkPrompt({ template, chunk, set, content, project, earlier, questions, rules, mark }) {
  const { volumes, growth } = content;
  const sections = sectionsIn(chunk);
  return fill(template.draft, {
    MARK: mark,
    SECTIONS: namesOf(sections),
    INSTRUCTIONS: chunk.instructions,
    PROJECT: projectText(project),
    ANSWERS: answersText(usedIn(chunk, set), content),
    CLARIFICATIONS: clarificationsText(laterIn(sections, content)),
    EARLIER: earlierText(earlier),
    OPEN_QUESTIONS: questionsText(questions),
    PACK_RULES: rulesText(rules),
    TEMPLATE: fill(chunk.text, {
      VOLUMES_FIRST_YEAR: tableOfFirstYear(volumes),
      VOLUMES_FIVE_YEARS: tableOfFiveYears(volumes, growth),
    }),
  });
}
