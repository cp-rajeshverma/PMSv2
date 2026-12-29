// The number of a run as people see it: RUN-003.
export const runCode = (number) => `RUN-${String(number).padStart(3, '0')}`;

/** Null when no run has this code: RUN-0003 is not another name of RUN-003. */
export function runNumber(code) {
  const number = Number(code.slice('RUN-'.length));
  return runCode(number) === code ? number : null;
}
