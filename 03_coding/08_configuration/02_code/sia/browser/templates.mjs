// "Templates": what SIA asks in each stage, and how it asks a model for its document, one line for each (CFG-01).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { noAccess, table } from './draft-parts.mjs';
import { TEMPLATES, templateAddress } from './places.mjs';
import { stageName } from './stage-names.mjs';

const TITLE = 'Templates';
const PAGE = { title: TITLE, crumbs: ['Configuration', TITLE] };
export const templateCrumbs = (...more) => ['Configuration', { href: TEMPLATES, label: TITLE }, ...more];

export const templatesPage = () =>
  loadPage({
    ...PAGE,
    load: () => ask('/templates'),
    page: listPage,
    failed: ({ status, message }) => (status === 403 ? { ...PAGE, content: onlyAdmins(message) } : undefined),
  });
/** They hold the prompts, so not everybody reads them. */
export const onlyAdmins = (message) => noAccess('This area is for project admins and platform admins', message);

const listPage = ({ data }) => ({
  ...PAGE,
  intro:
    'What SIA asks, and how it asks a model for each document. A change counts from the next prompt on, once it is put into use.',
  content:
    data.length === 0
      ? html`<div class="state"><h2>No templates are loaded yet</h2><p>They come with the library of SIA. A platform admin decides about the import.</p></div>`
      : html`<section class="card">${table(
          TITLE,
          ['Template', 'Stage', 'Chunks', 'Questions', 'Revision'],
          data.map(
            (one) =>
              html`<tr data-template="${one.id}"><td class="words"><a href="${templateAddress(one.id)}"><b>${one.name}</b></a>${
                one.has_draft && html` ${badge('draft', 'Change waiting')}`
              }</td><td>${stageName(one.stage)}</td><td class="num">${one.chunks}</td><td class="num">${one.questions}</td><td class="mono">${one.revision}</td></tr>`,
          ),
        )}<p class="small muted under">The templates of the other stages come with these stages.</p></section>`,
});
