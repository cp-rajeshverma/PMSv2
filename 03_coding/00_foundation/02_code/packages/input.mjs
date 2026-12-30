// Checks the input of a request against the schema of its contract, strictly (S03-2). Fastify calls it.
import Ajv from 'ajv/dist/2020.js';
import { Refusal } from './refusal.mjs';

const OPTIONS = { strictSchema: true, strictTypes: false, strictTuples: false, strictRequired: false };
// Fastify's own settings drop unknown fields and turn "3" into 3. These do neither.
// "verbose" gives the schema with each error, because a field can have a text of its own there.
const first = new Ajv({ ...OPTIONS, useDefaults: true, verbose: true });
const all = new Ajv({ ...OPTIONS, allErrors: true, verbose: true, code: { regExp: patternForShortText } });
const OWN_TEXT = 'x-text';
for (const ajv of [first, all]) ajv.addKeyword({ keyword: OWN_TEXT, schemaType: 'string' });

/**
 * Some patterns take minutes for a long text. The first check never gets that far, because the length is wrong before.
 * Looking for every mistake goes on after a wrong length, so there the pattern of a long text is left out.
 */
function patternForShortText(pattern, flags) {
  const expression = new RegExp(pattern, flags);
  return { test: (text) => text.length > 250 || expression.test(text), toString: () => String(expression) };
}

/** Gives the checked value, or what is wrong with it. */
export function inputCheck({ schema, httpPart }) {
  const check = first.compile(schema);
  const checkAll = all.compile(schema);
  const isText = httpPart === 'params' || httpPart === 'querystring';
  return (given) => {
    const value = isText ? fromText(schema, given) : given;
    if (check(value)) return { value };
    // Comparing every value of a very long list with every other would hold up the server for everybody.
    if (isLarge(value)) return { error: check.errors };
    checkAll(value);
    return { error: checkAll.errors ?? check.errors };
  };
}

const MANY_VALUES = 2000;
/** More than a form that a person fills in. Without calling itself, because content can be nested very deeply. */
function isLarge(content) {
  const waiting = [content];
  for (let seen = 0; waiting.length > 0; seen += 1) {
    const value = waiting.pop();
    if (value === null || typeof value !== 'object') continue;
    const parts = Object.values(value);
    if (seen + waiting.length + parts.length > MANY_VALUES) return true;
    waiting.push(...parts);
  }
  return false;
}

/** An address holds only text. Whatever does not look exactly like the wanted type stays text and is then refused. */
function fromText({ properties }, given) {
  const read = {
    integer: (text) => (/^-?\d{1,15}$/.test(text) ? Number(text) : text),
    boolean: (text) => (text === 'true' || text === 'false' ? text === 'true' : text),
  };
  return Object.fromEntries(
    Object.entries(given).map(([name, value]) => {
      const type = Object.hasOwn(properties, name) ? properties[name].type : undefined;
      return [name, typeof value === 'string' && Object.hasOwn(read, type) ? read[type](value) : value];
    }),
  );
}

const TEXTS = {
  required: () => 'This is missing.',
  additionalProperties: () => 'This is not known here.',
  minLength: ({ limit }) => (limit === 1 ? 'Fill this in.' : `Enter at least ${limit} characters.`),
  maxLength: ({ limit }) => `Enter at most ${limit} characters.`,
  minimum: ({ limit }) => `Enter ${limit} or more.`,
  maximum: ({ limit }) => `Enter ${limit} or less.`,
  minItems: ({ limit }) => `Choose at least ${limit}.`,
  maxItems: ({ limit }) => `Choose at most ${limit}.`,
  uniqueItems: () => 'Choose each one only once.',
  enum: () => 'Choose one of the offered values.',
};
const OTHER_TEXT = 'This is not filled in correctly.';
/** The text of the contract for a field that is missing or has a wrong form. A wrong length says more by itself. */
function ownText({ keyword, params, parentSchema }) {
  if (keyword === 'required') return parentSchema.properties?.[params.missingProperty]?.[OWN_TEXT];
  return ['pattern', 'type'].includes(keyword) || (keyword === 'minLength' && params.limit === 1)
    ? parentSchema[OWN_TEXT]
    : undefined;
}

/** What a person sees when Fastify reports wrong input. */
export function wrongInput({ validation, validationContext }) {
  // An address with a wrong part leads nowhere. It is not a form that somebody could correct (S03-8).
  if (validationContext === 'params') return notFound();
  const fields = new Map();
  for (const problem of validation) {
    const { instancePath, keyword, params } = problem;
    const name = fieldName(instancePath, params.missingProperty ?? params.additionalProperty);
    if (name && !fields.has(name)) fields.set(name, ownText(problem) ?? (TEXTS[keyword] ?? (() => OTHER_TEXT))(params));
  }
  if (fields.size === 0) return unreadable();
  const message = 'Some fields are not filled in correctly.';
  return new Refusal(400, 'wrong_input', message, { fields: Object.fromEntries(fields) });
}

/**
 * /profile/title is "title", as in the form. /roles/0/level is "roles.0.level", because there are several. So can there be of
 * what lies deeper: /price/rates/input is "price.rates.input".
 */
function fieldName(instancePath, last) {
  const steps = instancePath.split('/').slice(1);
  const names = steps.map((step) => step.replaceAll('~1', '/').replaceAll('~0', '~'));
  if (last !== undefined) names.push(last);
  const place = names.findIndex((name) => /^\d+$/.test(name));
  if (place > 0) return names.slice(place - 1).join('.');
  return names.length > 2 ? names.join('.') : names.at(-1);
}

export const unreadable = () => new Refusal(400, 'wrong_input', 'The content of this request cannot be read.');
export const notFound = () => new Refusal(404, 'not_found', 'This address does not exist.');
