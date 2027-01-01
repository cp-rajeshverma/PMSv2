// A proposed text beside the one of today (RULE-DIS-19): which pieces of it are new. Pure functions.

const WORDS = /[\p{L}\p{N}\p{M}]+|\s+|[^\p{L}\p{N}\p{M}\s]/gu;
const MOST = 400; // words and signs of a text that are compared one by one

/** For each word of "next" whether it is in "today" too, in the same order: the longest common row of both. */
function common(today, next) {
  if (today.length === 0 || today.length > MOST || next.length > MOST) return next.map(() => false);
  const width = next.length + 1;
  const longest = new Uint16Array((today.length + 1) * width);
  for (let row = today.length - 1; row >= 0; row -= 1)
    for (let at = next.length - 1; at >= 0; at -= 1)
      longest[row * width + at] =
        today[row] === next[at]
          ? longest[(row + 1) * width + at + 1] + 1
          : Math.max(longest[(row + 1) * width + at], longest[row * width + at + 1]);
  const same = next.map(() => false);
  let [row, at] = [0, 0];
  while (row < today.length && at < next.length) {
    if (today[row] === next[at]) {
      same[at] = true;
      row += 1;
      at += 1;
    } else if (longest[(row + 1) * width + at] >= longest[row * width + at + 1]) row += 1;
    else at += 1;
  }
  return same;
}

/** The pieces of "next", which together are the whole text: [{ text, same }]. */
export function differsFrom(today, next) {
  const [before, after] = [today, next].map((text) => text.match(WORDS) ?? []);
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
  let end = 0;
  const most = Math.min(before.length, after.length) - start;
  while (end < most && before.at(-1 - end) === after.at(-1 - end)) end += 1;
  const inside = common(before.slice(start, before.length - end), after.slice(start, after.length - end));
  const pieces = [];
  after.forEach((text, index) => {
    let same = index < start || index >= after.length - end || inside[index - start];
    // A space between two new words belongs to them, so the mark has no holes.
    if (/^\s+$/.test(text) && pieces.at(-1)?.same === false && inside[index + 1 - start] === false) same = false;
    if (pieces.at(-1)?.same === same) pieces.at(-1).text += text;
    else pieces.push({ text, same });
  });
  return pieces;
}
