// The page of one run: how far it is, its documents, what it is based on and what happened last (RUN-04, RUN-05),
// publishing and deleting it.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { deleteButton, startDeleting, whyNoDelete } from './delete.mjs';
import { crumbsBehindRuns, documentAddress, notFound, noticesAbove, progressText } from './places.mjs';
import { publishButton, publishedText, startPublishing, tryAgain, waitForPublish, whyNoPublish } from './publish.mjs';
import { startSwitches, switchButton, whyNoButton } from './switch.mjs';

const addressOf = (code, run) => `/projects/${code}/runs/${run}`;

/** problem: what the server said to an action. The page shows it above the run as it is now. */
export const runPage = (code, run, problem) =>
  loadPage({
    title: run,
    crumbs: crumbsBehindRuns(code, run),
    load() {
      askApproved(); // somebody else can have archived the project
      return ask(addressOf(code, run));
    },
    page: (answer) => openedPage(code, answer, problem),
    failed: notFound(code, 'run', problem),
  });

const openedPage = (code, answer, problem) => {
  const { run, purpose } = answer.data;
  const { actions, ...others } = partsOf(code, answer);
  return {
    title: run,
    crumbs: crumbsBehindRuns(code, run),
    intro: purpose,
    actions: html`<div class="row" data-part-of="actions">${actions}</div>`,
    content: html`${noticesAbove(problem, [])}${Object.entries(others).map(
      // Notices can come while a person waits. A screen reader then reads them.
      ([name, part]) => html`<div data-part-of="${name}"${name === 'notices' && html` role="status"`}>${part}</div>`,
    )}`,
    after(view, showPage) {
      work(view, { code, answer, reload: (refused) => showPage(runPage(code, run, refused)) });
    },
  };
};

/** What can change while the page is open, each in a place of its own. */
const partsOf = (code, { data, can }) => ({
  actions: html`${deleteButton({ run: data.run, can }, 'danger', 'Delete run')}${switchButton({ run: data.run, can }, { activate: 'primary', deactivate: '' })}${publishButton(data, can)}`,
  notices: noticesOf(data, can),
  summary: summaryOf(data, can),
  why: whyNot(data, can),
  documents:
    data.documents.length > 0 ? data.documents.map((one) => documentCard(code, data.run, one)) : noDocuments(data),
  configuration: configurationOf(data.configuration),
  activity: activityOf(data.activity),
});

/** Makes the page work, and looks again while a publish is on its way. */
function work(view, page) {
  const { code, answer, reload } = page;
  const { data } = answer;
  startSwitches(view, { code, active: data.active, runOf: () => data, reload });
  startPublishing(view, { code, data, reload });
  startDeleting(view, { code, runOf: () => data, reload });
  if (data.published.state !== 'waiting') return;
  waitForPublish(view, {
    address: addressOf(code, data.run),
    arrived(now) {
      showChanges(view, partsOf(code, answer), partsOf(code, now));
      work(view, { ...page, answer: now });
      const [earlier, { in_ram, shown }] = [data.published, now.data.published];
      if (in_ram && !(earlier.in_ram && earlier.shown.at === shown.at)) say(`${data.run} published.`);
    },
    gone: reload,
  });
}

/** Only what differs, so focus, scrolling and what a screen reader reads stay where they are. */
function showChanges(view, before, now) {
  const { activeElement: focused } = document;
  for (const [name, part] of Object.entries(now)) {
    const [old, wanted] = [before[name], part].map((one) => String(html`${one}`));
    if (old === wanted) continue;
    const place = view.querySelector(`[data-part-of=${name}]`);
    const hadFocus = place.contains(focused);
    show(place, html`${part}`);
    if (!hadFocus) continue;
    // The same button or link again. It can be gone, or off.
    [...place.querySelectorAll('a, button')].find((one) => isSame(one, focused))?.focus();
    if (!place.contains(document.activeElement)) view.querySelector('h1').focus({ preventScroll: true });
  }
}
const isSame = (one, other) =>
  ['href', 'data-switch', 'data-publish', 'data-delete'].every(
    (name) => one.getAttribute(name) === other.getAttribute(name),
  );

/** The notices of the server. The failed publish is the first one that says something went wrong. */
function noticesOf({ notices, published }, can) {
  const failure = published.state === 'failed' ? notices.find(({ kind }) => kind === 'bad') : undefined;
  return notices.map(
    (one) => html`<div data-notices>${noticeOf(one.text, one.kind, one === failure && tryAgain(can))}</div>`,
  );
}

const summaryOf = (data, can) => html`<div class="card"><dl class="kv">
  <dt>Status</dt><dd>${badge(data.status)}</dd><dt>Started</dt><dd>${timeOf(data.started_at)}, by ${data.started_by}</dd>
  <dt>Chunks validated</dt><dd class="num">${progressText(data.progress)}</dd>${data.facts.map(
    ({ name, value }) => html`<dt>${name}</dt><dd class="num">${value}</dd>`,
  )}
  <dt>Last published</dt><dd>${publishedText(data, can)}</dd></dl></div>`;

/** What nobody can press is not shown. This says who can, or what has to happen first. */
const whyNot = (data, can) => {
  const reasons = [...new Set([...whyNoButton(can), ...whyNoPublish(data, can), ...whyNoDelete([{ can }])])];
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

/** page: its address, only in the active run and when its stage has a page. */
const chunkCard = ({ code, title, status, page }) => {
  const inside = html`<b>${code}</b><span class="small muted">${title}</span>${badge(status)}`;
  return page ? html`<a class="chunk" href="${page}">${inside}</a>` : html`<div class="chunk">${inside}</div>`;
};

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
