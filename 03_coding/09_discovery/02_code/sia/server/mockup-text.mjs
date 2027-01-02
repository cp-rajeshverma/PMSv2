// The first wall around a mockup (RULE-DIS-34): reads its code, and refuses everything that is not on the list. It repairs nothing, as a
// browser would. Pure functions, one pass through the text. The second wall is in mockup-page.mjs and does not need this one.
import { keyOf, saysSomething, withoutHidden } from '../../../../00_foundation/02_code/packages/text.mjs';

/** In the order in which the prompt names them. */
export const ALLOWED = {
  elements: [
    ...['h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'caption', 'thead', 'tbody', 'tr'],
    ...['th', 'td', 'section', 'header', 'footer', 'nav', 'div', 'span', 'strong', 'em', 'small', 'br', 'hr'],
    ...['fieldset', 'legend', 'label', 'input', 'select', 'option', 'textarea', 'button', 'details', 'summary'],
  ],
  attributes: [
    ...[
      'class',
      'id',
      'for',
      'type',
      'value',
      'placeholder',
      'checked',
      'selected',
      'disabled',
      'open',
      'rows',
      'size',
    ],
    ...['colspan', 'rowspan', 'scope', 'aria-label'],
  ],
  classes: ['main', 'hint', 'tick', 'row', 'two', 'card', 'tag', 'notice', 'ok', 'warn', 'bad', 'picture'],
  types: ['text', 'number', 'date', 'time', 'email', 'tel', 'search', 'checkbox', 'radio'],
};
/** For the prompt. */
export const allowedText = [
  ['Elements', ALLOWED.elements],
  ['Attributes', ALLOWED.attributes],
  ['Classes', ALLOWED.classes],
  ['Types of "input"', ALLOWED.types],
  ['Type of "button"', ['button']],
]
  .map(([name, list]) => `${name}: ${list.join(' ')}`)
  .concat(
    'What the classes look like: main (the most important button), hint (small and grey), tick (label of a tick box), row (side by side), two (two columns), card, tag, notice (a message, also with ok, warn or bad), picture (a grey place for a picture)',
  )
  .join('\n');
const WITHOUT_END = ['br', 'hr', 'input'];
/** Not allowed either, but nobody has to look for their end. */
const OTHERS_WITHOUT_END = ['img', 'link', 'meta', 'base', 'source', 'embed', 'track', 'wbr', 'col', 'area'];
const WITHOUT_VALUE = ['checked', 'selected', 'disabled', 'open'];
const NUMBERS = ['rows', 'size', 'colspan', 'rowspan'];
const SCOPES = ['row', 'col', 'rowgroup', 'colgroup'];
const FIELDS = ['input', 'select', 'textarea'];

/* ---- Nesting ---- A browser moves what stands at another place, and then the mockup is not what was read. */
const IN_A_LINE = ['span', 'strong', 'em', 'small', 'br', 'label', 'input', 'select', 'textarea', 'button'];
/** What holds only these parts. A text has no place in those of NO_WORDS. */
const ONLY = {
  ...Object.fromEntries(
    [
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'span',
      'strong',
      'em',
      'small',
      'button',
      'label',
      'legend',
      'summary',
      'caption',
    ].map((name) => [name, IN_A_LINE]),
  ),
  ...{ table: ['caption', 'thead', 'tbody', 'tr'], thead: ['tr'], tbody: ['tr'], tr: ['th', 'td'] },
  ...{ ul: ['li'], ol: ['li'], dl: ['dt', 'dd'], select: ['option'], option: [], textarea: [] },
};
const NO_WORDS = ['table', 'thead', 'tbody', 'tr', 'ul', 'ol', 'dl', 'select'];
/** What stands only inside these. */
const INSIDE = {
  ...{
    caption: ['table'],
    thead: ['table'],
    tbody: ['table'],
    tr: ['table', 'thead', 'tbody'],
    th: ['tr'],
    td: ['tr'],
  },
  ...{ li: ['ul', 'ol'], dt: ['dl'], dd: ['dl'], option: ['select'], legend: ['fieldset'], summary: ['details'] },
};
/** What does not divide a word. Between two others, words never belong together. */
const INSIDE_WORDS = ['span', 'strong', 'em', 'small'];
const DEEPEST = 50;
const MOST_PROBLEMS = 8;

/* ---- What to do ---- */
const ONLY_SHOWS = 'A mockup only shows. Take it out, or ask again.';
const OWN_STYLE = 'SIA gives every mockup its style. Take it out.';
const INSIDE_ONLY = 'Write only the inside of the page, without this element.';
const PICTURE = 'Use <div class="picture" aria-label="what it shows"></div> as the place for a picture.';
const OF_ELEMENTS = {
  ...{ a: 'Take the link out. Where an action leads stands beside the mockup.', style: OWN_STYLE, link: OWN_STYLE },
  ...{
    img: PICTURE,
    svg: PICTURE,
    picture: PICTURE,
    canvas: PICTURE,
    form: 'Nothing is sent. Keep the fields, and take the form out.',
  },
  ...{
    html: INSIDE_ONLY,
    head: INSIDE_ONLY,
    body: INSIDE_ONLY,
    title: INSIDE_ONLY,
    meta: INSIDE_ONLY,
    main: 'Use "section" or "div".',
  },
};
const NOT_ON_LIST = 'It is not on the list of what a mockup can have. Take it out, or use something else.';
const SCRIPTS = ['script', 'iframe', 'object', 'embed', 'template', 'noscript', 'video', 'audio', 'base'];
const adviceForElement = (name) => OF_ELEMENTS[name] ?? (SCRIPTS.includes(name) ? ONLY_SHOWS : NOT_ON_LIST);
const adviceForAttribute = (name) =>
  name === 'style' ? OWN_STYLE : /^(?:on|src|href|action|form)/.test(name) ? ONLY_SHOWS : NOT_ON_LIST;

/* ---- The code block ---- */
const FENCE = /^\s*(?:```|~~~)/;
const FORM = 'Write one sentence, and then one code block that begins with ```html and ends with ```.';
/** { code, problem }. A line that begins like the end of a code block ends it for everybody who reads the document. */
function blockOf(text) {
  const lines = text.split('\n');
  const fences = lines.flatMap((line, index) => (FENCE.test(line) ? [index] : []));
  const [from, to] = fences;
  if (from === undefined) return { problem: `There is no code block. ${FORM}` };
  if (lines[from].trim().toLowerCase() !== '```html')
    return { problem: 'The code block has to begin with ```html in a line of its own.' };
  if (to === undefined) return { problem: `The code block has no end. ${FORM}` };
  if (fences.length > 2 || lines[to].trim() !== '```')
    return { problem: `There is more than one code block. ${FORM} No line inside it begins with \`\`\` or ~~~.` };
  const code = lines.slice(from + 1, to).join('\n');
  return saysSomething(code) ? { code } : { problem: `The code block is empty. ${FORM}` };
}
/** The code of a text that was checked when it was saved, or undefined. Whatever it is, the second wall shows it safely. */
export const codeOf = (text) => blockOf(text).code;

/* ---- The reader ---- */
// Only these are spaces for a browser. Another one, for example from a web page, is a part of a name.
const SPACES = /[ \t\n\f\r]+/;
const ONLY_SPACES = /^[ \t\n\f\r]*$/;
const TAG = /<(\/?)([a-zA-Z][^ \t\n\f\r<>/"'=]*)/y;
const ATTRIBUTE = /[ \t\n\f\r]+([^ \t\n\f\r<>/"'=]+)(?:="([^"]*)")?/y;
const TAG_END = /[ \t\n\f\r]*(\/?)>/y;
const WORDS = /[^<]+/y;
const SIGN = /&(?:[a-zA-Z]{1,20}|#\w{1,8});|[&<>]/g;
const SIGNS = { '&amp;': '&', '&lt;': '<', '&gt;': '>' };
const decoded = (text) => text.replace(/&(?:amp|lt|gt);/g, (sign) => SIGNS[sign]);
const ADVICE_FOR_SIGN = 'Write &amp;amp; for "&", &amp;lt; for "<" and &amp;gt; for ">".'.replaceAll('&amp;', '&');

/** Gives every element, text and mistake: { elements: [{ name, line, attributes, parents }], words, problems }. */
function readCode(code) {
  const elements = [];
  const words = [];
  const problems = new Map(); // a mistake that is there many times is said once
  let line = 1;
  let at = 0;
  const say = (what, advice, where = line) => {
    const key = `${what} ${advice}`;
    if (!problems.has(key)) problems.set(key, `Line ${where} of the code ${what} ${advice}`);
  };
  const open = []; // of the elements that are not closed yet: { name, line }
  const take = (form) => {
    form.lastIndex = at;
    const found = form.exec(code);
    if (!found) return undefined;
    at = form.lastIndex;
    return found;
  };
  const pass = (text) => {
    line += text.split('\n').length - 1;
  };
  const checkSigns = (text) => {
    for (const [sign] of text.matchAll(SIGN))
      if (!Object.hasOwn(SIGNS, sign))
        sign.length === 1
          ? say(`has a "${sign}" that stands alone.`, ADVICE_FOR_SIGN)
          : say(`has "${sign}".`, `Write the sign itself. ${ADVICE_FOR_SIGN}`);
  };
  const hasPlace = (name) => {
    const parent = open.at(-1)?.name;
    if (INSIDE[name] && !INSIDE[name].includes(parent))
      return say(
        `has "${name}" outside of ${INSIDE[name].map((one) => `"${one}"`).join(', ')}.`,
        'Put it there, or take it out.',
      );
    if (ONLY[parent] && !ONLY[parent].includes(name))
      return say(`has "${name}" inside "${parent}".`, `It cannot stand there. Close "${parent}" before it.`);
    if (name === 'button' && open.some((one) => one.name === 'button'))
      say('has "button" inside "button".', 'It cannot stand there. Close the first one before it.');
  };

  while (at < code.length) {
    const text = take(WORDS);
    if (text) {
      const parent = open.at(-1)?.name;
      if (NO_WORDS.includes(parent) && !ONLY_SPACES.test(text[0]))
        say(`has words directly in "${parent}".`, 'Put them into one of its parts.');
      checkSigns(text[0]);
      words.push(decoded(text[0]));
      for (const label of open)
        if (saysSomething(text[0]) && !['select', 'textarea'].includes(parent)) label.says = true;
      pass(text[0]);
      continue;
    }
    const tag = take(TAG);
    if (!tag) {
      const isComment = code.startsWith('<!', at) || code.startsWith('<?', at);
      if (isComment) say('has a comment or an instruction.', 'Take it out.');
      else say('has a "<" that begins nothing.', ADVICE_FOR_SIGN);
      at += 1;
      continue;
    }
    const begun = line;
    const [, slash, written] = tag;
    const attributes = new Map();
    for (let one = take(ATTRIBUTE); one; one = take(ATTRIBUTE)) {
      pass(one[0]);
      const [, name, value] = one;
      if (attributes.has(name)) say(`has "${name}" twice at one element.`, 'Keep only one.');
      attributes.set(name, value);
    }
    const end = take(TAG_END);
    if (!end) {
      // Nobody knows where the next element begins, so nothing behind it can be judged.
      say(
        `has a "${written}" that cannot be read.`,
        'Put each value into double quotes, and end the element with ">".',
        begun,
      );
      return { elements, words, problems: [...problems.values()], isCut: true };
    }
    pass(end[0]);
    const name = written.toLowerCase();
    if (!INSIDE_WORDS.includes(name)) words.push(' ');
    if (slash) {
      if (attributes.size > 0 || end[1]) say(`has a wrong end of "${name}".`, `Write </${name}>.`, begun);
      const index = open.findLastIndex((one) => one.name === name);
      if (index < 0) {
        if (ALLOWED.elements.includes(name)) say(`ends "${name}", which is not open.`, 'Take the end out.', begun);
        else say(`has the end of an element "${written}".`, adviceForElement(name), begun);
        continue;
      }
      const last = open.at(-1);
      if (last.name !== name)
        say(`ends "${name}", but "${last.name}" is still open.`, `Close "${last.name}" first.`, begun);
      open.length = index;
      continue;
    }
    if (!ALLOWED.elements.includes(name)) say(`has the element "${written}".`, adviceForElement(name), begun);
    else {
      if (written !== name) say(`has the element "${written}".`, 'Write it in small letters.', begun);
      hasPlace(name);
      for (const [attribute, value] of attributes)
        checkAttribute(name, attribute, value, (what, advice) => say(what, advice, begun));
      for (const value of attributes.values()) if (value !== undefined) checkSigns(value);
      if (end[1] && !WITHOUT_END.includes(name))
        say(`ends "${name}" with "/>".`, `Write </${name}> at its end.`, begun);
    }
    const element = { name, line: begun, attributes, parents: [...open] };
    if (ALLOWED.elements.includes(name)) elements.push(element);
    if (WITHOUT_END.includes(name) || OTHERS_WITHOUT_END.includes(name)) continue;
    if (!ALLOWED.elements.includes(name) && end[1]) continue;
    open.push(element);
    if (open.length > DEEPEST) {
      say(`has more than ${DEEPEST} elements inside each other.`, 'Make it simpler.');
      return { elements, words, problems: [...problems.values()], isCut: true };
    }
    if (['script', 'style', 'textarea', 'title'].includes(name)) skipInside(name);
  }
  for (const { name, line: where } of open.filter((one) => ALLOWED.elements.includes(one.name)))
    problems.set(
      `${name} ${where}`,
      `"${name}" in line ${where} of the code has no end. Add </${name}> where it ends.`,
    );
  return { elements, words, problems: [...problems.values()] };

  /** Its inside is no HTML for a browser. That of a field is a text, and the others are refused already. */
  function skipInside(name) {
    const end = new RegExp(`</${name}(?=[ \\t\\n\\f\\r/>]|$)`, 'gi');
    end.lastIndex = at;
    const inside = code.slice(at, end.exec(code)?.index ?? code.length);
    if (name === 'textarea') {
      checkSigns(inside);
      words.push(decoded(inside));
    }
    at += inside.length;
    pass(inside);
  }
}

/** One attribute of an element that is allowed. say(what, advice). */
function checkAttribute(element, name, value, say) {
  if (!ALLOWED.attributes.includes(name)) return say(`has the attribute "${name}".`, adviceForAttribute(name));
  if (WITHOUT_VALUE.includes(name))
    return value === undefined ? undefined : say(`has a value for "${name}".`, `Write only ${name}.`);
  if (value === undefined) return say(`has "${name}" without a value.`, `Write ${name}="...", or take it out.`);
  if (name === 'class') {
    const other = value.split(SPACES).find((one) => one !== '' && !ALLOWED.classes.includes(one));
    if (other !== undefined)
      say(`has the class "${other.slice(0, 40)}".`, `Use only these: ${ALLOWED.classes.join(', ')}.`);
  } else if (name === 'type') {
    const types = element === 'input' ? ALLOWED.types : element === 'button' ? ['button'] : [];
    if (!types.includes(value))
      say(
        element === 'input' ? `has a field of the type "${value.slice(0, 40)}".` : `has a type at "${element}".`,
        element === 'input' ? `Use one of these: ${types.join(', ')}.` : 'Take it out.',
      );
  } else if (NUMBERS.includes(name) && !/^[1-9]\d?$/.test(value))
    say(`has a wrong "${name}".`, 'Write a number from 1 to 99.');
  else if (name === 'scope' && !SCOPES.includes(value))
    say('has a wrong "scope".', `Use one of these: ${SCOPES.join(', ')}.`);
}

const HIDDEN = 'The code has characters that nobody can see. Write it again without them.';
const ENDS = /[\p{L}\p{N}]$/u;
const BEGINS = /^[\p{L}\p{N}]/u;
/** Whether a word stands there, and not only as a part of another one. Both: of keyOf. */
function hasWords(all, wanted) {
  if (wanted === '') return true;
  for (let at = all.indexOf(wanted); at >= 0; at = all.indexOf(wanted, at + 1)) {
    const behind = at + wanted.length;
    // Two characters, because some letters have two halves.
    const isBegun = ENDS.test(all.slice(Math.max(0, at - 2), at)) && BEGINS.test(wanted);
    const goesOn = ENDS.test(wanted) && BEGINS.test(all.slice(behind, behind + 2));
    if (!isBegun && !goesOn) return true;
  }
  return false;
}

/** What a person reads of the attributes of an element. The value of a tick box or of a paragraph is never shown. */
function seenValues({ name, attributes }) {
  const isTyped = name === 'input' && !['checkbox', 'radio'].includes(attributes.get('type'));
  return [
    isTyped && attributes.get('value'),
    (isTyped || name === 'textarea') && attributes.get('placeholder'),
    attributes.get('aria-label'),
  ].filter((value) => typeof value === 'string');
}

/** The fields that no label names, as a browser connects them: by "for" with the first id, or around its first field. */
function withoutLabel(elements, fields) {
  const labels = elements.filter((one) => one.name === 'label' && one.says);
  const named = new Set();
  const byId = new Map();
  for (const field of fields) {
    const id = field.attributes.get('id');
    if (id !== undefined && !byId.has(id)) byId.set(id, field);
    const around = field.parents.findLast((one) => one.name === 'label');
    if (around && !around.attributes.has('for')) around.field ??= field;
  }
  for (const label of labels)
    named.add(label.attributes.has('for') ? byId.get(label.attributes.get('for')) : label.field);
  return fields.filter((one) => !named.has(one) && !saysSomething(one.attributes.get('aria-label') ?? ''));
}

/**
 * text: of a chunk. Gives { code: or undefined, problems: in words, says(name): whether a person reads these words somewhere, unnamed:
 * [{ element, line }] of the fields without a label, seen: every text in it, isCut: its end could not be read }.
 */
export function mockupIn(text) {
  const { code, problem } = blockOf(text);
  if (problem) return { code, problems: [problem], says: () => false, unnamed: [], seen: '' };
  const { elements, words, problems, isCut = false } = readCode(code);
  if (withoutHidden(code.replaceAll('\t', ' ')) !== code.replaceAll('\t', ' ')) problems.unshift(HIDDEN);
  const values = elements.flatMap(seenValues);
  const seen = [words.join(''), ...values.map(decoded)].join('\n');
  const all = [keyOf(words.join('')), ...values.map((value) => keyOf(decoded(value)))].join('\n');
  const fields = elements.filter((one) => FIELDS.includes(one.name));
  const count = problems.length;
  return {
    code,
    problems:
      count > MOST_PROBLEMS
        ? [...problems.slice(0, MOST_PROBLEMS), `The code has ${count - MOST_PROBLEMS} more problems like these.`]
        : problems,
    says: (name) => hasWords(all, keyOf(name)),
    unnamed: withoutLabel(elements, fields).map(({ name, line }) => ({ element: name, line })),
    ...{ seen, isCut },
  };
}
