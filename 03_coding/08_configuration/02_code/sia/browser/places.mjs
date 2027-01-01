// Where the pages about models and calls are.
import { projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';

export const MODELS = '#/models';
export const ALL_CALLS = '#/calls';
export const callsAddress = (code) => `#/projects/${code}/calls`;
/** The entry of the menu: the calls of the project of now, or undefined when none is approved. */
export const callsHome = () => {
  const code = projectOfNow();
  return code && callsAddress(code);
};
/** Whether this path is a page about calls, of one project or of all. */
export const isCalls = (path) => /^\/(?:projects\/[A-Z]{3,6}\/)?calls$/.test(path);
