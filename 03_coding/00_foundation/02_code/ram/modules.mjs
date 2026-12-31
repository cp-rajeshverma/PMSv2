import { activityService } from '../../../03_activity-log/02_code/ram/server/service.mjs';
import { accessService } from '../../../04_user-access/02_code/packages/server/service.mjs';
import { usageService } from '../../../06_usage/02_code/ram/server/service.mjs';
import { dashboardService } from '../../../07_dashboard/02_code/ram/server/service.mjs';

/**
 * The modules of RAM, with the features of all of them declared but not saved. For the server and for commands: a module
 * that is missing here would lose its features when a command saves them.
 * exchange: the folder shared with SIA. log: the server log. Only the server has them.
 */
export function modulesOf({ database, now, settings, exchange, log }) {
  const activity = activityService({ now });
  const { ADDRESS: address, OWN_COMPANY: organization } = settings;
  // User access asks for projects, and the dashboard asks for organizations. Neither imports the other's code for it.
  let dashboard;
  const access = accessService({
    ...{ app: 'ram', database, now, activity, address, organization },
    findProject: (code) => dashboard.findProject(code),
    projectWithId: (id) => dashboard.projectWithId(id),
    projectsOfCustomer: (customer) => dashboard.projectsOfCustomer(customer),
    // Project setup is a page of SIA.
    mayOpenSetup: () => false,
  });
  dashboard = dashboardService({ database, now, access, exchange, log });
  const usage = usageService({ database, now, access, dashboard });
  return { access, dashboard, usage };
}
