import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasHidden, saysSomething } from '../02_code/packages/text.mjs';

test('characters that nobody can see are found, and names of every language are allowed', () => {
  const hidden = {
    'a new line': 'Ana\nRuiz',
    'a line separator': 'Ana\u2028Ruiz',
    'a zero width space': 'Ana\u200bRuiz',
    'a word joiner': '\u2060',
    'a turn of the direction': 'Ana\u202eRuiz',
    'a soft hyphen': 'Ana\u00adRuiz',
    'a filler letter': '\u3164',
    'a joiner of accents': 'Ana\u034fRuiz',
    'a variation sign': 'Ana\ufe0f Ruiz',
    'a joiner that joins nothing': 'Ana\u200d',
    'a joiner at the beginning': '\u200cAna',
  };
  for (const [name, text] of Object.entries(hidden)) assert.ok(hasHidden(text), name);
  for (const text of ['Zoë Müller', '李雷', "O'Neil-Smith", 'علی\u200cرضا', 'क्\u200dष'])
    assert.ok(!hasHidden(text), text);
});

test('a text says something when it has a letter or a number', () => {
  for (const text of ['Ana', '李', '7']) assert.ok(saysSomething(text));
  for (const text of ['', ' ', '-', '...']) assert.ok(!saysSomething(text));
});
