// Signing in again on top of a page that stays as it is.
import { askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { checkCookie } from './sign-in/cookie.mjs';
import { userNameField } from './sign-in/passwords.mjs';

/** The session ended: a dialog on top of the page, so that nothing typed is lost. Gives true when they are signed in. */
export const signInAgain = async (email) => {
  const isIn = await openDialog({
    title: 'Sign in again',
    content: html`<p class="above">Your session has ended. This page stays as it is.</p>
      <p class="above"><span class="muted">Email</span><br><b>${email}</b></p>
      ${userNameField(email)}
      ${field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' })}`,
    confirm: 'Sign in',
    check: ({ password }) => (password ? {} : { password: 'Enter your password.' }),
    // Always the same person, because what is typed on the page is theirs.
    async send({ password }) {
      await askOnce('/session', { email, password });
      await checkCookie();
    },
  });
  if (isIn) say('You are signed in again.');
  return isIn;
};
