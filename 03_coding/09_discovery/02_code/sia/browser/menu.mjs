// The entry of the expectations in the menu.
import { projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';

/** The address of the entry, or undefined when no project is approved. */
export const expectationsHome = () => {
  const code = projectOfNow();
  return code && `#/projects/${code}/expectations`;
};
/** Whether this path is a page of the expectations. The menu then marks its entry, and not "Runs". */
export const isExpectations = (path) =>
  /^\/projects\/[A-Z]{3,6}\/(?:runs\/RUN-\d{3,}\/)?expectations(?:\/|$)/.test(path);
