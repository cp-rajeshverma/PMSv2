// What the pages about usage say in the same words everywhere. The server adds up and rounds, and gives money as text
// (RULE-USE-17). Here is only how it is said.
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';

export const TITLE = 'Usage';
export const LIST_PRICE =
  'Cost is calculated with the list prices of the providers in US dollars, also when somebody has a subscription. It is not a bill.';

export const ESTIMATE =
  'Estimated from the length of prompt and answer. What the assistant thought, and what else was in its chat, is not included.';

const numbers = new Intl.NumberFormat('en-US');
export const numberOf = (number) => numbers.format(number);
export const entriesText = (count) => `${numberOf(count)} ${count === 1 ? 'entry' : 'entries'}`;
const noPriceText = (count) => `${entriesText(count)} ${count === 1 ? 'has' : 'have'} no price`;

/** RULE-USE-10: how much of a sum is estimated. */
export const shareText = ({ tokens, tokens_estimated: estimated }) => {
  if (estimated === 0) return 'All measured';
  return estimated === tokens ? 'All estimated' : `${numberOf(estimated)} of them estimated`;
};

/** RULE-USE-16: without a price it is never 0. */
export const costOf = (cost) => cost?.text ?? html`<span class="muted">No price</span>`;
/** The cost of a sum in a table, with how many entries are missing in it. */
export const costOfSum = ({ cost, without_price: missing }) =>
  html`${costOf(cost)}${cost && missing > 0 && html`<br><span class="muted">${noPriceText(missing)}</span>`}`;

const tile = (label, value, below) =>
  html`<div class="kpi"><div class="l">${label}</div><div class="v num">${value}</div><div class="d">${below}</div></div>`;
/** Tokens and cost of a sum, and a third tile: { label, value, below }. */
export function tilesOf(sum, third) {
  const { entries, tokens, cost, cost_estimated: estimated, without_price: missing } = sum;
  const about = [estimated && `${estimated.text} of it estimated`, missing > 0 && noPriceText(missing)].filter(Boolean);
  const isEmpty = entries === 0; // then there is nothing that could have a price
  return html`<div class="kpis">${tile('Tokens', numberOf(tokens), !isEmpty && shareText(sum))}${tile(
    'Cost at list price',
    isEmpty ? 'None' : (cost?.text ?? 'No price'),
    !isEmpty && (about.join('. ') || 'In US dollars'),
  )}${tile(third.label, third.value, third.below)}</div>`;
}

/**
 * From and to in two lines: ["19 Dec 2026", "11:20 to 11:25"]. The second day is there when it is another one, and an entry
 * without a known beginning has one time.
 */
export function periodOf(from, to, now) {
  const [day, start] = timeOf(from, now).split(', ');
  const [lastDay, end] = timeOf(to, now).split(', ');
  const until = lastDay === day ? end : `${lastDay}, ${end}`;
  return [`${day[0].toUpperCase()}${day.slice(1)}`, from === to ? end : `${start} to ${until}`];
}

/** The page for somebody who may not see tokens and cost (RULE-USE-19). why: what the server says. */
export const notShown = (page, why) => ({
  ...page,
  content: html`<div class="state"><h2>Usage is not shown to you</h2><p>${why}</p></div>`,
});

/** The third tile of SIA. below: what stands under the number of entries. */
export const entriesTile = ({ entries }, below) => ({ label: 'Entries', value: numberOf(entries), below });

/** The buttons above and below a list, the newest first. */
export const pageButtons = ({ page, pages }, label) =>
  pages > 1 &&
  html`<div class="row pager" role="group" aria-label="${label}"><button data-page="${page - 1}"${
    page === 1 && html` disabled`
  }>Newer</button><span class="small num">Page ${numberOf(page)} of ${numberOf(pages)}</span><button data-page="${page + 1}"${
    page === pages && html` disabled`
  }>Older</button></div>`;
