// SIA for somebody who is signed in.
import { ask } from '../../packages/browser/api.mjs';
import { openFrame } from '../../packages/browser/frame.mjs';
import { html } from '../../packages/browser/html.mjs';

const SIA = { name: 'SIA', longName: 'SDLC In Action' };
const AGAIN = '?again';

const roleOf = ({ platform_admin, initiator, organization }) => {
  if (platform_admin) return 'Platform admin';
  return initiator ? `Initiator, ${organization.name}` : organization.name;
};
// Until "Your account" is built.
const first = () => ({
  crumbs: ['Start'],
  title: 'You are signed in',
  content: html`<div class="card"><p>The first pages of SIA are not built yet.</p></div>`,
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
  const { data } = await ask('/account');
  if (location.search === AGAIN) history.replaceState(null, '', `/${location.hash}`);
  const nav = [{ label: 'SIA', items: [{ href: '#/', label: 'Start' }] }];
  openFrame({ ...SIA, user: { name: data.name, role: roleOf(data) }, nav, routes: [[/^\/$/, first]] });
} catch (error) {
  if (error.status !== 401) only('SIA could not be loaded', 'The server did not answer. Nothing you saved is lost.');
  // The session ended just now, so the server gives the pages for signing in. Once, and not without an end.
  else if (location.search !== AGAIN) location.replace(`/${AGAIN}${location.hash}`);
  else only('Your session has ended', 'SIA did not accept the session of this browser.');
}
