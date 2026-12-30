import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanText, hasHidden, saysSomething, withoutHidden } from '../02_code/packages/text.mjs';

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

test('a text of several lines keeps its lines, and loses spaces at the ends and what nobody can see', () => {
  const cases = {
    '  One \t\r\n\r\n  Two\u2028Three\u00ad \n ': 'One\n\n  Two\nThree',
    'a\tb\rc\u0085d': 'a b\nc\nd',
    'Cafe\u0301': 'Caf\u00e9',
    ' \n\t ': '',
  };
  for (const [given, wanted] of Object.entries(cases)) assert.equal(cleanText(given), wanted, JSON.stringify(given));
  for (const wanted of Object.values(cases)) assert.equal(cleanText(wanted), wanted); // cleaning twice changes nothing
});

test('characters that nobody can see are taken out, and lines, emoji and joined letters stay', () => {
  const cases = {
    'Ana\nRuiz\n': 'Ana\nRuiz\n',
    'or\u00adder': 'order',
    '\u202eabc\u202c\u2066d\u2069': 'abcd',
    'a\u{e0061}\u{e0062}b': 'ab', // letters that only a program reads
    'a\u200d b\u200c': 'a b',
    'علی\u200cرضا क्\u200dष': 'علی\u200cرضا क्\u200dष',
    '👨‍👩‍👧 ❤️ 1️⃣ 🏴󠁧󠁢󠁥󠁮󠁧󠁿 🇮🇳': '👨‍👩‍👧 ❤️ 1️⃣ 🏴󠁧󠁢󠁥󠁮󠁧󠁿 🇮🇳',
    '❤️\u200b\u00ad!': '❤️!',
    'B\ud800': 'B',
  };
  for (const [given, wanted] of Object.entries(cases))
    assert.equal(withoutHidden(given), wanted, JSON.stringify(given));
});
