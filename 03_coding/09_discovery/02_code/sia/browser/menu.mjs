// The entries of stage 1 in the menu: the expectations, and the journeys with their screens.
import { projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';

/** The address of an entry, or undefined when no project is approved. */
const homeOf = (name) => {
  const code = projectOfNow();
  return code && `#/projects/${code}/${name}`;
};
export const expectationsHome = () => homeOf('expectations');
export const journeysHome = () => homeOf('journeys');
/** Whether this path is a page of it. The menu then marks its entry, and not "Runs". */
export const isExpectations = (path) =>
  /^\/projects\/[A-Z]{3,6}\/(?:runs\/RUN-\d{3,}\/)?expectations(?:\/|$)/.test(path);
export const isJourneys = (path) => /^\/projects\/[A-Z]{3,6}\/(?:runs\/RUN-\d{3,}\/)?journeys(?:\/|$)/.test(path);
