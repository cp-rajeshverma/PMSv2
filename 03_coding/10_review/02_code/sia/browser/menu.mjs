// The entry "Section review" in the menu, with the number of decisions that wait (REV-05).
import { askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { countInNavigation } from '../../../../00_foundation/02_code/packages/browser/frame.mjs';
import { projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { numberText } from './words.mjs';

const homeOf = (code) => `#/projects/${code}/review`;
/** The address of the entry, or undefined when no project is approved. */
export const reviewHome = () => {
  const code = projectOfNow();
  return code && homeOf(code);
};

let latest = 0;
let asked; // the project of the last question
/** By itself, so it does not keep the session alive, and nobody is told when it fails. */
export async function askReviews() {
  const code = projectOfNow();
  asked = code;
  latest += 1;
  const mine = latest;
  if (!code) return;
  const address = `/projects/${code}/waiting-reviews`;
  const answer = await askOnce(address, undefined, 'GET', { unattended: '1' }).catch(() => undefined);
  if (answer && mine === latest) countInNavigation(homeOf(code), numberText(answer.data), 'decisions wait for you');
}
/** With every page: SIA was just opened, or the person chose another project. */
export const askReviewsOfOther = () => {
  if (projectOfNow() !== asked) askReviews();
};
