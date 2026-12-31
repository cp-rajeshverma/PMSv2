// What RAM shows of the projects, and the import of what SIA published. Every rule about it is in this folder (ADR-010).
// Other modules use only this file.
import contract from './contract.json' with { type: 'json' };

const FEATURE = 'overview.read';

/** access: the service of 04_user-access. exchange, log: of the server. A command has none, and takes over nothing. */
export function dashboardService({ access }) {
  access.declareFeatures([
    {
      ...{ code: FEATURE, name: 'See the overview of a project', module: '07_dashboard' },
      roles: [...access.rolesInProject, 'platform_admin'],
    },
  ]);
  const notBuilt = () => {
    throw new Error('Not built yet');
  };
  return {
    begin: () => async () => {},
    register() {},
    onCustomerChange() {},
    findProject: () => undefined,
    projectWithId: () => undefined,
    projectsOfCustomer: () => [],
    publishOf: () => null,
    noticesOf: () => [],
    lostRows: () => [],
    listShownProjects: notBuilt,
    readOverview: notBuilt,
  };
}

/** The routes of the dashboard. */
export const dashboardApi = (dashboard) => ({
  contract,
  handlers: {
    listShownProjects: ({ person }) => dashboard.listShownProjects(person),
    readOverview: ({ path }) => dashboard.readOverview(path.code),
  },
});
