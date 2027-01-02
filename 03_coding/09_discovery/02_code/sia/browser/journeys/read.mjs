// What the pages of the journeys ask the server for, and what they say about the run in the same way.
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { noticesAbove, runsAddress } from '../../../../../02_run/02_code/sia/browser/pages.mjs';
import { apiOfRun, journeyAddress } from '../places.mjs';
import { PLAN } from './values.mjs';

export const apiOfJourneys = (code, run) => `${apiOfRun(code, run)}/journeys`;
export const readJourneys = (code, run, asking = ask) => asking(apiOfJourneys(code, run));
/** How many business requirements are confirmed: only they can be planned (RULE-DIS-14). */
export const countInForce = async (code, run) =>
  (await ask(`${apiOfRun(code, run)}/requirements?kind=business&limit=1`)).data.in_force;

const isAbout = (codes, { text }) => codes.some((code) => text.includes(code));
/** What the server says about the run, without what it says about the plan. answer: of readJourneys. */
export const noticesOfRun = ({ data: { notices, not_planned: lost } }) => notices.filter((one) => !isAbout(lost, one));

/** Each notice leads to where something can be done about it. */
export const noticesOfJourneys = (code, run, answer) => {
  const ofRun = noticesOfRun(answer);
  const ofPlan = answer.data.notices.filter((one) => !ofRun.includes(one));
  // While something can be drafted the run is active, and what is said then is not about it.
  const toRuns = !answer.can.draft.ok && html`<a class="btn" href="${runsAddress(code)}">Go to the runs</a>`;
  return html`${noticesAbove(undefined, ofRun, toRuns)}${noticesAbove(
    undefined,
    ofPlan,
    html`<a class="btn" href="${journeyAddress(code, run, PLAN)}">Open the plan</a>`,
  )}`;
};
