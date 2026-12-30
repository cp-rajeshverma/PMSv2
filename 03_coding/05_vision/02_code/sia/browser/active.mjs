// The entry of the menu: the vision of the active run. Its own address has no run, so it stays right when another run
// becomes active.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import {
  noticesAbove,
  projectNotFound,
  projectOfNow,
  runsAddress,
} from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { overviewPage } from './overview.mjs';
import { CANVAS, crumbsOf, visionAddress } from './places.mjs';

/** The address of the entry, or undefined when no project is approved. */
export const visionHome = () => {
  const code = projectOfNow();
  return code && `#/projects/${code}/vision`;
};
/** Whether this path is a page of the vision. The menu then marks its entry, and not "Runs". */
export const isVision = (path) => /^\/projects\/[A-Z]{3,6}\/(?:runs\/RUN-\d{3,}\/)?vision(?:\/|$)/.test(path);

export const activeVisionPage = (code) =>
  loadPage({
    title: CANVAS,
    crumbs: crumbsOf(code, CANVAS),
    load() {
      askApproved(); // somebody else can have archived the project
      return ask(`/projects/${code}/runs?limit=1`);
    },
    page: (answer) => (answer.active ? pageOf(code, answer.active) : noActiveRun(code, answer)),
    failed: ({ status }) => (status === 404 ? projectNotFound : undefined),
  });

/** From here on it is the page of this run, also for the history of the browser. */
const pageOf = (code, run) => {
  const page = overviewPage(code, run);
  return {
    ...page,
    after(view, showPage) {
      history.replaceState(history.state, '', visionAddress(code, run));
      page.after(view, showPage);
    },
  };
};

const noActiveRun = (code, { data, notices, can }) => ({
  title: CANVAS,
  crumbs: crumbsOf(code, CANVAS),
  content: html`${noticesAbove(undefined, notices)}<div class="state"><h2>${
    data.length === 0 ? 'This project has no run yet' : 'No run is active'
  }</h2><p>What you describe here belongs to a run. ${
    can.start.ok ? 'Start one, or activate an earlier one, on the page Runs.' : can.start.why
  }</p><a class="btn primary" href="${runsAddress(code)}">Go to the runs</a></div>`,
});
