// Makes the list of common passwords (RULE-ACC-16) from a public one. Needed only when a newer list is wanted.
// Usage: node 04_user-access/02_code/common-passwords.mjs <Pwdb_top-1000000.txt> <commit of SecLists> <its LICENSE>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fingerprintOf, SHORTEST } from './packages/server/common-passwords.mjs';

const TARGET = join(import.meta.dirname, 'packages/server/common-passwords.json');
const [list, commit, licence] = process.argv.slice(2);

const lines = readFileSync(list, 'utf8').split(/\r?\n/);
const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i; // can be of a real person
// Shorter ones are refused because of their length.
const wanted = lines.filter((line) => line.length >= SHORTEST && !EMAIL.test(line));
const fingerprints = [...new Set(wanted.map(fingerprintOf))].sort();
const content = {
  source: `https://github.com/danielmiessler/SecLists/blob/${commit}/Passwords/Common-Credentials/Pwdb_top-1000000.txt`,
  licence: readFileSync(licence, 'utf8').trim(),
  fingerprints: fingerprints.join(' '),
};
writeFileSync(TARGET, `${JSON.stringify(content, null, 2)}\n`);
console.log(`${fingerprints.length} passwords`);
