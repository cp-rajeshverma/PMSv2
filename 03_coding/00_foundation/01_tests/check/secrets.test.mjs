import assert from 'node:assert/strict';
import { test } from 'node:test';
import { secrets } from '../../02_code/check/secrets.mjs';
import { folderWith } from '../folder.mjs';

const check = (t, files) => secrets({ root: folderWith(t, files), files: Object.keys(files) });
// Put together here, so that the check does not find them in this file.
const planted = [
  ['a model key', ['sk-', 'ant-api03-', 'aB3'.repeat(12)].join('')],
  ['a GitHub key', ['gh', 'p_', 'a1B2'.repeat(9)].join('')],
  ['a cloud key', ['AK', 'IA', 'ABCD1234'.repeat(2)].join('')],
  ['a private key', ['-----BEGIN ', 'PRIVATE KEY-----'].join('')],
  ['a password', ['pass', "word = 'Winter-2026!'"].join('')],
];
for (const [name, text] of planted) {
  test(`S05-8: ${name} is found, and not repeated in the message`, (t) => {
    const found = check(t, { 'a/settings.mjs': `// first line\n${text}\n` });
    assert.equal(found.length, 1);
    assert.match(found[0], /a\/settings\.mjs:2/);
    assert.ok(!found[0].includes(text));
  });
}

test('S05-8: a settings file with secrets does not belong in the repository', (t) => {
  assert.equal(check(t, { 'a/.env': 'PORT=1' }).length, 1);
});

test('names of settings and ordinary text are fine', (t) => {
  const text =
    "const password = process.env.MAIL_PASSWORD;\npassword: { type: string, minLength: 12 }\nlabel: 'New password'\n";
  assert.deepEqual(check(t, { 'a.mjs': text }), []);
});

test('installed tools may show example passwords, but no real keys', (t) => {
  const text = planted.map(([, line]) => line).join('\n');
  const found = check(t, { '.claude/skills/x/guide.md': text });
  assert.equal(found.length, 4);
  assert.ok(!found.join().includes('password'));
});
