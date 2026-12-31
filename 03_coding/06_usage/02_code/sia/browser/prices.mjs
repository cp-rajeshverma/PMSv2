// What each model costs, with earlier prices (USE-03). Everybody who sees usage reads it, and platform admins change it.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { notShown, numberOf } from '../../packages/browser/words.mjs';
import { editModel, nameOf } from './price-form.mjs';
import { RATES } from './price-values.mjs';

const PAGE = { title: 'Model prices', crumbs: ['Configuration', 'Model prices'] };

export const pricesPage = () =>
  loadPage({
    ...PAGE,
    load: () => ask('/usage/models'),
    page: openedPage,
    failed: ({ status, message }) => (status === 403 ? notShown(PAGE, message) : undefined),
  });

const openedPage = ({ data, can }) => ({
  ...PAGE,
  intro:
    'What a million tokens cost, in US dollars. A new price counts from the moment it is saved. What was counted before keeps its cost.',
  actions: can.update.ok && html`<button type="button" class="primary" data-add>Add a model</button>`,
  content: html`${!can.update.ok && html`<div class="note info"><div>${can.update.why}</div></div>`}${
    data.length === 0
      ? html`<div class="state"><h2>No models yet</h2><p>Without a price nothing has a cost.</p></div>`
      : tableOf(data, can)
  }<p class="small muted">"Characters for one token" is used to estimate pasted answers. 2.7 was measured with Claude Opus 5.6 and English documents. When nobody says which model it was, SIA uses 3.</p>`,
  after(view, showPage) {
    /** Then the place of the keyboard is where it was before the dialog. */
    const edit = async (model, button) => {
      const answer = await editModel(model);
      if (!answer) return;
      say(model ? `${nameOf(model)} saved.` : 'Model added.');
      showPage(openedPage(answer));
      view.querySelector(button)?.focus();
    };
    const add = view.querySelector('[data-add]');
    if (add) add.onclick = () => edit(undefined, '[data-add]');
    for (const button of view.querySelectorAll('[data-edit]')) {
      const { edit: code } = button.dataset;
      button.onclick = () =>
        edit(
          data.find(({ model }) => model === code),
          `[data-edit="${code}"]`,
        );
    }
  },
});

const HEADS = {
  cache_read: 'Cache, read',
  cache_write_5m: 'Cache, 5 minutes',
  cache_write_1h: 'Cache, 1 hour',
};
const columns = (can) => [
  'Model',
  ...RATES.map(([rate, label]) => HEADS[rate] ?? label),
  html`Characters <br>for one token`,
  'Since',
  ...(can.update.ok ? [html`<span class="sr">Actions</span>`] : []),
];
const tableOf = (models, can) => html`<section class="card">
  <div class="scroll" tabindex="0" role="region" aria-label="Models and prices"><table>
    <thead><tr>${columns(can).map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>
    <tbody>${models.map((model) => rowsOf(model, can))}</tbody></table></div></section>`;

const amounts = (rates) =>
  RATES.map(([rate]) =>
    rates[rate] === null
      ? html`<td><span class="muted">None</span></td>`
      : html`<td class="num oneline">$${rates[rate]}</td>`,
  );
const sinceOf = ({ since, by }) =>
  html`<td class="oneline">${timeOf(since)}<br><span class="muted">${by ?? 'came with SIA'}</span></td>`;

function rowsOf(model, can) {
  const { model: code, provider, offered, characters_per_token: characters, price, earlier } = model;
  const action = (button) => can.update.ok && html`<td class="act">${button}</td>`;
  /** One price, with a second line when long prompts have their own. more: the cells after the amounts. */
  const linesOf = ({ rates, long_prompt: long }, first, more, until) =>
    html`<tr data-price="${code}">${first}${amounts(rates)}${more}</tr>${
      long &&
      html`<tr data-price="${code}"><td class="muted">Prompt with more than ${numberOf(long.over)} tokens${until}</td>${amounts(long.rates)}<td></td><td></td>${action()}</tr>`
    }`;
  const now = html`<td class="oneline"><b>${nameOf(model)}</b>${!offered && html` <span class="tag">Not offered</span>`}<br><span class="muted">${provider}</span> <span class="mono">${code}</span></td>`;
  const change = html`<button type="button" class="quiet" data-edit="${code}">Change<span class="sr"> ${nameOf(model)}</span></button>`;
  return html`${linesOf(price, now, html`<td class="num">${characters}</td>${sinceOf(price)}${action(change)}`)}${earlier.map(
    (one, index) => {
      const until = timeOf((earlier[index - 1] ?? price).since); // each counted until the next one came
      const first = html`<td class="muted">Until ${until}</td>`;
      return linesOf(one, first, html`<td></td>${sinceOf(one)}${action()}`, `, until ${until}`);
    },
  )}`;
}
