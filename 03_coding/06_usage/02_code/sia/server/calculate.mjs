// Tokens and money (RULE-USE-08, 13, 14, 17). Pure functions, with whole numbers only: a decimal number of JavaScript is
// not exact. Money is in whole millionths of a US dollar, and a price is for a million tokens.

const MILLION = 1_000_000n;
const CENT = 10_000;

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

/** RULE-USE-17: $1,234.56, or "less than $0.01". */
export function moneyText(amount) {
  if (amount > 0 && amount < CENT) return 'less than $0.01';
  const cents = (BigInt(amount) + BigInt(CENT / 2)) / BigInt(CENT);
  const rest = String(cents % 100n).padStart(2, '0');
  return `$${(cents / 100n).toLocaleString('en-US')}.${rest}`;
}
/** As in the contract. */
export const costOrNone = (amount) => (amount === null ? null : { amount, text: moneyText(amount) });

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
