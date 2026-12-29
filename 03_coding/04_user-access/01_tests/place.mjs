import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { findScripts, timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import { accessService } from '../02_code/packages/server/service.mjs';

const CODING = resolve(import.meta.dirname, '../..');
const AT = '2026-12-27T09:00:00Z';
const AUDIT = { created_at: AT, changed_at: AT };

const ORGANIZATIONS = [
  { id: 1, org_id: 1, code: 'softsmith', name: 'SOFTSMITH', is_platform_owner: 1 },
  { id: 2, org_id: 2, code: 'aismith', name: 'AISMITH' },
  { id: 3, org_id: 3, code: 'rv-tech', name: 'RV Tech' },
];
// 01_project will have them. org_id: the customer.
const PROJECTS = new Map([
  ['SIARAM', { id: 1, org_id: 1 }],
  ['SDC', { id: 2, org_id: 2 }],
  ['OCP', { id: 3, org_id: 3 }],
]);
/** The invented people of the tests. Meera is platform admin, Rajesh project admin of SIARAM and SDC, Lena initiator of AISMITH. */
export const PEOPLE = { meera: 1, rajesh: 2, elena: 3, nina: 4, omar: 5, tom: 6, ravi: 7, lena: 8 };
const user = (id, code, name, more = {}) => {
  return { id, org_id: 1, code, name, email: `${code}@softsmith.example`, password_hash: 'hash', ...more };
};
const USERS = [
  user(PEOPLE.meera, 'meera-shah', 'Meera Shah'),
  user(PEOPLE.rajesh, 'rajesh-v', 'Rajesh V'),
  user(PEOPLE.elena, 'elena-rossi', 'Elena Rossi', { org_id: 2 }),
  user(PEOPLE.nina, 'nina-park', 'Nina Park', { password_hash: null }),
  user(PEOPLE.omar, 'omar-haddad', 'Omar Haddad', { is_active: 0 }),
  user(PEOPLE.tom, 'tom-berg', 'Tom Berg'),
  user(PEOPLE.ravi, 'ravi-menon', 'Ravi Menon'),
  user(PEOPLE.lena, 'lena-koch', 'Lena Koch', { org_id: 2 }),
];
const ROLES_OF_USERS = [
  [PEOPLE.meera, 'platform_admin', null],
  [PEOPLE.rajesh, 'project_admin', 1],
  [PEOPLE.rajesh, 'business_analyst', 1],
  [PEOPLE.rajesh, 'project_admin', 2],
  [PEOPLE.elena, 'team_member', 2],
  [PEOPLE.elena, 'sponsor', 2],
  [PEOPLE.nina, 'team_member', 1],
  [PEOPLE.omar, 'team_member', 1],
  [PEOPLE.tom, 'team_member', 1],
  [PEOPLE.tom, 'dev_lead', 1],
  [PEOPLE.tom, 'architect', 1],
  [PEOPLE.lena, 'initiator', null],
];
const REVIEWERS =
  'sponsor product_owner business_analyst stakeholder module_sme architect dev_lead dba experience_designer qa';
const TEAM = [...REVIEWERS.split(' '), 'project_admin', 'team_member'];
/** Features as other modules will declare them. */
export const OTHER_FEATURES = [
  { code: 'chunk.save', name: 'Save a chunk', module: '99_test', roles: [...TEAM, 'platform_admin'] },
  {
    code: 'chunk.decide',
    name: 'Decide on a chunk',
    module: '99_test',
    roles: ['sponsor', 'product_owner'],
    locked: true,
  },
  { code: 'code.review', name: 'Review code', module: '99_test', roles: ['dev_lead', 'architect'] },
  { code: 'test.review', name: 'Review tests', module: '99_test', roles: ['qa'] },
];

/** Adds a row, as the services will do. */
export const insert = (transaction, table, row) =>
  transaction.run(
    `INSERT INTO ${table} (${Object.keys(row).join()}) VALUES (${Object.keys(row).map(() => '?')})`,
    Object.values(row),
  );
const hashOf = (text) => createHash('sha256').update(text).digest('hex');

/** An empty database of one application, with the access service of a start. It is 10:00 on 27 December 2026. */
export async function emptyOf(t, { app = 'sia', features = OTHER_FEATURES } = {}) {
  const at = installation(t);
  const database = await at.open({ app, scripts: findScripts({ root: CODING, app }) });
  const change = (work) => database.housekeeping(work);
  /** The access service of a new process, before anything is saved. */
  const newAccess = ({ features: declared = features, ...changes } = {}) => {
    const access = accessService({
      app: 'sia',
      database,
      now: at.now,
      activity: activityService({ now: at.now }),
      organization: 'SOFTSMITH',
      address: 'https://sia.example.com',
      findProject: (code) => PROJECTS.get(code),
      ...changes,
    });
    access.declareFeatures(declared);
    return access;
  };
  /** As a start of the server does it. declared: features of another build. */
  const start = (declared = features) => {
    const access = newAccess({ features: declared });
    return { ...access, names: access.saveFeatures() };
  };
  const addOwner = () =>
    change((transaction) => insert(transaction, 'organization', { ...ORGANIZATIONS[0], ...AUDIT }));
  const entries = () => database.all('SELECT * FROM activity ORDER BY id');
  const { backupFolder, later } = at;
  return { database, change, newAccess, start, addOwner, entries, now: at.now, later, backupFolder };
}

/** The same with three organizations, three projects and eight people. */
export async function peopleOf(t) {
  const place = await emptyOf(t);
  const { database, change, addOwner, start, now } = place;
  addOwner();
  const access = start();
  const orgOf = (id) => USERS.find((row) => row.id === id).org_id;
  const roleId = (code) => database.get('SELECT id FROM role WHERE code = ?', [code]).id;
  const giveRole = (user_id, role, project_id) =>
    change((transaction) =>
      insert(transaction, 'user_role_map', {
        ...{ org_id: orgOf(user_id), user_id, role_id: roleId(role), project_id },
        ...AUDIT,
      }),
    );
  change((transaction) => {
    for (const row of ORGANIZATIONS.slice(1)) insert(transaction, 'organization', { ...row, ...AUDIT });
    for (const row of USERS) insert(transaction, 'user', { ...row, ...AUDIT });
  });
  for (const row of ROLES_OF_USERS) giveRole(...row);
  /** Signs a person in with a secret of the test, and gives the cookie that their browser then sends. */
  const signIn = (user_id, secret = String(user_id).repeat(43)) => {
    const at = timeText(now());
    const expires_at = timeText(new Date(now().getTime() + 8 * 60 * 60_000));
    const times = { last_used_at: at, expires_at, created_at: at, changed_at: at };
    change((transaction) =>
      insert(transaction, 'user_session', { org_id: orgOf(user_id), user_id, token_hash: hashOf(secret), ...times }),
    );
    return `__Host-sia_session=${secret}`;
  };
  return { ...place, ...access, giveRole, signIn };
}
