// Money as people read it (RULE-USE-17), in whole millionths of a US dollar. With whole numbers only: a decimal number of
// JavaScript is not exact.
const CENT = 10_000;

/** RULE-USE-17: $1,234.56, or "less than $0.01". */
export function moneyText(amount) {
  if (amount > 0 && amount < CENT) return 'less than $0.01';
  const cents = (BigInt(amount) + BigInt(CENT / 2)) / BigInt(CENT);
  const rest = String(cents % 100n).padStart(2, '0');
  return `$${(cents / 100n).toLocaleString('en-US')}.${rest}`;
}
/** As in the contract. */
export const costOrNone = (amount) => (amount === null ? null : { amount, text: moneyText(amount) });
