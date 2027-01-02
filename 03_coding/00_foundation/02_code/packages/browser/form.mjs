// Forms: fields with label and hint, errors at their field, and sending only once.
import { html, show } from './html.mjs';

/**
 * type: text, email or password, or lines for a text with several. autocomplete: what the browser or a password manager
 * may fill in. isCode: letters of equal width. isFixed: only to read. It keeps its place for the keyboard.
 * beside: a button next to the field.
 */
export function field({ name, label, type = 'text', autocomplete, hint, value, longest, isCode, isFixed, beside }) {
  const same = html`id="${name}" name="${name}" autocomplete="${autocomplete}" aria-describedby="${name}-hint"${
    longest && html` maxlength="${longest}"`
  } class="${isCode && 'mono'}${isFixed && ' fixed'}"${isFixed && html` readonly`}`;
  // Browsers leave out the first line break of a text with several lines, so there is one more.
  const input =
    type === 'lines'
      ? html`<textarea ${same}>\n${value}</textarea>`
      : html`<input ${same} type="${type}" value="${value}">`;
  return html`<div class="field"><label for="${name}">${label}</label>${
    beside ? html`<div class="path">${input}${beside}</div>` : input
  }
    <span class="hint" id="${name}-hint">${hint}</span></div>`;
}

/**
 * One of a list. options: [{ id, name }]. value: the id, or nothing. none: the words for nothing. isFixed: only to read,
 * as a field with the name, because the keyboard would not reach a list that is switched off.
 */
export function choice({ name, label, options, value, none, hint, isFixed }) {
  if (isFixed) {
    const shown = options.find(({ id }) => id === value)?.name ?? none;
    return field({ ...{ name, label, hint, isFixed, value: shown, autocomplete: 'off' } });
  }
  return html`<div class="field"><label for="${name}">${label}</label>
    <select id="${name}" name="${name}" aria-describedby="${name}-hint"><option value="">${none}</option>${options.map(
      ({ id, name: text }) => html`<option value="${id}"${id === value && html` selected`}>${text}</option>`,
    )}</select><span class="hint" id="${name}-hint">${hint}</span></div>`;
}

/** Any number of a list. options: [{ id, name, tag }]. chosen: ids. Needs a hintPlace with the same name in the form. */
export const ticks = ({
  name,
  legend,
  options,
  chosen,
  isFixed,
}) => html`<fieldset class="plain" aria-describedby="${name}-hint">
  <legend>${legend}</legend><div class="ticks">${options.map(
    ({ id, name: text, tag }) =>
      html`<label><input type="checkbox" id="${name}-${id}" name="${name}" value="${id}"${
        chosen.includes(id) && html` checked`
      }${isFixed && html` disabled`}><span>${text}${tag && html` <span class="tag">${tag}</span>`}</span></label>`,
  )}</div></fieldset>`;
/** What is wrong with ticks of this name is said here. */
export const hintPlace = (name) => html`<div class="field"><span class="hint" id="${name}-hint"></span></div>`;

/** Shows what was typed in every password field of the form. */
export const showPassword = html`<label class="pick"><input type="checkbox" data-show><span>Show password</span></label>`;

/** The place for the message about the whole form. It is there from the beginning, so that screen readers notice it. */
export const noticePlace = html`<div role="alert" data-notice></div>`;
/** below: what stands under the button. */
export const form = (fields, button, below) => html`${noticePlace}<form class="card" novalidate>
  ${fields}<button class="primary">${button}</button>${below}</form>`;

/** The first sentence says what is wrong, the others what to do. kind: info, warn or bad. beside: a button, or nothing. */
export const noticeOf = (message, kind = 'bad', beside = undefined) => {
  const [first, ...others] = message.split(/(?<=\.) /);
  return html`<div class="note ${kind}"><div><b>${first}</b> ${others.join(' ')}</div>${beside}</div>`;
};

/**
 * Makes the form in this part of the page work.
 * check(values): { name of a field: what is wrong }, only for what the server cannot know.
 * send(values, button): sends it. button: the one that was pressed. While it runs nothing is sent again and nothing can
 * be typed, and after it another page follows.
 * failed(error, form): what else has to happen when the server said no.
 * Gives { mark(name, text), markAll(wrong) }: says at a field what is wrong with it, or nothing any more. markAll also goes
 * to the first one, and gives false when none of them is in this form.
 */
export function startForm(view, { check = () => ({}), send, failed = () => {} }) {
  const element = view.querySelector('form');
  const notice = view.querySelector('[data-notice]');
  const hints = new Map([...element.querySelectorAll('.hint')].map((hint) => [hint.id, hint.textContent]));
  let isBusy = false;

  const hintOf = (name) => element.querySelector(`#${name}-hint`);
  /** Ticks of one question have the same name, and one hint. */
  const mark = (name, text) => {
    for (const input of [...element.elements].filter((one) => one.name === name)) {
      if (text) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
    const hint = hintOf(name);
    hint.className = text ? 'fail' : 'hint';
    hint.textContent = text ?? hints.get(hint.id);
  };
  /** Gives false when none of them is a field of this form. */
  const markAll = (wrong) => {
    const found = [...element.elements].filter(({ name }) => name && Object.hasOwn(wrong, name));
    for (const name of new Set(found.map((input) => input.name))) mark(name, wrong[name]);
    found[0]?.closest('details')?.setAttribute('open', ''); // nothing that is folded can have the focus
    found[0]?.focus();
    return found.length > 0;
  };

  element.addEventListener('input', ({ target: { name } }) => {
    if (name && hintOf(name)?.className === 'fail') mark(name);
  });
  element.addEventListener('click', (event) => {
    if (isBusy && event.target.type === 'checkbox') event.preventDefault(); // it knows no "only to read"
  });
  const isShown = element.querySelector('[data-show]');
  const passwords = [...element.querySelectorAll('[type=password]')];
  isShown?.addEventListener('change', () => {
    for (const input of passwords) input.type = isShown.checked ? 'text' : 'password';
  });
  const setTyping = (isOn) => {
    for (const input of element.querySelectorAll('input:not(.fixed), textarea:not(.fixed)')) input.readOnly = !isOn;
    for (const list of element.querySelectorAll('select')) list.disabled = !isOn;
  };
  element.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isBusy) return;
    show(notice, html``);
    for (const hint of element.querySelectorAll('.fail')) mark(hint.id.replace(/-hint$/, ''));
    const values = Object.fromEntries(new FormData(element));
    if (markAll(check(values))) return;
    isBusy = true;
    element.setAttribute('aria-busy', 'true');
    setTyping(false); // it would be lost with the next page
    try {
      await send(values, event.submitter);
    } catch (error) {
      isBusy = false;
      setTyping(true);
      element.removeAttribute('aria-busy');
      if (!markAll(error.fields ?? {})) {
        show(notice, noticeOf(error.message));
        notice.scrollIntoView({ block: 'nearest' }); // on a phone it can be above what is visible
      }
      failed(error, element);
    }
  });
  return { mark, markAll };
}
