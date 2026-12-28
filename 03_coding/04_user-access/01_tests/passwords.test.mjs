// The slow hash of passwords, with its real cost.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passwordHashes } from '../02_code/packages/server/passwords.mjs';

const PASSWORD = 'correct horse battery';
const CHEAP = 'scrypt$1024$8$1$c2FsdHNhbHQ$aGFzaGhhc2g'; // of another password
const SLOWER = CHEAP.replace('1024', '32768');

test('S05-4: what is stored is a slow hash with its own salt, and fits only this password', async () => {
  const passwords = passwordHashes();
  const [one, two] = await Promise.all([passwords.hash(PASSWORD), passwords.hash(PASSWORD)]);
  assert.match(one, /^scrypt\$65536\$8\$2\$[\w-]{22}\$[\w-]{43}$/);
  assert.notEqual(one, two);
  assert.ok(!one.includes(PASSWORD));
  const answers = [PASSWORD, `${PASSWORD} `, PASSWORD.toUpperCase()].map((given) => passwords.matches(given, one));
  assert.deepEqual(await Promise.all(answers), [true, false, false]);
});

test('the same letter in two forms is the same password', async () => {
  const passwords = passwordHashes();
  const stored = await passwords.hash('M\u00fcller und S\u00f6hne');
  assert.equal(await passwords.matches('Mu\u0308ller und So\u0308hne', stored), true);
});

test('a stored hash that cannot be read is a mistake of the server and no wrong password', async () => {
  for (const stored of ['', 'hash', 'scrypt$1024$8$1$c2FsdA', `${CHEAP}$x`]) {
    await assert.rejects(passwordHashes().matches(PASSWORD, stored), /cannot be read/, stored);
  }
});

test('RULE-ACC-19: without an account it takes as long as with one', async () => {
  const passwords = passwordHashes();
  const stored = await passwords.hash(PASSWORD);
  const time = async (given) => {
    const start = performance.now();
    assert.equal(await passwords.matches('another password', given), false);
    return performance.now() - start;
  };
  const known = await time(stored);
  const unknown = await time(null);
  assert.ok(unknown > known / 3 && unknown < known * 3, `${known} and ${unknown} ms`);
});

const many = (passwords, count, network, stored = CHEAP) =>
  Array.from({ length: count }, (_, index) => passwords.matches(PASSWORD, stored, network ?? index));
const endsOf = async (tries) => (await Promise.allSettled(tries)).map(({ reason }) => reason?.status ?? 'done');

test('at most 20 wait for their turn, the next ones are asked to try again, and afterwards all works', async () => {
  const passwords = passwordHashes();
  assert.deepEqual(await endsOf(many(passwords, 25)), [...Array(22).fill('done'), 503, 503, 503]);
  await assert.rejects(passwords.matches(PASSWORD, 'hash')); // a failure gives its place back too
  assert.deepEqual(await endsOf(many(passwords, 22)), Array(22).fill('done'));
});

test('one network gets at most 8 places, and another one does not wait for all of them', async () => {
  const passwords = passwordHashes();
  const order = [];
  // Slower ones: the test sees only the ends, and has to see from them who came first.
  const attacks = many(passwords, 12, 'attacker', SLOWER).map((one) => one.then(() => order.push('attacker')));
  const person = passwords.matches(PASSWORD, CHEAP, 'office').then(() => order.push('office'));
  assert.deepEqual(await endsOf(attacks), [...Array(8).fill('done'), 429, 429, 429, 429]);
  await person;
  assert.ok(order.indexOf('office') <= 3, order.join());
  assert.deepEqual(await endsOf(many(passwords, 8, 'attacker')), Array(8).fill('done'));
});
