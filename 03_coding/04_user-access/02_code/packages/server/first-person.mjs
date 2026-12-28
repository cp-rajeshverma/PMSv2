// The first platform admin of an installation, and help when nobody can sign in as one any more (RULE-ACC-28).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { hasHidden, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';
import { newLink } from './links.mjs';
import * as store from './store.mjs';

const INVITE = 'user_invite';
const ASSIGN = 'user_assign_platform_admin';
const SEND = 'user_send_link';
const ROLES = 'Roles';
export const ACTIONS = [
  { action: INVITE, area: 'people', fields: [ROLES] },
  { action: ASSIGN, area: 'people', fields: [ROLES] },
  { action: SEND, area: 'people' },
];
// Plain Latin letters only: with others two addresses can look the same and belong to two accounts (RULE-ACC-02).
const EMAIL = /^[\w.!#$%&'*+/=?^`{|}~-]+@[a-z\d-]+(\.[a-z\d-]+)+$/;
// The same lengths as in the contract.
const LONGEST = { email: 120, name: 80, reason: 1000 };

/** The form in which an email is saved and compared (RULE-ACC-02). */
export const emailOf = (text) => text.trim().toLowerCase();
const keyOf = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

/** The own organization, or undefined before the first person. name: the setting OWN_COMPANY, which cannot change later. */
export function ownOrganization(database, name) {
  const owner = store.findOwner(database);
  if (owner && keyOf(owner.name) !== keyOf(name)) {
    throw new Error(`OWN_COMPANY names another organization than the database, which has "${owner.name}"`);
  }
  return owner;
}

/**
 * Makes this person platform admin, with an account if there is none, and makes the only open link to sign in.
 * given: { email, name, reason }. Gives { link, name, email, organization, did }, so a typing mistake is seen at once. saveFeatures(transaction, owner): the roles have to be there before one is given.
 */
export function firstPerson(given, { database, now, activity, address, organization, saveFeatures }) {
  const { email, name, reason } = readPerson(given);
  const owner = ownOrganization(database, organization);
  const known = store.findUserByEmail(database, email);
  if (known) refuseWrongAccount(known, owner);
  else if (!name) throw new Error('A name is needed, because this person has no account yet');
  const admins = store.activeAdmins(database);
  const isAdmin = known !== undefined && admins.includes(known.id);
  if (!isAdmin && admins.length > 0 && !reason) {
    throw new Error('Somebody is platform admin already. Give the reason why another person has to become one');
  }

  return database.change((transaction) => {
    const time = now();
    const stamp = { at: timeText(time), by: null };
    const code = codeOf(organization) || 'organization';
    const org = owner?.id ?? store.addOwner(transaction, { name: organization, code, ...stamp });
    saveFeatures(transaction, { id: org });
    const user = known ?? addUser(transaction, { org, name, email, ...stamp });
    if (!isAdmin) {
      store.givePlatformRole(transaction, { org, user: user.id, role: 'platform_admin', ...stamp });
      if (known) store.raiseVersion(transaction, { user: user.id, ...stamp });
    }
    const [action, text, did] = known
      ? isAdmin
        ? [SEND, `made a new link for ${user.name}`, 'New link only. This person was platform admin already']
        : [ASSIGN, `made ${user.name} a platform admin`, 'Platform admin now, with the account that was there already']
      : [INVITE, `invited ${user.name} as platform admin`, 'New account, as platform admin'];
    activity.write(transaction, {
      action,
      person: null,
      text,
      reason: reason || defaultReason({ owner, isAdmin }),
      about: user.id,
      changed: isAdmin ? [] : [{ field: ROLES, before: '', after: 'Platform admin' }],
    });
    const link = newLink(transaction, { user, time, by: null, address });
    return { link, name: user.name, email, organization: owner?.name ?? organization, did };
  });
}

/** From the command line, so everything can be missing. The command also calls it before it opens the database. */
export function readPerson({ email = '', name = '', reason = '' }) {
  const values = {
    email: emailOf(email),
    name: name.trim().replace(/ +/g, ' ').normalize('NFC'),
    reason: reason.trim(),
  };
  if (!EMAIL.test(values.email)) throw new Error('The email is missing or is not one email address');
  for (const [part, most] of Object.entries(LONGEST)) {
    if (values[part].length > most) throw new Error(`The ${part} has more than ${most} characters`);
    if (hasHidden(values[part]))
      throw new Error(`The ${part} has more than one line, or characters that nobody can see`);
  }
  for (const part of ['name', 'reason']) {
    if (values[part] && !saysSomething(values[part])) throw new Error(`The ${part} has no letter and no number`);
  }
  return values;
}

function refuseWrongAccount({ org_id, is_active }, owner) {
  if (org_id !== owner?.id)
    throw new Error('RULE-ACC-06 this person belongs to a customer, so they cannot be platform admin');
  if (is_active !== 1)
    throw new Error('RULE-ACC-21 this account is inactive. Another platform admin has to activate it');
}

function defaultReason({ owner, isAdmin }) {
  if (!owner) return 'The first person of this installation.';
  return isAdmin ? 'A new link was needed.' : 'Nobody was platform admin any more.';
}

function addUser(transaction, { org, name, email, at, by }) {
  const base = codeOf(name) || 'user';
  let code = base;
  for (let number = 2; store.hasUserCode(transaction, code); number++) code = `${base}-${number}`;
  const id = store.addUser(transaction, { org, code, name, email, at, by });
  return { id, org_id: org, name, password_hash: null };
}

/** For addresses: "Zoë Müller" is zoe-muller. Nothing is left of a name without Latin letters. */
const codeOf = (name) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
