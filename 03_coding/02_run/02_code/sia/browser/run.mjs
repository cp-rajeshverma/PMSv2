// The page of one run: how far it is, its documents, what it is based on and what happened last (RUN-04, RUN-05).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { crumbsBehindRuns, documentAddress, notFound, noticesAbove, progressText } from './places.mjs';
import { startSwitches, switchButton, whyNoButton } from './switch.mjs';

/** problem: what the server said to an action. The page shows it above the run as it is now. */
export const runPage = (code, run, problem) =>
  loadPage({
    title: run,
    crumbs: crumbsBehindRuns(code, run),
    load() {
      askApproved(); // somebody else can have archived the project
      return ask(`/projects/${code}/runs/${run}`);
    },
    page: (answer) => openedPage(code, answer, problem),
    failed: notFound(code, 'run'),
  });

const openedPage = (code, { data, can }, problem) => ({
  title: data.run,
  crumbs: crumbsBehindRuns(code, data.run),
  intro: data.purpose,
  actions: switchButton({ run: data.run, can }, { activate: 'primary', deactivate: '' }),
  content: html`${noticesAbove(problem, data.notices)}${summaryOf(data)}${whyNot(can)}${
    data.documents.length > 0 ? data.documents.map((one) => documentCard(code, data.run, one)) : noDocuments(data)
  }${configurationOf(data.configuration)}${activityOf(data.activity)}`,
  after(view, showPage) {
    const reload = (refused) => showPage(runPage(code, data.run, refused));
    startSwitches(view, { code, active: data.active, runOf: () => data, reload });
  },
});

const summaryOf = ({ status, started_at, started_by, progress }) => html`<div class="card"><dl class="kv">
  <dt>Status</dt><dd>${badge(status)}</dd><dt>Started</dt><dd>${timeOf(started_at)}, by ${started_by}</dd>
  <dt>Chunks validated</dt><dd class="num">${progressText(progress)}</dd></dl></div>`;

/** What nobody can press is not shown. This says who can, or what has to happen first. */
const whyNot = (can) => {
  const reasons = whyNoButton(can);
  return reasons.length > 0 && html`<p class="small muted above" data-why>${reasons.join(' ')}</p>`;
};

/* ---- Documents ---- */
const noDocuments = ({ status }) =>
  status === 'active'
    ? html`<div class="state"><h2>No documents yet</h2><p>Documents appear here once the first draft is saved.</p></div>`
    : html`<div class="state"><h2>No documents in this run</h2><p>Nothing was saved in it.</p></div>`;

/** The file in the output folder. A written one needs no words. SIA keeps the text in any case. */
const FILES = {
  waiting: 'Its file is not in the output folder yet. SIA writes it by itself.',
  failed: 'Its file could not be written to the output folder. SIA tries again every night. The text is safe in SIA.',
  changed_by_hand:
    'Its file was changed by hand, so SIA leaves it alone. Put it back or remove it, and SIA writes it again.',
};

const documentCard = (
  code,
  run,
  { code: id, title, revision, file, chunks },
) => html`<section class="card" data-document="${id}">
  <h2>${title} <span class="tag mono">${id}</span> <span class="tag">${revision}</span>
    <a class="small" href="${documentAddress(code, run, id)}">Read<span class="sr"> ${title} of ${run}</span></a></h2>
  <div class="chunks">${chunks.map(chunkCard)}</div>${
    FILES[file] && html`<p class="small under${file === 'waiting' && ' muted'}" data-file="${file}">${FILES[file]}</p>`
  }</section>`;

/** A chunk is no link before its stage has a page. */
const chunkCard = ({ code, title, status }) =>
  html`<div class="chunk"><b>${code}</b><span class="small muted">${title}</span>${badge(status)}</div>`;

/* ---- Configuration ---- */
const PARTS = ['Part', 'When the run started', 'Now', 'Result'];
const configurationOf = (parts) => html`<section class="card"><h2>Configuration</h2>
  <div class="scroll" tabindex="0" role="region" aria-label="Configuration"><table>
    <thead><tr>${PARTS.map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>
    <tbody>${parts.map(
      (part) => html`<tr data-part="${part.part}"><td>${part.name}</td><td>${part.at_start}</td><td>${part.now}</td>
        <td>${part.changed ? html`<b>Changed</b>` : 'Same'}${reasonOf(part)}</td></tr>`,
    )}</tbody></table></div></section>`;

/** Words for the two results that the texts beside them seem to contradict. The server compares more than it shows. */
function reasonOf({ changed, at_start, now }) {
  const isShownSame = at_start === now;
  if (changed !== isShownSame) return undefined;
  const text = changed
    ? 'It was saved again since.'
    : 'What goes into prompts is the same. A new revision can come from a confirmation alone.';
  return html`<br><span class="muted">${text}</span>`;
}

/* ---- Activity ---- */
const activityOf = (entries) => html`<section class="card"><h2>Recent activity</h2>
  <ul class="list small" data-activity>${entries.map(
    ({ at, by, role, text }) => html`<li>${timeOf(at)} · ${by}, ${role} · ${text}</li>`,
  )}</ul></section>`;
