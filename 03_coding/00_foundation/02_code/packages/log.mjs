/**
 * The server log: one line of JSON for each event (S06-2).
 * Details never hold passwords, keys, cookies, prompts, answers or document text. A person is an internal number (S06-4).
 */
export function createLog({ write, now }) {
  const at = (level) => (module, event, details) =>
    write(`${JSON.stringify({ time: now().toISOString(), level, module, event, ...details })}\n`);
  return { error: at('error'), warn: at('warn'), info: at('info') };
}
