// The second wall in a real browser (BR-DIS-12, RULE-DIS-35). First alone, with a small server that shows code nobody checked. Then in SIA, with a
// text that got into the database past the first wall. One file for each browser uses it.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserTests, CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { mockupPage } from '../02_code/sia/server/mockup-page.mjs';
import { ALLOWED } from '../02_code/sia/server/mockup-text.mjs';
import { hostilePages } from './hostile.mjs';
import { JOURNEYS, journeySiteOf, mockupCode, mockupText } from './journey-site.mjs';

let browser;
let pages;
/** Everything that an attack could do has begun by then: in the unprotected page it takes less than a tenth of it. */
const LONG_ENOUGH = 2000;
const LOOK = { theme: 'light', palette: 'blue' };

/** A server of a test. answer(path): { html, headers }. Gives its address, and what was asked for. */
async function serving(t, answer) {
  const asked = [];
  const server = createServer(({ url, headers, method }, response) => {
    if (url !== '/favicon.ico') asked.push({ method, path: url, cookie: headers.cookie });
    const { html = '', headers: own = {}, status = 200 } = answer(url) ?? { status: 404 };
    response.writeHead(status, {
      'content-type': 'text/html; charset=utf-8',
      'access-control-allow-origin': '*',
      ...own,
    });
    response.end(html);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { address: `http://127.0.0.1:${server.address().port}`, asked };
}

/**
 * outside: the server that must never be asked. The other one has: /frames/<kind>, a page with one frame for each attack, and /one/<kind>/<number>, the
 * attack. kind: wall, as SIA sends it, or open, without any protection.
 */
async function attacked(t) {
  const outside = await serving(t, () => ({ html: 'x' }));
  const attacks = Object.values(hostilePages(outside.address));
  const pageOf = { wall: (code) => mockupPage({ screen: 'SCR-01', code, ...LOOK }), open: (html) => ({ html }) };
  const inside = await serving(t, (path) => {
    const [, what, kind, number] = path.split('/');
    if (what === 'one') return pageOf[kind](attacks[Number(number)]);
    if (what !== 'frames') return undefined;
    const frames = attacks.map((_code, index) => `<iframe src="/one/${kind}/${index}"></iframe>`).join('');
    return { html: `<title>SIA</title><h1>SIA</h1>${frames}`, headers: { 'set-cookie': 'session=secret; Path=/' } };
  });
  const page = await browser.newPage(t);
  return { ...page, outside, inside, attacks };
}

const tests = [
  [
    'BR-DIS-12, RULE-DIS-35: with the second wall alone no attack gets anything out or changes the page around it, and without it the same attacks do',
    async (t) => {
      const { open, read, outside, inside, attacks } = await attacked(t);
      await open(`${inside.address}/frames/wall`);
      await sleep(LONG_ENOUGH);
      assert.equal(inside.asked.filter(({ path }) => path.startsWith('/one/wall/')).length, attacks.length);
      assert.deepEqual(outside.asked, []);
      assert.equal(await read('document.title'), 'SIA');
      // Otherwise this test would prove nothing.
      await open(`${inside.address}/frames/open`);
      await sleep(LONG_ENOUGH);
      const paths = new Set(outside.asked.map(({ path }) => path));
      for (const path of [
        '/script',
        '/onerror',
        '/import.css',
        '/style.png',
        '/frame',
        '/object',
        '/refresh',
        '/base.png',
        '/toggle',
        '/end',
      ])
        assert.ok(paths.has(path), `${path} did not get out: ${[...paths].join(' ')}`);
      assert.ok(paths.size >= 25, [...paths].join(' '));
      assert.equal(await read('document.title'), 'taken');
    },
  ],
  [
    'RULE-DIS-35: it holds also when somebody opens the address without a frame, and a click on a form or a link out of the frame does nothing',
    async (t) => {
      const { open, read, outside, inside, attacks, show, clickAt, size } = await attacked(t);
      const numberOf = (part) => attacks.findIndex((code) => code.includes(part));
      for (const part of ['/script', '/refresh', '/end', '/import.css', '/picture.png', '/toggle']) {
        await show(`${inside.address}/one/wall/${numberOf(part)}`);
        await sleep(300);
      }
      assert.deepEqual(outside.asked, []);
      await show(`${inside.address}/frames/wall`); // a page that a test can ask something
      await size(1000, 700);
      await open(`${inside.address}/frames/wall`);
      // Only one frame, which has the whole window.
      for (const part of ['/form"', '/formaction', '/top']) {
        const address = `/one/wall/${numberOf(part)}`;
        await read(
          `new Promise((done) => { const one = document.createElement('iframe'); one.onload = () => done(true); one.src = '${address}'; one.width = 900; one.height = 300; document.body.replaceChildren(one); })`,
        );
        // Over the first lines, where its field, button or link is.
        for (let x = 20; x < 420; x += 40) for (const y of [30, 45, 70]) await clickAt(x, y);
        await sleep(200);
        assert.equal(await read('location.pathname'), '/frames/wall', part);
      }
      assert.deepEqual(outside.asked, []);
    },
  ],
  [
    'BR-DIS-12, RULE-DIS-34, RULE-DIS-35: in SIA an attack that got into the database past the first wall is shown, and does nothing with the session of the person',
    async (t) => {
      const outside = await serving(t, () => ({ html: 'x' }));
      const all = Object.values(hostilePages(outside.address)).filter((code) => !code.startsWith('</body>'));
      const place = await journeySiteOf(t, {
        ...{ browser, pages, drafted: ['PLAN', 'UJ-01'] },
        async before({ mockupAs, database }) {
          await mockupAs(2, 'SCR-01');
          const text = mockupText(`${mockupCode('Attacked')}\n${all.join('\n')}`);
          database.housekeeping((change) =>
            change.run("UPDATE chunk_text SET text = ? WHERE text LIKE '%```html%'", [text]),
          );
        },
      });
      const { goOn, insideFrames, until, text, read } = place;
      await goOn(`${JOURNEYS}/SCR-01`, 'Mockup SCR-01: My requests');
      await until("document.querySelector('iframe') !== null");
      const shown = async () => (await insideFrames()).some((html) => html.includes('<h1>Attacked</h1>'));
      const end = Date.now() + 20_000;
      while (!(await shown())) {
        assert.ok(Date.now() < end, 'the frame never showed the mockup');
        await sleep(100);
      }
      await sleep(LONG_ENOUGH);
      assert.deepEqual(outside.asked, []);
      assert.equal(await text('h1'), 'Mockup SCR-01: My requests');
      assert.equal(await read('document.title.startsWith("Mockup SCR-01")'), true);
      // The same page stays signed in, and the server was asked only for the frame.
      await goOn(JOURNEYS, 'Journeys and screens');
    },
  ],
  [
    'RULE-DIS-33, S09-6, S11-2: a mockup with everything that is allowed can be read in each of the eight looks, wide and as on a phone',
    async (t) => {
      const code = `${mockupCode('Everything')}<h2>Section</h2><h3>Part</h3><h4>Small part</h4><p>Words <strong>strong</strong> <em>other</em> <small>small</small></p>
<p class="hint">A hint</p><p class="notice">A message</p>${['ok', 'warn', 'bad'].map((one) => `<p class="notice ${one}">Message ${one}</p><span class="tag ${one}">${one}</span>`).join('')}
<fieldset><legend>Kind</legend>${ALLOWED.types.map((type) => `<label${['checkbox', 'radio'].includes(type) ? ' class="tick"' : ''}>${type} <input type="${type}"></label>`).join('')}</fieldset>
<textarea rows="2" aria-label="Words">Words</textarea><button disabled>Off</button><div class="two"><div class="card">One</div><div class="card">Two</div></div>
<table><caption>Requests</caption><thead><tr><th scope="col">Day</th><th scope="col">State</th></tr></thead><tbody><tr><td>${'W'.repeat(60)}</td><td>Open</td></tr></tbody></table>
<dl><dt>Left</dt><dd>12</dd></dl><ul><li>x</li></ul><hr><div class="picture" aria-label="A plan"></div><details open><summary>More</summary><p>x</p></details>`;
      const looks = ['light', 'dark'].flatMap((theme) =>
        ['blue', 'teal', 'plum', 'slate'].map((palette) => ({ theme, palette })),
      );
      // Without the wall, because a test cannot calculate in a page whose scripts are off. The style is the same.
      const { address } = await serving(
        t,
        (path) =>
          looks[Number(path.slice(1))] && {
            html: mockupPage({ screen: 'SCR-01', code, ...looks[Number(path.slice(1))] }).html,
          },
      );
      const { open, read, size } = await browser.newPage(t);
      for (const [index, look] of looks.entries()) {
        await size(1000);
        await open(`${address}/${index}`);
        const contrast = await read(CONTRAST);
        assert.ok(contrast >= 4.5, `${JSON.stringify(look)} ${contrast}`);
        for (const width of [1000, 390]) {
          await size(width);
          assert.equal(await read(FITS), true, `${JSON.stringify(look)} ${width}`);
        }
      }
    },
  ],
];

/** name: Edge or Chrome. */
export const wallTests = (name) =>
  browserTests(name, tests, (parts) => {
    ({ browser, pages } = parts);
  });
