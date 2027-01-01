// What the pages of runs share: their addresses, the way to them, the notices above, and what somebody sees who cannot
// open one.
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { approvedProjects } from '../../../../01_project/02_code/sia/browser/pages.mjs';

export const RUNS = 'Runs';
export const runsAddress = (code) => `#/projects/${code}/runs`;
export const runAddress = (code, run) => `${runsAddress(code)}/${run}`;
export const documentAddress = (code, run, document) => `${runAddress(code, run)}/read/${document}`;
export const compareAddress = (code, one, other) => `${runsAddress(code)}/compare/${one}/${other}`;

/**
 * more: what comes after the project. An archived project is not in the list of approved ones, so it has only its code
 * here.
 */
export const crumbsOf = (code, ...more) => crumbsBehind('Work', code, ...more);
/** The same in another group of the menu. */
export const crumbsBehind = (group, code, ...more) => [
  group,
  approvedProjects().find((one) => one.code === code)?.title ?? code,
  ...more,
];
/** The same for a page behind a run. */
export const crumbsBehindRuns = (code, ...more) => crumbsOf(code, { href: runsAddress(code), label: RUNS }, ...more);

/** problem: what the server said to an action. notices: of the server, about how things are now. beside: a link for them. besideProblem: a button for the problem. */
export const noticesAbove = (problem, notices, beside, besideProblem) =>
  html`${
    problem && html`<div role="alert" data-problem>${noticeOf(problem, 'bad', besideProblem)}</div>`
  }${notices.map(({ kind, text }) => html`<div data-notices>${noticeOf(text, kind, beside)}</div>`)}`;

export const progressText = ({ chunks, validated }) => (chunks > 0 ? `${validated} of ${chunks}` : 'None yet');

/**
 * For loadPage: undefined for every other error. what: run or document. problem: what the server said to an action before,
 * for example who has deleted the run.
 */
export const notFound = (code, what, problem) => (error) =>
  error.status === 404
    ? {
        title: `${what === 'run' ? 'Run' : 'Document'} not found`,
        crumbs: ['Work', 'Not found'],
        content: html`${noticesAbove(error.message === problem ? undefined : problem, [])}<div class="state"><h2>This ${what} does not exist, or you cannot open it</h2>
          <p>The address may be old, or the ${what} may have been deleted.</p>
          <a class="btn" href="${runsAddress(code)}">Go to the runs</a></div>`,
      }
    : undefined;
