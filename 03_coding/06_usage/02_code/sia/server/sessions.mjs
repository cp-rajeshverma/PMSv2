// When an entry begins, and to which session it belongs (RULE-USE-06, RULE-USE-18). Pure functions. Times are texts as they
// are stored.
const BREAK = 60 * 60_000; // milliseconds

const between = (from, to) => Date.parse(to) - Date.parse(from);

/** made: when SIA made the prompt, or undefined. After more than 60 minutes nobody knows what happened meanwhile. */
export function beginningOf(made, end) {
  const passed = made === undefined ? Number.NaN : between(made, end);
  return passed >= 0 && passed <= BREAK ? made : end; // also for a day that does not exist
}

/** last: the newest entry of the same person, run and outcome, or undefined. newMark(): a random text. */
export const sessionOf = (last, begin, newMark) =>
  last && between(last.ended_at, begin) <= BREAK ? last.session : newMark();
