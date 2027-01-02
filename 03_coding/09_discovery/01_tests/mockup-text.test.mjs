// The first wall: what a mockup may have (RULE-DIS-34). Tested without the second one, which is in mockup-page.test.mjs and in the
// browsers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALLOWED, codeOf, mockupIn } from '../02_code/sia/server/mockup-text.mjs';
import { hostilePages, STRANGE } from './hostile.mjs';
import { mockupText } from './mockups.mjs';

const problemsOf = (code) => mockupIn(mockupText(code)).problems;
const fine = (code) => assert.deepEqual(problemsOf(code), [], code);
const only = (code, wanted) => {
  const problems = problemsOf(code);
  assert.equal(problems.length, 1, `${code}\n${problems.join('\n') || 'nothing'}`);
  assert.match(problems[0], wanted);
};

test('BR-DIS-12, RULE-DIS-34: every known attack is refused, each for itself, without the second wall', () => {
  for (const [name, code] of Object.entries({ ...hostilePages('https://out.example.net'), ...STRANGE })) {
    assert.ok(problemsOf(code).length > 0, name);
    assert.ok(problemsOf(`<h1>Fine</h1>\n${code}\n<p>Fine</p>`).length > 0, `${name}, in the middle`);
  }
});

test('RULE-DIS-34: everything on the list is allowed, and nothing else', () => {
  fine(`<header><h1>New request</h1><nav><ul><li>One</li><li><strong>Two</strong></li></ul></nav></header>
<section class="card"><h2>Days</h2><h3>a</h3><h4>b</h4><p class="notice ok">Left: <em>12</em> &amp; more, 3 &lt; 4 &gt; 2</p>
<fieldset><legend>When</legend><label for="first">First day</label><input id="first" type="date" value="2027-02-08">
<label class="tick"><input type="checkbox" checked> Half a day</label><label class="tick"><input type="radio" disabled/> No</label></fieldset>
<label>Kind <select size="1"><option value="a" selected>Holiday</option><option>Other</option></select></label>
<label>Words <textarea rows="3" placeholder="Why">Text</textarea></label>
<div class="row two"><button class="main" type="button">Send</button><button disabled>Cancel</button></div></section>
<table><caption>Requests</caption><thead><tr><th scope="col" colspan="2">Day</th></tr></thead><tbody><tr><td rowspan="2">x<br>y</td><td><span class="tag">Open</span></td></tr></tbody></table>
<table><tr><td>Without parts</td></tr></table>
<dl><dt>Left</dt><dd><p>12</p></dd></dl><ol><li>x</li></ol><hr><div class="picture" aria-label="A plan"></div>
<details open><summary>More</summary><p class="hint"><small>x</small></p></details><footer>End</footer>`);
  for (const name of ['article', 'main', 'template', 'custom-part', 'marquee', 'dialog', 'canvas', 'label2'])
    only(`<${name}>x</${name}>`, new RegExp(`^Line 1 of the code has the element "${name}"\\.`));
  for (const name of ['title', 'name', 'tabindex', 'data-x', 'popovertarget', 'contenteditable', 'xmlns:xlink', 'href'])
    only(`<p ${name}="1">x</p>`, new RegExp(`^Line 1 of the code has the attribute "${name}"\\.`));
  for (const type of ALLOWED.types) fine(`<label>x <input type="${type}"></label>`);
  assert.equal(ALLOWED.elements.includes('a'), false);
});

test('RULE-DIS-34: a message names what it is, its line, and what to do', () => {
  only(
    '<h1>x</h1>\n<p>y</p>\n<script>send()</script>',
    /^Line 3 of the code has the element "script"\. A mockup only shows\. Take it out, or ask again\.$/,
  );
  only(
    '<p>\n<a href="/x">y</a></p>',
    /^Line 2 of the code has the element "a"\. .*Where an action leads stands beside the mockup/,
  );
  only('<img src="x">', /^Line 1 of the code has the element "img"\. .*class="picture"/);
  only('<form><p>x</p></form>', /^Line 1 of the code has the element "form"\. /);
  only('<p style="color: red">x</p>', /^Line 1 of the code has the attribute "style"\. .*style/);
  only('<p onclick="x()">x</p>', /^Line 1 of the code has the attribute "onclick"\. A mockup only shows/);
  only('<H1>x</H1>', /^Line 1 of the code has the element "H1"\. Write it in small letters\.$/);
  only('<p class="main big">x</p>', /^Line 1 of the code has the class "big"\. /);
  only('<p>a & b</p>', /^Line 1 of the code has a "&" .*&amp;/);
  only('<p>a &nbsp; b</p>', /^Line 1 of the code has "&nbsp;"\. /);
  only('<input type="password">', /^Line 1 of the code has a field of the type "password"\. /);
  only('<td>x</td>', /^Line 1 of the code has "td" outside of "tr"\./);
  only('<p><div>x</div></p>', /^Line 1 of the code has "div" inside "p"\. /);
  only('<div>\n<p>x</p>', /^"div" in line 1 of the code has no end\. /);
  only('<div><p>x</div>', /^Line 1 of the code ends "div", but "p" is still open\./);
  // What is wrong many times is said once, and very much is cut off.
  assert.deepEqual(problemsOf('<a>x</a>\n<a>y</a>').length, 1);
  const many = problemsOf(Array.from({ length: 40 }, (_, index) => `<x${index}>x</x${index}>`).join('\n'));
  assert.deepEqual([many.length, many.at(-1)], [9, 'The code has 32 more problems like these.']);
});

test('RULE-DIS-34: a text has exactly one code block with something in it', () => {
  const said = (text) => mockupIn(text).problems;
  assert.match(said('Only a sentence.\n').join(), /^There is no code block\. /);
  assert.match(said('A sentence.\n\n```html\n\n```\n').join(), /^The code block is empty\. /);
  assert.match(said('```html\n<p>x</p>\n').join(), /^The code block has no end\. /);
  assert.match(
    said('```html\n<p>x</p>\n```\n\n```html\n<p>y</p>\n```\n').join(),
    /^There is more than one code block\. /,
  );
  assert.match(said('```html\n<textarea>\n```\n</textarea>\n```\n').join(), /^There is more than one code block\. /);
  assert.match(said('```html\n<p>x</p>\n~~~\n```\n').join(), /^There is more than one code block\. /);
  assert.match(said('```js\n<p>x</p>\n```\n').join(), /^The code block has to begin with ```html/);
  assert.equal(codeOf('A sentence.\n\n```html\n<p>x</p>\n<p>y</p>\n```\n'), '<p>x</p>\n<p>y</p>');
  assert.equal(codeOf('Only a sentence.\n'), undefined);
});

test('RULE-DIS-37: the words of a mockup are found wherever a person sees them, also in values', () => {
  const found = mockupIn(
    mockupText(`<h1>New &amp; <strong>old</strong> request</h1><label>First
day <input value="Meera" placeholder="Name"></label><button aria-label="Close it">x</button>`),
  );
  for (const word of ['new & old request', 'First day', 'meera', 'NAME', 'Close it']) assert.ok(found.says(word), word);
  for (const word of ['First da', 'day Meera Shah', 'ld request']) assert.equal(found.says(word), false, word);
});

test('a field needs a label that says something, around it, by its id or as aria-label', () => {
  const unnamed = (code) => mockupIn(mockupText(code)).unnamed;
  assert.deepEqual(
    unnamed(
      '<label>Day <input></label><label for="a">Who</label><select id="a"></select><textarea aria-label="Why"></textarea>',
    ),
    [],
  );
  assert.deepEqual(
    unnamed('<label><input></label>\n<p>Day</p><textarea></textarea><label for="b">x</label><select></select>'),
    [
      { element: 'input', line: 1 },
      { element: 'textarea', line: 2 },
      { element: 'select', line: 2 },
    ],
  );
});

test('a letter whose small form has two signs moves nothing, and what the reader says about the rest stays right', () => {
  fine('<p>İstanbul İİİ</p><label>Note <textarea rows="3">İ &amp; x</textarea></label><p>y</p>');
  only('<textarea>İİ</textarea>\n<b>x</b>', /^Line 2 of the code has the element "b"\./);
  // What is inside a text field is text, up to its own end.
  assert.deepEqual(
    problemsOf('<label>x <textarea>a</textareax></textarea></label>').map((one) => one.slice(0, 27)),
    ['Line 1 of the code has a "<', 'Line 1 of the code has a ">'],
  );
});

test('RULE-DIS-37: a value that nobody sees is no field and no action of the mockup', () => {
  const { says } = mockupIn(
    mockupText(
      '<p value="First day">x</p><input type="checkbox" value="Close" aria-label="q"><p placeholder="Who">y</p>',
    ),
  );
  for (const word of ['First day', 'Close', 'Who']) assert.equal(says(word), false, word);
});

test('a label counts only for the field that a browser connects with it', () => {
  const unnamed = (code) => mockupIn(mockupText(code)).unnamed.length;
  assert.equal(unnamed('<label for="other">Name <input></label>'), 1);
  assert.equal(unnamed('<label for="a">Name <input id="a"></label>'), 0);
  assert.equal(unnamed('<label>Both <input><input></label>'), 1);
  assert.equal(unnamed('<label for="a">Name</label><input id="a"><input id="a">'), 1);
});

test('S07-1: a very long or nested text is read in one pass', () => {
  const begun = performance.now();
  for (const code of [
    '<div>'.repeat(12_000),
    '<'.repeat(60_000),
    `<p ${'a '.repeat(30_000)}`,
    '&'.repeat(60_000),
    `<p class="${'x '.repeat(29_000)}">`,
    ' '.repeat(60_000),
    '<!--'.repeat(15_000),
    '</'.repeat(30_000),
    `${'<textarea></textarea>'.repeat(9_500)}<b>`,
  ])
    assert.ok(mockupIn(mockupText(code)).problems.length > 0);
  const time = performance.now() - begun;
  assert.ok(time < 1000, `${time} ms`);
});
