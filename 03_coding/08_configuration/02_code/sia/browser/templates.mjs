// "Templates": what SIA asks in each stage, and how it asks a model for its document, one line for each (CFG-01), for all
// projects or as one project uses them (CFG-02).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { projectNotFound, projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { noAccess, table } from './draft-parts.mjs';
import { apiAt, TEMPLATES, templateAddress, templatesAddress } from './places.mjs';
import { scopeButtons, startScope } from './scope.mjs';
import { stageName } from './stage-names.mjs';

const TITLE = 'Templates';
const PAGE = { title: TITLE, crumbs: ['Configuration', TITLE] };
/** code: of a project, or undefined for the platform. */
export const templateCrumbs = (code, ...more) => [
  'Configuration',
  { href: templatesAddress(code), label: TITLE },
  ...more,
];
const scopeOf = (code = projectOfNow()) => ({ one: code && templatesAddress(code), all: TEMPLATES });

export const templatesPage = (code) =>
  loadPage({
    ...PAGE,
    load: () => ask(`${apiAt(code)}/templates`),
    page: (answer) => listPage(answer, code),
    failed({ status, message }) {
      if (status === 404) return projectNotFound;
      return status === 403 ? { ...PAGE, content: onlyAdmins(message) } : undefined;
    },
  });
/** They hold the prompts, so not everybody reads them. */
export const onlyAdmins = (message) => noAccess('This area is for project admins and platform admins', message);

const listPage = ({ data }, code) => ({
  ...PAGE,
  intro: code
    ? html`<span class="tag mono">${code}</span> The templates that this project uses. It can have its own, and no other project is changed by it.`
    : 'What SIA asks, and how it asks a model for each document. A change counts from the next prompt on, once it is put into use.',
  content: html`${scopeButtons({ ...scopeOf(code), isAll: !code })}${
    data.length === 0
      ? html`<div class="state"><h2>No templates are loaded yet</h2><p>They come with the library of SIA. A platform admin decides about the import.</p></div>`
      : html`<section class="card">${table(
          TITLE,
          ['Template', 'Stage', 'Chunks', 'Questions', 'Revision', ...(code ? ['This project uses'] : [])],
          data.map(
            (one) =>
              html`<tr data-template="${one.id}"><td class="words"><a href="${templateAddress(one.id, code)}"><b>${one.name}</b></a>${
                one.has_draft && html` ${badge('draft', 'Change waiting')}`
              }</td><td>${stageName(one.stage)}</td><td class="num">${one.chunks}</td><td class="num">${one.questions}</td><td class="mono">${one.revision}</td>${
                code && html`<td>${one.is_own ? 'Its own' : 'That of the platform'}</td>`
              }</tr>`,
          ),
        )}<p class="small muted under">The templates of the other stages come with these stages.</p></section>`
  }`,
  after: (view) => startScope(view, scopeOf(code)),
});
