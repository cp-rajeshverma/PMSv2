import assert from 'node:assert/strict';
import { test } from 'node:test';
import { absolutePath, ipAddress, port, readSettings } from '../02_code/packages/settings.mjs';

const text = (value) => value;
const wanted = { PORT: { read: port }, HOST: { read: text, default: '127.0.0.1' }, OWN_COMPANY: { read: text } };

test('settings are read, and a default is used when there is one', () => {
  assert.deepEqual(readSettings({ PORT: '4001', OWN_COMPANY: 'SOFTSMITH', OTHER: 'x' }, wanted), {
    PORT: 4001,
    HOST: '127.0.0.1',
    OWN_COMPANY: 'SOFTSMITH',
  });
});

test('S08-5: all wrong settings are named at once, without their values', () => {
  assert.throws(
    () => readSettings({ PORT: 'secret-value', OWN_COMPANY: '  ' }, wanted),
    (error) => {
      assert.equal(error.problems.length, 2);
      assert.match(error.problems[0], /^PORT /);
      assert.match(error.problems[1], /^OWN_COMPANY is missing/);
      assert.ok(!error.problems.join().includes('secret-value'));
      return true;
    },
  );
});

test('a port is a whole number up to 65535, written with digits only', () => {
  for (const PORT of ['-1', '65536', '80.5', '0x50', '1e3', ' 80', '80a']) {
    assert.throws(() => readSettings({ PORT, OWN_COMPANY: 'x' }, wanted), undefined, PORT);
  }
  assert.equal(readSettings({ PORT: '65535', OWN_COMPANY: 'x' }, wanted).PORT, 65535);
});

test('S08-4: the address to listen on is an IP address, because a name can stand for several', () => {
  const only = { HOST: { read: ipAddress } };
  assert.throws(() => readSettings({ HOST: 'localhost' }, only));
  for (const HOST of ['127.0.0.1', '0.0.0.0', '::1']) assert.equal(readSettings({ HOST }, only).HOST, HOST);
});

test('a path is complete, because the folder in which the server starts can change', () => {
  const only = { DATABASE_FILE: { read: absolutePath } };
  for (const DATABASE_FILE of ['sia.db', './sia.db', '../x/sia.db']) {
    assert.throws(() => readSettings({ DATABASE_FILE }, only), undefined, DATABASE_FILE);
  }
  const here = import.meta.filename;
  assert.equal(readSettings({ DATABASE_FILE: here }, only).DATABASE_FILE, here);
});
