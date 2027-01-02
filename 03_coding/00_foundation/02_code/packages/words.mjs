// Lists, revisions and runs in sentences for people. For the stages.

/** "Q01", or "Q01, Q02 and Q04". */
export const together = (ids) => (ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}`);

const MOST = 8;
/** The same, when there can be very many: "A, B and 40 more". */
export const someOf = (all) =>
  all.length <= MOST ? together(all) : `${all.slice(0, MOST).join(', ')} and ${all.length - MOST} more`;

/** "Vision" is "vision" in the middle of a sentence, and "BRD" stays as it is. */
export const inSentence = (title) => title.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLowerCase());

export const revisionText = (number) => `r0.${number}`;
export const revisionNumber = (text) => Number(text.slice('r0.'.length));
export const runCode = (number) => `RUN-${String(number).padStart(3, '0')}`;
