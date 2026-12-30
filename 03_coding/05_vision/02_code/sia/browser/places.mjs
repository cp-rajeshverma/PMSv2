// What the pages of the vision share: their addresses, the way to them, and what is said in the same words everywhere.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { crumbsBehind, noticesAbove, runAddress, runsAddress } from '../../../../02_run/02_code/sia/browser/pages.mjs';

export const CANVAS = 'Vision canvas';
export const visionAddress = (code, run) => `${runAddress(code, run)}/vision`;
/** place: the id of a question, "volumes" or "later". */
export const questionAddress = (code, run, place) => `${visionAddress(code, run)}/questions/${place}`;
export const chunkAddress = (code, run, chunk) => `${visionAddress(code, run)}/${chunk}`;
export const contextAddress = (code, run) => `${visionAddress(code, run)}/context`;
export const missingAddress = (code, run) => `${visionAddress(code, run)}/missing`;

/** Of the API. */
export const apiOf = (code, run) => `/projects/${code}/runs/${run}/vision`;
export const readVision = (code, run) => ask(apiOf(code, run));

/** more: what comes after the project. */
export const crumbsOf = (code, ...more) => crumbsBehind('Stages', code, ...more);
/** The same for a page behind the canvas. */
export const crumbsBehindCanvas = (code, run, ...more) =>
  crumbsOf(code, { href: visionAddress(code, run), label: CANVAS }, ...more);

const numbers = new Intl.NumberFormat('en-US');
export const numberOf = (number) => numbers.format(number);

/** ["A", "B", "C"]: A, B and C */
export const listOf = (names) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');

/**
 * problem: what the server said to an action. data: of readVision. What it says about the run comes with the way to the runs,
 * because that is where it can be changed.
 */
export const noticesOf = (code, { steps, notices }, problem) =>
  noticesAbove(
    problem,
    notices,
    steps.length > 0 && html`<a class="btn" href="${runsAddress(code)}">Go to the runs</a>`,
  );

export const backToCanvas = (code, run) =>
  html`<a class="btn" href="${visionAddress(code, run)}">Back to the vision canvas</a>`;
