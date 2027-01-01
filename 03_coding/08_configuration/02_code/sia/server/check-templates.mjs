// What can be wrong in the questions and templates of the stages. Ids that point to nothing would be seen only when
// somebody makes a prompt, so they are found before anything is delivered.

/** What SIA fills in. The prompts are made in the stages, for example in prompts.mjs of 05_vision. */
const IN_BOTH = ['MARK', 'PROJECT', 'ANSWERS', 'CLARIFICATIONS'];
const PLACEHOLDERS = {
  missing: [...IN_BOTH, 'SECTION_LIST', 'VOLUMES'],
  draft: [...[...IN_BOTH, 'SECTIONS', 'INSTRUCTIONS', 'EARLIER', 'OPEN_QUESTIONS', 'PACK_RULES', 'TEMPLATE']],
  text: ['VOLUMES_FIRST_YEAR', 'VOLUMES_FIVE_YEARS'],
  instructions: [], // they are filled in themselves, and nothing is looked for in them
};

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
  return [
    ...twice(codes).map((code) => `${place}, chunk ${code}: the code is there twice`),
    ...['missing', 'draft'].flatMap((field) => wrongPrompt(template[field], field, `${place}, ${field}`)),
    ...chunks.flatMap((chunk, index) => {
      const here = `${place}, chunk ${chunk.code}`;
      return [
        ...listIn(chunk.earlier)
          .filter((code) => !codes.slice(0, index).includes(code))
          .map((code) => `${here}, earlier: "${code}" is no chunk before this one`),
        ...unknownPlaceholders(chunk.text, 'text', `${here}, text`),
        ...unknownPlaceholders(chunk.instructions, 'instructions', `${here}, instructions`),
        ...wrongHeadings(chunk, here),
      ];
    }),
  ];
}

/** How an answer is divided. The stages read it, for example read-answer.mjs of 05_vision. */
const DIVIDING = {
  missing: ['=== SIA QUESTIONS ===', '=== SIA END ==='],
  draft: ['=== SIA TEXT ===', '=== SIA QUESTIONS ===', '=== SIA END ==='],
};
/** What comes from the library and not from people. Everything else that is filled in is information about a project. */
const OWN_TEXTS = ['MARK', 'SECTIONS', 'INSTRUCTIONS', 'SECTION_LIST'];
const MARK_LINE = '{{MARK}}';

/**
 * Without a placeholder a model would miss something, and nobody would see it. Without the dividing lines no answer could be
 * read. Without the mark around the information a text from people could look like an instruction (S05-9).
 */
function wrongPrompt(text, field, place) {
  const unknown = unknownPlaceholders(text, field, place);
  if (typeof text !== 'string' || text === '') return unknown;
  const lines = text.split('\n').map((line) => line.trim());
  const wanted = PLACEHOLDERS[field];
  const missing = wanted.filter((name) => !text.includes(`{{${name}}}`));
  const marks = lines.flatMap((line, index) => (line.startsWith(MARK_LINE) ? [index] : []));
  const isOutside = (name) =>
    lines.some((line, index) => line.includes(`{{${name}}}`) && !(marks[0] < index && index < marks.at(-1)));
  const outside = wanted.filter((name) => !OWN_TEXTS.includes(name) && !missing.includes(name) && isOutside(name));
  const dividing = lines.filter((line) => DIVIDING.draft.includes(line));
  return [
    ...unknown,
    ...missing.map((name) => `${place}: {{${name}}} is missing`),
    ...outside.map(
      (name) =>
        `${place}: {{${name}}} has to stand between two lines that begin with ${MARK_LINE}, because it is information`,
    ),
    ...(dividing.join() === DIVIDING[field].join()
      ? []
      : [
          `${place}: "${DIVIDING[field].join('", "')}" have to be there once, each in a line of its own and in this order`,
        ]),
  ];
}

/** Everything in double braces, so that a typing mistake is found too. */
function unknownPlaceholders(text, field, place) {
  const named = typeof text === 'string' ? [...text.matchAll(/\{\{([^{}]*)\}\}/g)].map((match) => match[1]) : [];
  return [...new Set(named)]
    .filter((name) => !PLACEHOLDERS[field].includes(name))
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
