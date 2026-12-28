// Texts that a person typed.

// Also letters that look like nothing, and signs that turn the direction of the text around.
const HIDDEN = /(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u;
// Some languages need these two between letters.
const LOOSE_JOINER = /(?<![\p{L}\p{M}])[\u200c\u200d]|[\u200c\u200d](?!\p{L})/u;

/** True for more than one line, and for characters that nobody can see. Two texts that look the same could differ. */
export const hasHidden = (text) => HIDDEN.test(text) || LOOSE_JOINER.test(text);

/** Not only spaces and signs. */
export const saysSomething = (text) => /[\p{L}\p{N}]/u.test(text);

/** A text of one line as it is saved: no spaces around it, and never two in a row. */
export const cleanLine = (text) =>
  text
    .replace(/\p{Zs}+/gu, ' ')
    .trim()
    .normalize('NFC');

/**
 * To compare names: capital letters and spaces make no difference. In capitals in between, because "ß" is then "SS".
 * In small letters before that, because the capital "ẞ" would stay as it is.
 */
export const keyOf = (text) =>
  cleanLine(text.replace(/\s+/g, ' ')).toLowerCase().toUpperCase().toLowerCase().normalize('NFC');

/** What is wrong with a text, or undefined. After cleanLine, because that can make a text longer. */
export function problemOf(text, most) {
  if ([...text].length > most) return `has more than ${most} characters`;
  if (hasHidden(text)) return 'has more than one line, or characters that nobody can see';
  if (!saysSomething(text)) return 'has no letter and no number';
  return undefined;
}
