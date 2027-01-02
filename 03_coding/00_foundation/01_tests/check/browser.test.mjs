import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserCode } from '../../02_code/check/browser.mjs';
import { outdatedTheme } from '../../02_code/theme-files.mjs';
import { folderWith } from '../folder.mjs';

const OURS = '03_coding/00_foundation/02_code/packages/browser/';
const PAGE = '03_coding/04_user-access/02_code/packages/browser/page.mjs';
const problemsOf = (t, content) => browserCode({ root: folderWith(t, content), files: Object.keys(content) });

test('browser code that keeps to the rules is right', (t) => {
  const good = {
    [`${OURS}keep.mjs`]: "import { LocalStoragePreset } from 'lowdb/browser';\nlocalStorage.x = 1;",
    [`${OURS}html.mjs`]: 'element.innerHTML = 1;',
    [`${OURS}tokens.css`]: ':root { --bg: #f6f7f9; }',
    [`${OURS}icon.svg`]: '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#1f5fae"/></svg>',
    [PAGE]:
      'import { html } from \'../../../../00_foundation/02_code/packages/browser/html.mjs\';\nconst a = html`<a href="#/face">${b}</a>`;',
    [PAGE.replace('.mjs', '-2.mjs')]:
      "const one = $('#add');\nconst online = 'yes'; // not localStorage\nArray.from('abc');\nconst text = 'Two caches are full, one from \"Runs\"';",
    [PAGE.replace('.mjs', '.css')]: 'p { color: var(--muted); background: none; }',
    '03_coding/00_foundation/02_code/packages/server.mjs': "import { x } from './pages.mjs';",
  };
  assert.deepEqual(problemsOf(t, good), []);
});

const wrong = [
  ['a second place that stores something', 'localStorage.a = 1;', /AD-12/],
  ['a cookie', "document.cookie = 'a=1';", /AD-12/],
  ['HTML from text', 'element.innerHTML = text;', /S05-6/],
  ['HTML from text in another way', "element.insertAdjacentHTML('x', text);", /S05-6/],
  ['a style in HTML', 'html`<p style="margin: 0">x</p>`;', /S05-7/],
  ['a script in HTML', 'html`<p onclick="x()">x</p>`;', /S05-7/],
  ['text as a script', "eval('x');", /S05-7/],
  ['another address', "fetch('https://example.com/x');", /S11-9/],
  ['another address without the protocol', 'html`<img src="//cdn.example.com/x">`;', /S11-9/],
  ['an own colour', "const colour = '#ff0000';", /S11-2/],
  ['another address on this computer', "fetch('http://localhost:3000/x');", /S11-9/],
  ['a style by script', "element.style.width = '1px';", /S05-7/],
  ['a cookie in another way', 'const { cookie } = document;', /AD-12/],
  ['HTML from text behind a comment', '/* why */ element.innerHTML = text;', /S05-6/],
  ['a package', "import x from 'lowdb';", /ADR-004/],
  ['a part of Node.js', "import x from 'node:fs';", /ADR-004/],
  ['code of the server', "import x from '../server/service.mjs';", /AD-3/],
];
for (const [name, text, expected] of wrong) {
  test(`${name} is found in browser code`, (t) => {
    const problems = problemsOf(t, { [PAGE]: text });
    assert.equal(problems.length, 1, problems.join());
    assert.match(problems[0], expected);
  });
}

test('AD-3: the server uses no browser code, and a page style has no colour of its own', (t) => {
  const server = '03_coding/04_user-access/02_code/packages/server/service.mjs';
  assert.match(problemsOf(t, { [server]: "import x from '../browser/page.mjs';" }).join(), /AD-3/);
  for (const style of ['color: rgb(1 2 3)', 'color: red', 'background: white', 'fill: #abc', 'color: hwb(1 2 3)']) {
    assert.match(problemsOf(t, { [PAGE.replace('.mjs', '.css')]: `p { ${style}; }` }).join(), /S11-2/, style);
  }
});

test('AD-3, BR-REV-07: a page may read a text with the two files of the checks, and these use nothing but each other', (t) => {
  const shared = (name) => `03_coding/00_foundation/02_code/packages/${name}.mjs`;
  const page = `${OURS}page.mjs`;
  const use = (name) => ({ [page]: `import x from '../${name}.mjs';` });
  for (const name of ['tables', 'text']) assert.deepEqual(problemsOf(t, use(name)), [], name);
  assert.match(problemsOf(t, use('chunk-text')).join(), /AD-3/);
  assert.deepEqual(problemsOf(t, { [shared('tables')]: "import x from './text.mjs';" }), []);
  for (const other of ['./chunk-text.mjs', './browser/html.mjs', 'node:fs', 'fastify'])
    assert.match(problemsOf(t, { [shared('tables')]: `import x from '${other}';` }).join(), /AD-3/, other);
});

test('S11-3: a copy of the theme that differs from the mockup is found', (t) => {
  const [mockup, copy] = ['01_mockup/00_foundation/theme/', OURS];
  const both = (text) => ({ 'tokens.css': ':root {}', 'layout.css': text });
  const place = (from, to, forServer = '{\n  "css": ":root {}"\n}\n') =>
    folderWith(t, {
      ...Object.fromEntries(Object.entries(both(from)).map(([name, text]) => [mockup + name, text])),
      ...Object.fromEntries(Object.entries(both(to)).map(([name, text]) => [copy + name, text])),
      [copy.replace('browser/', 'theme-tokens.json')]: forServer,
    });
  assert.deepEqual(outdatedTheme(place('p {}\n.mock { top: 0; }\nb {}', 'p {}\nb {}')), []);
  assert.match(outdatedTheme(place('p {}', 'p {}', { css: '' })).join(), /S11-3.*theme-tokens\.json.*npm run theme/);
  assert.match(outdatedTheme(place('p {}', 'p { top: 0; }')).join(), /S11-3.*layout\.css.*npm run theme/);
});
