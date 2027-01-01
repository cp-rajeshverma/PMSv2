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
/** code: of the project to which a pack or a template belongs, or undefined for the platform. */
export const packsAddress = (code) => (code ? `#/projects/${code}/packs` : PACKS);
export const templatesAddress = (code) => (code ? `#/projects/${code}/templates` : TEMPLATES);
export const packAddress = (id, code) => `${packsAddress(code)}/${id}`;
export const packChangeAddress = (id, code) => `${packAddress(id, code)}/edit`;
export const templateAddress = (id, code) => `${templatesAddress(code)}/${id}`;
/** The same place for the server. */
export const apiAt = (code) => (code ? `/projects/${code}` : '');
/** Whether this path is a list of packs, or a page of one. */
export const isPacks = (path) => /^\/(?:projects\/[A-Z]{3,6}\/)?packs(?:\/|$)/.test(path);
export const isTemplates = (path) => /^\/(?:projects\/[A-Z]{3,6}\/)?templates(?:\/|$)/.test(path);
