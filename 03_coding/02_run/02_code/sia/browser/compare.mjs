// Two runs of a project side by side, only to read (RUN-07). The server puts the lower number on the left and says which
// chunks have the same text. The texts come when a person opens a chunk.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { crumbsBehindRuns, notFound, progressText, runAddress, runsAddress } from './places.mjs';

const titleOf = (one, other) => `Compare ${one} and ${other}`;
const addressOf = (code, one, other) => `/projects/${code}/run-comparisons/${one}/${other}`;

/** one, other: codes of two runs, in any order. */
export const comparePage = (code, one, other) =>
  loadPage({
    title: titleOf(one, other),
    crumbs: crumbsBehindRuns(code, 'Compare'),
    load: () => ask(addressOf(code, one, other)),
    page: ({ data }) => comparedPage(code, data),
    failed: (error) => (error.code === 'RULE-RUN-20' ? sameRun(code, error) : notFound(code, 'run')(error)),
  });

const sameRun = (code, { message }) => ({
  title: 'Nothing to compare',
  crumbs: crumbsBehindRuns(code, 'Compare'),
  content: html`<div class="state"><h2>This is the same run twice</h2><p>${message}</p>
    <a class="btn" href="${runsAddress(code)}">Go to the runs</a></div>`,
});

const comparedPage = (code, { left, right, count, documents }) => ({
  title: titleOf(left.run, right.run),
  crumbs: crumbsBehindRuns(code, 'Compare'),
  intro: 'Nothing is changed here.',
  content: html`${glanceOf(code, left, right)}${
    documents.length > 0 ? chunksOf(documents, count, [left.run, right.run]) : nothingYet(code)
  }`,
  after(view) {
    const filter = view.querySelector('[data-only-different]');
    if (!filter) return;
    filter.onchange = () => {
      for (const one of view.querySelectorAll('[data-result=same]')) one.hidden = filter.checked;
      for (const one of view.querySelectorAll('[data-all-same]')) one.hidden = !filter.checked;
    };
    const textsAt = `${addressOf(code, left.run, right.run)}/documents`;
    for (const chunk of view.querySelectorAll('[data-result]')) startChunk(chunk, textsAt, [left.run, right.run]);
  },
});

/* ---- At a glance ---- */
function glanceOf(code, left, right) {
  const parts = [...new Set([left, right].flatMap(({ configuration }) => configuration.map(({ name }) => name)))];
  const startedWith = (name) => (run) =>
    run.configuration.find((part) => part.name === name)?.at_start ?? html`<span class="muted">Not recorded</span>`;
  // Of modules that are built later, only what this person may see.
  const facts = [...new Set([left, right].flatMap((run) => run.facts.map(({ name }) => name)))];
  const factOf = (name) => (run) => run.facts.find((one) => one.name === name)?.value;
  const rows = [
    ['Purpose', ({ purpose }) => purpose],
    ['Status', ({ status, in_ram }) => html`${badge(status)}${in_ram && html` <span class="tag">In RAM</span>`}`],
    ['Started', ({ started_at }) => timeOf(started_at)],
    ['Documents', ({ progress }) => progress.documents],
    ['Chunks validated', ({ progress }) => progressText(progress)],
    ...facts.map((name) => [name, factOf(name)]),
    ...parts.map((name) => [name, startedWith(name)]),
  ];
  return html`<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="At a glance"><table data-glance>
    <thead><tr><th scope="col">At a glance</th>${[left, right].map(
      ({ run }) => html`<th scope="col"><a href="${runAddress(code, run)}">${run}</a></th>`,
    )}</tr></thead>
    <tbody>${rows.map(
      ([name, shown]) => html`<tr><th scope="row">${name}</th><td>${shown(left)}</td><td>${shown(right)}</td></tr>`,
    )}</tbody></table></div></div>`;
}

/* ---- Chunks by document ---- */
const nothingYet = (code) => html`<div class="state"><h2>Nothing to compare yet</h2><p>Neither run has a document.</p>
  <a class="btn" href="${runsAddress(code)}">Back to the runs</a></div>`;

const chunksOf = (documents, { different, same, only_one }, runs) => html`<div class="row above">
    <span data-count><b>Chunks:</b> ${different} different, ${same} the same, ${only_one} only in one run.</span>
    <label class="pick"><input type="checkbox" data-only-different><span>Hide chunks with the same text</span></label>
  </div>${documents.map((one) => documentOf(one, runs))}`;

const documentOf = ({ code, title, left, right, chunks }, runs) => html`<section class="card" data-document="${code}">
  <h2>${title} <span class="tag mono">${code}</span></h2>
  <p class="small muted above">${runs[0]}: ${left ?? 'not in this run'} · ${runs[1]}: ${right ?? 'not in this run'}</p>${
    chunks.every(({ result }) => result === 'same') &&
    html`<p class="small muted" data-all-same hidden>Every chunk has the same text.</p>`
  }${chunks.map((chunk) => chunkOf(code, chunk, runs))}</section>`;

const resultText = (result, [left, right]) =>
  ({
    same: 'Same text',
    different: 'Different text',
    only_left: `Text only in ${left}`,
    only_right: `Text only in ${right}`,
    no_text: 'No text to compare',
  })[result];

/** The statuses are there at once, and the texts once the person opens it. */
const chunkOf = (document, { code, title, result, left, right }, runs) => html`<details class="diff"
    data-result="${result}" data-in="${document}" data-chunk="${code}">
  <summary><b>${code}</b> ${title} <span class="tag">${resultText(result, runs)}</span></summary>
  <div data-state role="status"></div>
  <div class="two">${[left, right].map(
    (status, index) =>
      html`<div><p class="row small"><b>${runs[index]}</b>${
        status ? badge(status) : html`<span class="muted">Not in this run</span>`
      }</p><div data-place></div></div>`,
  )}</div></details>`;

/** Asks for both texts when the chunk is opened, and not again once they are there. address: of the documents. */
function startChunk(chunk, address, runs) {
  const { in: document, chunk: code } = chunk.dataset;
  const state = chunk.querySelector('[data-state]');
  let isAsked = false;
  const load = async () => {
    if (isAsked) return;
    isAsked = true;
    show(state, html`<p class="small muted">Loading the texts</p>`);
    try {
      const { data } = await ask(`${address}/${document}/chunks/${code}`);
      const places = chunk.querySelectorAll('[data-place]');
      for (const [index, text] of [data.left, data.right].entries())
        show(
          places[index],
          text === null
            ? html`<p class="muted">No text</p>`
            : html`<div data-text role="group" aria-label="${code} in ${runs[index]}">${text}</div>`,
        );
      show(state, html``);
    } catch ({ message }) {
      isAsked = false; // opening it again asks again too
      show(state, html`<div class="note bad"><div>${message}</div><button data-again>Try again</button></div>`);
      state.querySelector('[data-again]').onclick = () => {
        chunk.querySelector('summary').focus(); // the button goes away
        load();
      };
    }
  };
  chunk.ontoggle = () => chunk.open && load();
}
