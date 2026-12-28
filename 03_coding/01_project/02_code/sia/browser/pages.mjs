// The pages of project setup.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge, statusName } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';

const ADDRESS = '#/setup';
const PAGE = { title: 'Project setup', crumbs: ['Configuration', 'Project setup'] };
const STATUSES = ['draft', 'in_review', 'approved', 'archived'];
const MOST = 500; // the most that the server gives at once

/** wanted: a status from the address, so that a filtered list can be linked: #/setup/status=draft */
export const projectListPage = (wanted) => {
  const status = STATUSES.includes(wanted) ? wanted : ''; // one that does not exist is ignored
  return loadPage({
    ...PAGE,
    load: () => projects(status),
    page: (answer) => listPage(answer, status),
    failed: noPermission,
  });
};

const projects = (status) => ask(`/projects?for_setup=true&limit=${MOST}${status && `&status=${status}`}`);

const noPermission = ({ status, message }) =>
  status === 403
    ? {
        ...PAGE,
        content: html`<div class="state"><h2>This area is for project admins</h2><p>${message}</p>
          <button data-first>Go to the first page</button></div>`,
        after(view) {
          // From the beginning, because the menu and the first page can be another one without this role.
          view.querySelector('[data-first]').onclick = () => {
            history.replaceState(null, '', '/');
            location.reload();
          };
        },
      }
    : undefined;

const listPage = (answer, status) => ({
  ...PAGE,
  intro: 'One project is one application. Work in it can start once a platform admin approves it.',
  content:
    answer.data.length === 0 && status === ''
      ? noProjects
      : html`<div data-waiting>${waitingFor(answer.waiting)}</div>
        <div class="card filters" role="search" aria-label="Filter the projects"><div class="field">
          <label for="status">Status</label><select id="status">${['', ...STATUSES].map(
            (one) =>
              html`<option value="${one}"${one === status && html` selected`}>${one ? statusName(one) : 'All'}</option>`,
          )}</select></div></div>
        <p class="above" role="status" data-count>${countOf(answer)}</p><div data-list>${listOf(answer, status)}</div>`,
  after: startFilter,
});

const noProjects = html`<div class="state"><h2>No projects yet</h2>
  <p>Every project appears here as soon as somebody creates it.</p></div>`;

/** The server says 0 to those who may not approve. */
const waitingFor = (count) =>
  count > 0 &&
  html`<div class="note info"><div><b>${count} ${count === 1 ? 'project is' : 'projects are'} waiting for your approval.</b></div></div>`;

const countOf = ({ data, more }) => {
  const count = data.length === 1 ? '1 project' : `${data.length} projects`;
  return more ? `The first ${count}` : count;
};
function listOf({ data, more }, status) {
  if (data.length === 0) {
    if (!status) return noProjects;
    return html`<div class="state"><h2>No project has the status "${statusName(status)}"</h2>
      <p>The other projects are hidden by the filter.</p><button data-all>Show all projects</button></div>`;
  }
  return html`${more && tooMany(status)}<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="Projects"><table>
      <thead><tr>${COLUMNS.map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>
      <tbody>${data.map(rowOf)}</tbody></table></div></div>`;
}

const tooMany = (status) =>
  html`<div class="note"><div><b>There are more projects than this page can show.</b>${
    !status && ' Choose a status to see others.'
  }</div></div>`;

const COLUMNS = ['Project', 'Code', 'Customer', 'Domain', 'Status', 'Revision', 'Last saved'];
const missing = (text) => html`<span class="muted">${text}</span>`;
const rowOf = ({ title, code, customer, domain, status, revision, saved_at, saved_by }) => html`<tr>
  <td><b>${title}</b></td><td><span class="mono">${code}</span></td>
  <td>${customer || missing('Not entered yet')}</td><td>${domain ?? missing('Not chosen yet')}</td>
  <td>${badge(status)}</td><td>${revision}</td><td>${timeOf(saved_at)}, ${saved_by}</td></tr>`;

/** Changes only the list, so the focus stays on the filter. */
function startFilter(view, showPage) {
  const select = view.querySelector('#status');
  if (!select) return;
  const list = view.querySelector('[data-list]');
  const waiting = view.querySelector('[data-waiting]');
  const count = view.querySelector('[data-count]'); // it stays, because screen readers read only what changes in it
  let latest = 0;
  const load = async () => {
    latest += 1;
    const mine = latest;
    const status = select.value;
    list.setAttribute('aria-busy', 'true');
    count.textContent = ''; // so the same number is read again too
    let [content, line] = [undefined, ''];
    try {
      const answer = await projects(status);
      if (mine !== latest) return; // another status was chosen meanwhile
      show(waiting, html`${waitingFor(answer.waiting)}`);
      content = listOf(answer, status);
      line = countOf(answer);
    } catch (error) {
      if (mine !== latest) return;
      const instead = noPermission(error);
      if (instead) return showPage(instead);
      content = html`<div role="alert">${noticeOf(error.message)}</div><button data-again>Try again</button>`;
    }
    list.removeAttribute('aria-busy');
    show(list, content);
    count.textContent = line;
  };
  select.onchange = () => {
    history.replaceState(null, '', select.value ? `${ADDRESS}/status=${select.value}` : ADDRESS);
    return load();
  };
  list.addEventListener('click', ({ target }) => {
    if (target.closest('[data-all]')) select.value = '';
    else if (!target.closest('[data-again]')) return;
    select.focus(); // the button disappears with the next list
    select.onchange();
  });
}
