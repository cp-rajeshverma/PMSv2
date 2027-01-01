// The page behind the entry of the menu: the journeys of the active run.
import { activeRunPage } from '../../../../../02_run/02_code/sia/browser/later.mjs';
import { crumbsOf, JOURNEYS, journeysAddress } from '../places.mjs';
import { journeysPage } from './overview.mjs';

export const activeJourneysPage = (code) =>
  activeRunPage({
    ...{ code, title: JOURNEYS, crumbs: crumbsOf(code, JOURNEYS) },
    addressOf: (run) => journeysAddress(code, run),
    pageOf: (run) => journeysPage(code, run),
    belongs: 'Journeys and screens belong to a run.',
  });
