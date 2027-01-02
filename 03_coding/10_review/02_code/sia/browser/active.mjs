// The page behind the entry of the menu: what waits in the active run.
import { activeRunPage } from '../../../../02_run/02_code/sia/browser/later.mjs';
import { crumbsBehind } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { sectionAddress, TITLE } from './places.mjs';
import { sectionReviewPage } from './section.mjs';

export const activeReviewPage = (code) =>
  activeRunPage({
    ...{ code, title: TITLE, crumbs: crumbsBehind('Work', code, TITLE) },
    addressOf: (run) => sectionAddress(code, run),
    pageOf: (run) => sectionReviewPage(code, run),
    belongs: 'What is reviewed belongs to a run.',
  });
