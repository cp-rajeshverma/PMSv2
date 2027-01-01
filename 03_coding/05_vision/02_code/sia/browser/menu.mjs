// The entry of the vision in the menu.
import { projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';

/** The address of the entry, or undefined when no project is approved. */
export const visionHome = () => {
  const code = projectOfNow();
  return code && `#/projects/${code}/vision`;
};
/** Whether this path is a page of the vision. The menu then marks its entry, and not "Runs". */
export const isVision = (path) => /^\/projects\/[A-Z]{3,6}\/(?:runs\/RUN-\d{3,}\/)?vision(?:\/|$)/.test(path);
