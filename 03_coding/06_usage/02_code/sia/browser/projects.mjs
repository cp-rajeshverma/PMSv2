// The usage of every project, with its customer, for platform admins (USE-02, BR-USE-10).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import {
  costOfSum,
  entriesTile,
  LIST_PRICE,
  notShown,
  numberOf,
  shareText,
  TITLE,
  tilesOf,
} from '../../packages/browser/words.mjs';
import { scopeButtons, startScope, usageHome } from './places.mjs';

const pageOf = () => ({
  title: 'Usage of all projects',
  crumbs: ['Work', usageHome() ? { href: usageHome(), label: TITLE } : TITLE, 'All projects'],
});

/** cost: what the own account says about tokens and cost, { ok, why }. */
export const allUsagePage = (cost) =>
  loadPage({
    ...pageOf(),
    load: () => ask('/usage/projects'),
    page: openedPage,
    failed: ({ status, message }) => {
      if (status !== 403) return undefined;
      // Somebody of a customer has another reason than somebody of the own company who is no platform admin.
      return cost.ok ? onlyAdmins(message) : notShown(pageOf(), cost.why);
    },
  });

const onlyAdmins = (message) => ({
  ...pageOf(),
  content: html`<div class="state"><h2>This area is for platform admins</h2><p>${message}</p>${
    usageHome() && html`<a class="btn" href="${usageHome()}">Open the usage of this project</a>`
  }</div>`,
});

const openedPage = ({ data, sum }) => ({
  ...pageOf(),
  intro: `One line for each project with usage, for its customer. ${LIST_PRICE}`,
  content: html`${scopeButtons(true, { isAll: true })}${data.length === 0 ? NOTHING : html`${tilesOf(sum, entriesTile(sum, projectsText(data.length)))}${tableOf(data)}`}`,
  after: startScope,
});
const projectsText = (count) => `${numberOf(count)} ${count === 1 ? 'project' : 'projects'}`;
const NOTHING = html`<div class="state"><h2>No usage yet</h2>
  <p>A project appears here with its first entry.</p></div>`;

const COLUMNS = ['Customer', 'Project', 'Entries', 'Tokens', 'Cost'];
const tableOf = (projects) => html`<section class="card"><h2>By project</h2>
  <div class="scroll" tabindex="0" role="region" aria-label="Usage by project"><table>
    <thead><tr>${COLUMNS.map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>
    <tbody>${projects.map(
      ({ project, title, customer, archived, sum }) => html`<tr data-project="${project}">
        <td>${customer ?? html`<span class="muted">Not entered yet</span>`}</td>
        <td>${title} <span class="tag mono">${project}</span>${archived && html` <span class="tag">Archived</span>`}</td>
        <td class="num oneline">${numberOf(sum.entries)}</td>
        <td class="num oneline">${numberOf(sum.tokens)}<br><span class="muted">${shareText(sum)}</span></td>
        <td class="num oneline">${costOfSum(sum)}</td></tr>`,
    )}</tbody></table></div></section>`;
