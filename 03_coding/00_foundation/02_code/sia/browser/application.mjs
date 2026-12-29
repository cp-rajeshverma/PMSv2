// SIA for somebody who is signed in.
import {
  askWaiting,
  newProjectPage,
  projectListPage,
  projectPage,
  revisionPage,
  revisionsPage,
} from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { accountPage, signInAgain, signOut } from '../../../../04_user-access/02_code/packages/browser/pages.mjs';
import { ask, askOnce, belongsTo, whenSessionEnds } from '../../packages/browser/api.mjs';
import { coverPage, isPageCovered, openFrame } from '../../packages/browser/frame.mjs';
import { html } from '../../packages/browser/html.mjs';
import { leaving, startUnsaved } from '../../packages/browser/unsaved.mjs';

const SIA = { name: 'SIA', longName: 'SDLC In Action' };
const AGAIN = '?again';
const NO_PROJECT = '#/no-project';

const roleOf = ({ platform_admin, initiator, organization }) => {
  if (platform_admin) return 'Platform admin';
  return initiator ? `Initiator, ${organization.name}` : organization.name;
};
/** The first page depends on the person. Team members and reviewers get another one with 02_run. */
function homeOf({ data, can }) {
  if (can.setup.ok) return '#/setup';
  const hasRole = data.platform_admin || data.initiator || data.projects.length > 0;
  return hasRole ? '#/account' : NO_PROJECT;
}
const noProjectPage = () => ({
  title: 'Welcome to SIA',
  crumbs: ['Welcome'],
  content: html`<div class="state"><h2>You are not in a project yet.</h2>
    <p>Ask a project admin or a platform admin.</p></div>`,
});
/** This page does not show who it is, and not whose page it was. */
const OTHER_PERSON = {
  title: 'Somebody else is signed in',
  text: 'Somebody else signed in in this browser, so this page is closed. Text that is not saved comes back when its own person signs in again within 7 days.',
};
const SIGNED_OUT = {
  title: 'You are signed out',
  text: 'You signed out in another tab. What was not saved is deleted.',
};
/** Instead of all pages. */
const only = (title, text) =>
  openFrame({
    ...SIA,
    routes: [
      [
        /^/,
        () => ({
          title,
          content: html`<div class="note bad" role="alert"><div>${text}</div>
      <a class="btn" href="/">Try again</a></div>`,
        }),
      ],
    ],
  });

try {
  const account = await ask('/account');
  const { data, can } = account;
  if (location.search === AGAIN) history.replaceState(history.state, '', `/${location.hash}`);
  whenSessionEnds(async () => !isPageCovered() && signInAgain(data.email));
  belongsTo(data.user, () => coverPage({ name: SIA.name, ...OTHER_PERSON }));
  startUnsaved(data.user, { signedOut: () => coverPage({ name: SIA.name, ...SIGNED_OUT }) });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    // By itself, so it does not keep the session alive. Any other problem is said when the person does something.
    askOnce('/account', undefined, 'GET', { unattended: '1' }).catch(() => {});
    if (can.setup.ok) askWaiting();
  });
  const links = [{ href: '#/account', label: 'Your account' }];
  const setup = { label: 'Configuration', items: [{ href: '#/setup', label: 'Project setup' }] };
  const home = homeOf(account);
  // Kept in the address from the time before the first role.
  if (location.hash === NO_PROJECT && home !== NO_PROJECT) history.replaceState(history.state, '', home);
  openFrame({
    ...SIA,
    user: { name: data.name, role: roleOf(data) },
    nav: [...(can.setup.ok ? [setup] : []), { label: 'You', items: links }],
    account: { links, signOut },
    ...{ home, leaving },
    routes: [
      [/^\/setup(?:\/status=(\w*))?$/, projectListPage],
      [/^\/setup\/new$/, newProjectPage],
      [/^\/setup\/([A-Z]{3,6})$/, projectPage],
      [/^\/setup\/([A-Z]{3,6})\/revisions$/, revisionsPage],
      [/^\/setup\/([A-Z]{3,6})\/(r0\.[1-9]\d*)$/, revisionPage],
      [/^\/account$/, accountPage],
      ...(home === NO_PROJECT ? [[/^\/no-project$/, noProjectPage]] : []),
    ],
  });
  if (can.setup.ok) askWaiting();
} catch (error) {
  if (error.status !== 401) only('SIA could not be loaded', `${error.message} Nothing you saved is lost.`);
  // The session ended just now, so the server gives the pages for signing in. Once, and not without an end.
  else if (location.search !== AGAIN) location.replace(`/${AGAIN}${location.hash}`);
  else only('Your session has ended', 'SIA did not accept the session of this browser.');
}
