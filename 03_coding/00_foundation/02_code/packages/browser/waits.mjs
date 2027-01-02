// What waits for a person is counted in the navigation by a module that the others do not know (S01-4). The start hands its function over,
// and whoever changed something that can wait says so.
let ask = () => {};

/** work(): asks for the number again, by itself. */
export const whenSomethingWaits = (work) => {
  ask = work;
};
/** After a save or a decision that the server has accepted. */
export const askWhatWaits = () => ask();
