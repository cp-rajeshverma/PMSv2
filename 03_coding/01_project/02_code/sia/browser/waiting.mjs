// The number of projects that wait for the approval of this person, at "Project setup" in the navigation.
import { askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { countInNavigation } from '../../../../00_foundation/02_code/packages/browser/frame.mjs';
import { ADDRESS } from './states.mjs';

let latest = 0;
/** The server says 0 to those who may not approve. */
export function showWaiting(count) {
  latest += 1; // an answer that is still on its way is older
  countInNavigation(ADDRESS, count, `${count === 1 ? 'project' : 'projects'} waiting for approval`);
}
/** By itself, so it does not keep the session alive, and nobody is told when it fails. */
export async function askWaiting() {
  latest += 1;
  const mine = latest;
  const answer = await askOnce('/projects?for_setup=true&limit=1', undefined, 'GET', { unattended: '1' }).catch(
    () => {},
  );
  if (answer && mine === latest) showWaiting(answer.waiting);
}
