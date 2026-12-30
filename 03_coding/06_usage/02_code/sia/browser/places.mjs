// Where the pages about usage are, and the way between one project and all of them.
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';

export const ALL = '#/usage';
export const PRICES = '#/prices';
export const usageAddress = (code) => `#/projects/${code}/usage`;

/** The entry of the menu: the usage of the project of now, or undefined when none is approved. */
export const usageHome = () => {
  const code = projectOfNow();
  return code && usageAddress(code);
};
/** Whether this path is a page of usage. */
export const isUsage = (path) => /^\/(?:projects\/[A-Z]{3,6}\/)?usage(?:\/|$)/.test(path);

/** Only for whoever sees all projects. Without an approved project there is no "this project". */
export const scopeButtons = (isAllowed, { isAll }) =>
  isAllowed &&
  html`<div class="row above"><span class="seg" role="group" aria-label="Which projects">${
    (!isAll || usageHome()) &&
    html`<button type="button" data-scope="one" aria-pressed="${String(!isAll)}">This project</button>`
  }<button type="button" data-scope="all" aria-pressed="${String(isAll)}">All projects</button></span></div>`;

export function startScope(view) {
  for (const button of view.querySelectorAll('[data-scope][aria-pressed=false]'))
    button.onclick = () => {
      location.hash = button.dataset.scope === 'all' ? ALL : usageHome();
    };
}
