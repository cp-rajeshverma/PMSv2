// What people do with their own account: accept an invitation, choose a password, look, sign out elsewhere.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { isCommon, SHORTEST } from './common-passwords.mjs';
import { openLink } from './links.mjs';
import { oneForm } from './passwords.mjs';
import { LONGEST_NAME } from './person-input.mjs';
import * as store from './store.mjs';

const ACCEPT = 'user_accept_invitation';
const SET_PASSWORD = 'user_set_password';
const NAME = 'Name';
export const OWN_ACTIONS = [
  { action: ACCEPT, area: 'people', fields: [NAME] },
  { action: SET_PASSWORD, area: 'people' },
];
// The name that an entry gets as role. Nobody needs a role for their own account.
export const OWN_ACCOUNT = 'Own account';

/** refuseTooMany and attempts: the same limits as for signing in, because a secret or a password can be tried here too. */
export function ownAccount({ database, now, activity, sessions, passwords, accounts, refuseTooMany, attempts }) {
  const self = ({ id, name }) => ({ id, name, role: OWN_ACCOUNT });

  /** Saves a new password. Every link and every other session ends, because somebody else could have them. */
  const setPassword = (transaction, user, { hash, name, session }) => {
    const stamp = { user: user.id, at: timeText(now()), by: user.id };
    store.savePassword(transaction, { ...stamp, hash, name: name ?? null });
    store.endTokens(transaction, stamp);
    store.endSessions(transaction, { ...stamp, except: session ?? null });
    attempts.forget(transaction, user.email, user);
  };

  /** Uses a link up. write(transaction, user): the entries. */
  const useLink = async ({ secret, password, name }, browser, { purpose, write }) => {
    refuseTooMany(browser.network);
    openLink(database, { secret, purpose, time: now() });
    refuseWeak(password, 'password');
    const hash = await passwords.hash(password, browser.network);
    // Again, because the same link can have been used meanwhile, or have ended.
    const link = openLink(database, { secret, purpose, time: now() });
    const user = { id: link.user_id, org_id: link.org_id, name: link.name, email: link.email };
    const session = database.change((transaction) => {
      store.useToken(transaction, { token: link.id, at: timeText(now()), by: user.id });
      setPassword(transaction, user, { hash, name });
      store.noteSignIn(transaction, { user: user.id, at: timeText(now()) });
      write(transaction, user);
      return sessions.start(transaction, user, browser.cookie);
    });
    return { answer: accounts.accountOf(user.id, session.id), cookie: session.cookie };
  };

  return {
    /** What a link is for. It can be used afterwards. */
    checkToken({ secret }, browser) {
      refuseTooMany(browser.network);
      const link = openLink(database, { secret, time: now() });
      const isInvitation = link.purpose === 'sign_up';
      return {
        data: {
          purpose: link.purpose,
          email: link.email,
          name: link.name,
          invited_by: isInvitation ? link.invited_by : null,
          projects: isInvitation ? accounts.projectsOf(link.user_id).map(({ id: _id, ...project }) => project) : [],
          until: link.expires_at,
        },
      };
    },
    /** given: { secret, name, password }. Accepts the invitation, and signs in. Gives { answer, cookie }. */
    signUp(given, browser) {
      const name = cleanLine(given.name);
      if (problemOf(name, LONGEST_NAME)) {
        refuseField(
          400,
          'wrong_input',
          'name',
          `Enter your name with letters, in one line and with at most ${LONGEST_NAME} characters.`,
        );
      }
      const write = (transaction, user) => {
        const changed = name === user.name ? [] : [{ field: NAME, before: user.name, after: name }];
        const entry = { action: ACCEPT, person: self({ ...user, name }), text: 'accepted the invitation' };
        const projects = accounts.projectsOf(user.id).map(({ id, project }) => ({ id, code: project }));
        // One for each project, so that it is in the log of each.
        for (const project of projects.length > 0 ? projects : [undefined]) {
          activity.write(transaction, { ...entry, about: user.id, changed, ...(project ? { project } : {}) });
        }
      };
      return useLink({ ...given, name }, browser, { purpose: 'sign_up', write });
    },
    /** given: { secret, password }. Chooses a new password, and signs in. Gives { answer, cookie }. */
    resetPassword({ secret, password }, browser) {
      const write = (transaction, user) =>
        activity.write(transaction, {
          ...{ action: SET_PASSWORD, person: self(user), about: user.id },
          text: 'chose a new password with a link',
        });
      return useLink({ secret, password }, browser, { purpose: 'password', write });
    },
    /** person: what the check gave, with the session of this browser. given: { current, new }. */
    async changePassword(person, given) {
      const queue = `user ${person.id}`; // for the place of the hash. A person who is signed in is known
      const before = store.findUser(database, person.id);
      attempts.refuseWhileWaiting(before.email, '');
      refuseWeak(given.new, 'new');
      const matches = await passwords.matches(given.current, before.password_hash, queue);
      refuseAfterHash(person, before, matches);
      const hash = await passwords.hash(given.new, queue);
      const user = refuseAfterHash(person, before, true);
      database.change((transaction) => {
        setPassword(transaction, user, { hash, session: person.session });
        const entry = { action: SET_PASSWORD, person: self(user), about: user.id };
        activity.write(transaction, { ...entry, text: 'changed the own password' });
      });
      return accounts.accountOf(person.id, person.session);
    },
    /** Without an entry, as every signing out (RULE-ACT-08). */
    signOutElsewhere(person) {
      const end = { user: person.id, except: person.session, at: timeText(now()), by: person.id };
      database.housekeeping((transaction) => store.endSessions(transaction, end));
      return accounts.accountOf(person.id, person.session);
    },
    getAccount: (person) => accounts.accountOf(person.id, person.session),
  };

  /**
   * While a hash is calculated, the session can end, the password can change, and other attempts can start the wait.
   * Gives the user as they are now.
   */
  function refuseAfterHash({ session }, before, matches) {
    const user = store.findUser(database, before.id);
    if (user.is_active !== 1 || !sessions.openOnes(user.id).some(({ id }) => id === session)) {
      throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
    }
    attempts.refuseWhileWaiting(user.email, '');
    if (matches && user.password_hash === before.password_hash) return user;
    if (!matches) attempts.countWrong(user.email, user);
    const [message, current] = matches
      ? ['The password was changed a moment ago.', 'Enter the new password.']
      : ['The current password is wrong.', 'This is not your current password.'];
    throw new Refusal(422, 'wrong_password', message, { fields: { current } });
  }
}

function refuseField(status, code, field, text) {
  const message = status === 400 ? 'Some fields are not filled in correctly.' : text;
  throw new Refusal(status, code, message, { fields: { [field]: text } });
}

function refuseWeak(password, field) {
  // The contract counts before the letters get one form, and then there can be fewer.
  if ([...oneForm(password)].length < SHORTEST) {
    refuseField(400, 'wrong_input', field, `Enter at least ${SHORTEST} characters.`);
  }
  if (isCommon(password)) {
    refuseField(
      422,
      'RULE-ACC-16',
      field,
      'Many people use this password, so it is easy to guess. Choose another one.',
    );
  }
}
