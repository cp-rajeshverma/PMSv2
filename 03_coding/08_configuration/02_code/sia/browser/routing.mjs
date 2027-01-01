// Models with their use and rules, as plain values: what a person changes before it is saved. Nothing here knows the page. The
// server decides everything, and checks it again (AD-3).
// content: { models, rules }, as in the contract. A rule names a model by its id, and a new one by its name.

const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);
export const hasChanged = ({ base, content }) => !isSame(base, content);
export const nameIn = ({ models }, name) => models.find(({ id }) => id === name)?.name ?? name;
const keyOf = ({ id, name }) => id ?? name;

/** What is stored can be of another version of this page. */
export const isKept = (kept) =>
  Number.isInteger(kept?.version) &&
  [kept.base, kept.content].every((one) => Array.isArray(one?.models) && Array.isArray(one.rules));

/** index: the place of the model, or undefined for a new one. A rule follows when a new one gets another name. */
export function withModel(content, index, model) {
  if (index === undefined) return { ...content, models: [...content.models, model] };
  const before = keyOf(content.models[index]);
  return {
    models: content.models.map((one, at) => (at === index ? model : one)),
    rules: content.rules.map((rule) => ({
      ...rule,
      use: rule.use.map((name) => (name === before ? keyOf(model) : name)),
    })),
  };
}
/** Only a model that was never saved. A saved one is switched off with "Can be used", because an earlier rule names it. */
export const isUsed = ({ rules }, model) => rules.some(({ use }) => use.includes(keyOf(model)));
export const withoutModel = (content, index) => ({
  ...content,
  models: content.models.filter((_one, at) => at !== index),
});

export const withRule = (content, index, rule) => ({
  ...content,
  rules: index === undefined ? [...content.rules, rule] : content.rules.map((one, at) => (at === index ? rule : one)),
});
export const withoutRule = (content, index) => ({
  ...content,
  rules: content.rules.filter((_one, at) => at !== index),
});
/** One place up: rules are read from top to bottom (RULE-CFG-20). */
export function withRuleUp({ models, rules }, index) {
  const next = [...rules];
  [next[index - 1], next[index]] = [next[index], next[index - 1]];
  return { models, rules: next };
}

/* ---- Two people at once (AD-9) ---- */
const FIELDS = {
  ...{ name: 'Name', model: 'Model', use: 'What it is for', effort: 'How thorough', largest_prompt: 'Largest prompt' },
  ...{
    longest_answer: 'Longest answer',
    key_name: 'Name of the key',
    data_note: 'What the provider does with the data',
  },
  offered: 'Can be used',
};
const RULES = 'Rules';

/**
 * The changes of a person on top of what somebody else saved: everything that the person did not change is taken over. base:
 * what was saved when the person began. now: what is saved now.
 */
export function merged({ base, content }, now) {
  const before = new Map(base.models.map((one) => [one.id, one]));
  const mine = new Map(content.models.filter(({ id }) => id !== null).map((one) => [one.id, one]));
  const models = now.models.map((one) => {
    const [first, own] = [before.get(one.id), mine.get(one.id)];
    if (!first || !own) return one;
    return Object.fromEntries(
      Object.entries(one).map(([field, value]) => [field, own[field] === first[field] ? value : own[field]]),
    );
  });
  const added = content.models.filter(({ id }) => id === null);
  const all = [...models, ...added];
  if (isSame(base.rules, content.rules)) return { models: all, rules: now.rules };
  // Another model can be gone meanwhile.
  const names = new Set(all.map(keyOf));
  const rules = content.rules
    .map((rule) => ({ ...rule, use: rule.use.filter((name) => names.has(name)) }))
    .filter(({ use }) => use.length > 0);
  return { models: all, rules };
}

/** Where both differ: [{ label, mine, now }], with texts. */
export function differences({ base, content }, now) {
  const found = [];
  const textOf = (value) => (typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value));
  for (const own of content.models.filter(({ id }) => id !== null)) {
    const [first, saved] = [base, now].map(({ models }) => models.find(({ id }) => id === own.id));
    if (!first || !saved) continue;
    for (const [field, label] of Object.entries(FIELDS))
      if (own[field] !== saved[field] && own[field] !== first[field])
        found.push({ label: `${label} of "${saved.name}"`, mine: textOf(own[field]), now: textOf(saved[field]) });
  }
  if (!isSame(content.rules, base.rules) && !isSame(content.rules, now.rules)) {
    const count = ({ rules }) => `${rules.length} ${rules.length === 1 ? 'rule' : 'rules'}`;
    found.push({ label: RULES, mine: count(content), now: count(now) });
  }
  return found;
}

/** "models.0.key_name" is the key name of Drafting. fields: of a refusal. Gives [text]. */
export function mistakesOf(fields, { models }) {
  return Object.entries(fields).map(([place, text]) => {
    const [list, index, field] = place.split('.');
    if (list === 'rules') return `Rule ${Number(index) + 1}: ${text}`;
    const { name } = models[Number(index)] ?? {};
    return name ? `${name}, ${(FIELDS[field] ?? field).toLowerCase()}: ${text}` : text;
  });
}

/* ---- What people type ---- */
/** "400,000" is 400000, and nothing is null. Undefined: no whole number. */
export function numberFrom(text) {
  const plain = text.replace(/[\s,]/g, '');
  if (plain === '') return null;
  return /^\d{1,9}$/.test(plain) ? Number(plain) : undefined;
}
const LARGEST = 4_000_000; // as in the contract, like the next two
const [LEAST_ANSWER, MOST_ANSWER] = [1000, 64_000];
const isSize = (size) => size !== undefined && size >= 1 && size <= LARGEST;
const LIKE_A_KEY = /^\s*sk-/i;

/** values: of the dialog. others: the names of the other models. Gives { name of a field: what is wrong }. */
export function wrongInModel(values, others) {
  const wrong = {};
  const name = values.name.trim();
  if (name === '') wrong.name = 'Enter a name.';
  else if (others.some((one) => one.toLowerCase() === name.toLowerCase()))
    wrong.name = 'There is a model with this name already.';
  if (!values.model) wrong.model = 'Choose a model.';
  if (!values.effort) wrong.effort = 'Choose one.';
  const [size, answer] = [numberFrom(values.largest_prompt), numberFrom(values.longest_answer)];
  if (!isSize(size)) wrong.largest_prompt = 'Enter a whole number of characters, for example 400000.';
  if (!(answer >= LEAST_ANSWER && answer <= MOST_ANSWER))
    wrong.longest_answer = 'Enter a whole number from 1,000 to 64,000.';
  if (LIKE_A_KEY.test(values.key_name))
    wrong.key_name =
      'This looks like a key. Enter only the name of the variable, and replace this key at the provider.';
  else if (!/^SIA_KEY_[A-Z0-9_]{1,40}$/.test(values.key_name.trim()))
    wrong.key_name = 'Enter a name that begins with SIA_KEY_, in capital letters.';
  return wrong;
}
export const modelFrom = (values, before) => ({
  ...{ id: before?.id ?? null, name: values.name.trim(), model: values.model, use: values.use.trim() },
  effort: values.effort,
  ...{ largest_prompt: numberFrom(values.largest_prompt), longest_answer: numberFrom(values.longest_answer) },
  ...{ key_name: values.key_name.trim(), data_note: values.data_note.trim() },
  offered: before ? values.offered !== undefined : true,
});

export const MOST_MODELS = 5; // in one rule
export const useField = (index) => `use-${index}`;
const usesIn = (values) =>
  Array.from({ length: MOST_MODELS }, (_one, index) => values[useField(index)]).filter((name) => name);
export function wrongInRule(values) {
  const wrong = {};
  const [smallest, largest] = [numberFrom(values.smallest), numberFrom(values.largest)];
  const WHOLE = 'Enter a whole number of characters, or leave the field empty.';
  if (smallest !== null && !isSize(smallest)) wrong.smallest = WHOLE;
  if (largest !== null && !isSize(largest)) wrong.largest = WHOLE;
  if (!wrong.smallest && !wrong.largest && smallest !== null && largest !== null && smallest > largest)
    wrong.smallest = 'The smallest size is above the largest one.';
  if (!values[useField(0)]) wrong[useField(0)] = 'Choose a model.';
  for (let index = 1; index < MOST_MODELS; index += 1) {
    const name = values[useField(index)];
    const earlier = Array.from({ length: index }, (_one, at) => values[useField(at)]);
    if (name && earlier.includes(name)) wrong[useField(index)] = 'This model is there already.';
  }
  return wrong;
}
export const ruleFrom = (values) => ({
  ...{
    kind: values.kind || null,
    stage: values.stage === '' ? null : Number(values.stage),
    chunk: values.chunk || null,
  },
  ...{ smallest: numberFrom(values.smallest), largest: numberFrom(values.largest), use: usesIn(values) },
});
