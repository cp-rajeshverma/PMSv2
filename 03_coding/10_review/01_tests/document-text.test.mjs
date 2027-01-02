// A saved text, shown as a document (BR-REV-07). Without a browser: what it makes is HTML as text.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { documentView } from '../../00_foundation/02_code/packages/browser/document-view.mjs';
import { TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { firstText, mockupText, planText, secondText } from '../../09_discovery/01_tests/journey-site.mjs';

const shown = (text) => String(documentView(text));
const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
/** What a person reads, with the numbers of a list, which the browser writes. */
const readIn = (html) =>
  html
    .replace(/<li value="(\d+)">/g, '\n$1. ')
    .replace(/<[^>]*>/g, '\n')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_found, name) => SIGNS[name]);
const wordsIn = (text) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
/** Only the elements, so a test sees what became of each line. */
const elementsIn = (html) => [...html.matchAll(/<(\w+)/g)].map(([, name]) => name).filter((name) => name !== 'br');

/** Every text of a chunk in the examples of the contracts. */
function examples() {
  const root = resolve(import.meta.dirname, '../../../02_design');
  const found = [];
  const look = (value, file) => {
    if (typeof value !== 'object' || value === null) return;
    if (typeof value.text === 'string' && value.text.includes('\n')) found.push([file, value.text]);
    for (const one of Object.values(value)) look(one, file);
  };
  for (const file of globSync('*/02_contracts/examples/*.json', { cwd: root }))
    look(JSON.parse(readFileSync(join(root, file), 'utf8')), file);
  return found;
}

test('BR-REV-07: nothing gets lost: every example text of the stages has the same words before and after, in the same order', () => {
  const all = [
    ...Object.entries(TEXTS),
    ...Object.entries({ PLAN: planText(), 'UJ-01': firstText(), 'UJ-02': secondText(), 'SCR-01': mockupText() }),
    ...examples(),
  ];
  assert.ok(all.length > 20, `only ${all.length} texts were found`);
  for (const [name, text] of all) assert.deepEqual(wordsIn(readIn(shown(text))), wordsIn(text), name);
});

test('BR-REV-07: headings, paragraphs, lists, tables and code are shown as what they are', () => {
  const html = shown(
    [
      ...['## 8. Users', '', 'Who works with it.', 'And who does not.', '', '### 8.1 Groups ###'],
      ...[
        '- One',
        '- Two',
        '',
        '| Id | User |',
        '|:---|---|',
        '| PER-01 | A \\| B |',
        '',
        '```html',
        '<b>x</b>',
        '```',
      ],
    ].join('\n'),
  );
  assert.deepEqual(
    elementsIn(html).filter((name) => name !== 'div' && name !== 'span'),
    ['h3', 'p', 'h4', 'ul', 'li', 'li', 'table', 'thead', 'tr', 'th', 'th', 'tbody', 'tr', 'td', 'td', 'pre'],
  );
  assert.match(html, /<h3>8\. Users<\/h3>/);
  assert.match(html, /<h4>8\.1 Groups<\/h4>/);
  assert.match(html, /<p>Who works with it\.<br>And who does not\.<\/p>/); // a line break can have a meaning
  assert.match(html, /<td>A \| B<\/td>/);
  assert.match(html, /role="region" aria-label="Table: Id, User"/);
  assert.match(html, /<span class="tag">html<\/span><pre[^>]*>\n&lt;b&gt;x&lt;\/b&gt;<\/pre>/);
});

test('BR-REV-07: lists have up to three levels, keep their numbers, and what is deeper keeps its signs', () => {
  const html = shown(
    [
      ...['- One', '  - Inner', '    1. First', '    2. Second', '      - Too deep'],
      ...['  - Inner again', '- Two', '  goes on'],
    ].join('\n'),
  );
  assert.equal(
    html,
    '<ul><li>One<ul><li>Inner<ol><li value="1">First</li><li value="2">Second<br>- Too deep</li></ol></li><li>Inner again</li></ul></li><li>Two<br>goes on</li></ul>',
  );
  assert.equal(
    shown('3. Three\n\n4. Four\n- Other'),
    '<ol><li value="3">Three</li><li value="4">Four</li></ol><ul><li>Other</li></ul>',
  );
  assert.equal(shown('- One\n\nAfter it'), '<ul><li>One</li></ul><p>After it</p>');
  // A year at the beginning of a line is no list.
  assert.equal(shown('We begin in\n2027. That is late.'), '<p>We begin in<br>2027. That is late.</p>');
  // What would lose a sign, or say nothing to a screen reader, keeps its signs.
  for (const text of ['- - -', '* * *', '2) Two', '007. Bond', '##', '##\u00a0'])
    assert.equal(readIn(shown(text)).trim(), text.trim(), text);
  assert.deepEqual(elementsIn(shown('##')), ['p']);
  assert.equal(shown('* a\n+ b\n-c'), '<ul><li>a</li><li>b<br>-c</li></ul>');
});

test('BR-REV-07: bold and code inside a sentence, also in a cell and a heading, and a sign without its partner stays', () => {
  for (const [text, html] of [
    ['**Must** be `a | b`', '<p><b>Must</b> be <code>a | b</code></p>'],
    ['**use `x` now**', '<p><b>use <code>x</code> now</b></p>'],
    ['`**not bold**`', '<p><code>**not bold**</code></p>'],
    ['2 ** 3 ** 4 and **open', '<p>2 ** 3 ** 4 and **open</p>'],
    ['a `b and ``c``', '<p>a `b and ``c``</p>'],
    ['## **Bold**', '<h3><b>Bold</b></h3>'],
  ])
    assert.equal(shown(text), html);
  assert.match(shown('| **A** |\n| - |\n| `b` |'), /<th scope="col"><b>A<\/b><\/th>.*<td><code>b<\/code><\/td>/s);
});

test('S05-6, BR-REV-07: links, pictures, HTML and everything else are the characters that were saved', () => {
  const text =
    '[x](javascript:alert(1)) ![y](https://x.example/y.png) <img src=x onerror=alert(1)>\n\n> quoted\n\n---\n\n*a* _b_ ~~c~~ \\* &amp;';
  const html = shown(text);
  assert.deepEqual([...new Set(elementsIn(html))], ['p']);
  assert.equal(readIn(html).replace(/\s+/g, ' ').trim(), text.replace(/\s+/g, ' '));
  const hostile = '"><script>x</script>';
  for (const [name, one] of Object.entries({
    heading: `## ${hostile}`,
    item: `- ${hostile}`,
    table: `| ${hostile} |\n| - |\n| ${hostile} |`,
    block: `\`\`\`${hostile}\n${hostile}\n\`\`\``,
    words: `**${hostile}** \`${hostile}\``,
  }))
    assert.doesNotMatch(shown(one), /<script|"">/, name);
});

test('BR-REV-07: a block without an end, rows apart from a table and cells that are too many are still there', () => {
  assert.equal(shown('```\ncode'), '<p>```<br>code</p>');
  assert.equal(shown('| a | b |'), '<p>| a | b |</p>');
  const html = shown('| A |\n| - |\n| 1 | 2 |\n\n| 3 |');
  assert.match(html, /<td>1<\/td><td>2<\/td>/);
  assert.match(html, /<p>\| 3 \|<\/p>/);
  assert.match(shown('```\n\n  x\n```'), /<pre[^>]*>\n\n {2}x<\/pre>/); // also its empty lines and spaces
  assert.match(shown('~~~\na\n~~~'), /<pre[^>]*>\na<\/pre>/);
  assert.equal(shown(''), '');
  assert.equal(shown('\n \n'), '');
});

test('BR-REV-07: a text of 60,000 characters that is made to be slow is read in one pass', () => {
  const most = (part) => part.repeat(Math.ceil(60_000 / part.length)).slice(0, 60_000);
  const parts = [
    ...[
      '**',
      '*',
      '`',
      '**a',
      '**a ',
      '`a',
      '` ',
      '|',
      '| ',
      '|a\n',
      '| a |\n| - |\n',
      '#',
      '# ',
      '# #',
      '\n',
      ' ',
      '\t',
    ],
    ...['- ', '- a\n', '  - a\n', '1. ', '1', '1. a\n\n', '```\n', '~~~', '``` `', '\\', '\\|', '<', 'a'],
  ];
  for (const part of [...parts, `-${' '.repeat(59_000)}x`, `${'- '.repeat(29_000)}x`]) {
    const before = performance.now();
    shown(most(part));
    const time = performance.now() - before;
    assert.ok(time < 1000, `${JSON.stringify(part.slice(0, 20))} took ${Math.round(time)} ms`);
  }
});
