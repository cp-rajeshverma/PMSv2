// The line about a run.
import { moneyText } from '../../packages/server/money.mjs';
import { ESTIMATED, sumOf } from '../../packages/server/sums.mjs';

const count = new Intl.NumberFormat('en-US');

/** All of a run in one sentence: "7,303 tokens, $0.06, estimated. 1 entry has no price". */
export function lineOf(groups) {
  const { entries, tokens, cost, without_price: missing } = sumOf(groups);
  if (entries === 0) return 'Not measured yet';
  const isEstimated = groups.some(({ source }) => source === ESTIMATED);
  const isMeasured = groups.some(({ source }) => source !== ESTIMATED);
  const parts = [
    `${count.format(tokens)} ${tokens === 1 ? 'token' : 'tokens'}`,
    cost === null ? 'no price' : moneyText(cost.amount),
    ...(isEstimated ? [isMeasured ? 'partly estimated' : 'estimated'] : []), // RULE-USE-10
  ];
  const note =
    cost !== null && missing > 0
      ? `. ${count.format(missing)} ${missing === 1 ? 'entry has' : 'entries have'} no price`
      : '';
  return `${parts.join(', ')}${note}`;
}
