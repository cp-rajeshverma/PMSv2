// Asks the API of this application.
const LONGEST = 15_000; // milliseconds

/**
 * Gives the answer. Without a body it reads, with one it sends. An error always has a message for the person, and if the
 * server said no also { status, code, fields: { name: text } }.
 */
export async function ask(address, body) {
  const { ok, status, content } = await answerOf(address, body).catch(() => {
    throw Object.assign(new Error('The server did not answer. Try again in a moment.'), { status: 0 });
  });
  if (ok) return content;
  const { message, code, fields } = content;
  throw Object.assign(new Error(message), { status, code, fields });
}

async function answerOf(address, body) {
  const sending = body && {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
  const answer = await fetch(`/api/v1${address}`, { ...sending, signal: AbortSignal.timeout(LONGEST) });
  // A web server in front answers with HTML when SIA is not there. That is no JSON, so it counts as no answer.
  return { ok: answer.ok, status: answer.status, content: await answer.json() };
}
