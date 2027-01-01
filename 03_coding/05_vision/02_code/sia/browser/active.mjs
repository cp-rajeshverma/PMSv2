// The page behind the entry of the menu: the vision of the active run.
import { activeRunPage } from '../../../../02_run/02_code/sia/browser/later.mjs';
import { overviewPage } from './overview.mjs';
import { CANVAS, crumbsOf, visionAddress } from './places.mjs';

export const activeVisionPage = (code) =>
  activeRunPage({
    ...{ code, title: CANVAS, crumbs: crumbsOf(code, CANVAS) },
    addressOf: (run) => visionAddress(code, run),
    pageOf: (run) => overviewPage(code, run),
    belongs: 'What you describe here belongs to a run.',
  });
