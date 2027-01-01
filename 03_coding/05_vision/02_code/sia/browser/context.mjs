// What stage 1 gets from the vision (VIS-05). It is read from the saved vision each time, and never a copy (RULE-VIS-26).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { statusName } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { numberOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { notFound, noticesAbove } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { apiOf, backToCanvas, chunkAddress, crumbsBehindCanvas, questionAddress } from './places.mjs';

const TITLE = 'For the next stage';
const crumbs = (code, run) => crumbsBehindCanvas(code, run, TITLE);

export const contextPage = (code, run) =>
  loadPage({
    title: TITLE,
    crumbs: crumbs(code, run),
    load: () => ask(`${apiOf(code, run)}/context`),
    page: ({ data }) => ({
      title: TITLE,
      crumbs: crumbs(code, run),
      intro: html`Read from the saved vision, <span class="mono">${data.document}</span> ${data.revision} · ${run}. It is never a copy, so it is always up to date.`,
      content: html`${noticesAbove(undefined, data.notices)}${
        isEmpty(data)
          ? html`<div class="state"><h2>Nothing to pass on yet</h2>
              <p>Goals, users, features and technical givens appear here once chunks B, C and E are saved.</p></div>`
          : html`${data.parts.map((part) => partCard({ code, run }, part))}${volumesCard({ code, run }, data.volumes)}`
      }${backToCanvas(code, run)}`,
    }),
    failed: notFound(code, 'run'),
  });

const isEmpty = ({ parts, volumes }) => volumes.revision === null && parts.every(({ rows }) => rows.length === 0);

const startsSmall = (text) => text.charAt(0).toLowerCase() + text.slice(1);
/** Each part says where it comes from, and how far that is. */
const partCard = ({ code, run }, { part, title, chunk, status, columns, rows }) =>
  cardOf(part, title, {
    from: html`<a class="tag" href="${chunkAddress(code, run, chunk)}">Chunk ${chunk}, ${startsSmall(statusName(status))}</a>`,
    ...{ columns, rows },
    none: status === 'not_started' ? `Not there yet. Chunk ${chunk} has no text.` : `Chunk ${chunk} has none.`,
  });

const YEARS = [1, 2, 3, 4, 5].map((year) => `Year ${year}`);
/** RULE-VIS-07: an empty figure is never a 0. */
const figure = (number) => (number === null ? html`<span class="muted">Not stated</span>` : numberOf(number));
const volumesCard = ({ code, run }, { revision, growth, rows }) =>
  cardOf('volumes', 'Volumes', {
    from: html`<a class="tag" href="${questionAddress(code, run, 'volumes')}">Your answers${revision && `, ${revision}`}</a>`,
    columns: ['Id', 'What', 'Who or which', 'Normal', 'Busiest', 'When is it busiest', ...YEARS],
    rows: rows.map(({ id, what, who, normal, busiest, when, five_years: years }) => [
      ...[id, what, who, figure(normal), figure(busiest), when],
      ...(years?.map(numberOf) ?? YEARS.map(() => '')), // without a normal figure there are none
    ]),
    none: 'The table of volumes has no rows.',
    below: html`<p class="small muted under">Growth: ${growth}% a year.</p>`,
  });

const cardOf = (part, title, { from, columns, rows, none, below }) => html`<section class="card" data-part="${part}">
  <h2>${title} ${from}</h2>${
    rows.length > 0
      ? html`<div class="scroll" tabindex="0" role="region" aria-label="${title}"><table>
        <thead><tr>${columns.map((column) => html`<th scope="col">${column}</th>`)}</tr></thead>
        <tbody>${rows.map((row) => html`<tr>${row.map((cell, index) => html`<td class="${index === 0 && 'mono'}">${cell}</td>`)}</tr>`)}</tbody></table></div>`
      : html`<p class="muted">${none}</p>`
  }${below}</section>`;
