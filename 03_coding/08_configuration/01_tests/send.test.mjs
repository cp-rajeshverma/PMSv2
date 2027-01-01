// The one file that knows the package, the keys and the network, against a server of the test (ADR-013).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelSender } from '../02_code/sia/server/service.mjs';
import { providerOf, REPORTED } from './provider.mjs';

const NAME = 'SIA_KEY_TEST';
const KEY = 'an-invented-key-of-the-test';
const TOKENS = { input: 3480, cache_write: 0, cache_read: 0, output: 6250 };
const never = () => new AbortController().signal;

async function place(t, ...plan) {
  const provider = await providerOf(t, ...plan);
  const senderWith = (more = {}) => modelSender({ keys: new Map([[NAME, KEY]]), address: provider.address, ...more });
  const send = (more = {}, options) =>
    senderWith(options).send({
      ...{ key_name: NAME, model: 'model-a', prompt: 'Hello', effort: 'low', longest_answer: 1000, signal: never() },
      ...more,
    });
  return { provider, senderWith, send };
}

test('RULE-CFG-30, RULE-CFG-35: a prompt is one message, and the whole text comes back with the tokens of the provider', async (t) => {
  const { provider, send } = await place(t, { text: 'Two parts' });
  assert.deepEqual(await send(), {
    ...{ end: 'complete', text: 'Two parts', tokens: TOKENS, isReported: true, status: undefined, request: 'req_test' },
  });
  const [{ url, headers, body }] = provider.requests;
  assert.equal(url, '/v1/messages');
  assert.ok(Object.values(headers).some((value) => String(value).includes(KEY)));
  assert.deepEqual(body, {
    ...{ model: 'model-a', max_tokens: 1000, stream: true, output_config: { effort: 'low' } },
    messages: [{ role: 'user', content: 'Hello' }],
  });
});

test('RULE-CFG-35: tokens of a cache are counted too', async (t) => {
  const usage = { ...REPORTED, cache_creation_input_tokens: 7, cache_read_input_tokens: 9 };
  const { send } = await place(t, { usage });
  assert.deepEqual((await send()).tokens, { ...TOKENS, cache_write: 7, cache_read: 9 });
});

test('RULE-CFG-32: each end of an answer has its word, always with its tokens', async (t) => {
  const { provider, send } = await place(t);
  for (const [reason, end] of [
    ['max_tokens', 'too_long'],
    ['model_context_window_exceeded', 'too_long'],
    ['refusal', 'declined'],
    ['something_new', 'wrong'],
  ]) {
    provider.plan({ reason });
    const found = await send();
    assert.deepEqual([found.end, found.isReported, found.tokens], [end, true, TOKENS], reason);
  }
});

test('RULE-CFG-32: what fails before an answer has a word, without tokens, and only some of it is tried again', async (t) => {
  const { provider, send } = await place(t);
  for (const [step, end, attempts] of [
    [{ status: 529 }, 'no_answer', 3],
    [{ status: 500 }, 'no_answer', 3],
    [{ status: 429 }, 'no_answer', 3],
    [{ status: 429, code: 'enforced_spend_limit_reached' }, 'account', 3],
    [{ status: 402 }, 'account', 1],
    [{ status: 401 }, 'key', 1],
    [{ status: 403 }, 'key', 1],
    [{ status: 400 }, 'wrong', 1],
    [{ status: 404 }, 'wrong', 1],
    [{ status: 413 }, 'wrong', 1],
  ]) {
    provider.plan(step);
    provider.requests.length = 0;
    const found = await send();
    assert.deepEqual(
      [found.end, found.tokens, found.text, found.isReported, found.status, provider.requests.length],
      [end, null, '', false, step.status, attempts],
      JSON.stringify(step),
    );
    assert.doesNotMatch(JSON.stringify(found), /Words of the provider/);
  }
});

test('RULE-CFG-32: after two failures the third attempt can answer', async (t) => {
  const { provider, send } = await place(t, { status: 529 }, { status: 503 }, { text: 'At last' });
  assert.deepEqual([(await send()).text, provider.requests.length], ['At last', 3]);
});

test('RULE-CFG-32: without a connection there are three attempts', async (t) => {
  const { provider, send } = await place(t, 'no connection');
  const { end, status } = await send();
  assert.deepEqual([end, status, provider.requests.length], ['no_answer', undefined, 3]);
});

test('RULE-CFG-32, RULE-CFG-35: an answer that breaks off is never tried again, and says what arrived', async (t) => {
  const { provider, send } = await place(t);
  for (const how of ['breaks', 'ends', 'error']) {
    provider.plan({ text: 'Half', how });
    provider.requests.length = 0;
    const { end, why, text, tokens, isReported } = await send();
    assert.deepEqual([end, why, text, isReported], ['broken', 'connection', 'Half', false], how);
    assert.deepEqual([tokens.input, provider.requests.length], [3480, 1], how);
  }
});

test('RULE-CFG-40: also when the answer breaks off before its first event, it can have cost something', async (t) => {
  const { provider, send } = await place(t, { how: 'at once' });
  const { end, tokens, text } = await send();
  assert.deepEqual([end, tokens, text, provider.requests.length], ['broken', null, '', 1]);
});

test('RULE-CFG-33: after the longest time it ends, with or without the beginning of an answer', async (t) => {
  const { provider, send } = await place(t);
  for (const step of [{ text: 'Half', how: 'hangs' }, 'silence']) {
    provider.plan(step);
    const { end, why } = await send({}, { longest: 400 });
    assert.deepEqual([end, why], ['broken', 'time']);
  }
});

test('RULE-CFG-40: while it only waits for its next attempt nothing can cost anything', async (t) => {
  const { provider, send } = await place(t, { status: 429, after: '60000' });
  const { end, why } = await send({}, { longest: 400 });
  assert.deepEqual([end, why, provider.requests.length], ['no_answer', undefined, 1]);
});

test('RULE-CFG-31: a person can stop it at any time', async (t) => {
  const { provider, send } = await place(t, { text: 'Half', how: 'hangs' });
  const stop = new AbortController();
  const sent = send({ signal: stop.signal });
  await provider.arrived(1);
  setTimeout(() => stop.abort(), 50);
  const { end, why } = await sent;
  assert.deepEqual([end, why], ['broken', 'stopped']);
});

test('RULE-CFG-28: a key goes only to the fixed address, whatever the environment or a redirect says', async (t) => {
  const other = await providerOf(t);
  const { provider, send } = await place(t, { to: `${other.address}/v1/messages` });
  t.after(() => {
    delete process.env.ANTHROPIC_BASE_URL;
  });
  process.env.ANTHROPIC_BASE_URL = other.address;
  assert.equal((await send()).end, 'wrong');
  assert.deepEqual([provider.requests.length, other.requests.length], [1, 0]);
});

test('RULE-CFG-26: whatever happens, neither the answer nor the console has the key or words of the provider', async (t) => {
  const written = [];
  for (const name of ['log', 'info', 'warn', 'error', 'debug'])
    t.mock.method(console, name, (...given) => written.push(given));
  const { provider, senderWith, send } = await place(t);
  for (const step of [
    { status: 401 },
    { status: 400 },
    { text: 'Half', how: 'error' },
    'no connection',
    { text: 'x' },
  ]) {
    provider.plan(step);
    assert.doesNotMatch(JSON.stringify(await send()), /invented-key|Words of/);
  }
  const sender = senderWith();
  assert.deepEqual(Object.keys(sender).sort(), ['checkKey', 'isSet', 'send']);
  assert.deepEqual([sender.isSet(NAME), sender.isSet('SIA_KEY_OTHER')], [true, false]);
  assert.deepEqual(written, []);
});

test('RULE-CFG-26, RULE-CFG-27: checking a key asks only for the description of the model', async (t) => {
  const { provider, senderWith } = await place(t);
  const sender = senderWith();
  assert.equal(await sender.checkKey(NAME, 'model-a'), 'works');
  const [{ url, body }] = provider.requests;
  assert.deepEqual([url, body], ['/v1/models/model-a', undefined]);
  for (const [step, result] of [
    [{ status: 401 }, 'not_accepted'],
    [{ status: 403 }, 'not_accepted'],
    [{ status: 404 }, 'no_model'],
    [{ status: 529 }, 'no_answer'],
    ['no connection', 'no_answer'],
  ]) {
    provider.plan(step);
    provider.requests.length = 0;
    assert.deepEqual([await sender.checkKey(NAME, 'model-a'), provider.requests.length], [result, 1]);
  }
  provider.requests.length = 0;
  assert.deepEqual([await sender.checkKey('SIA_KEY_OTHER', 'model-a'), provider.requests.length], ['not_set', 0]);
});
