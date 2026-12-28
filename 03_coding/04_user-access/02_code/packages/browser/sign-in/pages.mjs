// The pages before sign-in: sign in, accept an invitation, choose a new password. Everybody gets them (AD-3).
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, form, showPassword, startForm } from '../../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../../00_foundation/02_code/packages/browser/load.mjs';
import { openWith, takeMessage } from '../../../../../00_foundation/02_code/packages/browser/message.mjs';
import { checkCookie } from './cookie.mjs';
import { checkRepeated, newPasswordFields, userNameField } from './passwords.mjs';

/** name: of this application. other: the one that has accounts of its own. */
export const signInPages = ({ name, other }) => [
  [/^\/forgot$/, () => forgotten(name)],
  // The secret of a link is accepted only where links lead to.
  ...(isLink() ? [[/^\/(?:welcome|reset)\/([\w-]+)$/, (secret) => checking(name, secret)]] : []),
  [/^/, () => (isLink() ? incomplete() : signIn(name, other))],
];
const isLink = () => location.pathname === '/link';

/** The part after "#" of the page that the person wanted to see. It stays while they look at another page here. */
let wanted = '#/';

const signIn = (name, other) => {
  if (!/^#\/(?:welcome|reset)\//.test(location.hash)) wanted = location.hash;
  return signInForm(name, other);
};

const signInForm = (name, other) => ({
  title: `Sign in to ${name}`,
  intro: `${other} has its own account and password.`,
  content: html`<div role="status" data-message></div>${form(
    html`${field({ name: 'email', label: 'Email', type: 'email', autocomplete: 'username' })}
      ${field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' })}
      ${showPassword}`,
    'Sign in',
    html`<p class="under"><a href="#/forgot">I forgot my password</a></p>`,
  )}
    <p class="small muted">No account yet? A project admin invites you by email.</p>`,
  after(view) {
    // It stays, because the person may look only later whether signing out went well. See openFrame for the moment.
    const message = takeMessage();
    const place = view.querySelector('[data-message]');
    if (message) setTimeout(() => show(place, html`<div class="note info"><div><b>${message}</b></div></div>`), 100);
    const button = view.querySelector('form button');
    startForm(view, {
      check: ({ email, password }) => ({
        ...(isEmail(email.trim()) ? {} : { email: email.trim() ? WHOLE_EMAIL : 'Enter your email.' }),
        ...(password ? {} : { password: 'Enter your password.' }),
      }),
      async send({ email, password }) {
        await ask('/session', { email: email.trim(), password });
        await checkCookie();
        openWith(undefined, `/${wanted}`);
      },
      failed({ code }, element) {
        if (!['wrong_sign_in', 'inactive', 'RULE-ACC-18'].includes(code)) return; // it was not the password
        const { password } = element.elements;
        password.value = '';
        password.focus();
        button.disabled = code === 'RULE-ACC-18';
      },
    });
    // After the wait, or for another person.
    view.querySelector('form').addEventListener('input', () => {
      button.disabled = false;
    });
  },
});

const isEmail = (text) => /^\S+@\S+\.\S+$/.test(text);
const WHOLE_EMAIL = 'Enter the whole email, for example name@company.com.';

// Until SIA can send emails.
const forgotten = (name) => ({
  title: 'Set a new password',
  content: html`<div class="card"><p>${name} cannot send emails yet, so it cannot send you a link.
    Ask a platform admin for a link to choose a new password.</p></div><a href="${isLink() ? '/' : wanted}">Back to sign-in</a>`,
});

const incomplete = () => ({
  title: 'This link is not complete',
  content: html`<div class="card"><p>Copy the whole link and open it again. It ends with a long row of letters and
    numbers.</p><a class="btn primary" href="/">Go to sign-in</a></div>`,
});

const checking = (name, secret) =>
  loadPage({
    title: 'Your link',
    load: async () => (await ask('/token-checks', { secret })).data,
    page: (data) => (data.purpose === 'sign_up' ? welcome(name, secret, data) : newPassword(secret, data)),
    failed(error) {
      if (error.status === 400) return incomplete(); // too short or too long, so a part of it is missing
      return error.code === 'RULE-ACC-13' ? ended(error) : undefined;
    },
  });

const ENDED = 'This link does not work any more';
const ended = ({ message }) => ({
  title: ENDED,
  content: html`<div class="card"><p>A link works once, for 72 hours. ${message.replace(`${ENDED}. `, '')}</p>
    <a class="btn primary" href="/">Go to sign-in</a></div>`,
});

const forEmail = (email) => html`<p class="above"><span class="muted">Email</span><br><b>${email}</b></p>
  ${userNameField(email)}`;
const passwordFields = html`${newPasswordFields('password')}${showPassword}`;

/** When a link ended while the form was open, the page says so instead of the form. */
function whenEnded(showPage) {
  let isUnsure = false; // an earlier sending got no answer, so it can have been the one that used the link
  return (error) => {
    if (error.status === 0) isUnsure = true;
    if (error.code === 'RULE-ACC-13') showPage(isUnsure ? perhapsSaved() : ended(error));
  };
}
const perhapsSaved = () => ({
  title: 'Your password may be saved already',
  content: html`<div class="card"><p>The server did not answer the first time, and now the link was used. Try to sign in
    with the password that you just chose.</p><a class="btn primary" href="/">Go to sign-in</a></div>`,
});

const welcome = (name, secret, data) => ({
  title: `Welcome to ${name}`,
  intro: invitationOf(data),
  content: form(
    html`${forEmail(data.email)}
      ${field({
        ...{ name: 'name', label: 'Your name', autocomplete: 'name', value: data.name, longest: 80 },
        hint: 'Others see it on everything you save and decide.',
      })}${passwordFields}`,
    'Create my account',
  ),
  after: (view, showPage) =>
    startForm(view, {
      check: (values) => ({
        ...(values.name.trim() ? {} : { name: 'Enter your name.' }),
        ...checkRepeated(values.password, values.repeated),
      }),
      async send(values) {
        await ask('/sign-ups', { secret, name: values.name, password: values.password });
        openWith('Your account is ready.', '/');
      },
      failed: whenEnded(showPage),
    }),
});

const newPassword = (secret, { email }) => ({
  title: 'Choose a new password',
  intro: 'You stay signed out on other devices until you use the new password.',
  content: form(html`${forEmail(email)}${passwordFields}`, 'Save the new password'),
  after: (view, showPage) =>
    startForm(view, {
      check: ({ password, repeated }) => checkRepeated(password, repeated),
      async send({ password }) {
        await ask('/password-resets', { secret, password });
        openWith('Your new password is saved.', '/');
      },
      failed: whenEnded(showPage),
    }),
});

/** Rajesh V invited you to AI SDLC Pipe Platform as team member and experience designer. */
function invitationOf({ invited_by: inviter, projects }) {
  if (!inviter) return 'Choose a password to start.';
  const list = (texts) => new Intl.ListFormat('en', { type: 'conjunction' }).format(texts);
  // "Team member" inside a sentence is "team member", but "QA" stays.
  const small = ({ name }) => (/^\p{Lu}\p{Ll}/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
  const places = projects.map(({ title, roles }) => `to ${title} as ${list(roles.map(small))}`);
  return `${[`${inviter} invited you`, ...places].join(places.length > 1 ? ', ' : ' ')}.`;
}
