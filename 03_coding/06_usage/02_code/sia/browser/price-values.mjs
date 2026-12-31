// What stands in the fields of a model, and what is sent of it. Amounts are texts everywhere, so nothing is lost on the way.
// The server decides whether they are right (AD-3).

/** As the contract names them, with the words of the field. */
export const RATES = [
  ['input', 'Input'],
  ['output', 'Output'],
  ['cache_read', 'Read from the cache'],
  ['cache_write_5m', 'Written to the cache for 5 minutes'],
  ['cache_write_1h', 'Written to the cache for 1 hour'],
];
export const NEEDED = ['input', 'output'];
const LONG = 'long_'; // in front of the fields for long prompts
export const OVER = `${LONG}over`;
export const longName = (rate) => `${LONG}${rate}`;

const ratesIn = (rates, nameOf) => RATES.map(([rate]) => [nameOf(rate), rates?.[rate] ?? '']);
/** The value of each field: { input: '4', long_over: '100000', characters_per_token: '2.7', offered: true, ... }. */
export function valuesOf({ price: { rates, long_prompt: long }, characters_per_token, offered }) {
  return {
    ...Object.fromEntries([...ratesIn(rates, (rate) => rate), ...ratesIn(long?.rates, longName)]),
    ...{ [OVER]: long ? String(long.over) : '', characters_per_token, offered },
  };
}

/** What a form of a new model or of a known one sends as its price. values: of the fields. */
export function priceFrom(values) {
  const of = (nameOf) =>
    Object.fromEntries(
      RATES.map(([rate]) => {
        const text = values[nameOf(rate)].trim();
        return [rate, text === '' && !NEEDED.includes(rate) ? null : text];
      }),
    );
  const over = values[OVER].trim();
  const hasLong = over !== '' || RATES.some(([rate]) => values[longName(rate)].trim() !== '');
  // What is no whole number stays a text, so the server says it at the field.
  const long = hasLong ? { over: /^\d+$/.test(over) ? Number(over) : over, rates: of(longName) } : null;
  return { rates: of((rate) => rate), long_prompt: long };
}

/**
 * The mistakes that the server names, by the field in which they are: price.rates.input is input, and
 * price.long_prompt.rates.input is long_input.
 */
export const fieldsFrom = (wrong) =>
  Object.fromEntries(
    Object.entries(wrong).map(([place, text]) => {
      const steps = place.split('.');
      const name = steps.at(-1);
      return [steps.slice(0, -1).includes('long_prompt') ? longName(name) : name, text];
    }),
  );
export const isLong = (name) => name.startsWith(LONG);

/** What is saved now and differs from what was typed: { name: value }. */
export const differing = (typed, now) =>
  Object.fromEntries(
    Object.entries(now).filter(([name, value]) =>
      name === 'offered' ? value !== (typed.offered !== undefined) : value !== typed[name].trim(),
    ),
  );
