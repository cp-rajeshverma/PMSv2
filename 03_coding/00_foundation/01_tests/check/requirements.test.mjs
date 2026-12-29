import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requirements } from '../../02_code/check/requirements.mjs';
import { folderWith } from '../folder.mjs';

const BRD = '01_mockup/01_shop/02_brd/BRD.md';
const TESTS = '03_coding/01_shop/01_tests/shop.test.mjs';
// Put together, so that this file does not have tests for ids that exist nowhere.
const [BR, RULE] = ['BR-SHO-01', 'RULE-SHO-01'];
const TEXT = `| Id | Requirement |\n|---|---|\n| ${BR} | **Many:** x |\n\n- **${RULE} — Title:** x\r\n`;
const named = (...ids) => ids.map((id) => `test('${id}: it works', () => {});`).join('\n');
const check = (t, files, complete = ['01_shop']) =>
  requirements({ root: folderWith(t, files), files: Object.keys(files), complete });

test('S09-2: every requirement and every rule with a test is right, in every way to write a test', (t) => {
  assert.deepEqual(check(t, { [BRD]: TEXT, [TESTS]: named(`${BR}, S03-8, ${RULE}`) }), []);
  const list = `const tests = [\n  [\n    'S03-8, ${BR}: a page',\n    run,\n  ],\n  ['${RULE}: another', run],\n];`;
  assert.deepEqual(check(t, { [BRD]: TEXT, [TESTS]: list }), []);
  const long = `test(\n  \`${BR}, ${RULE}: a long name\`, run);`;
  assert.deepEqual(check(t, { [BRD]: TEXT, [TESTS]: long }), []);
});

test('S09-2: an id without a test is named, also when a test only mentions it', (t) => {
  const mentions = [
    `// ${RULE}: a comment`,
    `test('${BR}: not a word about ${RULE}: here', () => {`,
    `  assert.equal(code, '${RULE}');`,
    '});',
    `test.skip('${RULE}: later', () => {});`,
    `// test('${RULE}: switched off', () => {});`,
    `test('${RULE}: switched off', { skip: true }, () => {});`,
    `test('${RULE}: not ready', { concurrency: 1, todo: 'x' }, () => {});`,
    `test('${RULE}: without a body');`,
    `  assert.ok(\n    isRight,\n    '${RULE}: only a message',\n  );`,
    `test('${RULE} to RULE-SHO-03: nobody sees which', () => {});`,
  ].join('\n');
  assert.deepEqual(check(t, { [BRD]: TEXT, [TESTS]: mentions }), [
    `S09-2 ${RULE} of 01_shop has no test with this id in its name`,
  ]);
  assert.equal(check(t, { [BRD]: TEXT, '03_coding/01_shop/02_code/a.mjs': named(BR) }).length, 2);
});

test('S09-2: a test counts only in a file that runs, or that such a file uses', (t) => {
  const folder = '03_coding/01_shop/01_tests';
  const pages = {
    [`${folder}/pages.mjs`]: `import { more } from './more.mjs';\n${named(BR)}`,
    [`${folder}/more.mjs`]: named(RULE),
  };
  assert.equal(check(t, { [BRD]: TEXT, ...pages }).length, 2);
  const run = { [`${folder}/pages-edge.browser-test.mjs`]: "import { run } from './pages.mjs';\nawait run();" };
  assert.deepEqual(check(t, { [BRD]: TEXT, ...pages, ...run }), []);
});

test('S09-2: a capability that is not complete may wait, and a test for an id that does not exist is named', (t) => {
  const files = { [BRD]: TEXT, [TESTS]: named(BR) };
  assert.deepEqual(check(t, files, []), []);
  assert.deepEqual(check(t, { ...files, [TESTS]: named('BR-SHO-10') }, []), [
    `S09-2 ${TESTS} has a test for BR-SHO-10, which is in no BRD`,
  ]);
});

test('S09-2: a complete capability whose requirements are not found is no silent yes', (t) => {
  assert.deepEqual(check(t, { [BRD]: 'Nothing here\n', [TESTS]: '' }), [
    'S09-2 no requirements were found for 01_shop',
  ]);
});
