// How the pages for somebody who is signed in begin, in SIA and in RAM: whose page it is, what happens when the session ends
// or somebody else signs in, and what a person sees when the application cannot be loaded.
import { ask, askOnce, belongsTo, whenSessionEnds } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { coverPage, isPageCovered, openFrame } from '../../../../00_foundation/02_code/packages/browser/frame.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { startUnsaved } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { signInAgain } from './again.mjs';

const AGAIN = '?again';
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
const only = (app, title, text) =>
  openFrame({
    ...app,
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

/** For the button at the top. */
export const roleOf = ({ platform_admin, initiator, organization }) => {
  if (platform_admin) return 'Platform admin';
  return initiator ? `Initiator, ${organization.name}` : organization.name;
};

/**
 * app: { name, longName }. open(account): shows the pages. account: { data, can }, as the server gives it.
 * comeBack(account): what is asked again when the person comes back to this tab. By itself, so it does not keep the session alive.
 */
export async function openSignedIn(app, { open, comeBack }) {
  const { name } = app;
  try {
    const account = await ask('/account');
    const { data } = account;
    if (location.search === AGAIN) history.replaceState(history.state, '', `/${location.hash}`);
    whenSessionEnds(async () => !isPageCovered() && signInAgain(data.email));
    belongsTo(data.user, () => coverPage({ name, ...OTHER_PERSON }));
    startUnsaved(data.user, { signedOut: () => coverPage({ name, ...SIGNED_OUT }) });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      // Any other problem is said when the person does something.
      askOnce('/account', undefined, 'GET', { unattended: '1' }).catch(() => {});
      comeBack(account);
    });
    await open(account);
  } catch (error) {
    if (error.status !== 401) only(app, `${name} could not be loaded`, `${error.message} Nothing you saved is lost.`);
    // The session ended just now, so the server gives the pages for signing in. Once, and not without an end.
    else if (location.search !== AGAIN) location.replace(`/${AGAIN}${location.hash}`);
    else only(app, 'Your session has ended', `${name} did not accept the session of this browser.`);
  }
}
