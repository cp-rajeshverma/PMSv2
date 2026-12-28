// Codes of people and organizations, for addresses.

/** "Zoë Müller" is zoe-muller. Nothing is left of a name without Latin letters. */
const codeOf = (name) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** A code that nobody has yet. instead: when nothing is left of the name. */
export function freeCode(name, instead, isTaken) {
  const base = codeOf(name) || instead;
  let code = base;
  for (let number = 2; isTaken(code); number++) code = `${base}-${number}`;
  return code;
}
