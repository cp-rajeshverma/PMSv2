// Browsers that are signed in (RULE-ACC-20). Only the hash of the secret in the cookie is stored.
import { randomBytes } from 'node:crypto';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { hashOf } from './links.mjs';
import * as store from './store.mjs';

const MINUTE = 60_000;
const MINUTES_WITHOUT_USE = 60;
const MINUTES_IN_ALL = 8 * 60;
const MINUTES_OF_DOUBT = 5; // the clock of a server can be set back a little
const SECRET = /^[A-Za-z0-9_-]{43}$/;

/** app: sia or ram, because each has its own cookie (RULE-ACC-01). */
export function sessionsOf({ app, database, now }) {
  // With this beginning browsers refuse a cookie that another host name, for example the one of RAM, sets for this one.
  const cookieName = `__Host-${app}_session`;
  const cookieWith = (secret) => `${cookieName}=${secret}; Path=/; HttpOnly; Secure; SameSite=Lax`;
  const inMinutes = (minutes) => timeText(new Date(now().getTime() + minutes * MINUTE));
  /** When a session has to end and was last used. Not in the future: after the clock was set back it would live too long. */
  const limits = () => ({
    endsAfter: inMinutes(0),
    usedAfter: inMinutes(-MINUTES_WITHOUT_USE),
    usedBefore: inMinutes(MINUTES_OF_DOUBT),
  });

  const end = (transaction, cookie) => {
    const secret = secretIn(cookie, cookieName);
    if (secret) store.endSession(transaction, { hash: hashOf(secret), at: inMinutes(0) });
  };

  return {
    /**
     * The user who is signed in. unattended: a page that asks by itself does not keep the session alive. page: the code
     * of the person to whom the page belongs, if it said so. Somebody else can have signed in in the same browser since.
     */
    userOf({ cookie, unattended, page }) {
      const secret = secretIn(cookie, cookieName);
      const found = secret && store.findSession(database, { hash: hashOf(secret), ...limits() });
      if (!found) throw new Refusal(401, 'not_signed_in', 'Sign in to continue.');
      if (page !== undefined && page !== found.code) {
        throw new Refusal(409, 'other_person', 'Somebody else is signed in in this browser now.');
      }
      // At most once a minute, because each time is a change of the database.
      if (!unattended && found.last_used_at <= inMinutes(-1)) {
        const use = { session: found.session, at: inMinutes(0), by: found.id };
        database.housekeeping((transaction) => store.noteUse(transaction, use));
      }
      return found;
    },
    /** Signs a user in, and ends the session that this browser had. Gives { id, cookie }: only the cookie has the secret. */
    start(transaction, user, earlierCookie) {
      end(transaction, earlierCookie);
      const secret = randomBytes(32).toString('base64url');
      const row = { org: user.org_id, user: user.id, hash: hashOf(secret), expires: inMinutes(MINUTES_IN_ALL) };
      const id = store.addSession(transaction, { ...row, at: inMinutes(0) });
      return { id, cookie: cookieWith(secret) };
    },
    /** Ends the session of this browser, if it has one. */
    end,
    /** Takes the cookie away from the browser. */
    noCookie: `${cookieWith('')}; Max-Age=0`,
    /** All of a user that have not ended, the newest first. */
    openOnes: (user) => store.openSessions(database, { user, ...limits() }),
    removeEnded: (transaction) => store.removeSessions(transaction, limits()),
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
