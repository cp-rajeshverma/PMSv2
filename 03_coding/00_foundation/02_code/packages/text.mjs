// Texts that a person typed.

// Also letters that look like nothing, and signs that turn the direction of the text around.
const HIDDEN = /(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u;
// Some languages need these two between letters.
const LOOSE_JOINER = /(?<![\p{L}\p{M}])[\u200c\u200d]|[\u200c\u200d](?!\p{L})/u;

/** True for more than one line, and for characters that nobody can see. Two texts that look the same could differ. */
export const hasHidden = (text) => HIDDEN.test(text) || LOOSE_JOINER.test(text);

/** Not only spaces and signs. */
export const saysSomething = (text) => /[\p{L}\p{N}]/u.test(text);
