// Links that work once (RULE-ACC-13). Only the hash of the secret is stored, so a link can be shown one time only.
import { createHash, randomBytes } from 'node:crypto';
import { daysBefore, timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { addToken, endTokens, removeTokens } from './store.mjs';

const HOURS = 72;
const DAYS_KEPT = 30; // after it was used or has ended
const PAGES = { sign_up: 'welcome', password: 'reset' };

/** What is stored of a secret, here and of a session. */
export const hashOf = (secret) => createHash('sha256').update(secret).digest('hex');

/**
 * Makes the only open link of a user: to sign up, or to choose a new password if they have one. Gives its address.
 * The secret stands after "#", so browsers send it to no server and it gets into no log.
 */
export function newLink(transaction, { user, time, by, address }) {
  const secret = randomBytes(32).toString('base64url');
  const purpose = user.password_hash === null ? 'sign_up' : 'password';
  const at = timeText(time);
  const expires = timeText(new Date(time.getTime() + HOURS * 60 * 60_000));
  endTokens(transaction, { user: user.id, at, by });
  addToken(transaction, { org: user.org_id, user: user.id, purpose, hash: hashOf(secret), expires, at, by });
  return `${address}/link#/${PAGES[purpose]}/${secret}`;
}

export const removeOldLinks = (transaction, time) => removeTokens(transaction, timeText(daysBefore(time, DAYS_KEPT)));
