// The page behind an entry of the menu for a stage: the one of the active run. Its own address has no run, so it stays right
// when another run becomes active.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { noticesAbove, runsAddress } from './places.mjs';
import { projectNotFound } from './runs.mjs';

/**
 * title, crumbs: also until the run is known. addressOf(run), pageOf(run): of the stage. belongs: a sentence about what belongs to
 * a run, for a project without an active one.
 */
export const activeRunPage = ({ code, title, crumbs, addressOf, pageOf, belongs }) =>
  loadPage({
    ...{ title, crumbs },
    load() {
      askApproved(); // somebody else can have archived the project
      return ask(`/projects/${code}/runs?limit=1`);
    },
    page: (answer) =>
      answer.active
        ? withAddress(pageOf(answer.active), addressOf(answer.active))
        : { title, crumbs, content: noActiveRun(code, belongs, answer) },
    failed: ({ status }) => (status === 404 ? projectNotFound : undefined),
  });

/** From here on it is the page of this run, also for the history of the browser. */
const withAddress = (page, address) => ({
  ...page,
  after(view, showPage) {
    history.replaceState(history.state, '', address);
    page.after(view, showPage);
  },
});

const noActiveRun = (code, belongs, { data, notices, can }) =>
  html`${noticesAbove(undefined, notices)}<div class="state"><h2>${
    data.length === 0 ? 'This project has no run yet' : 'No run is active'
  }</h2><p>${belongs} ${
    can.start.ok ? 'Start one, or activate an earlier one, on the page Runs.' : can.start.why
  }</p><a class="btn primary" href="${runsAddress(code)}">Go to the runs</a></div>`;
