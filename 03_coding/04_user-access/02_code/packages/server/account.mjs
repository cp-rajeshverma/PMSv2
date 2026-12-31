// The own account, as the pages need it: who I am, what I may do, and where I am signed in.
import * as store from './store.mjs';

const ONLY_OWN_COMPANY = 'Tokens and cost are shown only to people of the company that runs this platform.';

/** projectWithId(id): { code, title, isHidden: left out, or whether nobody sees it at the moment }, or undefined. mayOpenSetup(id): of a user. */
export function accounts({ database, sessions, projectWithId, mayOpenSetup }) {
  /** The name of the first role that allows it (RULE-ACT-04), or undefined. */
  const roleWith = (user, feature, project) =>
    store.rolesThatCount(database, { user, feature, project }).find((role) => role.allowed === 1)?.name;
  const mayUse = (user, feature, project) => roleWith(user, feature, project) !== undefined;
  /**
   * RULE-ACC-11: tokens and cost are for platform admins, and for people of the own company with a role in this project. Without
   * a project a role in any of them counts. A feature cannot say this, because it belongs to a role and not to a company.
   */
  const seesCost = (id, project) => {
    if (store.findUser(database, id)?.is_active !== 1) return false;
    const roles = store.rolesOfUser(database, id);
    if (roles.some(({ code, project_id }) => code === 'platform_admin' && project_id === null)) return true;
    const isHere = ({ scope, project_id }) =>
      scope === 'project' && project_id !== null && (!project || project_id === project.id);
    return store.findAccount(database, id).is_platform_owner === 1 && roles.some(isHere);
  };
  const allowed = (ok, why) => (ok ? { ok } : { ok, why });

  /** The projects in which a user has a role, by title: [{ id, project: its code, title, roles }]. */
  const projectsOf = (id) => {
    const roles = store.rolesOfUser(database, id).filter(({ scope }) => scope === 'project');
    const projects = [...Map.groupBy(roles, ({ project_id }) => project_id)].flatMap(([projectId, list]) => {
      const project = projectWithId(projectId);
      if (!project || project.isHidden) return []; // the nightly look reports one that does not exist
      const named = list.map(({ code, name }) => ({ role: code, name }));
      return [{ id: projectId, project: project.code, title: project.title, roles: named }];
    });
    return projects.sort((a, b) => a.title.localeCompare(b.title, 'en'));
  };

  /** session: the one of this browser. */
  const accountOf = (id, session) => {
    const user = store.findAccount(database, id);
    const roles = store.rolesOfUser(database, id);
    const everywhere = (code) => roles.some((role) => role.code === code && role.project_id === null);
    const isPlatformAdmin = everywhere('platform_admin');
    const open = sessions.openOnes(id);
    return {
      data: {
        user: user.code,
        name: user.name,
        email: user.email,
        organization: { organization: user.org_code, name: user.org_name, own: user.is_platform_owner === 1 },
        platform_admin: isPlatformAdmin,
        initiator: everywhere('initiator'),
        projects: projectsOf(id).map(({ id: _id, ...project }) => project),
        signed_in: open.map((one) => ({ since: one.created_at, this_browser: one.id === session })),
        session_ends_at: open.find((one) => one.id === session).expires_at,
      },
      can: {
        setup: allowed(mayOpenSetup(id), 'Ask a project admin to make a change, or to give you access.'),
        users: allowed(mayUse(user, 'user.read'), 'Only admins and initiators see all users.'),
        platform: allowed(isPlatformAdmin, 'Only a platform admin changes platform settings.'),
        invite: allowed(mayUse(user, 'user.invite'), 'Ask a project admin to invite someone or to change a role.'),
        cost: allowed(seesCost(id), ONLY_OWN_COMPANY),
      },
    };
  };

  return { roleWith, mayUse, seesCost, projectsOf, accountOf };
}
