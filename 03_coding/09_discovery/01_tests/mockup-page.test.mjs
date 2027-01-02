// The second wall: how a mockup is shown (RULE-DIS-35). Tested without the first one: these pages get code that nobody checked. What a
// browser does with it is in mockup-walls.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { mockupPage, problemPage } from '../02_code/sia/server/mockup-page.mjs';
import { hostilePages } from './hostile.mjs';

const styleIn = (html) => /<style>(.*?)<\/style>/s.exec(html)[1];
const LOOK = { theme: 'light', palette: 'blue' };

test('BR-DIS-12, RULE-DIS-35: the headers are exactly those of the design, for every page and every error, whatever the code is', () => {
  const pages = [
    ...Object.values(hostilePages('https://out.example.net')).map((code) =>
      mockupPage({ screen: 'SCR-01', code, ...LOOK }),
    ),
    mockupPage({ screen: 'SCR-01', code: '<p>x</p>', theme: 'dark', palette: 'plum' }),
    problemPage({ message: 'Nothing is here.', ...LOOK }),
  ];
  for (const { html, headers } of pages) {
    const hash = createHash('sha256').update(styleIn(html)).digest('base64');
    assert.deepEqual(headers, {
      'Content-Security-Policy': `sandbox; default-src 'none'; style-src 'sha256-${hash}'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'no-store',
    });
  }
});

test('the code stands in a whole page with the style of SIA, and light, dark and colours come as words of the address', () => {
  const { html } = mockupPage({ screen: 'SCR-02', code: '<h1>New request</h1>', theme: 'dark', palette: 'teal' });
  assert.ok(html.startsWith('<!doctype html>\n<html lang="en" data-theme="dark" data-palette="teal">'));
  assert.match(html, /<title>Mockup of SCR-02<\/title>/);
  assert.ok(html.includes('<body>\n<h1>New request</h1>\n</body>'));
  const style = styleIn(html);
  for (const part of ['--accent', '[data-theme="dark"]', '[data-palette="teal"]', '.picture', 'button.main'])
    assert.ok(style.includes(part), part);
  assert.ok(!/url\(|@import|<|http/.test(style));
  // S11-2: every colour is one of the theme.
  assert.doesNotMatch(style.slice(style.indexOf('body {')), /#[0-9a-f]{3,8}\b|rgba?\(/i);
});

test('S05-6: what went wrong is shown as text, and a wrong look becomes the usual one', () => {
  const { html } = problemPage({
    message: 'No <script>x</script> "here"',
    theme: '"><script>',
    palette: ['blue', 'x'],
  });
  assert.ok(html.includes('No &lt;script&gt;x&lt;/script&gt; &quot;here&quot;'));
  assert.ok(!html.includes('<script'));
  assert.match(html, /data-theme="light" data-palette="blue"/);
});
