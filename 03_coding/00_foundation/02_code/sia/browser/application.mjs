// SIA for somebody who is signed in.
import { projectListPage } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { accountPage, signInAgain, signOut } from '../../../../04_user-access/02_code/packages/browser/pages.mjs';
import { ask, whenSessionEnds } from '../../packages/browser/api.mjs';
import { openFrame } from '../../packages/browser/frame.mjs';
import { html } from '../../packages/browser/html.mjs';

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
  if (location.search === AGAIN) history.replaceState(null, '', `/${location.hash}`);
  whenSessionEnds(() => signInAgain(data.email));
  const links = [{ href: '#/account', label: 'Your account' }];
  const setup = { label: 'Configuration', items: [{ href: '#/setup', label: 'Project setup' }] };
  const home = homeOf(account);
  // Kept in the address from the time before the first role.
  if (location.hash === NO_PROJECT && home !== NO_PROJECT) history.replaceState(null, '', home);
  openFrame({
    ...SIA,
    user: { name: data.name, role: roleOf(data) },
    nav: [...(can.setup.ok ? [setup] : []), { label: 'You', items: links }],
    account: { links, signOut },
    home,
    routes: [
      [/^\/setup(?:\/status=(\w*))?$/, projectListPage],
      [/^\/account$/, accountPage],
      ...(home === NO_PROJECT ? [[/^\/no-project$/, noProjectPage]] : []),
    ],
  });
} catch (error) {
  if (error.status !== 401) only('SIA could not be loaded', `${error.message} Nothing you saved is lost.`);
  // The session ended just now, so the server gives the pages for signing in. Once, and not without an end.
  else if (location.search !== AGAIN) location.replace(`/${AGAIN}${location.hash}`);
  else only('Your session has ended', 'SIA did not accept the session of this browser.');
}
