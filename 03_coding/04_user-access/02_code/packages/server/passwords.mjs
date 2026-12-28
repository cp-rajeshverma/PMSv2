// Passwords are kept only as a slow hash, so a stolen database does not give them away soon.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';

/** Also for the limit in a minute. */
export const tooManyRequests = () =>
  new Refusal(429, 'too_many_requests', 'Too many attempts from your network. Try again in a minute.');

/** The same letter can be typed in two forms, for example ü on another keyboard. */
export const oneForm = (password) => password.normalize('NFKC');

const slowHash = promisify(scrypt);
const COST = { N: 65_536, r: 8, p: 2 };
const LENGTH = 32;
const AT_ONCE = 2; // each needs 64 MB
const MOST_WAITING = 20;
const MOST_OF_A_NETWORK = 8; // running and waiting. A company can have one address for all its people
const STORED = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([\w-]+)\$([\w-]+)$/;

/** Whose turn it is. No network can take all places, so one that tries many passwords keeps nobody else outside. */
function fairQueue() {
  let running = [];
  const waiting = []; // { network, start }
  const placesOf = (list, network) => list.filter((one) => one.network === network).length;

  const next = () => {
    if (running.length >= AT_ONCE || waiting.length === 0) return;
    // First the network that has the fewest running. Among the same, who came first.
    const fewest = Math.min(...waiting.map(({ network }) => placesOf(running, network)));
    const index = waiting.findIndex(({ network }) => placesOf(running, network) === fewest);
    const [one] = waiting.splice(index, 1);
    running.push(one);
    one.start();
  };

  return async (network, work) => {
    if (placesOf(running, network) + placesOf(waiting, network) >= MOST_OF_A_NETWORK) throw tooManyRequests();
    if (running.length >= AT_ONCE && waiting.length >= MOST_WAITING) {
      throw new Refusal(503, 'not_available', 'Many people sign in at the moment. Try again in a few seconds.');
    }
    const place = { network };
    const turn = new Promise((start) => {
      place.start = start;
    });
    waiting.push(place);
    next();
    await turn;
    try {
      return await work();
    } finally {
      running = running.filter((one) => one !== place);
      next();
    }
  };
}

/** network: from which the request comes, see networkOf. */
export function passwordHashes() {
  const inTurn = fairQueue();
  const calculate = (network, password, salt, { N, r, p }, length) =>
    inTurn(network, () => slowHash(oneForm(password), salt, length, { N, r, p, maxmem: 256 * N * r }));

  return {
    /**
     * What is stored: scrypt$N$r$p$salt$hash. Whoever raises the numbers has
     * to calculate a new hash after each sign-in: as long as old ones exist, the time shows who has an account.
     */
    async hash(password, network) {
      const salt = randomBytes(16);
      const hash = await calculate(network, password, salt, COST, LENGTH);
      return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), hash.toString('base64url')].join('$');
    },
    /** stored: null when there is no account or no password. It takes as long then, so the time tells nothing. */
    async matches(password, stored, network) {
      if (stored === null) {
        await calculate(network, password, randomBytes(16), COST, LENGTH);
        return false;
      }
      const [, N, r, p, salt, hash] = STORED.exec(stored) ?? [];
      if (!hash) throw new Error('A stored password hash cannot be read');
      const expected = Buffer.from(hash, 'base64url');
      const cost = { N: Number(N), r: Number(r), p: Number(p) };
      const given = await calculate(network, password, Buffer.from(salt, 'base64url'), cost, expected.length);
      return timingSafeEqual(given, expected);
    },
  };
}
