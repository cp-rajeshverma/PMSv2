// What can be wrong in the questions and templates of the stages. Ids that point to nothing would be seen only when
// somebody makes a prompt, so they are found before anything is delivered.

import { END, ITEMS, QUESTIONS, TEXT } from '../../../../00_foundation/02_code/packages/answer.mjs';

const IN_BOTH = ['MARK', 'PROJECT', 'ANSWERS', 'CLARIFICATIONS'];
/**
 * What SIA fills in, for each template. The prompts are made in the stages, for example in prompts.mjs of 05_vision. Without
 * "missing" the stage never asks what is missing.
 */
const PLACEHOLDERS = {
  vision: {
    missing: [...IN_BOTH, 'SECTION_LIST', 'VOLUMES'],
    draft: [...IN_BOTH, 'SECTIONS', 'INSTRUCTIONS', 'EARLIER', 'OPEN_QUESTIONS', 'PACK_RULES', 'TEMPLATE'],
    text: ['VOLUMES_FIRST_YEAR', 'VOLUMES_FIVE_YEARS'],
    instructions: [], // they are filled in themselves, and nothing is looked for in them
  },
  expectations: { draft: ['MARK', 'PROJECT', 'VISION', 'REQUIREMENTS', 'EXPECTATIONS', 'PACK_RULES'] },
  journeys: {
    draft: [
      ...['MARK', 'PROJECT', 'USERS', 'PLAN', 'THIS_ONE', 'REQUIREMENTS', 'OTHER_SCREENS', 'ANSWERS', 'OPEN_QUESTIONS'],
      ...['PACK_RULES', 'INSTRUCTIONS', 'TEMPLATE'],
    ],
  },
  mockups: {
    draft: [
      ...['MARK', 'PROJECT', 'THIS_ONE', 'REQUIREMENTS', 'ANSWERS', 'OPEN_QUESTIONS', 'PACK_RULES', 'INSTRUCTIONS'],
      ...['TEMPLATE', 'ALLOWED'],
    ],
  },
};
/**
 * The stages whose last chunk stands for each of many: { each: the value of for_each, hasWhole: whether one chunk for the whole stands before
 * it }.
 */
const FOR_EACH = { journeys: { each: 'journey', hasWhole: true }, mockups: { each: 'screen', hasWhole: false } };

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
// The form can be wrong too, and the schema says it.
const objectsIn = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const listIn = (value) => (Array.isArray(value) ? value : []);
const twice = (ids) => [...new Set(ids.filter((id, index) => id !== undefined && ids.indexOf(id) !== index))];

/** library: as it was read, also with mistakes. */
export function wrongTemplates(library) {
  const templates = objectsIn(library.templates);
  return [
    ...objectsIn(library.question_sets).flatMap((set) => wrongQuestions(set, templates)),
    ...templates.flatMap(wrongTemplate),
  ];
}

function wrongQuestions(set, templates) {
  const place = `Questions ${set.id}`;
  const questions = objectsIn(set.steps).flatMap(({ questions: list }) => objectsIn(list));
  const rows = objectsIn(set.volumes).map(({ id }) => id);
  const template = templates.find(({ id }) => id === set.id);
  const chunks = objectsIn(template?.chunks).map(({ code }) => code);
  return [
    ...twice(objectsIn(set.steps).map(({ id }) => id)).map((id) => `${place}, step ${id}: the id is there twice`),
    ...twice(questions.map(({ id }) => id)).map((id) => `${place}, question ${id}: the id is there twice`),
    ...twice(rows).map((id) => `${place}, row ${id}: the id is there twice`),
    ...(template ? [] : [`${place}: there is no template ${set.id} with the chunks that use the answers`]),
    ...questions.flatMap(({ id, used_by, answered_by_volume: row }) => [
      ...listIn(used_by)
        .filter((code) => template && !chunks.includes(code))
        .map((code) => `${place}, question ${id}, used_by: the chunk "${code}" does not exist`),
      ...(row === undefined || rows.includes(row)
        ? []
        : [`${place}, question ${id}, answered_by_volume: the row "${row}" does not exist`]),
    ]),
  ];
}

function wrongTemplate(template) {
  const place = `Template ${template.id}`;
  const chunks = objectsIn(template.chunks);
  const codes = chunks.map(({ code }) => code);
  const known = Object.hasOwn(PLACEHOLDERS, template.id) ? PLACEHOLDERS[template.id] : undefined;
  if (!known) return [`${place}: no stage makes a prompt with it`];
  const isList = template.answer === 'items';
  return [
    ...wrongParts(template, known, place),
    ...twice(codes).map((code) => `${place}, chunk ${code}: the code is there twice`),
    ...wrongForEach(chunks, FOR_EACH[template.id], place),
    ...['missing', 'draft']
      .filter((field) => known[field])
      .flatMap((field) => wrongPrompt(template[field], { field, known, isList }, `${place}, ${field}`)),
    ...chunks.flatMap((chunk, index) => {
      const here = `${place}, chunk ${chunk.code}`;
      return [
        ...listIn(chunk.earlier)
          .filter((code) => !codes.slice(0, index).includes(code))
          .map((code) => `${here}, earlier: "${code}" is no chunk before this one`),
        ...unknownPlaceholders(chunk.text, known.text ?? [], `${here}, text`),
        ...unknownPlaceholders(chunk.instructions, known.instructions ?? [], `${here}, instructions`),
        ...wrongCount(chunk, template.answer === 'mockup', here),
        ...wrongHeadings(chunk, here),
      ];
    }),
  ];
}

/** Which parts a template has: the prompt for what is missing, and chunks. */
function wrongParts({ missing, answer, chunks }, known, place) {
  const isEmpty = Array.isArray(chunks) && chunks.length === 0;
  return [
    known.missing && missing === undefined && `${place}: missing is missing`,
    !known.missing && missing !== undefined && `${place}, missing: this stage never asks what is missing`,
    answer === 'items' && !isEmpty && `${place}, chunks: an answer that is a list has no chunks`,
    answer !== 'items' && isEmpty && `${place}, chunks: is an empty list`,
  ].filter(Boolean);
}

/** A mockup is one code block. Every other chunk has sections, and the checks of an answer look for them. */
function wrongCount({ sections }, isMockup, place) {
  if (!Array.isArray(sections) || (sections.length === 0) === isMockup) return [];
  return [`${place}, sections: ${isMockup ? 'a mockup has none' : 'is an empty list'}`];
}

/** The stage finds its chunks by this, whatever their codes are. wanted: of FOR_EACH, or undefined. */
function wrongForEach(chunks, wanted, place) {
  const found = chunks.map(({ for_each: one }) => one);
  if (wanted === undefined)
    return found.some((one) => one !== undefined) ? [`${place}: no chunk of it can have for_each`] : [];
  const { each, hasWhole } = wanted;
  const right = hasWhole ? [undefined, each] : [each];
  if (found.length === right.length && found.every((one, index) => one === right[index])) return [];
  return [
    hasWhole
      ? `${place}: it needs exactly two chunks, and only the second one has for_each: ${each}`
      : `${place}: it needs exactly one chunk, and it has for_each: ${each}`,
  ];
}

/** How an answer is divided. The stages read it, see answer.mjs of the foundation. */
const dividingOf = (field, isList) =>
  field === 'missing' ? [QUESTIONS, END] : [isList ? ITEMS : TEXT, QUESTIONS, END];
const DIVIDING = [TEXT, ITEMS, QUESTIONS, END];
/** What comes from the library and not from people. Everything else that is filled in is information about a project. */
const OWN_TEXTS = ['MARK', 'SECTIONS', 'INSTRUCTIONS', 'SECTION_LIST', 'ALLOWED'];
const MARK_LINE = '{{MARK}}';

/**
 * Without a placeholder a model would miss something, and nobody would see it. Without the dividing lines no answer could be
 * read. Without the mark around the information a text from people could look like an instruction (S05-9).
 */
function wrongPrompt(text, { field, known, isList }, place) {
  const unknown = unknownPlaceholders(text, known[field], place);
  if (typeof text !== 'string' || text === '') return unknown;
  const lines = text.split('\n').map((line) => line.trim());
  const wanted = known[field];
  const lineOf = dividingOf(field, isList);
  const missing = wanted.filter((name) => !text.includes(`{{${name}}}`));
  const marks = lines.flatMap((line, index) => (line.startsWith(MARK_LINE) ? [index] : []));
  const isOutside = (name) =>
    lines.some((line, index) => line.includes(`{{${name}}}`) && !(marks[0] < index && index < marks.at(-1)));
  const outside = wanted.filter((name) => !OWN_TEXTS.includes(name) && !missing.includes(name) && isOutside(name));
  const dividing = lines.filter((line) => DIVIDING.includes(line));
  return [
    ...unknown,
    ...missing.map((name) => `${place}: {{${name}}} is missing`),
    ...outside.map(
      (name) =>
        `${place}: {{${name}}} has to stand between two lines that begin with ${MARK_LINE}, because it is information`,
    ),
    ...(dividing.join() === lineOf.join()
      ? []
      : [`${place}: "${lineOf.join('", "')}" have to be there once, each in a line of its own and in this order`]),
  ];
}

/** Everything in double braces, so that a typing mistake is found too. */
function unknownPlaceholders(text, known, place) {
  const named = typeof text === 'string' ? [...text.matchAll(/\{\{([^{}]*)\}\}/g)].map((match) => match[1]) : [];
  return [...new Set(named)]
    .filter((name) => !known.includes(name))
    .map((name) => `${place}: SIA does not fill in "{{${name}}}" here`);
}

/** A chunk has exactly its own sections, so its template has them too. */
function wrongHeadings({ text, sections, first = 1 }, place) {
  if (typeof text !== 'string' || !Array.isArray(sections)) return [];
  const wanted = sections.map((title, index) => `## ${first + index}. ${title}`);
  const found = text.split('\n').filter((line) => /^##(?!#)/.test(line));
  if (found.join('\n') === wanted.join('\n')) return [];
  return [`${place}, text: has to have exactly these headings: ${wanted.join(', ')}`];
}
