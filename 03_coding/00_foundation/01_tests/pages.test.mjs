// What the server sends to browsers, and to whom.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { createLog } from '../02_code/packages/log.mjs';
import { readPages } from '../02_code/packages/pages.mjs';
import { Refusal } from '../02_code/packages/refusal.mjs';
import { createServer } from '../02_code/packages/server.mjs';
import { buildPages } from '../02_code/pages.mjs';
import { folderWith } from './folder.mjs';

const CODING = resolve(import.meta.dirname, '../..');
const IN = 'a=1'; // the cookie of somebody who is signed in

/** The real pages of SIA, on a server where one cookie is signed in. */
function place(t, { check, folder, apis, features } = {}) {
  const target = folder ?? join(folderWith(t, {}), 'pages');
  if (!folder) buildPages({ coding: CODING, app: 'sia', target });
  const asked = [];
  const isIn = ({ cookie, unattended }, feature) => {
    asked.push({ unattended, feature });
    if (cookie !== IN) throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
    return { id: 1, name: 'Ana', role: 'Own account' };
  };
  const server = createServer({
    ...{ log: createLog({ write() {}, now: () => new Date() }), health: {}, address: 'https://sia.example.com' },
    ...{ check: check ?? isIn, pages: readPages(target), apis, features },
  });
  t.after(() => server.close());
  const get = (url, cookie) => server.inject({ url, headers: cookie ? { cookie } : {} });
  return { target, get, asked, server };
}
const scriptIn = ({ body }) => /<script type="module" src="([^"]+)"/.exec(body)[1];

test('AD-3: before sign-in the server gives the small script, and the application only with a session', async (t) => {
  const { get, target, asked, server } = place(t);
  const [outside, inside] = [await get('/'), await get('/', IN)];
  assert.deepEqual([outside.statusCode, inside.statusCode], [200, 200]);
  const [signIn, application] = [outside, inside].map(scriptIn);
  assert.match(signIn, /^\/assets\/sign-in-\w+\.js$/);
  assert.match(application, /^\/assets\/application\/application-\w+\.js$/);
  assert.equal((await get(signIn)).statusCode, 200);
  assert.equal((await get(application)).statusCode, 401);
  assert.equal((await server.inject({ method: 'HEAD', url: application })).statusCode, 401);
  assert.match((await get(application, IN)).body, /sign-out-elsewhere/);
  // Nothing in the open part comes from the application.
  const open = readdirSync(join(target, 'assets'), { withFileTypes: true }).filter((entry) => entry.isFile());
  for (const { name } of open) {
    const text = readFileSync(join(target, 'assets', name), 'utf8');
    assert.ok(!text.includes('sign-out-elsewhere'), name);
  }
  assert.ok(asked.every(({ feature, unattended }) => feature === 'signed_in' && unattended === false));
});

test('a link that works once always leads to the pages for signing in, also with additions', async (t) => {
  const { get } = place(t);
  for (const url of ['/link', '/link?utm_source=mail&x=1&x=2']) {
    const answer = await get(url, IN);
    assert.equal(answer.statusCode, 200);
    assert.match(scriptIn(answer), /sign-in/);
  }
  assert.equal((await get('/?from=mail')).statusCode, 200);
});

test('S05-7: a page allows only scripts and styles of the application itself, and nobody may put it into a frame', async (t) => {
  const { get } = place(t);
  for (const answer of [await get('/'), await get('/', IN), await get('/link')]) {
    const { headers } = answer;
    assert.equal(
      headers['content-security-policy'],
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'none'; " +
        "base-uri 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types pages",
    );
    assert.equal(headers['cross-origin-opener-policy'], 'same-origin');
    assert.equal(headers['cache-control'], 'no-store');
    assert.equal(headers['referrer-policy'], 'no-referrer');
    assert.equal(headers['content-type'], 'text/html; charset=utf-8');
    assert.ok(!/<style|style=|\son\w+=|<script>/.test(answer.body));
  }
});

test('BR-DIS-12, S05-7: only the application, and only where a module shows a page in a frame, may have a frame of its own server', async (t) => {
  const contract = {
    source: 'test',
    operations: {
      readPage: {
        ...{ method: 'GET', address: '/api/v1/page', feature: 'signed_in', status: 200, page: true },
        ...{ path: { type: 'object' }, query: { type: 'object' } },
      },
    },
  };
  const page = () => ({ html: '', headers: {} });
  const { get } = place(t, { apis: [{ contract, handlers: { readPage: { answer: page, problem: page } } }] });
  const policy = async (url, cookie) => (await get(url, cookie)).headers['content-security-policy'];
  const usual = await policy('/');
  assert.ok(!usual.includes('frame-src'));
  assert.equal(await policy('/', IN), `${usual}; frame-src 'self'`);
  assert.equal(await policy('/link', IN), usual);
});

test('files may be kept for a year because a new content has a new name, and the application is asked for each time', async (t) => {
  const { get, server } = place(t);
  const page = await get('/');
  const styles = /href="([^"]+\.css)"/.exec(page.body)[1];
  const icon = /href="([^"]+\.svg)"/.exec(page.body)[1];
  const kinds = { [scriptIn(page)]: 'text/javascript', [styles]: 'text/css', [icon]: 'image/svg+xml' };
  for (const [url, type] of Object.entries(kinds)) {
    const { statusCode, headers } = await get(url);
    assert.equal(statusCode, 200, url);
    assert.ok(headers['content-type'].startsWith(type), url);
    assert.equal(headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal(headers['x-content-type-options'], 'nosniff');
  }
  const application = await get(scriptIn(await get('/', IN)), IN);
  assert.equal(application.headers['cache-control'], 'private, no-cache');
  const { etag } = application.headers;
  const url = scriptIn(await get('/', IN));
  const again = (cookie) => server.inject({ url, headers: { 'if-none-match': etag, cookie } });
  const kept = await again(IN);
  assert.deepEqual([kept.statusCode, kept.body], [304, '']);
  assert.equal((await again('a=2')).statusCode, 401); // after signing out it is not taken from the browser either
});

test('other addresses give nothing, also not files beside the pages', async (t) => {
  const { get } = place(t);
  const names = ['x.js', '..%2fsign-in.html', '..%2f..%2fpages.mjs', 'application', 'constructor', '__proto__'];
  for (const name of names) {
    for (const folder of ['/assets/', '/assets/application/']) {
      assert.equal((await get(`${folder}${name}`, IN)).statusCode, 404, folder + name);
    }
  }
  assert.equal((await get('/licences.txt')).statusCode, 404);
});

test('S02-6: an error of the check is not "not signed in"', async (t) => {
  for (const [error, status] of [
    [new Error('The disk is full'), 500],
    [new Refusal(503, 'not_available', 'Try again.'), 503],
  ]) {
    const { get } = place(t, {
      check: () => {
        throw error;
      },
    });
    assert.equal((await get('/')).statusCode, status);
  }
});

test('without the built pages the API works', async (t) => {
  assert.equal(readPages(join(folderWith(t, {}), 'pages')), undefined);
  const { server } = place(t, { folder: folderWith(t, {}) });
  assert.equal((await server.inject('/health')).statusCode, 200);
  assert.equal((await server.inject('/')).statusCode, 404);
});

test('AD-3, S07-5: scripts are small, without source maps and comments, and the licences go along', (t) => {
  const { target } = place(t);
  const files = readdirSync(target, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  // The application is in parts: the frame, what its parts share, and the pages of a capability that come later.
  const parts = readdirSync(join(target, 'assets/application'));
  assert.ok(parts.some((name) => name.startsWith('application-')) && parts.some((name) => name.startsWith('later-')));
  const names = files.filter(({ name }) => !/^(?:chunk|later)-/.test(name)).map(({ name }) => name);
  assert.deepEqual(names.map((name) => name.replace(/-\w{8}\./, '.')).sort(), [
    ...[
      'application.html',
      'application.js',
      'failed.html',
      'first.js',
      'icon.svg',
      'licences.txt',
      'not-found.html',
      'sign-in.html',
      'sign-in.js',
      'theme.css',
    ],
  ]);
  for (const { name, parentPath } of files.filter((entry) => /\.(js|css)$/.test(entry.name))) {
    const text = readFileSync(join(parentPath, name), 'utf8');
    // The build itself refuses a page with more than 200 KB. The vision canvas brought this script above 100.
    assert.ok(text.length < 200_000 && !/sourceMapping|\/\*/.test(text), name);
    // Only parts beside it. Words for people can end with "from" too, so it counts only behind "import" or "export".
    const IMPORT = /\b(?:(?:import|export)\b[^"'`;()]*\bfrom|import\s*\(?)\s*"([^"]+)"/g;
    const imports = [...text.matchAll(IMPORT)].map(([, from]) => from);
    assert.ok(imports.length > 0 || !/^(?:application|later)-/.test(name), name); // otherwise this looks for nothing
    assert.ok(
      imports.every((from) => /^\.\/(?:chunk|later)-\w{8}\.js$/.test(from)),
      `${name} ${imports}`,
    );
  }
  const licences = readFileSync(join(target, 'licences.txt'), 'utf8');
  assert.match(licences, /^lowdb\n\nMIT License/);
});

const SOURCE = '00_foundation/02_code/';
/** A small application of its own. */
const small = (t, more = {}) =>
  folderWith(t, {
    [`${SOURCE}sia/browser/sign-in.mjs`]: '',
    [`${SOURCE}sia/browser/application.mjs`]: '',
    [`${SOURCE}sia/browser/icon.svg`]: '<svg/>',
    [`${SOURCE}packages/browser/first.mjs`]: '',
    [`${SOURCE}packages/browser/theme.css`]: 'p { margin: 0; }',
    ...more,
  });

test('AD-3: the build refuses code of the application in the script that everybody gets', (t) => {
  const page = '04_user-access/02_code/packages/browser/';
  const make = (from) => {
    const signIn = { [`${SOURCE}sia/browser/sign-in.mjs`]: `import '../../../../${page}${from}';` };
    const coding = small(t, { ...signIn, [`${page}${from}`]: 'console.log(1);' });
    return () => buildPages({ coding, app: 'sia', target: join(coding, 'out') });
  };
  assert.throws(make('people.mjs'), /AD-3.*people\.mjs/);
  make('sign-in/page.mjs')();
});

test('a package without a licence stops the build, and one inside another package has its own', (t) => {
  const inside = 'node_modules/one/node_modules/two/';
  const files = {
    [`${SOURCE}sia/browser/sign-in.mjs`]: "import 'one';",
    'node_modules/one/package.json': { name: 'one', main: 'index.js' },
    'node_modules/one/index.js': "require('two');",
    'node_modules/one/LICENSE.md': 'licence of one',
    [`${inside}package.json`]: { name: 'two', main: 'index.js' },
    [`${inside}index.js`]: 'console.log(2);',
  };
  const without = small(t, files);
  assert.throws(() => buildPages({ coding: without, app: 'sia', target: join(without, 'out') }), /two .*no licence/);
  const coding = small(t, { ...files, [`${inside}LICENCE`]: 'licence of two' });
  buildPages({ coding, app: 'sia', target: join(coding, 'out') });
  assert.match(readFileSync(join(coding, 'out/licences.txt'), 'utf8'), /licence of one.*licence of two/s);
});

test('S05-7: every answer has headers that protect it, also when no route was reached', async (t) => {
  const { get } = place(t);
  for (const url of ['/health', '/nothing', '/%', '/assets/x.js', `/assets/${'x'.repeat(5000)}`]) {
    const { headers } = await get(url);
    assert.equal(headers['x-content-type-options'], 'nosniff', url);
    assert.equal(headers['cache-control'], 'no-store', url);
    assert.equal(headers['content-security-policy'], "default-src 'none'; frame-ancestors 'none'", url);
  }
});

test('a build with less files removes the earlier ones, and too much script stops it', (t) => {
  const { target } = place(t);
  writeFileSync(join(target, 'assets/old.js'), '');
  buildPages({ coding: CODING, app: 'sia', target });
  assert.ok(!readdirSync(join(target, 'assets')).includes('old.js'));

  const large = `console.log('${'x'.repeat(210_000)}');`;
  const coding = small(t, { [`${SOURCE}sia/browser/sign-in.mjs`]: large });
  mkdirSync(join(coding, 'out'));
  assert.throws(() => buildPages({ coding, app: 'sia', target: join(coding, 'out') }), /S07-5 sign-in/);

  // Of the parts that come later only the largest counts, together with the frame and what it shares with that part.
  const page = '01_project/02_code/sia/browser/';
  const partsOf = (...sizes) => {
    const text = sizes.map((_size, index) => `import('../../../../${page}part${index}.mjs');`).join('\n');
    const files = sizes.map((size, index) => [
      `${page}part${index}.mjs`,
      `import { shared } from './shared.mjs'; console.log(shared, '${'x'.repeat(size)}');`,
    ]);
    const shared = `export const shared = '${'y'.repeat(50_000)}';`;
    const all = { ...Object.fromEntries(files), [`${page}shared.mjs`]: shared };
    const coding = small(t, { ...all, [`${SOURCE}sia/browser/application.mjs`]: text });
    return () => buildPages({ coding, app: 'sia', target: join(coding, 'out') });
  };
  partsOf(140_000, 140_000)();
  assert.throws(partsOf(1000, 151_000), /S07-5 application/);
});

test('somebody who opens a wrong address gets a page, and a script gets the format of all errors', async (t) => {
  const { server } = place(t);
  const open = (url, more) =>
    server.inject({ url, headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }, ...more });
  for (const url of ['/abc', '/%', '/link/x']) {
    const { statusCode, headers, body } = await open(url);
    assert.equal(statusCode, 404, url);
    assert.match(body, /This page does not exist.*href="\/"/s);
    assert.match(headers['content-type'], /^text\/html/);
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.match(headers['content-security-policy'], /script-src 'self'/);
    assert.equal(headers['cache-control'], 'no-store');
    assert.ok(!body.includes('type="module"'));
  }
  const others = [
    await open('/api/v1/nothing'),
    await open('/assets/x.js'),
    await open('/abc', { method: 'POST' }),
    await server.inject('/abc'),
  ];
  for (const { headers } of others) assert.match(headers['content-type'], /^application\/json/);
});

test('an error of the server is a page too, without the reason', async (t) => {
  const { server } = place(t, {
    check: () => {
      throw new Error('The disk is full');
    },
  });
  const { statusCode, body } = await server.inject({ url: '/', headers: { accept: 'text/html' } });
  assert.equal(statusCode, 500);
  assert.match(body, /<title>This page cannot be shown at the moment · SIA<.*Reload this page in a minute/s);
  assert.ok(!body.includes('disk') && !body.includes('href="/"'));
});
