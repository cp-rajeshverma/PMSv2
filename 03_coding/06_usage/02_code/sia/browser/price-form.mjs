// The dialog that adds a model or changes one with its price (USE-03, BR-USE-04).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { differing, fieldsFrom, isLong, longName, NEEDED, OVER, priceFrom, RATES, valuesOf } from './price-values.mjs';

const MODELS = '/usage/models';
const WITHOUT_MODEL = '3'; // characters for one token as long as nobody knows better (RULE-USE-09)
export const nameOf = ({ name, model_version: version }) => `${name} ${version}`.trim();

/** beside: the place for the value of now, after somebody else changed it. */
const fieldOf = (name, label, value, hint) =>
  field({
    ...{ name, label, value, hint, autocomplete: 'off' },
    beside: html`<span class="small muted" id="${name}-now" data-now="${name}"></span>`,
  });
const optional = (rate, label) => (NEEDED.includes(rate) ? label : `${label} (optional)`);

function contentOf(model) {
  const values = model
    ? valuesOf(model)
    : { ...valuesOf({ price: { rates: {} } }), characters_per_token: WITHOUT_MODEL };
  const isNew = !model;
  return html`${
    isNew &&
    html`${fieldOf('model', 'Name in the API of the provider', '', 'For example claude-opus-5-6. It cannot be changed later.')}${fieldOf(
      'provider',
      'Provider',
      '',
    )}<div class="two">${fieldOf('name', 'Name', '')}${fieldOf('model_version', 'Version (optional)', '')}</div>`
  }<div class="two">${RATES.map(([rate, label]) => fieldOf(rate, optional(rate, label), values[rate]))}${fieldOf(
    'characters_per_token',
    'Characters for one token',
    values.characters_per_token,
    'From 1 to 20',
  )}</div>
  <details data-long${values[OVER] !== '' && html` open`}><summary>Other prices for long prompts</summary>
    <div class="two under" role="group" aria-label="Prices for long prompts">${fieldOf(OVER, 'For a prompt with more tokens than', values[OVER])}${RATES.map(
      ([rate, label]) => fieldOf(longName(rate), optional(rate, label), values[longName(rate)]),
    )}</div></details>${
      model &&
      html`<label class="pick"><input type="checkbox" name="offered" aria-describedby="offered-now"${
        model.offered && html` checked`
      }><span>Offered when an answer is pasted</span> <span class="small muted" id="offered-now" data-now="offered"></span></label>`
    }<p class="small muted">Prices are US dollars for a million tokens. They count from now on.</p>`;
}

/** model: the one to change, or nothing for a new one. Gives the answer of the server, or undefined when it was closed. */
export async function editModel(model) {
  let answer;
  let element;
  let version = model?.version;
  let sent = {}; // the same content again gets the same key, so that a model is added only once (S03-5)

  const add = (values) => {
    const { model: code, provider, name, model_version, characters_per_token } = values;
    const texts = { model: code, provider, name, model_version, characters_per_token };
    const body = {
      ...Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, text.trim()])),
      price: priceFrom(values),
    };
    const content = JSON.stringify(body);
    if (sent.content !== content) sent = { content, key: crypto.randomUUID() };
    return ask(MODELS, body, 'POST', { 'request-key': sent.key });
  };
  const change = (values) => {
    const { characters_per_token: characters, offered } = values;
    const body = { version, offered: offered !== undefined, characters_per_token: characters.trim() };
    return ask(`${MODELS}/${model.model}`, { ...body, price: priceFrom(values) }, 'PUT');
  };

  /** Somebody else was faster (AD-9). What was typed stays, the values of now stand beside it, and the next save counts. */
  const showNow = async (values) => {
    const { data } = await ask(MODELS).catch(() => ({ data: [] }));
    const now = data.find((one) => one.model === model.model);
    if (!now) return false; // the next save says it again
    version = now.version;
    const others = differing(values, valuesOf(now));
    for (const place of element.querySelectorAll('[data-now]')) {
      const { now: name } = place.dataset;
      place.textContent = Object.hasOwn(others, name) ? wordsOf(name, others[name]) : '';
      if (name === 'offered') continue;
      const described = place.textContent ? `${name}-hint ${name}-now` : `${name}-hint`;
      element.querySelector(`#${name}`).setAttribute('aria-describedby', described);
    }
    if (Object.keys(others).some(isLong)) element.querySelector('[data-long]').open = true;
    return true;
  };

  const isSaved = await openDialog({
    title: model ? `Change ${nameOf(model)}` : 'Add a model',
    content: contentOf(model),
    confirm: model ? 'Save' : 'Add model',
    start: (dialog) => {
      element = dialog;
    },
    async send(values) {
      try {
        answer = await (model ? change(values) : add(values));
      } catch (error) {
        if (error.fields) error.fields = fieldsFrom(error.fields);
        // A field that is folded away cannot get the focus.
        if (Object.keys(error.fields ?? {}).some(isLong)) element.querySelector('[data-long]').open = true;
        if (error.status === 409 && error.changed && (await showNow(values)))
          error.message += ' The values of now stand beside yours. Save again to replace them.';
        throw error;
      }
    },
  });
  return isSaved ? answer : undefined;
}

function wordsOf(name, value) {
  if (name === 'offered') return value ? 'Now offered' : 'Now not offered';
  if (value === '') return 'Now empty';
  return name === OVER || name === 'characters_per_token' ? `Now ${value}` : `Now $${value}`;
}
