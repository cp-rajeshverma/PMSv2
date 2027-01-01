// The checks of a translation (BR-DIS-03, RULE-DIS-08 to 11). One function for the page and for taking it over, so nobody can add
// a requirement that the page did not show. Pure functions.
import { toolsIn } from '../../../../00_foundation/02_code/packages/ai-tools.mjs';
import { short } from '../../../../00_foundation/02_code/packages/tables.mjs';
import { keyOf, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';
import { together } from '../../../../00_foundation/02_code/packages/words.mjs';
import { requirementCode } from './codes.mjs';
import { codesWith } from './words.mjs';

const APPLICATION = 'application';
const NEW = 'new';
const AGAIN = 'Ask again.';

const twiceIn = (list) => [...new Set(list.filter((one, index) => list.indexOf(one) !== index))];

/** RULE-DIS-10: each expectation of the prompt once, and none that it did not have. */
function wrongExpectations(items, questions, asked) {
  const there = items.map(({ expectation }) => expectation);
  const missing = asked.filter((code) => !there.includes(code));
  const twice = twiceIn(there).map(short);
  const named = [...there, ...questions.map(({ expectation }) => expectation)];
  const other = [...new Set(named.filter((code) => !asked.includes(code)))].map((code) => short(code) || 'A question');
  const empty = items
    .filter(({ requirements }) => requirements.length === 0)
    .map(({ expectation }) => expectation)
    .filter((code) => !questions.some(({ expectation }) => expectation === code));
  return [
    missing.length > 0 && `${codesWith(missing, 'is', 'are')} missing in the answer. ${AGAIN}`,
    twice.length > 0 && `${codesWith(twice, 'is', 'are')} there twice. ${AGAIN}`,
    other.length > 0 && `${codesWith(other, 'names', 'name')} no expectation of this prompt. ${AGAIN}`,
    empty.length > 0 && `${codesWith(empty, 'has', 'have')} neither a requirement nor a question. ${AGAIN}`,
  ].filter(Boolean);
}

/** One requirement of the answer. inForce: a Map from code to row. texts: a Map from the key of a text in force to its code. */
function wrongRequirement(expectation, one, { vision, inForce, texts }) {
  const { action, of, kind, text, belongs_to: feature, user } = one;
  const target = inForce.get(of);
  const hasText = ['new', 'replace'].includes(action);
  const same = hasText && texts.get(keyOf(text));
  return [
    hasText && !saysSomething(text) && `${expectation} has a requirement without words. ${AGAIN}`,
    action !== 'new' && of === undefined && `${expectation} changes a requirement and does not say which one. ${AGAIN}`,
    action !== 'new' &&
      of !== undefined &&
      !target &&
      `${expectation} names ${of}, which is not in force. Only a confirmed requirement can be changed or connected. ${AGAIN}`,
    action === 'replace' &&
      target &&
      target.kind !== kind &&
      `${expectation} replaces ${of}, which is a ${target.kind} requirement, with a ${kind} one. ${AGAIN}`,
    feature !== undefined &&
      ![APPLICATION, NEW].includes(feature) &&
      !vision.features.has(feature) &&
      `${expectation} names the feature ${feature}, which the vision does not have. ${AGAIN}`,
    user !== undefined &&
      !vision.users.has(user) &&
      `${expectation} names the user ${user}, whom the vision does not have. ${AGAIN}`,
    same &&
      `${expectation} says the same as ${same}, which is confirmed already. It has to be connected with it. ${AGAIN}`,
  ].filter(Boolean);
}

/** Two changes of the same requirement could not both be confirmed, and one expectation names each only once. */
function wrongTargets(items) {
  const changed = items.flatMap(({ requirements }) =>
    requirements.filter(({ action, of }) => of && ['replace', 'end'].includes(action)).map(({ of }) => of),
  );
  const twice = twiceIn(changed);
  const inOne = items.flatMap(({ expectation, requirements }) =>
    twiceIn(requirements.filter(({ action, of }) => of && action !== 'new').map(({ of }) => of))
      .filter((code) => !twice.includes(code))
      .map((code) => `${expectation} names ${code} more than once. ${AGAIN}`),
  );
  return [...twice.map((code) => `${code} is replaced or ended more than once in this answer. ${AGAIN}`), ...inOne];
}

/** RULE-DIS-11: two with the same words could both be confirmed. all: pairs of an expectation and a requirement of it. */
function sameInside(all) {
  const seen = new Set();
  return all.flatMap(([expectation, { action, text }]) => {
    if (!['new', 'replace'].includes(action)) return [];
    const key = keyOf(text);
    if (seen.has(key)) return [`${expectation} says the same as another requirement of this answer. ${AGAIN}`];
    seen.add(key);
    return [];
  });
}

const allOf = (count, one, many) =>
  count === 1 ? `The expectation ${one}` : `${count === 2 ? 'Both' : `All ${count}`} expectations ${many}`;

/**
 * [{ result: blocking, warning or passed, text }], blocking first. read: of readItems. asked: the expectations of the prompt,
 * [{ code, text, answers }]. inForce: rows of requirement. changes: what changed since the prompt, in words.
 */
export function checksOf({ items, questions, warnings }, { asked, vision, inForce, changes }) {
  const about = {
    vision,
    inForce: new Map(inForce.map((one) => [requirementCode(one), one])),
    texts: new Map(inForce.map((one) => [keyOf(one.text), requirementCode(one)])),
  };
  const codes = asked.map(({ code }) => code);
  const all = items.flatMap(({ expectation, requirements }) => requirements.map((one) => [expectation, one]));
  const fresh = [...new Set(all.filter(([, one]) => one.belongs_to === NEW).map(([expectation]) => expectation))];
  const own = asked.flatMap(({ text, answers }) => [text, ...answers.map(({ answer }) => answer)]).join('\n');
  const said = [...items.map(({ understood }) => understood), ...all.map(([, { text = '' }]) => text)].join('\n');
  const blocking = [
    ...wrongExpectations(items, questions, codes),
    ...all.flatMap(([expectation, one]) => wrongRequirement(expectation, one, about)),
    ...wrongTargets(items),
    ...sameInside(all),
  ];
  const warning = [
    ...changes.map((what) => `${what} changed since this prompt was made.`),
    ...warnings,
    ...(fresh.length > 0
      ? [
          `${together(fresh)} ${fresh.length === 1 ? 'brings' : 'bring'} a new feature. Only the product owner can confirm it.`,
        ]
      : []),
    ...toolsIn(said, own),
  ];
  const hasAll = items.every(({ requirements }) => requirements.length > 0);
  const passed = [
    hasAll
      ? `${allOf(items.length, 'has a requirement.', 'have a requirement.')}`
      : `${allOf(items.length, 'has a question.', 'have a requirement or a question.')}`,
    all.length > 0 && 'Every feature and user that is named is in the vision.',
    all.length > 0 && 'No requirement says the same as a confirmed one.',
  ].filter(Boolean);
  const lists = { blocking, warning, passed: blocking.length > 0 ? [] : passed };
  return Object.entries(lists).flatMap(([result, texts]) => [...new Set(texts)].map((text) => ({ result, text })));
}

/**
 * A requirement of the answer as it would be saved: a row of requirement without run, number and state. target: the row that
 * "of" names, or undefined.
 */
export function rowOf({ kind, text, belongs_to: feature, user }, vision) {
  const isFeature = vision.features.has(feature);
  const place = kind === 'technical' ? 'none' : isFeature ? 'feature' : feature === NEW ? 'new_feature' : APPLICATION;
  return {
    ...{ kind, text, place },
    ...{ feature_code: isFeature ? feature : '', feature_name: isFeature ? vision.features.get(feature) : '' },
    ...{ user_code: user ?? '', user_name: user ? vision.users.get(user) : '' },
  };
}
