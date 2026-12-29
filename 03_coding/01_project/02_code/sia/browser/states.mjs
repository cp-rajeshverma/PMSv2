// What the pages of project setup share: their address, and what somebody sees who may not use them.
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';

export const ADDRESS = '#/setup';
export const PAGE = { title: 'Project setup', crumbs: ['Configuration', 'Project setup'] };
export const MOST = 500; // rows of a list, the most that the server gives at once

export const notAllowed = (message) => ({
  ...PAGE,
  content: html`<div class="state"><h2>This area is for project admins</h2><p>${message}</p>
    <button data-first>Go to the first page</button></div>`,
  after(view) {
    // From the beginning, because the menu and the first page can be another one without this role.
    view.querySelector('[data-first]').onclick = () => {
      history.replaceState(history.state, '', '/');
      location.reload();
    };
  },
});
/** For loadPage: undefined for every other error. */
export const noPermission = ({ status, message }) => (status === 403 ? notAllowed(message) : undefined);
