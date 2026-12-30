// One document of a run, to read: the whole text, chunk by chunk with status. Also of an inactive run (RULE-RUN-07).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { questionsTable } from './open-questions.mjs';
import { crumbsBehindRuns, notFound, runAddress } from './places.mjs';

const crumbsOf = (code, run, name) => crumbsBehindRuns(code, { href: runAddress(code, run), label: run }, name);

/** document: its id. */
export const documentPage = (code, run, document) =>
  loadPage({
    title: document,
    crumbs: crumbsOf(code, run, document),
    load: () => ask(`/projects/${code}/runs/${run}/documents/${document}`),
    page: ({ data }) => ({
      title: data.title,
      crumbs: crumbsOf(code, run, data.title),
      intro: html`<span class="mono">${data.code}</span> ${data.revision} · ${run}. To read only.`,
      content: html`<section class="card">${data.chunks.map(chunkOf)}${questionsOf(data.questions)}</section>
        <a class="btn" href="${runAddress(code, run)}">Back to ${run}</a>`,
    }),
    failed: notFound(code, 'document'),
  });

/** BR-VIS-10: they are no part of the text, and stand under its last chunk. */
const questionsOf = (questions = []) =>
  questions.length > 0 && html`<h2 class="above">Open questions</h2>${questionsTable(questions)}`;

/** The text is shown exactly as it was saved. */
const chunkOf = ({ code, title, status, text }) => html`<h2>${code}: ${title} ${badge(status)}</h2>
  <div data-text>${text ?? html`<span class="muted">No text yet</span>`}</div>`;
