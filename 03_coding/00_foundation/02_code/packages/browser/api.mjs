// Asks the API of this application. An error has the message for the person, the status and the code.
const LONGEST = 15_000; // milliseconds

export async function ask(address) {
  const answer = await fetch(`/api/v1${address}`, { signal: AbortSignal.timeout(LONGEST) });
  const content = await answer.json();
  if (answer.ok) return content;
  throw Object.assign(new Error(content.message), { status: answer.status, code: content.code });
}
