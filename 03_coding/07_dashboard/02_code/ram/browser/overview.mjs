// The first page of a project: which run RAM shows, and how old it is (DSH-01, DSH-13). And the page without any project.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { nothingPublished, noticesAbove, projectNotFound, whenOf } from './places.mjs';
import { aboutProjects, askProjects, titleOf } from './projects.mjs';

const TITLE = 'Overview';
const pageOf = (title) => ({ title, crumbs: [title, TITLE] });

/** links: to the other pages of this project that this person may open, [{ href, label }]. */
export const overviewPage = (code, links) =>
  loadPage({
    ...pageOf(titleOf(code)),
    load() {
      askProjects(); // the project can have come, gone or got another title meanwhile
      return ask(`/projects/${code}/overview`);
    },
    page: (answer) => openedPage(answer, links),
    failed: ({ status }) => (status === 404 ? projectNotFound : undefined),
  });

function openedPage({ data, notices }, links) {
  const { title, customer, published } = data;
  const page = pageOf(title);
  if (!published) return { ...page, intro: `Customer: ${customer}`, content: nothingPublished(notices) };
  const { run, purpose, started_at: start, at, by } = published;
  const facts = [
    ['Customer', customer],
    ['Run', `${run}, started ${timeOf(start)}`],
    ['Purpose', purpose],
    ['Published', `${timeOf(at)}, by ${by}`],
  ];
  return {
    ...page,
    intro: `${run}, published by SIA ${whenOf(at)}`,
    content: html`${noticesAbove(notices)}<div class="card"><dl class="kv">${facts.map(
      ([name, value]) => html`<dt>${name}</dt><dd>${value}</dd>`,
    )}</dl></div>${links.map(({ href, label }) => html`<a class="btn" href="${href}">${label}</a>`)}`,
  };
}

export function noProjectPage() {
  const { notices, hasRole } = aboutProjects();
  return { title: TITLE, crumbs: [TITLE], content: withoutProject(notices, hasRole) };
}
function withoutProject(notices, hasRole) {
  // While RAM cannot look, nobody knows whether a project is approved.
  if (notices.length > 0) return html`${noticesAbove(notices)}`;
  if (hasRole)
    return html`<div class="state"><h2>No approved project yet</h2>
      <p>RAM shows a project once it is approved in SIA.</p></div>`;
  return html`<div class="state"><h2>You are not in a project yet</h2>
    <p>Ask a project admin or a platform admin.</p></div>`;
}
