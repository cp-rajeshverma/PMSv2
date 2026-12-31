// What everybody has to know who looks at published records, because the last look found newer ones that RAM does not show
// (RULE-DSH-04, RULE-DSH-08).
const OWN_FORMAT = 1;
const BEFORE = 'You see what was published before.';

/** The kinds of problems that a look can find. */
export const NO_FOLDER = { kind: 'warn', text: 'RAM cannot look for newer records at the moment.' };
const DAMAGED = { kind: 'warn', text: 'Newer records could not be read.' };
const otherFormat = (format) => ({
  kind: 'bad',
  text: `Newer records cannot be read. They use format ${format}, and this RAM reads format ${OWN_FORMAT}. Update RAM, or publish again from a matching SIA.`,
});

/** error: of reading or of taking over. A format that is no number is only damage. */
export const problemOf = ({ format }) =>
  Number.isSafeInteger(format) && format !== OWN_FORMAT ? otherFormat(format) : DAMAGED;

/** As the pages get them, each once. problems: some can be undefined. hasEarlier: whether something is shown that was published before. */
export function noticesFor(problems, hasEarlier) {
  const notices = problems
    .filter(Boolean)
    .map(({ kind, text }) => ({ kind, text: hasEarlier ? `${text} ${BEFORE}` : text }));
  return [...new Map(notices.map((one) => [one.text, one])).values()];
}
