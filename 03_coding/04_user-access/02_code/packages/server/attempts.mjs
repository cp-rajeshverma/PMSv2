// Limits for trying passwords and links (RULE-ACC-18).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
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

const LONGEST_IN_TEXT = 200; // a sentence that is too long would take back the count too

const WAIT = 'user_wait';
export const WAIT_ACTIONS = [{ action: WAIT, area: 'people' }];

/** In the memory only: network addresses are not saved. */
export function networkLimit(now) {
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
export function wrongAttempts({ database, now, activity }) {
  const inMinutes = (minutes) => timeText(new Date(now().getTime() + minutes * MINUTE));
  // Much longer than the wait can be: then the clock was wrong, and has been set back.
  const isWaiting = ({ locked_until }) =>
    locked_until !== null &&
    locked_until > inMinutes(0) &&
    locked_until <= inMinutes(MINUTES_TO_WAIT + MINUTES_OF_DOUBT);
  const known = (email) => store.findAttempts(database, { hash: hashOf(email), after: oldestAttempt(now()) });

  return {
    /** advice: what else the person can do. */
    refuseWhileWaiting(email, advice = ', or set a new password') {
      const row = known(email);
      if (!row || !isWaiting(row)) return;
      const message = `Too many attempts. Try again in 15 minutes${advice}.`;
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
          text: `lets ${user.name.slice(0, LONGEST_IN_TEXT)} wait ${MINUTES_TO_WAIT} minutes before the next sign-in`,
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
