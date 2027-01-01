// Everything that can be wrong in one library. The tool, the check command, the first loading and an import use the same.
import Ajv from 'ajv/dist/2020.js';
import { hasHidden } from '../../../../00_foundation/02_code/packages/text.mjs';
import { wrongTemplates } from './check-templates.mjs';
import { KINDS, nameOfKind } from './items.mjs';
import schema from './library.schema.json' with { type: 'json' };

const ajv = new Ajv({ strictSchema: true, strictTypes: false, allErrors: true });
/** The tool checks with the schema of the design, because that can be newer than the one next to the code. */
export const checkOf = (wanted) => ajv.compile(wanted);
const ownCheck = checkOf(schema);
const CONDITIONS = ['domains', 'data_types', 'regions'];
// Of a pack or a notice. None of them alone has to be there.
const POSSIBILITIES = [...CONDITIONS, 'for_any_project'];
const OTHER = 'other';
const NONE = 'none';
// It is already tomorrow in some places of the world, and an expert there can confirm today.
const FURTHEST_CLOCK = 14 * 60 * 60 * 1000;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
// The form can be wrong too, and the other mistakes are named all the same.
const objectsIn = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const textsIn = (value) => (Array.isArray(value) ? value.filter((one) => typeof one === 'string') : []);

/** What is wrong, each with its item and field, or an empty list (RULE-CFG-09). */
export function mistakesIn(library, now, fits = ownCheck) {
  if (!isObject(library)) return ['The library: has to be an object with its lists'];
  return [
    ...new Set([
      ...wrongForm(library, fits),
      ...wrongTexts(library),
      ...repeatedIds(library),
      ...wrongReferences(library),
      ...wrongFixedItems(library),
      ...wrongConditions(library),
      ...wrongDates(library, now),
      ...wrongTemplates(library),
    ]),
  ];
}

const LABELS = { ...Object.fromEntries(KINDS.map(({ list, name }) => [list, name])), rules: 'rule' };
LABELS.sub_domains = 'sub-domain'; // named after its domain
Object.assign(LABELS, { steps: 'step', questions: 'question', volumes: 'row', chunks: 'chunk' });

const idOf = (item) => item?.id ?? item?.code; // a chunk has a code

/** ['packs', 0, 'rules', 2, 'text'] is "Pack dpdp, rule DPDP-03, text". */
function placeIn(library, steps) {
  const names = [];
  let value = library;
  for (const [index, step] of steps.entries()) {
    const isEntry = Array.isArray(value);
    value = value?.[step];
    if (!isEntry) {
      names.push(step);
      continue;
    }
    const label = LABELS[steps[index - 1]];
    const isItem = label && !(CONDITIONS.includes(steps[index - 1]) && index > 1);
    const number = Number(step) + 1;
    if (isItem) names.splice(-1, 1, idOf(value) ? `${label} ${idOf(value)}` : `${label} number ${number}`);
    else names.push(`entry ${number}`);
  }
  return names.join(', ') || 'The library';
}

const TYPES = {
  integer: 'a whole number',
  array: 'a list',
  object: 'an object with fields',
  string: 'a text',
  boolean: 'true or false',
};
const TEXTS = {
  required: ({ params }) => `${params.missingProperty} is missing`,
  additionalProperties: ({ params }) => `the field "${params.additionalProperty}" is not known`,
  type: ({ params }) => `has to be ${TYPES[params.type] ?? params.type}`,
  const: ({ params }) => `has to be ${params.allowedValue}`,
  enum: ({ params }, value) => `"${value}" is not one of ${params.allowedValues.join(', ')}`,
  pattern: (_error, value) => `"${value}" has a wrong form`,
  minLength: () => 'is empty',
  maxLength: ({ params }) => `has more than ${params.limit} characters`,
  minItems: () => 'is an empty list',
  maxItems: ({ params }) => `has more than ${params.limit} entries`,
  uniqueItems: () => 'names something twice',
  minimum: ({ params }) => `is below ${params.limit}`,
  maximum: ({ params }) => `is above ${params.limit}`,
};

function wrongForm(library, fits) {
  if (fits(library)) return [];
  return fits.errors.flatMap((error) => {
    const steps = error.instancePath.split('/').slice(1);
    const value = steps.reduce((part, step) => part[step], library);
    const place = placeIn(library, steps);
    // The schema tries each possibility. What it says about all of them together confuses, so these have their own text.
    if (steps.at(-1) === 'confirmed' && ['anyOf', 'type'].includes(error.keyword)) {
      return isObject(value) ? [] : [`${place}: has to be null, or have by and on`];
    }
    const isAboutConditions =
      ['oneOf', 'anyOf'].includes(error.keyword) ||
      (steps.length > 0 && POSSIBILITIES.includes(error.params.missingProperty));
    if (isAboutConditions) return []; // see wrongConditions
    if (error.keyword === 'const' && steps.at(-1) === 'for_any_project')
      return [`${place}: has to be true, or left out`];
    const text = TEXTS[error.keyword]?.(error, value) ?? error.message; // a schema can get words that are not here
    return [`${place}: ${text}`];
  });
}

/** The two prompts of a template and the text of a chunk come from files of their own. */
const mayHaveLines = ([list, , field, , part]) =>
  list === 'templates' && (['missing', 'draft'].includes(field) || (field === 'chunks' && part === 'text'));

/** Characters that nobody can see could hide something in a prompt, and make two names look the same (S05-9). */
function wrongTexts(library) {
  const found = [];
  const walk = (value, steps) => {
    if (typeof value === 'string') {
      const place = placeIn(library, steps);
      if (mayHaveLines(steps)) {
        value.split('\n').forEach((line, index) => {
          if (hasHidden(line)) found.push(`${place}, line ${index + 1}: has characters that nobody can see`);
        });
        if (value !== value.trim()) found.push(`${place}: has spaces or empty lines at an end`);
        return;
      }
      // Seen from the file it is one line, so the general text would not help.
      if (value.endsWith('\n') && !hasHidden(value.trimEnd())) {
        found.push(`${place}: ends with a line break. After ">" YAML adds one, after ">-" it does not`);
      } else if (hasHidden(value)) found.push(`${place}: has more than one line, or characters that nobody can see`);
      else if (value !== value.trim()) found.push(`${place}: has spaces at an end`);
    } else if (value !== null && typeof value === 'object') {
      for (const [name, part] of Object.entries(value)) walk(part, [...steps, name]);
    }
  };
  walk(library, []);
  return found;
}

const listOf = (library, list) =>
  list === 'sub_domains'
    ? objectsIn(library.domains).flatMap((domain) => objectsIn(domain.sub_domains))
    : objectsIn(library[list]);

/** RULE-CFG-01. Everybody finds a rule by its id alone, so it is there once in the whole library. */
function repeatedIds(library) {
  const items = KINDS.flatMap(({ list, name }) => {
    const ids = listOf(library, list).map(({ id }) => id);
    const repeated = ids.filter((id, index) => typeof id === 'string' && ids.indexOf(id) !== index);
    return repeated.map((id) => `${name} ${id}: the id is there twice`);
  });
  const owners = new Map();
  const rules = objectsIn(library.packs).flatMap((pack) =>
    objectsIn(pack.rules).flatMap(({ id }) => {
      if (typeof id !== 'string') return [];
      const first = owners.get(id);
      owners.set(id, first ?? pack.id);
      if (first === undefined) return [];
      const where = first === pack.id ? `pack ${first}` : `packs ${first} and ${pack.id}`;
      return [`Rule ${id}: the id is there twice, in the ${where}`];
    }),
  );
  return [...items, ...rules];
}

/** What packs and notices name. */
const naming = (library) =>
  ['pack', 'not_covered'].flatMap((kind) =>
    listOf(library, KINDS.find((one) => one.kind === kind).list).map((item, index) => ({
      item,
      kind,
      place: `${nameOfKind(kind)} ${item.id ?? `number ${index + 1}`}`,
    })),
  );

function wrongReferences(library) {
  return naming(library).flatMap(({ item, place }) =>
    CONDITIONS.filter((field) => Array.isArray(library[field])).flatMap((field) => {
      const known = objectsIn(library[field]).map(({ id }) => id);
      const named = textsIn(item[field]);
      const isNone = (id) => field === 'data_types' && id === NONE;
      return [
        ...named
          .filter((id) => !known.includes(id) && !isNone(id))
          .map((id) => `${place}, ${field}: "${id}" does not exist`),
        ...named
          .filter(isNone)
          .map(
            (id) => `${place}, ${field}: "${id}" points to nothing, because it says that there is no sensitive data`,
          ),
      ];
    }),
  );
}

/** RULE-CFG-04: somebody whose answer is not in a list can always give one. */
function wrongFixedItems(library) {
  const problems = [
    ['domain', 'domains', OTHER],
    ['data_type', 'data_types', NONE],
  ].flatMap(([kind, list, id]) => {
    if (!Array.isArray(library[list])) return [];
    const item = objectsIn(library[list]).find((one) => one.id === id);
    if (!item) return [`${nameOfKind(kind)} ${id}: has to be there`];
    return item.offered === false ? [`${nameOfKind(kind)} ${id}: has to be offered always`] : [];
  });
  const other = objectsIn(library.domains).find(({ id }) => id === OTHER);
  const holds = [other?.words, other?.sub_domains].some((list) => Array.isArray(list) && list.length > 0);
  return holds ? [...problems, `Domain ${OTHER}: has no words and no sub-domains`] : problems;
}

/** RULE-CFG-03 and RULE-CFG-07: what points to a pack or a notice. */
function wrongConditions(library) {
  return naming(library).flatMap(({ item, kind, place }) => {
    if (kind === 'pack' && item.for_any_project === true) {
      return CONDITIONS.filter((field) => field in item).map(
        (field) => `${place}: is for any project, so it names no ${field}`,
      );
    }
    if (item.domains !== undefined || item.data_types !== undefined) return [];
    return kind === 'pack'
      ? [`${place}: needs either domains or data_types, or for_any_project`]
      : [`${place}: needs domains or data_types`];
  });
}

/** RULE-CFG-05: the date on which an expert confirmed a pack. */
function wrongDates(library, now) {
  return objectsIn(library.packs).flatMap(({ id, confirmed }) => {
    const on = confirmed?.on;
    if (typeof on !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(on)) return []; // the schema says it
    const problem = mistakeOfDate(on, now);
    return problem ? [`Pack ${id}, confirmed: ${problem}`] : [];
  });
}

/** on: in the form 2026-12-31. Gives what is wrong, or undefined. Also for a confirmation on a page. */
export function mistakeOfDate(on, now) {
  const latest = new Date(now.getTime() + FURTHEST_CLOCK).toISOString().slice(0, 10);
  const day = new Date(`${on}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== on) return `${on} is no date`;
  return on > latest ? `${on} is in the future` : undefined;
}
