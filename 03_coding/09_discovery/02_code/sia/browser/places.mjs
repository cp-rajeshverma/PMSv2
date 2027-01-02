// What the pages of the expectations share: their addresses, the way to them, and reading what is saved.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { crumbsBehind, noticesAbove, runAddress, runsAddress } from '../../../../02_run/02_code/sia/browser/pages.mjs';

export const TITLE = 'Expectations';
export const expectationsAddress = (code, run) => `${runAddress(code, run)}/expectations`;
export const translateAddress = (code, run) => `${expectationsAddress(code, run)}/translate`;
export const PACKS = 'Requirement packs';
export const packsAddress = (code, run) => `${expectationsAddress(code, run)}/packs`;
export const JOURNEYS = 'Journeys and screens';
export const journeysAddress = (code, run) => `${runAddress(code, run)}/journeys`;
/** chunk: PLAN, or the id of a journey or of a screen, whose page is its mockup. */
export const journeyAddress = (code, run, chunk) => `${journeysAddress(code, run)}/${chunk}`;
export const walkAddress = (code, run, journey) => `${journeyAddress(code, run, journey)}/walk`;
/** Of 05_vision: its chunks, and what they say about users and features. */
export const visionAddress = (code, run) => `${runAddress(code, run)}/vision`;

/** Of the API. */
export const apiOfRun = (code, run) => `/projects/${code}/runs/${run}`;
export const apiOf = (code, run) => `${apiOfRun(code, run)}/expectations`;
/** All of them: a run has at most 300, and an answer has up to 500. */
export const allOf = (code, run) => `${apiOf(code, run)}?limit=500`;
export const readAll = (code, run) => ask(allOf(code, run));
/** The answer to a change has only the first ones of a long list. */
export const whole = async (code, run, answer) => (answer.more ? readAll(code, run) : answer);

/** more: what comes after the project. */
export const crumbsOf = (code, ...more) => crumbsBehind('Stages', code, ...more);

/** problem: what the server said to an action. What it says about the run comes with the way to the runs. */
export const noticesOf = (code, { notices }, problem) =>
  noticesAbove(problem, notices, html`<a class="btn" href="${runsAddress(code)}">Go to the runs</a>`);
