// Passwords that many people use (RULE-ACC-16). Attackers try these first.
import { createHash } from 'node:crypto';
import list from './common-passwords.json' with { type: 'json' };
import { oneForm } from './passwords.mjs';

/** Shortest password that is allowed, as in the contract. */
export const SHORTEST = 12;

/**
 * The list holds only the beginning of a hash of each password, so nobody has to read what others chose. Capital and
 * small letters are the same here: "Password1234" is as easy to guess as "password1234".
 */
export const fingerprintOf = (password) =>
  createHash('sha256').update(oneForm(password).toLowerCase()).digest('base64url').slice(0, 8);

const FINGERPRINTS = new Set(list.fingerprints.split(' '));
export const isCommon = (password) => FINGERPRINTS.has(fingerprintOf(password));
