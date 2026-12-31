// The usage of one project: sums, runs and every entry (USE-01, USE-02, USE-04). The server filters and adds up.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { crumbsBehind, projectNotFound, runAddress } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { filtersFrom, filtersOf, filtersText, isFiltered } from './filters.mjs';
import { scopeButtons, startScope, usageAddress } from './places.mjs';
import {
  costOf,
  costOfSum,
  entriesText,
  LIST_PRICE,
  notShown,
  numberOf,
  periodOf,
  shareText,
  TITLE,
  tilesOf,
} from './words.mjs';

const KINDS = { measured: 'Measured', estimated: 'Estimated' };
const pageOf = (code) => ({ title: TITLE, crumbs: crumbsBehind('Work', code, TITLE) });

const read = (code, filters) => {
  const wanted = filtersText(filters);
  return ask(`/projects/${code}/usage${wanted && `?${wanted}`}`);
};
/** What somebody sees instead who may not see it, or undefined for every other error. */
const insteadFor = (code, { status, message }) => {
  if (status === 403) return notShown(pageOf(code), message);
  return status === 404 ? projectNotFound : undefined;
};

/** wanted: the filters in the address, so that a filtered list can be linked. */
export const usagePage = (code, wanted) =>
  loadPage({
    ...pageOf(code),
    load() {
      askApproved(); // somebody else can have archived the project
      return read(code, filtersFrom(wanted));
    },
    page: (answer) => openedPage(code, answer),
    failed: (error) => insteadFor(code, error),
  });

function openedPage(code, answer) {
  const scope = scopeButtons(answer.can.platform.ok, { isAll: false });
  const page = { ...pageOf(code), intro: `What the work on this project used, and what it would cost. ${LIST_PRICE}` };
  if (answer.all === 0) return { ...page, content: html`${scope}${noUsage(code)}`, after: startScope };
  const parts = partsOf(code, answer);
  return {
    ...page,
    content: html`${scope}<div data-part="tiles">${parts.tiles}</div><div data-part="runs">${parts.runs}</div>
      <form class="card filters" aria-label="Filter the entries" data-part="filters">${parts.filters}</form>
      <p class="sr" role="status" data-said></p><div data-part="entries">${parts.entries}</div>`,
    after(view, showPage) {
      startScope(view);
      keepInAddress(code, answer);
      startFilters(view, { code, showPage });
    },
  };
}
/** Also when the server left something out that has no entries. */
const keepInAddress = (code, answer) => {
  const used = filtersText(filtersOf(answer));
  history.replaceState(history.state, '', `${usageAddress(code)}${used && `/${used}`}`);
};

const noUsage = (code) => html`<div class="state"><h2>No usage yet</h2>
  <p>The first entry appears when somebody reads an answer that was pasted, for example in the vision.</p>
  <a class="btn primary" href="#/projects/${code}/vision">Open the vision canvas</a></div>`;

/** What can change while the page is open, each in a place of its own. */
const partsOf = (code, answer) => ({
  tiles: tilesOf(answer.sum, isFiltered(filtersOf(answer)) ? 'With these filters' : 'Of the whole project'),
  runs: runsTable(code, answer.runs),
  filters: filterFields(answer),
  entries: answer.data.length === 0 ? noMatch(answer) : entriesCard(code, answer),
});

/* ---- By run ---- */
const runOf = (code, { run, status }) =>
  status === 'deleted'
    ? html`${run} <span class="tag">Deleted</span>`
    : html`<a href="${runAddress(code, run)}">${run}</a>`;

const runsTable = (code, runs) => html`<section class="card"><h2>By run</h2>
  <div class="scroll" tabindex="0" role="region" aria-label="Usage by run"><table data-runs>
    <thead><tr>${['Run', 'Entries', 'Tokens', 'Cost'].map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>
    <tbody>${runs.map(
      ({ run, sum }) => html`<tr><td class="oneline">${run ? runOf(code, run) : 'Not from a run'}</td>
        <td class="num oneline">${numberOf(sum.entries)}</td>
        <td class="num oneline">${numberOf(sum.tokens)}<br><span class="muted">${shareText(sum)}</span></td>
        <td class="num oneline">${costOfSum(sum)}</td></tr>`,
    )}</tbody></table></div></section>`;

/* ---- Filters ---- */
const listOf = (name, label, options, chosen) => html`<div class="field"><label for="u-${name}">${label}</label>
  <select id="u-${name}" name="${name}">${[['', 'All'], ...options].map(
    ([value, text]) => html`<option value="${value}"${value === chosen && html` selected`}>${text}</option>`,
  )}</select></div>`;
function filterFields(answer) {
  const { run, stage, source } = filtersOf(answer);
  const runs = answer.runs.map((one) => (one.run ? [one.run.run, one.run.run] : ['none', 'Not from a run']));
  const stages = answer.stages.map((one) => [String(one.stage), `${one.stage} ${one.name}`]);
  return html`${listOf('run', 'Run', runs, run)}${listOf('stage', 'Stage', stages, stage)}${listOf(
    'source',
    'Kind',
    Object.entries(KINDS),
    source,
  )}`;
}

/* ---- Entries ---- */
const matching = (answer) => entriesText(answer.sum.entries);
const noMatch = ({ all }) => html`<div class="state"><h2>No entry matches these filters</h2>
  <p>${entriesText(all)} ${all === 1 ? 'is' : 'are'} hidden.</p><button data-clear>Show all entries</button></div>`;

const pageButtons = ({ page, pages }, label) =>
  pages > 1 &&
  html`<div class="row pager" role="group" aria-label="${label}"><button data-page="${page - 1}"${
    page === 1 && html` disabled`
  }>Newer</button><span class="small num">Page ${numberOf(page)} of ${numberOf(pages)}</span><button data-page="${page + 1}"${
    page === pages && html` disabled`
  }>Older</button></div>`;

const COLUMNS = ['When', 'What', 'Run', 'Model', 'Tokens', 'Cost'];
const entriesCard = (code, answer) => html`<section class="card" data-entries>
  <div class="row above"><b tabindex="-1" id="count">${matching(answer)}</b>${pageButtons(answer, 'Pages, above the list')}</div>
  <div class="scroll" tabindex="0" role="region" aria-label="Entries"><table class="log">
    <thead><tr>${COLUMNS.map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>
    <tbody>${answer.data.map((entry) => entryRow(code, entry, answer.stages))}</tbody></table></div>
  <div class="under">${pageButtons(answer, 'Pages, below the list')}</div></section>`;

function entryRow(code, entry, stages) {
  const [day, time] = periodOf(entry.from, entry.to);
  const stage = `${entry.stage} ${stages.find((one) => one.stage === entry.stage)?.name ?? ''}`;
  const about = [stage, entry.use_case || 'Outcome not stated', entry.by].filter(Boolean).join(' · ');
  return html`<tr><td class="oneline">${day}<br><span class="muted">${time}</span></td>
    <td class="what">${entry.text}<br><span class="muted">${about}</span>
      <details class="small"><summary>How it was counted</summary><div class="muted">${howCounted(entry)}</div></details></td>
    <td class="oneline">${entry.run ? runOf(code, entry.run) : html`<span class="muted">None</span>`}</td>
    <td>${entry.model ?? html`<span class="muted">Not stated</span>`}</td>
    <td class="num oneline">${numberOf(entry.total)}<br><span class="tag">${KINDS[entry.source]}</span></td>
    <td class="num oneline">${costOf(entry.cost)}</td></tr>`;
}

/** RULE-USE-10: everybody can calculate an estimate again, and knows what is not in it. */
function howCounted({ source, estimate, tokens, model, cost, rates, note }) {
  const price = rates && html`<p>Price then: $${rates.input} in and $${rates.output} out for a million tokens.</p>`;
  if (!estimate)
    return html`<p>${source === 'measured' ? 'Measured' : 'Estimated in the token log'}. Input ${numberOf(tokens.input)}, written to the cache ${numberOf(tokens.cache_write)}, read from the cache ${numberOf(tokens.cache_read)}, output ${numberOf(tokens.output)}.</p>${
      price || (cost ? html`<p>The cost came with the token log.</p>` : html`<p>No price was known.</p>`)
    }${note && html`<p>Note: ${note}</p>`}`;
  const { prompt_characters: prompt, answer_characters: answer, characters_per_token: each } = estimate;
  const part = (name, characters, sum) =>
    `${name}: ${numberOf(characters)} characters ÷ ${each} = ${numberOf(sum)} tokens.`;
  const none = model ? 'No price was known.' : 'The model was not stated, so there is no price.';
  return html`<p>Estimated from the length of prompt and answer. What the assistant thought, and what else was in its chat, is not included.</p>
    <p>${part('Prompt', prompt, tokens.input)} ${part('Answer', answer, tokens.output)}</p>${price || html`<p>${none}</p>`}`;
}

/* ---- Working with it ---- */
/** Changes only the parts, so the focus stays on a filter. After a page button it goes to the line with the count. */
function startFilters(view, { code, showPage }) {
  const placeOf = (name) => view.querySelector(`[data-part=${name}]`);
  const entries = placeOf('entries');
  const said = view.querySelector('[data-said]'); // it stays, because screen readers read only what changes in it
  const form = placeOf('filters');
  let latest = 0;

  const load = async (filters, focus) => {
    latest += 1;
    const mine = latest;
    entries.setAttribute('aria-busy', 'true');
    said.textContent = ''; // so the same number is read again too
    try {
      const answer = await read(code, filters);
      if (mine !== latest || !entries.isConnected) return; // something else was chosen meanwhile
      if (answer.all === 0) return showPage(openedPage(code, answer));
      showAnswer(answer);
      if (focus) view.querySelector('#count')?.focus();
      else said.textContent = answer.data.length === 0 ? 'No entry matches these filters' : matching(answer);
    } catch (error) {
      if (mine !== latest || !entries.isConnected) return;
      const instead = insteadFor(code, error);
      if (instead) return showPage(instead);
      show(
        entries,
        html`<div role="alert">${noticeOf(error.message)}</div><button type="button" data-again>Try again</button>`,
      );
      const again = entries.querySelector('[data-again]');
      again.onclick = () => load(filters, true);
      if (focus) again.focus(); // the button that was pressed is gone
    }
    entries.removeAttribute('aria-busy');
  };

  const showAnswer = (answer) => {
    // Also the lists: a new entry can have brought another run, and they show which filters were used.
    const { id } = form.contains(document.activeElement) ? document.activeElement : {};
    for (const [name, part] of Object.entries(partsOf(code, answer))) show(placeOf(name), part);
    if (id) form.querySelector(`#${id}`).focus();
    keepInAddress(code, answer);
  };

  const chosen = (page) => ({ ...Object.fromEntries(new FormData(form)), page: String(page) });
  form.onchange = () => load(chosen(1));
  form.onsubmit = (event) => event.preventDefault();
  entries.onclick = ({ target }) => {
    const button = target.closest('[data-page], [data-clear]');
    if (!button) return;
    if ('clear' in button.dataset) load(filtersFrom(), true);
    else load(chosen(button.dataset.page), true);
  };
}
