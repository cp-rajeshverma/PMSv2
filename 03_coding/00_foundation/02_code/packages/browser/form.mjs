// Forms: fields with label and hint, errors at their field, and sending only once.
import { html, show } from './html.mjs';

/** type: text, email or password. autocomplete: what the browser or a password manager may fill in. */
export const field = ({ name, label, type = 'text', autocomplete, hint, value, longest }) => html`<div class="field">
  <label for="${name}">${label}</label>
  <input id="${name}" name="${name}" type="${type}" autocomplete="${autocomplete}" value="${value}" aria-describedby="${name}-hint"${longest && html` maxlength="${longest}"`}>
  <span class="hint" id="${name}-hint">${hint}</span></div>`;

/** Shows what was typed in every password field of the form. */
export const showPassword = html`<label class="pick"><input type="checkbox" data-show><span>Show password</span></label>`;

/** The place for the message about the whole form. It is there from the beginning, so that screen readers notice it. */
export const noticePlace = html`<div role="alert" data-notice></div>`;
/** below: what stands under the button. */
export const form = (fields, button, below) => html`${noticePlace}<form class="card" novalidate>
  ${fields}<button class="primary">${button}</button>${below}</form>`;

/** The first sentence says what is wrong, the others what to do. */
export const noticeOf = (message) => {
  const [first, ...others] = message.split(/(?<=\.) /);
  return html`<div class="note bad"><div><b>${first}</b> ${others.join(' ')}</div></div>`;
};

/**
 * Makes the form in this part of the page work.
 * check(values): { name of a field: what is wrong }, only for what the server cannot know.
 * send(values): sends it. While it runs nothing is sent again, and after it another page follows.
 * failed(error, form): what else has to happen when the server said no.
 */
export function startForm(view, { check = () => ({}), send, failed = () => {} }) {
  const element = view.querySelector('form');
  const notice = view.querySelector('[data-notice]');
  const hints = new Map([...element.querySelectorAll('.hint')].map((hint) => [hint.id, hint.textContent]));
  let isBusy = false;

  const mark = (input, text) => {
    const hint = element.querySelector(`#${input.id}-hint`);
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    hint.className = text ? 'fail' : 'hint';
    hint.textContent = text ?? hints.get(hint.id);
  };
  /** Gives false when none of them is a field of this form. */
  const markAll = (wrong) => {
    const found = [...element.elements].filter(({ name }) => name && Object.hasOwn(wrong, name));
    for (const input of found) mark(input, wrong[input.name]);
    found[0]?.focus();
    return found.length > 0;
  };

  element.addEventListener('input', ({ target }) => target.getAttribute('aria-invalid') && mark(target));
  const isShown = element.querySelector('[data-show]');
  const passwords = [...element.querySelectorAll('[type=password]')];
  isShown?.addEventListener('change', () => {
    for (const input of passwords) input.type = isShown.checked ? 'text' : 'password';
  });
  element.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isBusy) return;
    show(notice, html``);
    for (const input of element.querySelectorAll('[aria-invalid]')) mark(input);
    const values = Object.fromEntries(new FormData(element));
    if (markAll(check(values))) return;
    isBusy = true;
    element.setAttribute('aria-busy', 'true');
    try {
      await send(values);
    } catch (error) {
      isBusy = false;
      element.removeAttribute('aria-busy');
      if (!markAll(error.fields ?? {})) {
        show(notice, noticeOf(error.message));
        notice.scrollIntoView({ block: 'nearest' }); // on a phone it can be above what is visible
      }
      failed(error, element);
    }
  });
}
