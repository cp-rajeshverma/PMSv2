// Which project the pages of a run are about: the one in the address, otherwise the one that was chosen last.
import { keepSetting, setting } from '../../../../00_foundation/02_code/packages/browser/keep.mjs';
import { approvedProjects } from '../../../../01_project/02_code/sia/browser/pages.mjs';

const SETTING = 'project'; // { person, code }: another person in the same browser starts with a choice of their own
const IN_ADDRESS = /^\/projects\/([A-Z]{3,6})\//;
let person;
let chosen;

/** code: of the person to whom this page belongs. */
export function startSelector(code) {
  person = code;
  const kept = setting(SETTING) ?? {};
  chosen = kept.person === person ? kept.code : undefined;
}

const runsOf = (code) => `#/projects/${code}/runs`;
const isApproved = (code) => approvedProjects().some((project) => project.code === code);
/** One that was archived meanwhile gives its place to the first one, and gets it back when it is restored. */
export const projectOfNow = () => (isApproved(chosen) ? chosen : approvedProjects()[0]?.code);

/** The first page of the project of now, or undefined when none is approved. */
export const runsHome = () => {
  const code = projectOfNow();
  return code && runsOf(code);
};

/** For openFrame. An archived project is not in the list, so on its pages none is chosen. path: of the page. */
export function projectSelector(path) {
  const inAddress = IN_ADDRESS.exec(path)?.[1];
  if (isApproved(inAddress) && inAddress !== chosen) {
    chosen = inAddress;
    keepSetting(SETTING, { person, code: chosen });
  }
  const code = inAddress ? approvedProjects().find((one) => one.code === inAddress)?.code : projectOfNow();
  return {
    ...{ label: 'Project', none: 'No approved project', ask: 'Choose a project' },
    options: approvedProjects().map((one) => ({ href: runsOf(one.code), name: one.title })),
    value: code && runsOf(code),
  };
}
