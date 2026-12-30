// The numbers of a run and of an open question as people see them: RUN-003 and OQ-001.
const codeOf = (prefix) => (number) => `${prefix}-${String(number).padStart(3, '0')}`;
export const runCode = codeOf('RUN');
export const questionCode = codeOf('OQ');

const numberOf = (prefix, toCode) => (code) => {
  const number = Number(code.slice(prefix.length + 1));
  return toCode(number) === code ? number : null;
};
/** Null when no run has this code: RUN-0003 is not another name of RUN-003. */
export const runNumber = numberOf('RUN', runCode);
/** The same for a question. */
export const questionNumber = numberOf('OQ', questionCode);
