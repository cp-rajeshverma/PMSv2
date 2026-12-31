// What RAM shows of the projects, and the import of what SIA published. Every rule about it is in this folder (ADR-010).
// Other modules use only this file.
import contract from './contract.json' with { type: 'json' };
import { noticesFor } from './notices.mjs';
import * as store from './store.mjs';
import { takingOver } from './take-over.mjs';

const FEATURE = 'overview.read';
const runCode = (number) => `RUN-${String(number).padStart(3, '0')}`;

/** access: the service of 04_user-access. exchange, log: of the server. A command has none, and takes over nothing. */
export function dashboardService({ database, now, access, exchange, log }) {
  access.declareFeatures([
    {
      ...{ code: FEATURE, name: 'See the overview of a project', module: '07_dashboard' },
      roles: [...access.rolesInProject, 'platform_admin'],
    },
  ]);
  const parts = new Map();
  const customerWork = [];
  const { begin, look, problemsOf } = takingOver({ database, now, access, exchange, log, parts, customerWork });

  /** RULE-DSH-06: one that is archived does not exist for RAM. */
  const shown = (code) => {
    const project = store.findProject(database, code);
    return project?.is_active === 1 ? project : undefined;
  };
  const publishRow = (code) => {
    const project = shown(code);
    return project && store.findPublish(database, project.id);
  };
  const noticesOf = (code) => noticesFor(problemsOf(code), publishRow(code) !== undefined);

  return {
    /** Called when the server listens. Gives the function that ends it. */
    begin,
    /** One look at the exchange folder. "begin" repeats it every ten seconds. */
    look,

    /**
     * For a capability that shows a part of the published run. schema: of the part. replace(transaction, project, part,
     * publish): puts it in the place of everything it had of this project (RULE-DSH-03). part: undefined when the publish
     * has none. project: { id, org_id, code }. publish: { sequence, at, run }.
     */
    register({ name, schema, replace }) {
      if (parts.has(name)) throw new Error(`The part ${name} is registered twice`);
      parts.set(name, { schema, replace });
    },
    /** work(transaction, { id, org_id, code }): when the list names another customer, in the same change (RULE-DSH-07). */
    onCustomerChange(work) {
      customerWork.push(work);
    },

    /** For user access. The first gives only projects that are shown. */
    findProject(code) {
      const project = shown(code);
      return project && { id: project.id, org_id: project.org_id, code: project.code };
    },
    /** Also one that is archived, because roles still point to it. isHidden: nobody sees it at the moment. */
    projectWithId(id) {
      const project = store.findById(database, id);
      return project && { code: project.code, title: project.title, isHidden: project.is_active === 0 };
    },
    projectsOfCustomer: (organization) => store.idsOfCustomer(database, organization),

    /** The publish that RAM shows: { run, at }, or null (BR-DSH-03). */
    publishOf(code) {
      const publish = publishRow(code);
      return publish ? { run: runCode(publish.run_number), at: publish.published_at } : null;
    },
    /** [{ kind, text }] for every page of the project (RULE-DSH-04, RULE-DSH-08). */
    noticesOf,

    /** The projects that this person may see, by title (BR-DSH-05). */
    listShownProjects(person) {
      const ids = access.projectsOf(person.id, FEATURE);
      const projects = store
        .allProjects(database)
        .filter(({ id, is_active }) => is_active === 1 && (ids === 'all' || ids.includes(id)))
        .sort((a, b) => a.title.localeCompare(b.title, 'en') || a.id - b.id);
      const published = new Set(store.publishedProjects(database));
      return {
        data: projects.map(({ code, title }) => ({ project: code, title })),
        notices: noticesFor(
          problemsOf(),
          projects.some(({ id }) => published.has(id)),
        ),
      };
    },
    /** The check has found the project already. */
    readOverview(code) {
      const { org_id, title } = shown(code);
      const publish = publishRow(code);
      return {
        data: {
          ...{ project: code, title, customer: access.nameOfOrganization(org_id) },
          published: publish
            ? {
                ...{ run: runCode(publish.run_number), purpose: publish.purpose, started_at: publish.run_started_at },
                ...{ at: publish.published_at, by: publish.published_by },
              }
            : null,
        },
        notices: noticesOf(code),
      };
    },

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const lost = store.organizations(database).filter(({ id }) => access.nameOfOrganization(id) === undefined);
      const rows = [...Map.groupBy(lost, ({ table }) => table)].map(([table, list]) => ({
        ...{ table, column: 'org_id' },
        rows: list.reduce((sum, one) => sum + one.rows, 0),
      }));
      const publishes = store.lostPublishes(database);
      return publishes === 0 ? rows : [...rows, { table: 'published_run', column: 'project_id', rows: publishes }];
    },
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
