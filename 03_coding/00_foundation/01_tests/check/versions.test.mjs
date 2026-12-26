import assert from 'node:assert/strict';
import { test } from 'node:test';
import { versions } from '../../02_code/check/versions.mjs';
import { folderWith } from '../folder.mjs';

const check = (t, { dependency = '1.2.3', locked = dependency, node = '26.15.1', running = 'v26.15.1' }) => {
  const files = {
    '03_coding/package.json': { engines: { node: '26.15.1' }, dependencies: { a: dependency } },
    '03_coding/package-lock.json': { packages: { '': { dependencies: { a: locked } } } },
    '03_coding/.nvmrc': `${node}\n`,
  };
  return versions({ root: folderWith(t, files), running });
};

test('S10-4: fixed versions and one Node.js version are fine', (t) => assert.deepEqual(check(t, {}), []));

test('S10-4: a version range is reported', (t) => {
  for (const dependency of ['^1.2.3', '~1.2.3', '1.x', '*', 'latest']) {
    assert.equal(check(t, { dependency }).length, 1, dependency);
  }
});

test('S10-4: a lock file that does not fit is reported', (t) => {
  assert.match(check(t, { locked: '1.2.4' }).join(), /lock/);
});

test('S10-4: two different Node.js versions are reported', (t) => {
  assert.equal(check(t, { node: '24.0.0' }).length, 1);
});

test('S10-4: running with another Node.js version is reported', (t) => {
  assert.match(check(t, { running: 'v24.1.0' }).join(), /24\.1\.0.*26\.15\.1/);
});
