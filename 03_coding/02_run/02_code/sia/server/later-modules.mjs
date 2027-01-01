// What modules that are built later add to a run (S01-4). This module asks all of them and knows none.

/** parts: of publish-parts.mjs. */
export function laterModules({ parts }) {
  const removals = [];
  const lines = []; // functions that give facts
  const changes = []; // functions that say what changed last
  const pages = new Map(); // type of a document: the address of its chunks
  return {
    /**
     * Adds a later module, at the start. Each part can be given alone:
     * publish: its part of the file for RAM, see publish-parts.mjs.
     * remove(transaction, { run: its id }): removes what the module keeps for a run, inside the change that deletes it. When
     *   it throws, the run is not deleted.
     * facts({ person: { id, name, role }, project: { id, org_id }, run: its number }): lines for the page of a run and for
     *   the comparison, [{ name, value }], only those that this person may see.
     * lastChange(run: its id): what the module changed last of what a publish has, { at, by: an id, text: "a requirement" }, or
     *   undefined. It called countChange in that change.
     * page: { type: of a document, address({ code, run, chunk }): of the page of one chunk, from "#/" on }.
     */
    register({ publish, remove, facts, lastChange, page, ...unknown }) {
      const [other] = Object.keys(unknown);
      if (other || (!publish && !remove && !facts && !lastChange && !page))
        throw new Error(`Nothing can be registered as "${other}"`);
      if (remove && typeof remove !== 'function') throw new Error('"remove" has to be a function');
      if (facts && typeof facts !== 'function') throw new Error('"facts" has to be a function');
      if (lastChange && typeof lastChange !== 'function') throw new Error('"lastChange" has to be a function');
      if (page && (typeof page.type !== 'string' || typeof page.address !== 'function'))
        throw new Error('A page needs the type of its document, and its address has to be a function');
      if (page && pages.has(page.type)) throw new Error(`The page of "${page.type}" is registered twice`);
      if (publish) parts.add(publish);
      if (page) pages.set(page.type, page.address);
      if (remove) removals.push(remove);
      if (facts) lines.push(facts);
      if (lastChange) changes.push(lastChange);
    },

    /** Everything that later modules say about a run. about: as for "facts" above. */
    factsOf: (about) => lines.flatMap((facts) => facts(about)),

    /** What later modules changed last in a run: [{ at, by, text }]. run: its id. */
    changesOf: (run) => changes.map((ask) => ask(run)).filter(Boolean),

    /** The address of the page of a chunk, or undefined when its stage has none. type: of the document. */
    pageOf: (type, place) => pages.get(type)?.(place),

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
