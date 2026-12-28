// The pages of user access for somebody who is signed in, and signing in again and out.
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import {
  field,
  form,
  noticeOf,
  showPassword,
  startForm,
} from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { openWith, say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { forgetUnsaved, unsavedNames } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { checkCookie } from './sign-in/cookie.mjs';
import { checkRepeated, newPasswordFields, userNameField } from './sign-in/passwords.mjs';

/** "Your account": who I am, my password, and where I am signed in. */
export const accountPage = () =>
  loadPage({
    title: 'Your account',
    crumbs: ['Your account'],
    load: async () => (await ask('/account')).data,
    page: accountOf,
  });

const accountOf = (data) => ({
  title: 'Your account',
  crumbs: ['Your account'],
  content: html`<div class="two">
    <section class="card"><h2>You</h2>
      <dl class="kv"><dt>Name</dt><dd>${data.name}</dd><dt>Email</dt><dd>${data.email}</dd>
        <dt>Company</dt><dd>${data.organization.name}</dd></dl>
      <h3>Your roles</h3>${rolesOf(data)}
      <p class="small muted">An admin changes your roles.</p></section>
    <section aria-label="Change your password">${form(
      html`<h2>Change your password</h2>${userNameField(data.email)}
        ${field({ name: 'current', label: 'Current password', type: 'password', autocomplete: 'current-password' })}
        ${newPasswordFields('new')}${showPassword}`,
      'Save the new password',
    )}</section></div>
    <section class="card"><h2>Where you are signed in</h2><div role="alert" data-problem></div>
      <p class="above" data-places tabindex="-1">${placesOf(data.signed_in)}</p>
      <button data-elsewhere${data.signed_in.length === 1 && html` disabled`}>Sign out everywhere else</button></section>`,
  after(view, showPage) {
    let isUnsure = false; // an earlier sending got no answer, so it can have saved the password
    startForm(view, {
      check: (values) => ({
        ...(values.current ? {} : { current: 'Enter your current password.' }),
        ...checkRepeated(values.new, values.repeated),
      }),
      async send(values) {
        const given = { current: values.current, new: values.new };
        const answer = await ask('/account/password', given).catch((error) => {
          if (error.status === 0) isUnsure = true;
          if (error.code === 'wrong_password' && isUnsure) error.fields = { current: PERHAPS_SAVED };
          throw error;
        });
        showPage(accountOf(answer.data));
        say('Your new password is saved. Other browsers are signed out.');
      },
    });
    startSignOutElsewhere(view);
  },
});

const rolesOf = ({ platform_admin, initiator, organization, projects }) => {
  const roles = [
    ...(platform_admin ? [html`<li>Platform admin, in every project</li>`] : []),
    ...(initiator ? [html`<li>Initiator of ${organization.name}</li>`] : []),
    ...projects.map(
      ({ project, title, roles }) =>
        html`<li><b title="${title}">${project}</b> ${roles.map(({ name }) => name).join(', ')}</li>`,
    ),
  ];
  return roles.length > 0 ? html`<ul class="list">${roles}</ul>` : html`<p>You have no role yet.</p>`;
};

/** This browser, since today, 09:12. One other browser, since yesterday, 16:40. */
function placesOf(places) {
  const here = places.find((place) => place.this_browser);
  const [latest, ...more] = places.filter((place) => !place.this_browser);
  const text = `This browser, since ${timeOf(here.since)}.`;
  if (!latest) return `${text} No other browser.`;
  if (more.length === 0) return `${text} One other browser, since ${timeOf(latest.since)}.`;
  return `${text} ${more.length + 1} other browsers, the latest since ${timeOf(latest.since)}.`;
}

const PERHAPS_SAVED = 'Your new password may be saved already. Try it as the current password.';

/** Changes only its own part of the page, because something can be typed in the form. */
function startSignOutElsewhere(view) {
  const button = view.querySelector('[data-elsewhere]');
  const problem = view.querySelector('[data-problem]');
  const places = view.querySelector('[data-places]');
  let isBusy = false;
  button.onclick = async () => {
    if (isBusy) return;
    isBusy = true;
    show(problem, html``);
    try {
      const { data } = await ask('/account/sign-out-elsewhere', undefined, 'POST');
      places.textContent = placesOf(data.signed_in);
      places.focus(); // the button is switched off now and would lose it
      button.disabled = true;
      say('Signed out everywhere else.');
    } catch (error) {
      show(problem, noticeOf(error.message));
    }
    isBusy = false;
  };
}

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

let isLeaving = false;
export async function signOut() {
  if (isLeaving) return;
  isLeaving = true;
  const leave = async () => {
    await askOnce('/session', undefined, 'DELETE');
    forgetUnsaved(); // only now: when signing out does not work, the text is still needed
    openWith('You are signed out.', '/');
  };
  const names = unsavedNames();
  if (names.length > 0) {
    await openDialog({
      title: 'Sign out without saving?',
      content: html`<p class="above">This is not saved and will be deleted:</p>
        <ul class="list">${names.map((name) => html`<li>${name}</li>`)}</ul>`,
      confirm: 'Sign out without saving',
      isDanger: true,
      send: leave,
    });
    isLeaving = false;
    return;
  }
  say('Signing out …');
  try {
    await leave();
  } catch ({ message, code }) {
    if (code === 'other_person') return; // the page is covered
    await openDialog({
      title: 'You are still signed in',
      content: html`<p>${message}</p>`,
      confirm: 'Sign out',
      send: leave,
    });
    isLeaving = false;
  }
}
