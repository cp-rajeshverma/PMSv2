// Who is asking, and what this person may do. Other modules use only this file.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { accounts as accountsOf } from './account.mjs';
import { networkLimit, removeOldAttempts, WAIT_ACTIONS, wrongAttempts } from './attempts.mjs';
import { featureList } from './features.mjs';
import { ACTIONS, firstPerson, ownOrganization } from './first-person.mjs';
import { checkPlace, forProjects, PROJECT_ACTIONS } from './for-projects.mjs';
import { removeOldLinks } from './links.mjs';
import { OWN_ACCOUNT, OWN_ACTIONS, ownAccount } from './own-account.mjs';
import { passwordHashes } from './passwords.mjs';
import { ROLES } from './roles.mjs';
import { sessionsOf } from './sessions.mjs';
import { signingIn } from './sign-in.mjs';
import { lostProjects, lostRows, rolesThatCount, rolesWith } from './store.mjs';

const SIGNED_IN = 'signed_in';
const REVIEWER_ROLES = ROLES.filter(({ isReviewer }) => isReviewer).map(({ code, name }) => ({ role: code, name }));
const ROLES_IN_PROJECT = ROLES.filter(({ scope }) => scope === 'project').map(({ code }) => code);

/**
 * Access of one application. The start makes one. app: sia or ram, because each has its own cookie (RULE-ACC-01).
 * organization: name of the own one (OWN_COMPANY). address: where people open this application, for links.
 * findProject(code): { id, org_id: the customer }, and projectWithId(id): { code, title, isHidden }. Both give undefined for one
 * that does not exist. projectsOfCustomer(organization): the ids of its projects. The module that owns the projects
 * gives all three, and mayOpenSetup(person): whether Project setup is for this person. RAM has no such page.
 */
export function accessService({
  app,
  database,
  now,
  activity,
  organization,
  address,
  findProject = () => undefined,
  projectWithId = () => undefined,
  projectsOfCustomer = () => [],
  mayOpenSetup = () => false,
}) {
  activity.declare([...ACTIONS, ...WAIT_ACTIONS, ...OWN_ACTIONS, ...PROJECT_ACTIONS]);
  const features = featureList({ database, now, activity });
  const sessions = sessionsOf({ app, database, now });
  const own = {
    ...{ database, now, activity, sessions },
    passwords: passwordHashes(),
    accounts: accountsOf({ database, sessions, projectWithId, mayOpenSetup }),
    refuseTooMany: networkLimit(now),
    attempts: wrongAttempts({ database, now, activity }),
  };

  return {
    // signIn, signOut, checkToken, signUp, resetPassword, changePassword, signOutElsewhere, getAccount
    ...signingIn(own),
    ...ownAccount(own),
    // roleWith, mayUse, namesWith, reviewRoles, namesWithRole, seesCost, projectsOf, mayHaveCustomer, addProjectAdmin, organizationNamed, ownerId, nameOfUser, nameOfOrganization
    ...forProjects({ ...own, features, projectsOfCustomer }),
    /** The id of the own organization, or undefined before the first person. */
    ownOrganization: () => ownOrganization(database, organization)?.id,
    /** The codes of all roles that somebody can have in a project, for a feature that everybody there has. */
    rolesInProject: ROLES_IN_PROJECT,
    /** Those who can decide about a chunk (RULE-REV-04): [{ role: the code, name }]. */
    reviewerRoles: REVIEWER_ROLES,
    /** At each start and every night. What has ended is of no use any more, and a part of it is about people (S04-9). */
    removeOld(transaction) {
      sessions.removeEnded(transaction);
      removeOldAttempts(transaction, now());
      removeOldLinks(transaction, now());
    },
    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows: () => [...lostRows(database), ...lostProjects(database, (id) => projectWithId(id) !== undefined)],
    /** Makes the features of a module known: [{ code, name, module, roles: those that have it at first, locked }]. */
    declareFeatures: features.declare,
    /** Called by the start, after every module has declared its features. Gives the names of all of them. */
    saveFeatures: () => features.save(ownOrganization(database, organization)),
    /**
     * For the command on the server: makes a platform admin, and a link that works once (RULE-ACC-28).
     * Gives { link, name, email, organization, did }.
     * given: { email, name, reason }. All modules have declared their features before.
     */
    firstPerson: (given) =>
      firstPerson(given, { database, now, activity, address, organization, saveFeatures: features.saveIn }),
    /**
     * For every route that is not open to everyone. feature: what the contract names. project: its code, if the
     * address has one. Gives { id, name, role } for the activity entry and { session }, or refuses with 401, 403 or 404,
     * and before that with 409 when the page belongs to somebody else.
     * Everything is read again with every request (RULE-ACC-10).
     */
    check(request, feature, project) {
      const user = sessions.userOf(request);
      const { id, name, session } = user;
      if (feature === SIGNED_IN) return { id, name, role: OWN_ACCOUNT, session };
      if (!features.has(feature)) throw new Error(`No module declared the feature ${feature}`);
      const place = project === undefined ? undefined : findProject(project);
      if (place) checkPlace(place);
      const roles = project !== undefined && !place ? [] : rolesThatCount(database, { user, feature, project: place });
      // The same answer for a project that does not exist and for one without a role (S03-8).
      if (project !== undefined && roles.length === 0) {
        throw new Refusal(404, 'not_found', 'This project does not exist, or you cannot open it.');
      }
      const role = roles.find(({ allowed }) => allowed === 1);
      if (!role) throw notAllowed(rolesWith(database, feature), roles, project);
      return { id, name, role: role.name, session };
    },
  };
}

/** Says which role is needed, and who can give it. needed: the roles with the feature. held: those of the user that count. */
function notAllowed(needed, held, project) {
  const refuse = (message) => new Refusal(403, 'not_allowed', message);
  const namesOf = (scope) => needed.filter((role) => role.scope === scope).map(({ name }) => name);
  if (needed.length === 0) return refuse('No role can do this at the moment. Ask a platform admin.');
  const names = namesOf('project');
  if (names.length === 0) {
    const [other] = namesOf('organization');
    if (other) return refuse(`This needs the role ${other}. Ask a platform admin.`);
    return refuse('Only a platform admin can do this. Ask one of them.');
  }
  const where = project === undefined ? 'in a project' : 'in this project';
  const oneOf =
    names.length === 1 ? `the role ${names[0]} ${where}` : `one of these roles ${where}: ${names.join(', ')}`;
  const role = names.length === ROLES_IN_PROJECT.length ? `a role ${where}` : oneOf;
  // Nobody changes their own roles (RULE-ACC-08).
  const isAdmin = held.some(({ code }) => code === 'project_admin' || code === 'platform_admin');
  return refuse(`This needs ${role}. ${isAdmin ? 'Another admin can give it to you.' : 'Ask a project admin.'}`);
}

export { firstPersonCommand } from './first-person-command.mjs';
