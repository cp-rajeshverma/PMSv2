// A server of the test in the place of the provider. It answers as the provider does, in parts, and fails in every way. No
// test ever asks the real one (S09-7).
import { createServer } from 'node:http';

const OTHER_ADDRESS = `const real = globalThis.fetch;
globalThis.fetch = (url, ...given) => {
  if (!String(url).startsWith('https://api.anthropic.com/')) throw new Error('another address');
  return real(String(url).replace('https://api.anthropic.com', process.env.TEST_PROVIDER), ...given);
};`;
/**
 * For SIA as a process of its own, with TEST_PROVIDER in its environment: it asks the fixed address of the provider, and the
 * requests arrive at the test. Nothing in SIA knows about it. Options of Node.js.
 */
export const TO_THE_TEST = ['--import', `data:text/javascript,${encodeURIComponent(OTHER_ADDRESS)}`];

export const REPORTED = { input_tokens: 3480, output_tokens: 6250 };
const PROBLEMS = {
  400: 'invalid_request_error',
  401: 'authentication_error',
  402: 'billing_error',
  403: 'permission_error',
  404: 'not_found_error',
  413: 'request_too_large',
  429: 'rate_limit_error',
  500: 'api_error',
  529: 'overloaded_error',
};

/**
 * plan: what happens with each request, in this order, and the last one for all others. One of
 * { text, reason: the stop reason, usage } for an answer, { status, code: of the error } for an error, 'no connection',
 * { text, how: 'breaks' or 'ends' or 'error' or 'hangs' } for an answer that begins and does not end, 'silence' for no
 * answer at all, { to: address } for a redirect.
 * Gives { address, requests: [{ url, headers, body }], plan(...next), arrived(count): waits for so many requests }.
 */
export async function providerOf(t, ...first) {
  let plan = first.length > 0 ? first : [{ text: 'Answer' }];
  const requests = [];
  const waiting = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    requests.push({ url: request.url, headers: request.headers, body: body ? JSON.parse(body) : undefined });
    const step = plan.length > 1 ? plan.shift() : plan[0];
    for (const one of waiting.filter(({ count }) => requests.length >= count)) one.done();
    answer(step, request, response);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.closeAllConnections();
    return new Promise((done) => server.close(done));
  });
  return {
    address: `http://127.0.0.1:${server.address().port}`,
    requests,
    plan: (...next) => {
      plan = next;
    },
    arrived: (count) => (requests.length >= count ? undefined : new Promise((done) => waiting.push({ count, done }))),
  };
}

function answer(step, request, response) {
  if (step === 'no connection') return request.socket.destroy();
  if (step === 'silence') return undefined;
  if (step.to) return response.writeHead(307, { location: step.to }).end();
  if (step.status) {
    const details = step.code ? { details: { error_code: step.code } } : {};
    const error = { type: PROBLEMS[step.status], message: 'Words of the provider', ...details };
    // Without this the package waits half a second and more before each further attempt.
    const headers = {
      'content-type': 'application/json',
      'request-id': 'req_test',
      'retry-after-ms': step.after ?? '1',
    };
    return response.writeHead(step.status, headers).end(JSON.stringify({ type: 'error', error }));
  }
  if (request.method === 'GET')
    return response
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ type: 'model', id: request.url.split('/').at(-1), display_name: 'Model' }));
  const { text = 'Answer', reason = 'end_turn', usage = REPORTED, how } = step;
  const send = (type, more) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
  response.writeHead(200, { 'content-type': 'text/event-stream', 'request-id': 'req_test' });
  const start = { ...{ id: 'msg_1', type: 'message', role: 'assistant', model: 'x', content: [] }, stop_reason: null };
  if (how !== 'at once') send('message_start', { message: { ...start, usage: { ...usage, output_tokens: 1 } } });
  response.flushHeaders();
  if (how === 'at once') return setTimeout(() => request.socket.destroy(), 20);
  // Thinking comes first, and is no part of the text.
  send('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
  send('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'x' } });
  send('content_block_stop', { index: 0 });
  send('content_block_start', { index: 1, content_block: { type: 'text', text: '' } });
  const middle = Math.ceil(text.length / 2);
  for (const part of [text.slice(0, middle), text.slice(middle)])
    if (part) send('content_block_delta', { index: 1, delta: { type: 'text_delta', text: part } });
  if (how === 'hangs') return undefined;
  if (how === 'ends') return response.end();
  if (how === 'error') {
    send('error', { error: { type: 'overloaded_error', message: 'Words of the provider' } });
    return response.end();
  }
  if (how === 'breaks') return setTimeout(() => request.socket.destroy(), 20); // so that the text arrives before
  send('content_block_stop', { index: 1 });
  send('message_delta', { delta: { stop_reason: reason }, usage: { output_tokens: usage.output_tokens } });
  send('message_stop', {});
  return response.end();
}
