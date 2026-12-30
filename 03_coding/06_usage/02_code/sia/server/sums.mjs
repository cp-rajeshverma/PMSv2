// Sums of entries, and the line about a run. No sum is stored, so none can contradict the entries.
import { costOrNone, moneyText } from './calculate.mjs';

const ESTIMATED = 'estimated';
const count = new Intl.NumberFormat('en-US');

/** Groups of entries as one sum of the contract. groups: [{ source, entries, tokens, cost: null without any price, priced }]. */
export function sumOf(groups) {
  const add = (list, name) => list.reduce((sum, one) => sum + one[name], 0);
  const cost = (list) => costOrNone(add(list, 'priced') === 0 ? null : add(list, 'cost'));
  const estimated = groups.filter(({ source }) => source === ESTIMATED);
  const entries = add(groups, 'entries');
  return {
    ...{ entries, tokens: add(groups, 'tokens'), tokens_estimated: add(estimated, 'tokens') },
    ...{ cost: cost(groups), cost_estimated: cost(estimated) },
    without_price: entries - add(groups, 'priced'), // RULE-USE-16
  };
}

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
