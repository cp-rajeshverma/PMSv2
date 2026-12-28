// SIA for somebody who is signed in.
import { accountPage, signInAgain, signOut } from '../../../../04_user-access/02_code/packages/browser/pages.mjs';
import { ask, whenSessionEnds } from '../../packages/browser/api.mjs';
import { openFrame } from '../../packages/browser/frame.mjs';
import { html } from '../../packages/browser/html.mjs';

const SIA = { name: 'SIA', longName: 'SDLC In Action' };
const AGAIN = '?again';

const roleOf = ({ platform_admin, initiator, organization }) => {
  if (platform_admin) return 'Platform admin';
  return initiator ? `Initiator, ${organization.name}` : organization.name;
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
  const { data } = await ask('/account');
  if (location.search === AGAIN) history.replaceState(null, '', `/${location.hash}`);
  whenSessionEnds(() => signInAgain(data.email));
  const links = [{ href: '#/account', label: 'Your account' }];
  openFrame({
    ...SIA,
    user: { name: data.name, role: roleOf(data) },
    nav: [{ label: 'You', items: links }],
    account: { links, signOut },
    home: '#/account', // until 01_project has a first page
    routes: [[/^\/account$/, accountPage]],
  });
} catch (error) {
  if (error.status !== 401) only('SIA could not be loaded', `${error.message} Nothing you saved is lost.`);
  // The session ended just now, so the server gives the pages for signing in. Once, and not without an end.
  else if (location.search !== AGAIN) location.replace(`/${AGAIN}${location.hash}`);
  else only('Your session has ended', 'SIA did not accept the session of this browser.');
}
