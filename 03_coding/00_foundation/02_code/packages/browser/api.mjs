// Asks the API of this application.
const LONGEST = 15_000; // milliseconds

let signInAgain;
let signIns = 0;
/**
 * What to do when the session has ended: gives true when the person is signed in again. Several requests at the same
 * time wait for the same one.
 */
export function whenSessionEnds(work) {
  let running;
  const start = async () => {
    const isIn = await work();
    if (isIn) signIns += 1;
    return isIn;
  };
  signInAgain = () => {
    running ??= start().finally(() => {
      running = undefined;
    });
    return running;
  };
}

/** The same as askOnce. When the session has ended, the person can sign in again, and it is repeated once. */
export async function ask(...given) {
  const before = signIns;
  try {
    return await askOnce(...given);
  } catch (error) {
    if (error.code !== 'not_signed_in' || !signInAgain) throw error;
    // The answer can be late: then the person has signed in again already.
    if (signIns === before && !(await signInAgain())) throw error;
    return askOnce(...given);
  }
}

/**
 * Gives the answer. Without a body it reads, with one it sends, if no other method is given. An error always has a
 * message for the person, and if the server said no also { status, code, fields: { name: text } }.
 */
export async function askOnce(address, body, method = body ? 'POST' : 'GET') {
  const { ok, status, content } = await answerOf(address, body, method).catch(() => {
    throw Object.assign(new Error('The server did not answer. Try again in a moment.'), { status: 0 });
  });
  if (ok) return content;
  const { message: text, code, fields, request } = content;
  // The number leads a technician to the line in the server log.
  const message = status === 500 ? `${text} Number: ${request}.` : text;
  throw Object.assign(new Error(message), { status, code, fields });
}

async function answerOf(address, body, method) {
  const sending = body && {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
  const answer = await fetch(`/api/v1${address}`, { method, ...sending, signal: AbortSignal.timeout(LONGEST) });
  const content = await answer.json();
  // A web server in front answers in its own way when SIA is not there. That counts as no answer.
  if (!answer.ok && typeof content?.message !== 'string') throw new Error('This is not an answer of the application');
  return { ok: answer.ok, status: answer.status, content };
}
