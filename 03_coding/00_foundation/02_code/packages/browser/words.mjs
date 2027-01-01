// Numbers and lists in sentences for people.
const numbers = new Intl.NumberFormat('en-US');
export const numberOf = (number) => numbers.format(number);

/** ["A", "B", "C"]: A, B and C */
export const listOf = (names) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
