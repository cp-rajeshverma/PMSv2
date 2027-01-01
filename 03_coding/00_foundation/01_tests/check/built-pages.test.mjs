import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { builtPages, OWN_PAGES, pagesOfThisCheck } from '../../02_code/check/built-pages.mjs';
import { program } from '../../02_code/check/program.mjs';
import { buildPages } from '../../02_code/pages.mjs';
import { folderWith } from '../folder.mjs';

const CODING = resolve(import.meta.dirname, '../../..');
/** Every file with its content. */
const contentOf = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) => join(parentPath, name))
    .map((file) => [file.slice(folder.length), readFileSync(file, 'base64')])
    .sort(([a], [b]) => (a < b ? -1 : 1));

test('S10-3: a check builds the same pages as each test file, in a new folder each time, and removes them', (t) => {
  const [one, two] = [pagesOfThisCheck(CODING), pagesOfThisCheck(CODING)];
  t.after(one.remove);
  t.after(two.remove);
  for (const app of ['sia', 'ram']) {
    const own = join(folderWith(t, {}), 'pages');
    buildPages({ coding: CODING, app, target: own });
    assert.ok(contentOf(own).length > 5);
    assert.deepEqual(contentOf(builtPages(app, one.env)), contentOf(own), app);
  }
  const folder = builtPages('sia', one.env);
  assert.notEqual(folder, builtPages('sia', two.env));
  one.remove();
  assert.equal(existsSync(folder), false);
  assert.ok(existsSync(builtPages('sia', two.env)));
});

test('S10-3: a test file builds its own pages unless a check says where they are, and never when those are gone', (t) => {
  assert.equal(builtPages('sia', {}), undefined);
  assert.equal(builtPages('sia', OWN_PAGES), undefined);
  const { env, remove } = pagesOfThisCheck(CODING);
  t.after(remove);
  rmSync(builtPages('ram', env), { recursive: true });
  assert.throws(() => builtPages('ram', env), /are gone/);
  assert.ok(builtPages('sia', env));
});

test('a program of a check gets what the check tells it, beside the environment', async (t) => {
  const code = "process.exitCode = process.env.TOLD === 'x' && Object.keys(process.env).length > 1 ? 0 : 1;";
  const cwd = folderWith(t, { 'told.mjs': code });
  assert.deepEqual(await program(['told.mjs'], { cwd, minutes: 1, env: { TOLD: 'x' } }), []);
  assert.equal((await program(['told.mjs'], { cwd, minutes: 1 })).length, 1);
});
