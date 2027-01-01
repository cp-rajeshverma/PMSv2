// "This project" and "All projects": two pages that belong together, with a switch on both of them.
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';

const ONE = 'one';
/** one, all: the addresses. one is undefined while no project is approved: then there is no "this project". isAll: which page this is. */
export const scopeButtons = ({ one, isAll }) =>
  html`<div class="row above"><span class="seg" role="group" aria-label="Which projects">${
    (!isAll || one) &&
    html`<button type="button" data-scope="${ONE}" aria-pressed="${String(!isAll)}">This project</button>`
  }<button type="button" data-scope="all" aria-pressed="${String(isAll)}">All projects</button></span></div>`;
export const startScope = (view, { one, all }) => {
  for (const button of view.querySelectorAll('[data-scope][aria-pressed=false]'))
    button.onclick = () => {
      location.hash = button.dataset.scope === ONE ? one : all;
    };
};
