// The revisions of a project: the list, and each earlier one to read (PRJ-08).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { notFound, openedPage, optionsNow, readOnlyForm } from './project.mjs';
import { ADDRESS, MOST, noPermission, PAGE } from './states.mjs';

const crumbsOf = (code, title, ...more) => [
  ...['Configuration', { href: ADDRESS, label: PAGE.title }, { href: `${ADDRESS}/${code}`, label: title }],
  ...more,
];
const failed = (error) => (error.status === 404 ? notFound : noPermission(error));

export const revisionsPage = (code) =>
  loadPage({
    title: 'Revisions',
    crumbs: crumbsOf(code, code, 'Revisions'),
    load: () => Promise.all([ask(`/projects/${code}/revisions?limit=${MOST}`), ask(`/projects/${code}`)]),
    page: ([answer, project]) => listPage(answer, project.data),
    failed,
  });

const listPage = ({ data: rows, more }, { code, revision: current, profile: { title } }) => ({
  title: `Revisions of ${title}`,
  crumbs: crumbsOf(code, title, 'Revisions'),
  intro: 'Newest first. An approved revision never changes.',
  content: html`${more && olderOnes(code, rows.length)}<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="Revisions"><table>
    <thead><tr><th scope="col">Revision</th><th scope="col">Last saved</th><th scope="col">Approved</th></tr></thead>
    <tbody>${rows.map(
      ({ revision, saved_at, saved_by, approved_at }) => html`<tr>
        <td><a href="${ADDRESS}/${code}${revision !== current && `/${revision}`}"><b>${revision}</b></a>${
          revision === current && html` <span class="tag">Current</span>`
        }</td><td>${timeOf(saved_at)}, ${saved_by}</td>
        <td>${approved_at ? timeOf(approved_at) : html`<span class="muted">Not approved</span>`}</td></tr>`,
    )}</tbody></table></div></div>`,
});

const olderOnes = (code, count) => html`<div class="note"><div><b>There are more revisions than this page can show.</b>
  The newest ${count} are here. An older one opens with its address, for example <a href="${ADDRESS}/${code}/r0.1">r0.1</a>.</div></div>`;

export const revisionPage = (code, revision) =>
  loadPage({
    title: revision,
    crumbs: crumbsOf(code, code, revision),
    load: () =>
      Promise.all([ask(`/projects/${code}/revisions/${revision}`), ask(`/projects/${code}`), optionsNow(code)]),
    page([answer, project, options]) {
      if (revision !== project.data.revision) return earlierPage(answer.data, project.data, options);
      const page = openedPage(project, options);
      return {
        ...page,
        after(view, showPage) {
          history.replaceState(history.state, '', `${ADDRESS}/${code}`); // it is the project itself
          page.after(view, showPage);
        },
      };
    },
    failed,
  });

/** Without suggestions: those would be about today. */
function earlierPage(data, project, options) {
  const { code, revision, profile, saved_at, saved_by, last_step: last } = data;
  return {
    title: `${profile.title}, ${revision}`,
    crumbs: crumbsOf(
      code,
      project.profile.title,
      { href: `${ADDRESS}/${code}/revisions`, label: 'Revisions' },
      revision,
    ),
    intro: html`<span class="mono">${code}</span> ${revision}${
      last?.step === 'approved' && ` · approved ${timeOf(last.at)}, ${last.by}`
    } · saved ${timeOf(saved_at)}, ${saved_by}`,
    content: html`<div class="note info"><div><b>This is an earlier revision.</b> It can only be read. Names of domains, regions and packs are those of today.</div>
      <a class="btn" href="${ADDRESS}/${code}">Go to ${project.revision}</a></div>${readOnlyForm(data, options)}`,
  };
}
