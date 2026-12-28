import assert from 'node:assert/strict';
import { test } from 'node:test';
import { html, show } from '../02_code/packages/browser/html.mjs';

test('S05-6: every value is shown as text, also inside an attribute', () => {
  const name = `<b onclick="x">'&`;
  const safe = '&lt;b onclick=&quot;x&quot;&gt;&#39;&amp;';
  assert.equal(String(html`<i title="${name}">${name}</i>`), `<i title="${safe}">${safe}</i>`);
  assert.equal(String(html`${[html`<b>${1}</b>`, 'a<b', 0]}`), '<b>1</b>a&lt;b0');
  assert.equal(String(html`[${undefined}${null}${false}${true}]`), '[]');
});

test('S05-6: what could bring in HTML or attributes by accident is refused', () => {
  const x = 'x onfocus=alert(1)';
  assert.throws(() => html`<input value=${x}>`, /quotation marks/);
  assert.throws(() => html(['<img>']), /in front of a template/);
  assert.throws(() => html`${{ name: x }}`, /object/);
  const element = {};
  for (const wrong of ['<b>x</b>', undefined, { toString: () => '<b>' }])
    assert.throws(() => show(element, wrong), /template/);
  assert.deepEqual(element, {});
  show(element, html`<b>x</b>`);
  assert.equal(String(element.innerHTML), '<b>x</b>');
});
