// What a person types about somebody: email, name, reason.
import { hasHidden, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';

/** The form in which an email is saved and compared (RULE-ACC-02). */
export const emailOf = (text) => text.trim().toLowerCase();
export const LONGEST_NAME = 80; // as in the contract
export const nameOf = (text) =>
  text
    .replace(/\p{Zs}+/gu, ' ')
    .trim()
    .normalize('NFC');

/** What is wrong with a text, or undefined. After nameOf, because that can make a text longer. */
export function problemOf(text, most) {
  if ([...text].length > most) return `has more than ${most} characters`;
  if (hasHidden(text)) return 'has more than one line, or characters that nobody can see';
  if (!saysSomething(text)) return 'has no letter and no number';
  return undefined;
}
