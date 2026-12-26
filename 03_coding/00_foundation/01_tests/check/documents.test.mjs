import assert from 'node:assert/strict';
import { test } from 'node:test';
import { earlierApplications, links } from '../../02_code/check/documents.mjs';
import { folderWith } from '../folder.mjs';

const check = (fn, t, files) => fn({ root: folderWith(t, files), files: Object.keys(files) });

test('S12-7: links to files, folders and headings that exist are fine', (t) => {
  const found = check(links, t, {
    'docs/a.md': [
      '# One',
      '## Speed & size',
      '## Speed & size',
      '[b](b.md#two) [self](#one) [again](#speed--size-1) [folder](../docs/) [web](https://example.com)',
      '`[code](no.md)`',
      '```',
      '[code](no.md)',
      '```',
    ].join('\n'),
    'docs/b.md': '# [Two](a.md)\n',
  });
  assert.deepEqual(found, []);
});

test('S12-7: a missing file and a missing heading are reported with file and line', (t) => {
  const found = check(links, t, { 'docs/a.md': '# One\n[x](gone.md)\n[y](#two)\n' });
  assert.equal(found.length, 2);
  assert.match(found[0], /docs\/a\.md:2.*gone\.md/);
  assert.match(found[1], /docs\/a\.md:3.*#two/);
});

test('S12-2: a document that mentions an earlier application is reported, reference material is not', (t) => {
  const name = ['S', 'MD'].join('');
  const found = check(earlierApplications, t, { 'docs/a.md': `one\nlike ${name} did`, 'docs/reference/b.md': name });
  assert.equal(found.length, 1);
  assert.match(found[0], /docs\/a\.md:2/);
});

test('S12-7: every common form of a link is looked at', (t) => {
  const forms = [
    '[x](gone.md "Title")',
    '[x](<gone file.md>)',
    '[x][1]\n\n[1]: gone.md',
    '<a href="gone.md">x</a>',
    '[x](100%.md)',
  ];
  for (const form of forms) assert.equal(check(links, t, { 'docs/a.md': form }).length, 1, form);
});

test('S12-7: capital letters count, because they do on Linux and on GitHub', (t) => {
  assert.equal(check(links, t, { 'docs/a.md': '[x](B.md)', 'docs/b.md': '' }).length, 1);
});

test('S12-2: a capital letter at the start of a sentence makes no difference', (t) => {
  assert.equal(check(earlierApplications, t, { 'docs/a.md': ['Old', 'SIA did this'].join(' ') }).length, 1);
});
