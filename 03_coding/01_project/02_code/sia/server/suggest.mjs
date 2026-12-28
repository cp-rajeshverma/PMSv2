// Suggestions: text in, suggestions out, without a model. Nothing is saved (RULE-PRJ-05).
const [SHORTEST, LONGEST] = [3, 6];

/**
 * A code for a title: the first letters of the words, then the next consonants of the last word. When it is taken, one
 * more of them. isTaken(code). Gives null when nothing fits, and then a person enters one (RULE-PRJ-02).
 */
export function suggestCode(title, isTaken) {
  const words = title
    .normalize('NFD')
    .replace(/[\p{M}'’]/gu, '') // é is e, and "Children's" is one word
    .toUpperCase()
    .split(/[^\p{L}]+/u)
    .map((word) => word.replace(/[^A-Z]/g, ''))
    .filter(Boolean);
  const firsts = words.map(([first]) => first).slice(0, SHORTEST);
  const letters = `${firsts.join('')}${(words.at(-1) ?? '').slice(1).replace(/[AEIOU]/g, '')}`;
  for (let length = SHORTEST; length <= Math.min(LONGEST, letters.length); length += 1) {
    const code = letters.slice(0, length);
    if (!isTaken(code)) return code;
  }
  return null;
}
