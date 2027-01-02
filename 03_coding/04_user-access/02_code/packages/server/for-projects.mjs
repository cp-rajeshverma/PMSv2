// What the module of the projects needs from user access. It never reads these tables itself (AD-2).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { cleanLine, keyOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { freeCode } from './codes.mjs';
import { ROLES as ALL_ROLES } from './roles.mjs';
import * as store from './store.mjs';

const BECOME = 'user_become_project_admin';
const ROLES = 'Roles';
const CODES = new Set(ALL_ROLES.map(({ code }) => code));
export const PROJECT_ACTIONS = [{ action: BECOME, area: 'people', fields: [ROLES] }];

/** Without its ids the roles of all projects, or of another customer, could count. */
export function checkPlace(place) {
  for (const part of ['id', 'org_id']) {
    if (!Number.isSafeInteger(place[part]) || place[part] < 1)
      throw new Error(`The project was found without its ${part}`);
  }
}

/** In all of these a person, an organization and a project are their ids, if nothing else is said. */
export function forProjects({ database, now, activity, accounts, features, projectsOfCustomer }) {
  const roleWith = (person, feature, project) => {
    if (!features.has(feature)) throw new Error(`No module declared the feature ${feature}`);
    if (project) checkPlace(project);
    const user = store.findUser(database, person);
    return user?.is_active === 1 ? accounts.roleWith(user, feature, project) : undefined;
  };

  return {
    /**
     * Inside a change: the name of the role that allows it now, for the entry (RULE-ACT-04), or undefined. The check
     * was before the content arrived. project: { id, org_id }. Without it a role in any project counts.
     */
    roleWith,
    /** The same for a button or a part of a page: yes or no. */
    mayUse: (person, feature, project) => roleWith(person, feature, project) !== undefined,

    /** Whom somebody without this feature can ask: the names of those who have it in this project. Platform admins are not among them. */
    namesWith(feature, project) {
      if (!features.has(feature)) throw new Error(`No module declared the feature ${feature}`);
      checkPlace(project);
      return store.namesWith(database, { project: project.id, feature });
    },

    /**
     * RULE-REV-06, RULE-REV-08: the reviewer roles of a person in a project, in their order: [{ role: the code, name }]. An admin has none
     * because of being one. project: { id, org_id }.
     */
    reviewRoles(person, project) {
      checkPlace(project);
      return store.reviewRolesOf(database, { user: person, project: project.id });
    },

    /** The names of those who have this role in the project. role: its code. */
    namesWithRole(role, project) {
      if (!CODES.has(role)) throw new Error(`There is no role "${role}"`);
      checkPlace(project);
      return store.namesWithRole(database, { project: project.id, role });
    },

    /**
     * Whether this person may see tokens and cost (RULE-ACC-11, BR-ACC-14). Beside the feature, because a project admin of a
     * customer has that too. project: { id, org_id }. Without it a role in any project counts.
     */
    seesCost(person, project) {
      if (project) checkPlace(project);
      return accounts.seesCost(person, project);
    },

    /**
     * For a list: 'all', or the ids of the projects in which the person has this feature. The same answer as the check
     * gives for each of them. An id can be of a project that is lost, so the caller looks for the projects it has.
     */
    projectsOf(person, feature) {
      if (!features.has(feature)) throw new Error(`No module declared the feature ${feature}`);
      const user = store.findUser(database, person);
      if (user?.is_active !== 1) return [];
      const places = store.placesWith(database, { user: user.id, feature });
      if (places.some(({ scope }) => scope === 'platform')) return 'all';
      const ids = places.flatMap(({ scope, project_id }) =>
        scope === 'organization' ? projectsOfCustomer(user.org_id) : [project_id],
      );
      return [...new Set(ids)];
    },

    /**
     * RULE-ACC-04, inside the change that saves the customer. organization: the customer, or null for none.
     * project: { id }, left out for a new one. Gives { ok: true }, { ok: false, only: the name of the one company that
     * this person can choose } or { ok: false, people: how many of another customer have a role in the project }.
     */
    mayHaveCustomer({ person, organization, project }) {
      const employer = store.findOrganization(database, store.findUser(database, person).org_id);
      if (employer.is_platform_owner !== 1 && employer.id !== organization) return { ok: false, only: employer.name };
      const people = project ? store.countOtherCustomers(database, { project: project.id, organization }) : 0;
      return people > 0 ? { ok: false, people } : { ok: true };
    },

    /**
     * The creator of a project becomes its project admin. This is the only role that somebody gives to themselves
     * (RULE-ACC-08), so it works only while nobody else is in the project. project: { id, org_id, code }.
     * person: { id, name, role }, as the check gave it.
     */
    addProjectAdmin(transaction, project, { id, name, role }) {
      checkPlace(project);
      const user = store.findUser(transaction, id);
      if (user?.is_active !== 1) throw new Error('The creator of a project is not active');
      const isOwn = store.findOrganization(transaction, user.org_id).is_platform_owner === 1;
      if (!isOwn && user.org_id !== project.org_id) throw new Error('RULE-ACC-04 the project is of another customer');
      if (store.hasPeople(transaction, project.id)) throw new Error('RULE-ACC-08 the project already has people');
      const stamp = { user: id, at: timeText(now()), by: id };
      const given = { ...stamp, org: user.org_id, role: 'project_admin', project: project.id };
      store.giveRole(transaction, given);
      store.raiseVersion(transaction, stamp);
      activity.write(transaction, {
        action: BECOME,
        person: { id, name, role },
        text: `became project admin of ${project.code} by creating it`,
        about: id,
        project: { id: project.id, code: project.code },
        changed: [{ field: ROLES, before: '', after: 'Project admin' }],
      });
    },

    /** The organization with this name, made if there is none (RULE-ACC-03). by: who names it. Gives { id, isNew }. */
    organizationNamed(transaction, name, by) {
      const all = store.allOrganizations(transaction);
      const known = all.find((one) => keyOf(one.name) === keyOf(name));
      if (known) return { id: known.id, isNew: false };
      const code = freeCode(name, 'organization', (wanted) => all.some((one) => one.code === wanted));
      const added = { name: cleanLine(name), code, isOwner: false, at: timeText(now()), by };
      return { id: store.addOrganization(transaction, added), isNew: true };
    },

    /** The organization that owns the platform. */
    ownerId: () => store.findOwner(database).id,
    /** Undefined for an id that does not exist. */
    nameOfUser: (id) => store.findUser(database, id)?.name,
    nameOfOrganization: (id) => store.findOrganization(database, id)?.name,
  };
}
