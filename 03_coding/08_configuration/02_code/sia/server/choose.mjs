// Which model a prompt gets (RULE-CFG-19 to 23). One pure function for a call, for the page of a prompt and for "Try a prompt".

/** RULE-CFG-20: null means any, and a size that is exactly the limit still fits. */
const fits = (rule, { kind, stage, chunk, characters }) =>
  (rule.kind === null || rule.kind === kind) &&
  (rule.stage === null || rule.stage === stage) &&
  (rule.chunk === null || rule.chunk === chunk) &&
  (rule.smallest === null || characters >= rule.smallest) &&
  (rule.largest === null || characters <= rule.largest);

const NOT_OFFERED = 'It is not offered here.';
const NOT_ALLOWED = 'It is not allowed in this project.';
const TOO_LARGE = 'The prompt is too large for it.';
export const NO_KEY = 'Its key is not set on the server.';

/** Why nobody can call this model at all, or undefined (RULE-CFG-19). price: of the price list, or undefined. */
export function whyNotCallable(model, { price, isSet }) {
  if (!model.offered) return NOT_OFFERED;
  if (!price?.offered) return 'It is not offered in the price list.';
  if (price.prices.length === 0) return 'It has no price.'; // without one nobody could keep a limit
  return isSet(model.key_name) ? undefined : NO_KEY;
}

/** Why this prompt cannot go to this model, or undefined. The key comes last: the others count for copy and paste too. */
export function whyNot(model, { characters }, { price, excluded, isSet }) {
  const why = whyNotCallable(model, { price, isSet });
  if (why && why !== NO_KEY) return why;
  if (excluded.includes(model.model)) return NOT_ALLOWED;
  if (characters > model.largest_prompt) return TOO_LARGE;
  return why;
}

/**
 * prompt: { kind, stage, chunk, characters }. content: { models, rules } of a configuration. excluded: codes of models that the
 * project does not allow. prices: priceList of 06_usage. isSet(name): whether the key of this name is set.
 * Gives { rule: its place from the top or null, order: [{ model: with its use, price, state: use, next or skipped, why }],
 * suggested: the first one for copy and paste, or null }.
 */
export function choose(prompt, { content, excluded, prices, isSet }) {
  const at = content.rules.findIndex((rule) => fits(rule, prompt));
  if (at < 0) return { rule: null, order: [], suggested: null };
  let isFirst = true;
  const order = content.rules[at].use.map((id) => {
    const model = modelOf(content, id);
    const price = prices.find((one) => one.model === model.model);
    const why = whyNot(model, prompt, { price, excluded, isSet }) ?? null;
    const state = why ? 'skipped' : isFirst ? 'use' : 'next';
    if (!why) isFirst = false;
    return { model, price, state, why };
  });
  const suggested = order.find(({ why }) => why === null || why === NO_KEY) ?? null; // RULE-CFG-23
  return { rule: at + 1, order, suggested };
}

/** A rule names a model by its id, and a new one by its name until it has an id. */
export const modelOf = ({ models }, name) =>
  models.find(({ id }) => id === name) ?? models.find((one) => one.id === null && one.name === name);

const isWider = (one, other, name) => one[name] === null || one[name] === other[name];
/** Whether everything that fits the second rule fits the first one already. */
const covers = (first, second) =>
  ['kind', 'stage', 'chunk'].every((name) => isWider(first, second, name)) &&
  (first.smallest === null || (second.smallest !== null && second.smallest >= first.smallest)) &&
  (first.largest === null || (second.largest !== null && second.largest <= first.largest));

const KINDS = { questions: 'Asking what is missing', draft: 'Drafting' };
/** What is allowed, but probably not meant: [text]. */
export function warningsOf({ rules }) {
  const lost = rules.flatMap((rule, index) => {
    const first = rules.slice(0, index).findIndex((one) => covers(one, rule));
    return first < 0 ? [] : [`Rule ${index + 1} is never used, because rule ${first + 1} fits everything before it.`];
  });
  const without = Object.entries(KINDS)
    .filter(([kind]) => !rules.some((rule) => rule.kind === null || rule.kind === kind))
    .map(([, name]) => `${name} has no rule, so it is only possible with copy and paste.`);
  return [...lost, ...without];
}
