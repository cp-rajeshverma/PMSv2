// "Compliance packs": all packs of the platform, one line for each (CFG-03), and those that belong to one project (CFG-05).
// Everybody with a role reads them.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { projectNotFound, projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { askInDialog, noAccess, onceSender, table } from './draft-parts.mjs';
import { apiAt, PACKS, packAddress, packChangeAddress, packsAddress } from './places.mjs';
import { scopeButtons, startScope } from './scope.mjs';

const TITLE = 'Compliance packs';
const PAGE = { title: TITLE, crumbs: ['Configuration', TITLE] };
/** code: of the project to which the pack belongs, or undefined. */
export const packCrumbs = (code, ...more) => ['Configuration', { href: packsAddress(code), label: TITLE }, ...more];
const scopeOf = (code = projectOfNow()) => ({ one: code && packsAddress(code), all: PACKS });

/** code: of a project, for the packs that belong only to it. */
export const packsPage = (code) =>
  loadPage({
    ...PAGE,
    load: () => ask(`${apiAt(code)}/packs`),
    page: (answer) => listPage(answer, code),
    failed({ status, message }) {
      if (status === 404) return projectNotFound;
      if (status !== 403) return undefined;
      return {
        ...PAGE,
        content: noAccess('You cannot read the packs yet', `${message} Ask a project admin for a role.`),
      };
    },
  });

/** What everybody has to know at a glance. offered, confirmed, has_draft: of a line, or of the page of a pack. */
export const packState = ({ revision, confirmed, offered, has_draft: hasDraft }) =>
  html`${revision !== null && (confirmed ? badge('approved', 'Confirmed') : html`<span class="tag">Starter</span>`)}${
    revision === null && html`<span class="tag">Never in use</span>`
  }${!offered && html` <span class="tag">No longer offered</span>`}${hasDraft && html` ${badge('draft', 'Change waiting')}`}`;

const fileOf = ({ file, revision }) => {
  if (!file) return html`<span class="muted">None</span>`;
  return file.revision === revision ? 'Yes' : `Yes, of ${file.revision}`;
};
const rowOf = (pack, code) => html`<tr data-pack="${pack.id}">
  <td class="words"><a href="${packAddress(pack.id, code)}"><b>${pack.short_name}</b></a><br><span class="muted">${pack.name}</span></td>
  <td>${packState(pack)}</td><td class="num">${pack.rules}</td><td>${fileOf(pack)}</td>
  <td class="mono">${pack.revision ?? html`<span class="muted">None</span>`}</td><td class="num">${
    code ? (pack.projects > 0 ? 'Yes' : 'No') : pack.projects
  }</td></tr>`;

const ABOUT = 'A pack is a short checklist in our own words. It is not legal advice.';
const listPage = ({ data, can }, code) => ({
  ...PAGE,
  intro: code
    ? html`<span class="tag mono">${code}</span> The packs that belong only to this project. Nobody else sees them, and they are chosen in Project setup.`
    : `${ABOUT} Which packs a project uses is chosen in Project setup.`,
  actions:
    can.add.ok &&
    html`<button type="button" class="primary" data-add>${code ? 'Add a pack for this project' : 'Add a pack'}</button>`,
  content: html`${scopeButtons({ ...scopeOf(code), isAll: !code })}${
    data.length === 0
      ? noneYet(code)
      : html`<section class="card">${table(
          TITLE,
          ['Pack', 'State', 'Rules', 'Certified PDF', 'Revision', code ? 'Chosen' : 'Projects'],
          data.map((pack) => rowOf(pack, code)),
        )}</section>`
  }`,
  after(view) {
    startScope(view, scopeOf(code));
    const add = view.querySelector('[data-add]');
    if (add) add.onclick = () => addPack(code);
  },
});
const noneYet = (code) =>
  code
    ? html`<div class="state"><h2>This project has no pack of its own</h2><p>${ABOUT} A project admin can add one for rules that only this project has.</p></div>`
    : html`<div class="state"><h2>No packs are loaded yet</h2><p>They come with the library of SIA. A platform admin decides about the import.</p></div>`;

async function addPack(code) {
  const send = onceSender();
  let id;
  const done = await askInDialog(
    {
      title: code ? 'Add a pack for this project' : 'Add a pack',
      confirm: 'Start a draft',
      content: html`${field({
        ...{ name: 'id', label: 'Id', value: '', autocomplete: 'off', longest: 40, isCode: true },
        hint: `Small letters, digits and hyphens, for example ${code ? 'house-rules' : 'eu-ai-act'}. It never changes.`,
      })}${field({
        ...{ name: 'short_name', label: 'Short name', value: '', autocomplete: 'off', longest: 20 },
        hint: 'At most 20 characters. Prompts and runs name the pack with it.',
      })}<p class="small muted">Nobody can choose it before you put it into use.</p>`,
      check: (values) => ({
        ...(/^[a-z0-9][a-z0-9-]{0,39}$/.test(values.id.trim())
          ? {}
          : { id: 'Enter small letters, digits and hyphens, for example eu-ai-act.' }),
        ...(values.short_name.trim() ? {} : { short_name: 'Enter a short name with up to 20 characters.' }),
      }),
    },
    (values) => {
      id = values.id.trim();
      return send(`${apiAt(code)}/packs`, { id, short_name: values.short_name.trim() });
    },
  );
  if (done?.answer) location.hash = packChangeAddress(id, code);
}
