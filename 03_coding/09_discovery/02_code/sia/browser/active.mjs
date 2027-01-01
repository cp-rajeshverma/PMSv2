// The page behind the entry of the menu: the expectations of the active run.
import { activeRunPage } from '../../../../02_run/02_code/sia/browser/later.mjs';
import { expectationsPage } from './expectations.mjs';
import { crumbsOf, expectationsAddress, TITLE } from './places.mjs';

/** name: of the person who is signed in. */
export const activeExpectationsPage = (code, name) =>
  activeRunPage({
    ...{ code, title: TITLE, crumbs: crumbsOf(code, TITLE) },
    addressOf: (run) => expectationsAddress(code, run),
    pageOf: (run) => expectationsPage(code, run, { name }),
    belongs: 'What people expect belongs to a run.',
  });
