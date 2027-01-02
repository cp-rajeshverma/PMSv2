// What the navigation, the card on the page of a chunk and the pages of the reviews say in the same words. Nothing here knows the page.
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';

/** "Product owner" is "product owner" in the middle of a sentence, and "QA" stays as it is. */
export const inSentence = (name) => name.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLowerCase());
/** "Product owner and experience designer", at the beginning of a sentence. names: of roles. */
export const rolesText = ([first, ...others]) => listOf([first, ...others.map(inSentence)]);

/** Whether this path is a page of the reviews. The menu then marks its entry, and not "Runs". */
export const isReview = (path) => /^\/projects\/[A-Z]{3,6}\/(?:runs\/RUN-\d{3,}\/)?review(?:\/|$)/.test(path);
/** "2 of 4": two decisions wait for me, four in all. Empty when nothing waits at all. data: of readWaiting. */
export const numberText = ({ mine, all }) => (all > 0 ? `${mine} of ${all}` : '');

/**
 * Why a chunk cannot be sent for review now, or undefined. review: of readChunkReview. A check that fails looks at the saved text, so a
 * text that somebody corrects has to be saved first.
 */
export function whyNotSent({ data: { checks }, can: { send } }, { isUnsaved, isOther }) {
  const isAboutText = send.ok || checks.some(({ result }) => result === 'blocking');
  if (isUnsaved && isAboutText) return 'Save the text first.';
  if (isOther && send.ok) return 'Somebody saved another text meanwhile. Load the page again to see it.';
  return send.ok ? undefined : send.why;
}
