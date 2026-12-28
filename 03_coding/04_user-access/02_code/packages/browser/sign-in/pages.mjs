// The pages before sign-in: sign in, accept an invitation, choose a new password. Everybody gets them (AD-3).
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, form, showPassword, startForm } from '../../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';

/** Shows the application, at the page that the person wanted to see. */
function openApplication() {
  history.replaceState(null, '', `/${location.pathname === '/' ? location.hash : ''}`);
  location.reload();
}

/** name: of this application. other: the one that has accounts of its own. */
export const signInPages = ({ name, other }) => [
  [/^\/(?:welcome|reset)\/([\w-]+)$/, (secret) => checking(name, secret)],
  [/^\/forgot$/, () => forgotten(name)],
  [/^/, () => (location.pathname === '/link' ? incomplete() : signIn(name, other))],
];

const signIn = (name, other) => ({
  title: `Sign in to ${name}`,
  intro: `${other} has its own account and password.`,
  content: html`${form(
    html`${field({ name: 'email', label: 'Email', type: 'email', autocomplete: 'username' })}
      ${field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' })}
      ${showPassword}`,
    'Sign in',
    html`<p class="under"><a href="#/forgot">I forgot my password</a></p>`,
  )}
    <p class="small muted">No account yet? A project admin invites you by email.</p>`,
  after(view) {
    const button = view.querySelector('form button');
    startForm(view, {
      check: ({ email, password }) => ({
        ...(email.trim() ? {} : { email: 'Enter your email.' }),
        ...(password ? {} : { password: 'Enter your password.' }),
      }),
      async send({ email, password }) {
        await ask('/session', { email: email.trim(), password });
        openApplication();
      },
      failed({ status, code, fields }, element) {
        if (status === 0 || fields) return; // the password was not looked at, so it stays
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

// Until SIA can send emails.
const forgotten = (name) => ({
  title: 'Set a new password',
  content: html`<div class="card"><p>${name} cannot send emails yet, so it cannot send you a link.
    Ask a platform admin for a link to choose a new password.</p></div><a href="#/">Back to sign-in</a>`,
});

const incomplete = () => ({
  title: 'This link is not complete',
  content: html`<div class="card"><p>Copy the whole link and open it again. It ends with a long row of letters and
    numbers.</p><a class="btn primary" href="/">Go to sign-in</a></div>`,
});

const checking = (name, secret) => ({
  title: 'Checking your link',
  content: html`<div class="card" role="status"><span class="sr">Loading</span>
    <div class="skel"></div><div class="skel"></div><div class="skel"></div></div>`,
  async after(_view, showPage) {
    try {
      const { data } = await ask('/token-checks', { secret });
      showPage(data.purpose === 'sign_up' ? welcome(name, secret, data) : newPassword(secret, data));
    } catch (error) {
      // 400: too short or too long, so a part of it is missing.
      if (error.status === 400) showPage(incomplete());
      else if (error.code === 'RULE-ACC-13') showPage(ended(error));
      else showPage(notChecked(name, secret, error));
    }
  },
});

const ENDED = 'This link does not work any more';
const ended = ({ message }) => ({
  title: ENDED,
  content: html`<div class="card"><p>A link works once, for 72 hours. ${message.replace(`${ENDED}. `, '')}</p>
    <a class="btn primary" href="/">Go to sign-in</a></div>`,
});

const notChecked = (name, secret, { message }) => ({
  title: 'The link could not be checked',
  content: html`<div class="note bad" role="alert"><div>${message}</div><button data-again>Try again</button></div>`,
  after(view, showPage) {
    view.querySelector('[data-again]').onclick = () => showPage(checking(name, secret));
  },
});

const passwordFields = html`
  ${field({
    ...{ name: 'password', label: 'New password', type: 'password', autocomplete: 'new-password' },
    hint: 'At least 12 characters. Several words are easy to remember.',
  })}
  ${field({ name: 'repeated', label: 'Repeat the new password', type: 'password', autocomplete: 'new-password' })}
  ${showPassword}`;
const checkRepeated = ({ password, repeated }) =>
  password === repeated ? {} : { repeated: 'The two passwords are not the same.' };

/** The email cannot be changed. As a field, a password manager knows for whom the password is. */
const forEmail = (email) => html`<p class="above"><span class="muted">Email</span><br><b>${email}</b></p>
  <input class="sr" name="username" autocomplete="username" value="${email}" readonly tabindex="-1" aria-hidden="true">`;

/** When a link ended while the form was open, the page says so instead of the form. */
const whenEnded = (showPage) => (error) => {
  if (error.code === 'RULE-ACC-13') showPage(ended(error));
};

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
        ...checkRepeated(values),
      }),
      async send(values) {
        await ask('/sign-ups', { secret, name: values.name, password: values.password });
        openApplication();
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
      check: checkRepeated,
      async send({ password }) {
        await ask('/password-resets', { secret, password });
        openApplication();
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
