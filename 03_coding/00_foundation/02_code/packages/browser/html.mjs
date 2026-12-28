// The only place where text becomes HTML. Everything that is put into a template is shown as text (S05-6).
const SIGNS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Markup {
  #text;
  constructor(text) {
    this.#text = text;
  }
  toString() {
    return this.#text;
  }
}

function markupOf(value) {
  if (value instanceof Markup) return String(value);
  if (Array.isArray(value)) return value.map(markupOf).join('');
  // true too: a condition gives a template, or nothing.
  if (value === undefined || value === null || typeof value === 'boolean') return '';
  if (typeof value === 'object') throw new Error('An object cannot be shown. Name the part that is wanted');
  return String(value).replace(/[&<>"']/g, (sign) => SIGNS[sign]);
}

/** html`<b>${name}</b>`: a value is a text, a number, another template or a list of them. */
export function html(parts, ...values) {
  if (!parts.raw) throw new Error('html is written in front of a template, and not called with a text');
  if (values.some((_value, index) => /=\s*$/.test(parts[index]))) {
    throw new Error('The value of an attribute needs quotation marks'); // without them a text could add attributes
  }
  return new Markup(parts.map((part, index) => (index === 0 ? part : markupOf(values[index - 1]) + part)).join(''));
}

// The page allows only this door for HTML, see the content security policy. Older browsers do not know it.
const door = globalThis.trustedTypes?.createPolicy('pages', { createHTML: String }) ?? { createHTML: String };

/** Shows a template inside an element. Plain text is refused, because it could be from a person. */
export function show(element, markup) {
  if (!(markup instanceof Markup)) throw new Error('Only a template of html`...` can be shown');
  element.innerHTML = door.createHTML(markup);
}
