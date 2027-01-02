// A saved mockup, only to read: for 10_review, in which somebody decides about it. It is shown behind the same two walls as on its own page.
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { readJourneys } from '../journeys/read.mjs';
import { leadsPart, mockupPart, startMockup } from '../mockups/frame.mjs';
import { leadsToText } from '../mockups/values.mjs';
import { apiOfRun } from '../places.mjs';

const SAVED = { is: 'saved' };

/** place: { code, run, screen }. asking: when the page asks by itself. Gives { place, name, actions } for the other two. */
export async function readSavedMockup(place, asking = ask) {
  const { code, run, screen } = place;
  const [{ data }, journeys] = await Promise.all([
    asking(`${apiOfRun(code, run)}/mockups/${screen}`),
    readJourneys(code, run, asking),
  ]);
  return { place, name: data.name, actions: data.leads_to.map((one) => leadsToText(one, journeys.data.screens)) };
}
export const savedMockup = ({ place, name, actions }) =>
  html`${mockupPart(place, name, SAVED)}${leadsPart(place, actions)}`;
/** view: with the mockup in it. */
export const startSavedMockup = (view, { place, name }) => startMockup(view, place, name, SAVED);
