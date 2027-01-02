// Who asks another server: only the model module of 08_configuration (ADR-013, RULE-CFG-28). And who touches files: the folders module is the one door (AD-11), and writes only complete files (S08-3).
// Only what is delivered counts. The build, the checks and the tests are tools.
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const DELIVERED = /^03_coding\/\d\d_[^/]+\/02_code\/(sia|ram|packages)\/.*\.m?js$/;
const PACKAGES = '03_coding/00_foundation/02_code/packages/';
const WRITER = `${PACKAGES}files.mjs`;
/** AD-11 is about the workspace and the exchange folder. These work on files of the installation itself. */
const MAY_USE_FILES = {
  [WRITER]: 'the folders module: writing, reading and removing one file',
  [`${PACKAGES}paths.mjs`]: 'the folders module: where a path leads',
  [`${PACKAGES}folders.mjs`]: 'the folders module: project folders',
  [`${PACKAGES}exchange.mjs`]: 'the folders module: exchange folder',
  [`${PACKAGES}database.mjs`]: 'the database, its scripts and its backups. SQLite writes them',
  [`${PACKAGES}backups.mjs`]: 'removes old backups',
  [`${PACKAGES}nightly.mjs`]: 'free disk space',
  [`${PACKAGES}application.mjs`]: 'whether the folder for backups is there',
  [`${PACKAGES}pages.mjs`]: 'the pages that the build made',
  [`${PACKAGES}build-number.mjs`]: 'the number of the build',
  '03_coding/00_foundation/02_code/sia/token-log.mjs': 'reads one file that a person names',
};
const INSIDE = [WRITER, `${PACKAGES}paths.mjs`];
const RELATIVE = /(['"`])(\.[^'"`\n]+)\1/g;
const HIDES = ['promises', 'default']; // everything at once, under another name
const COMMENT = /^\s*(?:\/\/|\/?\*).*$/gm;
const FILES = /(['"`])(?:node:)?fs(?:\/promises)?\1/g;
const NAMED = /^\s*import\s*\{([^}]*)\}\s*from\s*(['"])(?:node:)?fs(?:\/promises)?\2/gm;
// A plain word like 'fs' in a text is no import.
const REACHES_FILES =
  /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"`])(?:node:)?fs(?:\/promises)?\1|\bgetBuiltinModule\b|\bprocess\s*\.\s*binding\b/;
const PROGRAMS = /(['"`])(?:node:)?child_process\1/;
const WRITES =
  /^(?:writeFile|appendFile|createWriteStream|open|openAsBlob|copyFile|cp|truncate|ftruncate|write|writev)(?:Sync)?$/;

/** The only file that knows the package of a model provider and the network. */
const SENDER = '03_coding/08_configuration/02_code/sia/server/send.mjs';
const BROWSER = /\/browser\//; // pages ask their own server, see browser.mjs
// "sec-fetch-dest" is what a browser says about its request, see api.mjs.
const ASKS =
  /(?<!\bsec-)\bfetch\b|\bnew\s+WebSocket\b|\bEventSource\b|(['"`])(?:node:)?(?:https?|http2|tls|dgram)\1|(['"`])(?:undici|@anthropic-ai\/[^'"`]+)\2/;

export function networkAccess({ root, files }) {
  return files
    .filter((file) => DELIVERED.test(file) && !BROWSER.test(file) && file !== SENDER)
    .filter((file) => ASKS.test(readFileSync(join(root, file), 'utf8').replace(COMMENT, '')))
    .map((file) => `ADR-013 ${file}: asks another server. Only the model module does that`);
}

export function fileAccess({ root, files }) {
  return files
    .filter((file) => DELIVERED.test(file))
    .flatMap((file) => problemsOf(file, readFileSync(join(root, file), 'utf8').replace(COMMENT, '')));
}

function problemsOf(file, text) {
  const problems = [];
  if (PROGRAMS.test(text)) problems.push(`AD-11 ${file}: starts a program, which could touch any file`);
  const imported = [...text.matchAll(RELATIVE)].map((match) => posix.join(posix.dirname(file), match[2]));
  if (!file.startsWith(PACKAGES) && imported.some((target) => INSIDE.includes(target))) {
    problems.push(`AD-11 ${file}: uses the inside of the folders module. Use folders.mjs or exchange.mjs`);
  }
  if (!REACHES_FILES.test(text)) return problems;
  if (!(file in MAY_USE_FILES)) return [...problems, `AD-11 ${file}: only the folders module touches files`];
  if (file === WRITER) return problems;
  const named = [...text.matchAll(NAMED)];
  const names = named.flatMap((match) => match[1].split(',').map((name) => name.trim().split(/\s+as\s+/)[0]));
  if (
    names.some((name) => HIDES.includes(name)) ||
    named.length !== [...text.matchAll(FILES)].length ||
    /\bgetBuiltinModule\b|\bprocess\s*\.\s*binding\b/.test(text)
  ) {
    problems.push(`S08-3 ${file}: name what it uses, import { ... } from 'node:fs', so that it can be checked`);
  }
  for (const name of names.filter((one) => WRITES.test(one))) {
    problems.push(`S08-3 ${file}: ${name} can leave half a file. Only writeWhole of the folders module writes files`);
  }
  return problems;
}
