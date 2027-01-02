// The addresses of the reviews, of the pages and of the API.
import { runAddress } from '../../../../02_run/02_code/sia/browser/pages.mjs';

export const TITLE = 'Section review';
export const sectionAddress = (code, run) => `${runAddress(code, run)}/review`;
export const reviewAddress = (code, run, document, chunk) => `${sectionAddress(code, run)}/${document}/${chunk}`;

/** Of the API. */
export const apiOfRun = (code, run) => `/projects/${code}/runs/${run}`;
export const apiOfChunk = ({ code, run, document, chunk }) =>
  `${apiOfRun(code, run)}/documents/${document}/chunks/${chunk}`;
