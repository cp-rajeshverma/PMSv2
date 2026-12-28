// Signing in and out (RULE-ACC-18, RULE-ACC-19).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { emailOf } from './first-person.mjs';
import { hashOf } from './links.mjs';
import { tooManyRequests } from './passwords.mjs';
import * as store from './store.mjs';

const MINUTE = 60_000;
const MOST_ATTEMPTS = 5;
const MINUTES_TO_WAIT = 15;
const MINUTES_COUNTED = 60; // so long a wrong password counts
const MOST_IN_A_MINUTE = 60; // from one network. A company can have one address for all its people

const MOST_NETWORKS = 10_000; // that are remembered, so that many of them cannot fill the memory
const MINUTES_OF_DOUBT = 5; // the clock of a server can be set back a little

const WAIT = 'user_wait';
export const WAIT_ACTIONS = [{ action: WAIT, area: 'people' }];

export function signingIn({ database, now, activity, sessions, passwords, accountOf }) {
  const refuseTooMany = networkLimit(now);
  const attempts = wrongAttempts({ database, now, activity });

  return {
    /** given: { email, password }. browser: { cookie, network }. Gives { answer, cookie }. */
    async signIn(given, browser) {
      refuseTooMany(browser.network);
      const email = emailOf(given.email);
      attempts.refuseWhileWaiting(email);
      const before = store.findUserByEmail(database, email);
      const matches = await passwords.matches(given.password, before?.password_hash ?? null, browser.network);

      // From here nothing waits, so no other request comes in between. Until here others could have: without looking
      // again, many attempts at the same time would all be allowed, and an earlier password would still open the door.
      attempts.refuseWhileWaiting(email);
      const user = store.findUserByEmail(database, email);
      if (!matches || user?.id !== before.id || user.password_hash !== before.password_hash) {
        attempts.countWrong(email, user);
        const message = 'Email or password is wrong. After 5 wrong attempts you have to wait 15 minutes.';
        throw new Refusal(401, 'wrong_sign_in', message);
      }
      if (user.is_active !== 1) throw new Refusal(403, 'inactive', 'Your account is not active. Ask an admin.');
      const session = database.housekeeping((transaction) => {
        attempts.forget(transaction, email, user);
        store.noteSignIn(transaction, { user: user.id, at: timeText(now()) });
        return sessions.start(transaction, user, browser.cookie);
      });
      return { answer: accountOf(user.id, session.id), cookie: session.cookie };
    },
    /** Also without a session: a repeat gets the same answer. */
    signOut({ cookie }) {
      database.housekeeping((transaction) => sessions.end(transaction, cookie));
      return { answer: { data: { done: true } }, cookie: sessions.noCookie };
    },
  };
}

/** In the memory only: network addresses are not saved. */
function networkLimit(now) {
  const times = new Map(); // network: when it tried, in the last minute
  let swept = 0;
  const recent = (list, time) => list.filter((one) => one > time - MINUTE && one <= time);
  return (network) => {
    const time = now().getTime();
    if (Math.abs(time - swept) >= MINUTE) {
      for (const [key, list] of times) if (recent(list, time).length === 0) times.delete(key);
      swept = time;
    }
    const list = recent(times.get(network) ?? [], time);
    if (list.length >= MOST_IN_A_MINUTE) throw tooManyRequests();
    times.delete(network); // so that the one that tried last stands at the end
    times.set(network, [...list, time]);
    if (times.size > MOST_NETWORKS) times.delete(times.keys().next().value);
  };
}

/** For each email, also one that no user has: otherwise the wait would show who has an account. */
function wrongAttempts({ database, now, activity }) {
  const inMinutes = (minutes) => timeText(new Date(now().getTime() + minutes * MINUTE));
  // Much longer than the wait can be: then the clock was wrong, and has been set back.
  const isWaiting = ({ locked_until }) =>
    locked_until !== null &&
    locked_until > inMinutes(0) &&
    locked_until <= inMinutes(MINUTES_TO_WAIT + MINUTES_OF_DOUBT);
  const known = (email) => store.findAttempts(database, { hash: hashOf(email), after: oldestAttempt(now()) });

  return {
    refuseWhileWaiting(email) {
      const row = known(email);
      if (!row || !isWaiting(row)) return;
      const message = 'Too many attempts. Try again in 15 minutes, or set a new password.';
      throw new Refusal(422, 'RULE-ACC-18', message);
    },
    /** user: undefined when nobody has this email. */
    countWrong(email, user) {
      const owner = store.findOwner(database);
      if (!owner) return; // before the first person there is no account to protect
      const row = known(email);
      const count = row && row.locked_until === null ? row.failed_count + 1 : 1; // after a wait it starts again
      const starts = count >= MOST_ATTEMPTS;
      const save = (transaction) =>
        store.saveAttempts(transaction, {
          ...{ org: owner.id, hash: hashOf(email), count, until: starts ? inMinutes(MINUTES_TO_WAIT) : null },
          at: inMinutes(0),
        });
      if (!starts || !user) {
        database.housekeeping(save);
        return;
      }
      database.change((transaction) => {
        save(transaction);
        activity.write(transaction, {
          action: WAIT,
          person: null,
          text: `lets ${user.name} wait ${MINUTES_TO_WAIT} minutes before the next sign-in`,
          reason: `${MOST_ATTEMPTS} wrong passwords, one after the other.`,
          about: user.id,
        });
      });
    },
    forget: (transaction, email, user) =>
      store.forgetAttempts(transaction, { hash: hashOf(email), at: inMinutes(0), by: user.id }),
  };
}

/** Not longer: who enters a few wrong passwords could see hours later whether the person has signed in between. */
const oldestAttempt = (time) => timeText(new Date(time.getTime() - MINUTES_COUNTED * MINUTE));

export const removeOldAttempts = (transaction, time) => store.removeAttempts(transaction, oldestAttempt(time));
