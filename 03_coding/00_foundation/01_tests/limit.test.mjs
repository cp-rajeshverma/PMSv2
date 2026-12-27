import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withLimit } from '../02_code/packages/limit.mjs';

test('S08-6: a folder that does not answer is asked once, and nobody waits for it twice', async () => {
  let asked = 0;
  let answer;
  const ask = withLimit(() => {
    asked++;
    return new Promise((done) => {
      answer = done;
    });
  }, 300);
  const both = await Promise.allSettled([ask(), ask()]);
  for (const { reason } of both) assert.match(reason.message, /did not answer within 0.3 seconds/);
  const began = Date.now();
  await assert.rejects(ask(), /did not answer/);
  assert.ok(Date.now() - began < 200); // at once
  assert.equal(asked, 1);
  answer('late');
  await new Promise((done) => setImmediate(done));
  const next = ask();
  answer('in time');
  assert.equal(await next, 'in time');
  assert.equal(asked, 2);
});

test('an error of the folder is passed on, and the next one asks again', async () => {
  let fails = true;
  const ask = withLimit(async () => {
    if (fails) throw new Error('gone');
    return 'there';
  }, 1000);
  await assert.rejects(ask(), /gone/);
  fails = false;
  assert.equal(await ask(), 'there');
});
