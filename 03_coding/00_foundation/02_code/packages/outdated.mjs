// "Needs regeneration" of the chunks of a stage (GEN-10). The stage says which ones and why. The text stays.

/**
 * Marks these chunks, inside the change that made them outdated. Only one with a text can be. One that is marked already keeps
 * its first reason, because its status cannot follow itself. states: of every chunk, as they were before the change.
 */
export function markOutdated(transaction, runs, { code, run, document, states, outdated }) {
  for (const [chunk, reason] of Object.entries(outdated)) {
    const state = states.get(chunk);
    if (!state || ['not_started', 'needs_regeneration'].includes(state.status)) continue;
    const given = { run, document, chunk, status: 'needs_regeneration', reason, version: state.version };
    runs.setStatus(transaction, null, code, given);
  }
}
