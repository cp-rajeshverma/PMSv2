// What modules that are built later add to a run (S01-4). This module asks all of them and knows none.

/** parts: of publish-parts.mjs. */
export function laterModules({ parts }) {
  const removals = [];
  return {
    /**
     * Adds a later module, at the start. Each part can be given alone:
     * publish: its part of the file for RAM, see publish-parts.mjs.
     * remove(transaction, { run: its id }): removes what the module keeps for a run, inside the change that deletes it. When
     *   it throws, the run is not deleted.
     */
    register({ publish, remove, ...unknown }) {
      const [other] = Object.keys(unknown);
      if (other || (!publish && !remove)) throw new Error(`Nothing can be registered as "${other}"`);
      if (remove && typeof remove !== 'function') throw new Error('"remove" has to be a function');
      if (publish) parts.add(publish);
      if (remove) removals.push(remove);
    },

    /** Inside the change that deletes a run. */
    remove(transaction, run) {
      for (const act of removals) {
        const result = act(transaction, { run });
        if (typeof result?.then !== 'function') continue;
        result.then(undefined, () => {}); // its own error would stop the server
        throw new Error('What is removed with a run cannot be waited for, so it has to be part of the change');
      }
    },
  };
}
