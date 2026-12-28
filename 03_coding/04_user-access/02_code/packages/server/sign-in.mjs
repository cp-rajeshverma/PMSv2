// Signing in and out (RULE-ACC-18, RULE-ACC-19).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { emailOf } from './person-input.mjs';
import * as store from './store.mjs';

export function signingIn({ database, now, sessions, passwords, accounts, refuseTooMany, attempts }) {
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
      return { answer: accounts.accountOf(user.id, session.id), cookie: session.cookie };
    },
    /** Also without a session: a repeat gets the same answer. */
    signOut({ cookie }) {
      database.housekeeping((transaction) => sessions.end(transaction, cookie));
      return { answer: { data: { done: true } }, cookie: sessions.noCookie };
    },
  };
}
