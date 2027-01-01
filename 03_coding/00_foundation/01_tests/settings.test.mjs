import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  absolutePath,
  ipAddress,
  port,
  readSettings,
  shortName,
  takeKeys,
  webAddress,
} from '../02_code/packages/settings.mjs';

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
  if (process.platform === 'win32') {
    for (const DATABASE_FILE of ['\\data\\sia.db', '/data/sia.db', 'D:sia.db', '\\\\?\\D:\\sia.db']) {
      assert.throws(() => readSettings({ DATABASE_FILE }, only), undefined, DATABASE_FILE);
    }
  }
  const here = import.meta.filename;
  assert.equal(readSettings({ DATABASE_FILE: here }, only).DATABASE_FILE, here);
});

test('AD-7: the address is compared with what a browser sends, and is secure except on this computer', () => {
  const read = (ADDRESS) => readSettings({ ADDRESS }, { ADDRESS: { read: webAddress } }).ADDRESS;
  assert.equal(read('https://SIA.example.com:443/'), 'https://sia.example.com');
  for (const address of ['https://sia.example.com:8443', 'http://sia.localhost:3001', 'http://127.0.0.1:3001']) {
    assert.equal(read(address), address);
  }
  const wrong = ['sia.example.com', 'http://sia.example.com', 'ftp://localhost', 'http://localhost.example.com', 'x'];
  const more = ['https://sia.example.com/sia', 'https://a:b@sia.example.com', 'https://sia.example.com/?a', '*'];
  for (const address of [...wrong, ...more]) assert.throws(() => read(address), undefined, address);
});

test('the name of an organization is one line with at most 80 characters', () => {
  const only = { OWN_COMPANY: { read: shortName } };
  for (const OWN_COMPANY of ['x'.repeat(81), 'A\nB', 'A\u200bB'])
    assert.throws(() => readSettings({ OWN_COMPANY }, only), /./);
  assert.equal(readSettings({ OWN_COMPANY: '  SOFT  SMITH ' }, only).OWN_COMPANY, 'SOFT SMITH');
  assert.equal(readSettings({ OWN_COMPANY: 'Mu\u0308ller' }, only).OWN_COMPANY, 'M\u00fcller');
});

test('RULE-CFG-25, RULE-CFG-27: keys are taken out of the environment, with everything that a package would read by itself', () => {
  const env = { SIA_KEY_ONE: 'first', SIA_KEY_TWO_2: 'second', SMTP_PASSWORD: 'x', ANTHROPIC_LOG: 'debug', PORT: '1' };
  assert.deepEqual(
    [...takeKeys(env)],
    [
      ['SIA_KEY_ONE', 'first'],
      ['SIA_KEY_TWO_2', 'second'],
    ],
  );
  assert.deepEqual(env, { SMTP_PASSWORD: 'x', PORT: '1' });
  assert.deepEqual([...takeKeys({})], []);
});

test('S08-5, RULE-CFG-26: every wrong key is named by its variable and never repeated, and none stays in the environment', () => {
  const env = {
    SIA_KEY_A: '',
    SIA_KEY_B: 'my value',
    SIA_KEY_C: 'value\u200b',
    sia_key_d: 'value',
    SIA_KEY_E: 'välue',
  };
  assert.throws(
    () => takeKeys(env),
    ({ problems }) => {
      const names = problems.map((one) => /SIA_KEY_[A-Z]?/.exec(one)[0]).sort();
      assert.deepEqual(names, ['SIA_KEY_', 'SIA_KEY_A', 'SIA_KEY_B', 'SIA_KEY_C', 'SIA_KEY_E']);
      assert.doesNotMatch(problems.join(), /value|välue|sia_key_d/);
      return true;
    },
  );
  assert.deepEqual(env, {});
});
