// Which project the pages are about: the one in the address, otherwise the one that was chosen last.
import { keepSetting, setting } from '../../../../00_foundation/02_code/packages/browser/keep.mjs';
import { overviewAddress } from './places.mjs';
import { aboutProjects, shownProjects } from './projects.mjs';

const SETTING = 'project'; // { person, code }: another person in the same browser starts with a choice of their own
const IN_ADDRESS = /^\/projects\/([A-Z]{3,6})(?:\/|$)/;
let person;
let chosen;

/** code: of the person to whom this page belongs. */
export function startSelector(code) {
  person = code;
  const kept = setting(SETTING) ?? {};
  chosen = kept.person === person ? kept.code : undefined;
}

const isShown = (code) => shownProjects().some((project) => project.code === code);
/** The code, or undefined without any project. One that was archived gives its place to the first one until it is back. */
export const projectOfNow = () => (isShown(chosen) ? chosen : shownProjects()[0]?.code);

/** For openFrame. path: of the page. On the page of a project that is not shown none is chosen. */
export function projectSelector(path) {
  const inAddress = IN_ADDRESS.exec(path)?.[1];
  if (isShown(inAddress) && inAddress !== chosen) {
    chosen = inAddress;
    keepSetting(SETTING, { person, code: chosen });
  }
  const code = inAddress ? shownProjects().find((one) => one.code === inAddress)?.code : projectOfNow();
  const { notices, hasRole } = aboutProjects();
  return {
    label: 'Project',
    none: hasRole && notices.length === 0 ? 'No approved project' : 'No project',
    ask: 'Choose a project',
    options: shownProjects().map((one) => ({ href: overviewAddress(one.code), name: one.title })),
    value: code && overviewAddress(code),
  };
}
