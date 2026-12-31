// Sums of entries, in SIA and in RAM. No sum is stored, so none can contradict the entries.
import { costOrNone } from './money.mjs';

export const ESTIMATED = 'estimated';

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
