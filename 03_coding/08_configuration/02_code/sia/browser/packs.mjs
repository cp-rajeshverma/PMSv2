// "Compliance packs": all packs of the platform, one line for each (CFG-03). Everybody with a role reads them.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { askInDialog, noAccess, onceSender, table } from './draft-parts.mjs';
import { PACKS, packAddress, packChangeAddress } from './places.mjs';

const TITLE = 'Compliance packs';
const PAGE = { title: TITLE, crumbs: ['Configuration', TITLE] };
export const packCrumbs = (...more) => ['Configuration', { href: PACKS, label: TITLE }, ...more];

export const packsPage = () =>
  loadPage({
    ...PAGE,
    load: () => ask('/packs'),
    page: listPage,
    failed: ({ status, message }) =>
      status === 403
        ? { ...PAGE, content: noAccess('You cannot read the packs yet', `${message} Ask a project admin for a role.`) }
        : undefined,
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
const rowOf = (pack) => html`<tr data-pack="${pack.id}">
  <td class="words"><a href="${packAddress(pack.id)}"><b>${pack.short_name}</b></a><br><span class="muted">${pack.name}</span></td>
  <td>${packState(pack)}</td><td class="num">${pack.rules}</td><td>${fileOf(pack)}</td>
  <td class="mono">${pack.revision ?? html`<span class="muted">None</span>`}</td><td class="num">${pack.projects}</td></tr>`;

const listPage = ({ data, can }) => ({
  ...PAGE,
  intro:
    'A pack is a short checklist in our own words. It is not legal advice. Which packs a project uses is chosen in Project setup.',
  actions: can.add.ok && html`<button type="button" class="primary" data-add>Add a pack</button>`,
  content:
    data.length === 0
      ? html`<div class="state"><h2>No packs are loaded yet</h2><p>They come with the library of SIA. A platform admin decides about the import.</p></div>`
      : html`<section class="card">${table(
          TITLE,
          ['Pack', 'State', 'Rules', 'Certified PDF', 'Revision', 'Projects'],
          data.map(rowOf),
        )}</section>`,
  after(view) {
    const add = view.querySelector('[data-add]');
    if (add) add.onclick = addPack;
  },
});

async function addPack() {
  const send = onceSender();
  let id;
  const done = await askInDialog(
    {
      title: 'Add a pack',
      confirm: 'Start a draft',
      content: html`${field({
        ...{ name: 'id', label: 'Id', value: '', autocomplete: 'off', longest: 40, isCode: true },
        hint: 'Small letters, digits and hyphens, for example eu-ai-act. It never changes.',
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
      return send('/packs', { id, short_name: values.short_name.trim() });
    },
  );
  if (done?.answer) location.hash = packChangeAddress(id);
}
