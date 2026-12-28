// Who is asking, and what this person may do. Other modules use only this file.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { featureList } from './features.mjs';
import { ACTIONS, firstPerson, ownOrganization } from './first-person.mjs';
import { hashOf } from './links.mjs';
import { ROLES } from './roles.mjs';
import { findSession, noteUse, rolesThatCount, rolesWith } from './store.mjs';

const MINUTE = 60_000;
const MINUTES_WITHOUT_USE = 60; // RULE-ACC-20
const SECRET = /^[A-Za-z0-9_-]{43}$/;
const SIGNED_IN = 'signed_in';
// The name that an entry gets for it. Nobody needs a role for their own account.
const OWN_ACCOUNT = 'Own account';
const ROLES_IN_PROJECT = ROLES.filter(({ scope }) => scope === 'project').length;

/**
 * Access of one application. The start makes one. app: sia or ram, because each has its own cookie (RULE-ACC-01).
 * organization: name of the own one (OWN_COMPANY). address: where people open this application, for links.
 * findProject(code): { id, org_id: the customer }, or undefined. The module that owns the projects gives it.
 */
export function accessService({ app, database, now, activity, organization, address, findProject = () => undefined }) {
  activity.declare(ACTIONS);
  const features = featureList({ database, now, activity });
  // With this beginning browsers refuse a cookie that another host name, for example the one of RAM, sets for this one.
  const cookieName = `__Host-${app}_session`;

  /** The user who is signed in. unattended: a page that asks by itself does not keep the session alive. */
  function userOf({ cookie, unattended }) {
    const secret = secretIn(cookie, cookieName);
    const time = now();
    const before = (minutes) => timeText(new Date(time.getTime() - minutes * MINUTE));
    const found =
      secret &&
      findSession(database, {
        hash: hashOf(secret),
        endsAfter: timeText(time),
        usedAfter: before(MINUTES_WITHOUT_USE),
      });
    if (!found) throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
    // At most once a minute, because each time is a change of the database.
    if (!unattended && found.last_used_at <= before(1)) {
      const use = { session: found.session, at: timeText(time), by: found.id };
      database.housekeeping((transaction) => noteUse(transaction, use));
    }
    return found;
  }

  return {
    /** Makes the features of a module known: [{ code, name, module, roles: those that have it at first, locked }]. */
    declareFeatures: features.declare,
    /** Called by the start, after every module has declared its features. Gives the names of all of them. */
    saveFeatures: () => features.save(ownOrganization(database, organization)),
    /**
     * For the command on the server: makes a platform admin, and gives a link that works once (RULE-ACC-28).
     * given: { email, name, reason }. All modules have declared their features before.
     */
    firstPerson: (given) =>
      firstPerson(given, { database, now, activity, address, organization, saveFeatures: features.saveIn }),
    /**
     * For every route that is not open to everyone. feature: what the contract names. project: its code, if the
     * address has one. Gives { id, name, role } for the activity entry, or refuses with 401, 403 or 404.
     * Everything is read again with every request (RULE-ACC-10).
     */
    check(request, feature, project) {
      const user = userOf(request);
      const { id, name } = user;
      if (feature === SIGNED_IN) return { id, name, role: OWN_ACCOUNT };
      if (!features.has(feature)) throw new Error(`No module declared the feature ${feature}`);
      const place = project === undefined ? undefined : findProject(project);
      if (place) checkPlace(place);
      const roles = project !== undefined && !place ? [] : rolesThatCount(database, { user, feature, project: place });
      // The same answer for a project that does not exist and for one without a role (S03-8).
      if (project !== undefined && roles.length === 0) {
        throw new Refusal(404, 'not_found', 'This project does not exist, or you cannot see it.');
      }
      const role = roles.find(({ allowed }) => allowed === 1);
      if (!role) throw notAllowed(rolesWith(database, feature), roles, project);
      return { id, name, role: role.name };
    },
  };
}

/**
 * The secret in the cookie of this name. Only space and tab stand around a name: trim() would also remove characters
 * with which another host name could hide the beginning __Host- from the browser, and so give a person its own session.
 */
function secretIn(cookie = '', name) {
  const parts = cookie.split(';').map((part) => part.replace(/^[ \t]+|[ \t]+$/g, ''));
  const found = parts.filter((part) => part.startsWith(`${name}=`));
  if (found.length !== 1) return undefined; // a browser never sends a cookie of this kind twice
  const secret = found[0].slice(name.length + 1);
  return SECRET.test(secret) ? secret : undefined;
}

/** Without its ids the roles of all projects, or of another customer, could count. */
function checkPlace(place) {
  for (const part of ['id', 'org_id']) {
    if (!Number.isSafeInteger(place[part]) || place[part] < 1)
      throw new Error(`The project was found without its ${part}`);
  }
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
  const role = names.length === ROLES_IN_PROJECT ? `a role ${where}` : oneOf;
  // Nobody changes their own roles (RULE-ACC-08).
  const isAdmin = held.some(({ code }) => code === 'project_admin' || code === 'platform_admin');
  return refuse(`This needs ${role}. ${isAdmin ? 'Another admin can give it to you.' : 'Ask a project admin.'}`);
}
