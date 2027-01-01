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

export const PACKS = '#/packs';
export const TEMPLATES = '#/templates';
export const packAddress = (id) => `${PACKS}/${id}`;
export const packChangeAddress = (id) => `${packAddress(id)}/edit`;
export const templateAddress = (id) => `${TEMPLATES}/${id}`;
/** Whether this path is the list of packs, or a page of one. */
export const isPacks = (path) => /^\/packs(?:\/|$)/.test(path);
export const isTemplates = (path) => /^\/templates(?:\/|$)/.test(path);
