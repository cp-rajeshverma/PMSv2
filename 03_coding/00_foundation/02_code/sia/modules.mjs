import { projectService } from '../../../01_project/02_code/sia/server/service.mjs';
import { runService } from '../../../02_run/02_code/sia/server/service.mjs';
import { activityService } from '../../../03_activity-log/02_code/sia/server/service.mjs';
import { accessService } from '../../../04_user-access/02_code/packages/server/service.mjs';
import { libraryService } from '../../../08_configuration/02_code/sia/server/service.mjs';

/**
 * The modules of SIA, with the features of all of them declared but not saved. For the server and for
 * commands: a module that is missing here would lose its features when a command saves them.
 * folders: the project folders. exchange: the folder shared with RAM. jobs. log: the server log. Only the server has them.
 */
export function modulesOf({ database, now, settings, folders, exchange, jobs, log }) {
  const activity = activityService({ database, now });
  const { ADDRESS: address, OWN_COMPANY: organization } = settings;
  // User access asks for projects, and the project module asks who somebody is. Neither imports the other's code
  // for it: these functions are called only after the start.
  let projects;
  const access = accessService({
    ...{ app: 'sia', database, now, activity, address, organization },
    findProject: (code) => projects.findProject(code),
    projectWithId: (id) => projects.projectWithId(id),
    projectsOfCustomer: (organization) => projects.projectsOfCustomer(organization),
    mayOpenSetup: (person) => projects.mayOpenSetup(person),
  });
  const library = libraryService({ database, now, activity, access, log });
  projects = projectService({
    ...{ database, now, activity, access, folders, exchange, jobs },
    library: library.current,
  });
  const runs = runService({ database, now, activity, access, projects, folders, exchange, jobs, log });
  return { access, projects, library, runs };
}
