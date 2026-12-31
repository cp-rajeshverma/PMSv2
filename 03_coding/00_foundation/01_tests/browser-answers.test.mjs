// What a browser test does when its browser is gone: it fails at once, and nothing waits for an answer that cannot come.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callsOver } from './browser.mjs';

/** A connection without a browser. sent: what the test asked. says: what the browser answers. */
function connectionOf() {
  const events = [];
  const socket = { sent: [], send: (text) => socket.sent.push(JSON.parse(text)) };
  const calls = callsOver(socket, (...event) => events.push(event));
  return { socket, events, ...calls, says: (message) => socket.onmessage({ data: JSON.stringify(message) }) };
}

test('each answer goes to its question, and what the browser cannot do is an error', async () => {
  const { socket, events, call, says, lost } = connectionOf();
  const [first, second] = [call('Page.one', { a: 1 }, 'tab'), call('Page.two')];
  assert.deepEqual(socket.sent[0], { id: 1, method: 'Page.one', params: { a: 1 }, sessionId: 'tab' });
  says({ id: 2, error: { message: 'No such page' } });
  says({ method: 'Page.loaded', params: { b: 2 }, sessionId: 'tab' });
  says({ id: 1, result: { c: 3 } });
  assert.deepEqual(await first, { c: 3 });
  await assert.rejects(second, /No such page/);
  assert.deepEqual(events, [['Page.loaded', { b: 2 }, 'tab']]);
  assert.equal(lost(), undefined);
});

test('when the connection closes, every open question ends with an error, and so does every later one', async () => {
  const { socket, call, lost } = connectionOf();
  const open = [call('Runtime.evaluate'), call('Target.disposeBrowserContext')];
  socket.onclose();
  for (const one of open) await assert.rejects(one, /The connection to the browser is closed/);
  await assert.rejects(call('Page.reload'), /The connection to the browser is closed: Page\.reload/);
  assert.equal(socket.sent.length, 2); // nothing was sent into a closed connection
  assert.match(lost(), /closed/);
});
