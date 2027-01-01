// Tokens and money (RULE-USE-08, 13, 14). Pure functions, with whole numbers only: a decimal number of JavaScript is
// not exact. Money is in whole millionths of a US dollar, and a price is for a million tokens.

const MILLION = 1_000_000n;

/** RULE-USE-08: rounded up. perTen: the characters in ten tokens. */
export const tokensOf = (characters, perTen) =>
  Number((BigInt(characters) * 10n + BigInt(perTen) - 1n) / BigInt(perTen));

/** RULE-USE-14: the row with the highest limit that the prompt exceeds. rows: of one price, one of them with the limit 0. */
export const rowFor = (rows, input) =>
  rows
    .filter(({ prompt_over: over }) => over === 0 || input > over)
    .reduce((best, row) => (row.prompt_over > best.prompt_over ? row : best));

/** RULE-USE-13: rounded once, half upwards. price: { input, output }. */
export const costOf = ({ input, output }, price) => {
  const exact = BigInt(input) * BigInt(price.input) + BigInt(output) * BigInt(price.output);
  return Number((exact + MILLION / 2n) / MILLION);
};

/**
 * The same for tokens that a provider reported, which can also be of a cache. A price without a rate for a cache counts them as
 * input. tokens: { input, cache_write, cache_read, output }. price: the row of rowFor.
 */
export const costOfAll = (tokens, price) => {
  const rates = { cache_write: price.cache_write_5m ?? price.input, cache_read: price.cache_read ?? price.input };
  const exact = Object.entries(tokens).reduce(
    (sum, [kind, count]) => sum + BigInt(count) * BigInt(rates[kind] ?? price[kind]),
    0n,
  );
  return Number((exact + MILLION / 2n) / MILLION);
};

/** A price as people type it: "0.125" is 125000. The contract has checked the form. */
export function amountOf(text) {
  const [whole, rest = ''] = text.split('.');
  return Number(whole) * Number(MILLION) + Number(rest.padEnd(6, '0'));
}
export function dollarsText(amount) {
  const whole = Math.floor(amount / Number(MILLION));
  const rest = String(amount % Number(MILLION))
    .padStart(6, '0')
    .replace(/0+$/, '');
  return rest ? `${whole}.${rest}` : String(whole);
}

/** "2.7" is 27 characters in ten tokens. */
export const perTenOf = (text) => Math.round(Number(text) * 10);
export const perTokenText = (perTen) => String(perTen / 10);
