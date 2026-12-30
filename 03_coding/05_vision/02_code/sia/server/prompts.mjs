// The prompts, filled with what is saved now (BR-VIS-08). Pure functions.
// content, set: see answers.mjs. template: of the library. project: of describe in 01_project.
import { createHash } from 'node:crypto';
import { isInVolumes, isLeftOut, questionsOf } from './answers.mjs';
import { tableOfFirstYear, tableOfFiveYears } from './volumes.mjs';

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

/** [{ number: '5', title }] of the whole document. */
export const sectionsOf = (template) =>
  template.chunks.flatMap(({ first = 1, sections }) =>
    sections.map((title, index) => ({ number: String(first + index), title })),
  );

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

/**
 * What the prompt for what is missing is made from: { Q09: hash, LA-01: hash, volumes: hash }. So SIA can name what
 * changed since, although "Save" overwrites the earlier answer. What has no answer is not in it.
 */
export function inputsOfMissing(set, content) {
  const { volumes, growth, later } = content;
  const rows = volumes.toSorted((a, b) => (a.id < b.id ? -1 : 1)); // their order says nothing
  const answers = questionsOf(set).flatMap((question) => {
    const text = isLeftOut(question, content) ? LEFT_OUT : content.answers[question.id]?.text;
    return text ? [[question.id, hashOf(text)]] : [];
  });
  return Object.fromEntries([
    ...answers,
    ...later.map(({ id, section, question, answer }) => [id, hashOf(JSON.stringify([section, question, answer]))]),
    [
      'volumes',
      hashOf(
        JSON.stringify([
          rows.map(({ id, what, who, normal, busiest, when }) => [id, what, who, normal, busiest, when]),
          growth,
        ]),
      ),
    ],
  ]);
}

/** The prompt that asks for what is missing. mark: random characters, new for each prompt (S05-9). */
export function missingPrompt({ template, set, content, project, mark }) {
  const { volumes, growth, later } = content;
  return fill(template.missing, {
    MARK: mark,
    SECTION_LIST: sectionsOf(template)
      .map(({ number, title }) => `${number} ${title}`)
      .join(', '),
    PROJECT: projectText(project),
    ANSWERS: answersText(questionsOf(set), content),
    VOLUMES: `${tableOfFirstYear(volumes)}\n\n${tableOfFiveYears(volumes, growth)}`,
    CLARIFICATIONS: clarificationsText(later),
  });
}
