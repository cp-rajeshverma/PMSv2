// Texts that a person typed.

// Also letters that look like nothing, and signs that turn the direction of the text around.
const HIDDEN = /(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u;
// Some languages need these two between letters.
const LOOSE_JOINER = /(?<![\p{L}\p{M}])[\u200c\u200d]|[\u200c\u200d](?!\p{L})/u;

/** True for more than one line, and for characters that nobody can see. Two texts that look the same could differ. */
export const hasHidden = (text) => HIDDEN.test(text) || LOOSE_JOINER.test(text);

// An emoji as a whole, because some hold characters that nobody can see and would fall apart without them.
const HIDDEN_BUT_NOT_IN_EMOJI = new RegExp(
  `(?<emoji>\\p{RGI_Emoji})|(?!\\n)(?:${HIDDEN.source}|${LOOSE_JOINER.source})`,
  'gv',
);
/**
 * Takes out what nobody can see, for a longer text: copied from Word or a web page it can hold such characters, and the
 * person could not find them. They could also hide something in a prompt (S05-9). Lines, emoji and joined letters stay.
 */
export const withoutHidden = (text) => text.replace(HIDDEN_BUT_NOT_IN_EMOJI, (_found, emoji) => emoji ?? '');

/** What a person typed into a field with several lines, as it is saved: no spaces at the end of a line or of the text. */
export const cleanText = (text) =>
  withoutHidden(text.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n').replace(/\t/g, ' '))
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim()
    .normalize('NFC');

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
