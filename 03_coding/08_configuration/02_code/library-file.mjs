// Puts the files of library/ into one library.json next to the code, with the schema that checks it (ADR-009).
// Usage: npm run library-file. With --check nothing is written: it fails when a file is wrong or outdated.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseDocument } from 'yaml';
import { checkOf, mistakesIn } from './sia/server/check.mjs';
import { mistakeOfVersion, mistakesAgainst, packsOf } from './sia/server/compare.mjs';
import { stateOf } from './sia/server/items.mjs';

const SOURCE = 'library';
const PACKS = 'compliance-packs';
// The others are for later parts of this capability. Nothing reads them yet.
const FOLDERS = [PACKS, 'templates', 'llm-models', 'rubrics', 'metrics'];
const SCHEMA = '02_design/08_configuration/02_contracts/library.schema.json';
const TARGET = '03_coding/08_configuration/02_code/sia/server';
const LIBRARY_FILE = `${TARGET}/library.json`;
const SCHEMA_FILE = `${TARGET}/library.schema.json`;
/** Each file with the fields that it holds, in their order in library.json. */
const FILES = {
  'library.yaml': ['format', 'version'],
  'domains.yaml': ['domains'],
  'regions.yaml': ['regions'],
  'data-types.yaml': ['data_types'],
  'not-covered.yaml': ['not_covered'],
};

/** Gives { library, problems }. A file that cannot be read has no library: its items would all look like missing ones. */
export function readLibrary(root) {
  const folder = join(root, SOURCE);
  const entries = (path) => readdirSync(path, { withFileTypes: true }).filter(({ name }) => !name.startsWith('.'));
  // Without this a file or folder with a wrong name would be left out, and nobody would know.
  const isKnown = (entry) => (entry.isDirectory() ? FOLDERS.includes(entry.name) : Object.hasOwn(FILES, entry.name));
  const unknown = entries(folder).filter((entry) => !isKnown(entry));
  const inPacks = entries(join(folder, PACKS));
  const packFiles = inPacks.filter((entry) => !entry.isDirectory() && entry.name.endsWith('.yaml'));
  const problems = [
    ...unknown.map(({ name }) => `${SOURCE}/${name}: this name is not known, so nothing would read it`),
    ...inPacks
      .filter((entry) => !packFiles.includes(entry))
      .map((entry) => {
        const problem = entry.isDirectory() ? 'is a folder, and only files are read' : 'the name has to end with .yaml';
        return `${SOURCE}/${PACKS}/${entry.name}: ${problem}`;
      }),
  ];
  const read = (file) => {
    const { content, problem } = readYaml(join(folder, file));
    if (problem) problems.push(`${SOURCE}/${file}: ${problem}`);
    return content;
  };
  const library = {};
  for (const [file, fields] of Object.entries(FILES)) {
    const content = read(file);
    if (!content) continue;
    const other = Object.keys(content).filter((name) => !fields.includes(name));
    problems.push(...other.map((name) => `${SOURCE}/${file}: the field "${name}" is not known`));
    for (const name of fields) {
      if (Object.hasOwn(content, name)) library[name] = content[name];
      else problems.push(`${SOURCE}/${file}: ${name} is missing`);
    }
  }
  const packs = packFiles.map(({ name }) => ({ name, content: read(`${PACKS}/${name}`) })).filter((one) => one.content);
  for (const { name, content } of packs) {
    if (`${content.id}.yaml` !== name)
      problems.push(`${SOURCE}/${PACKS}/${name}: the name of the file has to be the id of its pack, "${content.id}"`);
  }
  // By their id: "iso.yaml" comes after "iso-27001.yaml", because of the dot.
  library.packs = packs.map(({ content }) => content).sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
  return { library, problems };
}

function readYaml(file) {
  if (!existsSync(file)) return { problem: 'is missing' };
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
  } catch (error) {
    if (error.code !== 'ERR_ENCODING_INVALID_ENCODED_DATA') throw error;
    return { problem: 'cannot be read: it is not saved as UTF-8' }; // otherwise letters would be replaced
  }
  const document = parseDocument(text);
  // A warning too: YAML then reads something else than what is written there.
  const [found] = [...document.errors, ...document.warnings];
  if (found) return { problem: `cannot be read: ${found.message.split('\n')[0]}` };
  let content;
  try {
    content = document.toJS();
  } catch ({ message }) {
    return { problem: `cannot be read: ${message.split('\n')[0]}. A text that begins with * needs quotation marks` };
  }
  const isObject = content !== null && typeof content === 'object' && !Array.isArray(content);
  return isObject ? { content } : { problem: 'has to hold fields' };
}

/**
 * All mistakes in the files, also compared with the branch main, so they are found before anything is delivered.
 * earlier: see libraryOnMain.
 */
export function mistakesInFiles(root, { now, earlier }) {
  const { library, problems } = readLibrary(root);
  // A list that is missing, or in a file that cannot be read, is said already, with its file.
  const fits = checkOf(JSON.parse(readFileSync(join(root, SCHEMA), 'utf8')));
  const inside = mistakesIn(library, now, fits).filter((mistake) => !/^The library: \w+ is missing$/.test(mistake));
  const own = [...problems, ...inside];
  return { library, problems: own.length > 0 ? own : mistakesSinceMain(library, earlier) };
}

function mistakesSinceMain(library, { main, base, previous }) {
  if (!main) return [];
  const delivered = stateOf(library);
  const isAs = (other) => other.version === delivered.version && other.hash === delivered.hash;
  // A branch that does not touch the library may be behind main. On main itself its last change is compared.
  const isUntouched = base !== undefined && isAs(stateOf(base));
  const other = isUntouched ? previous : main;
  if (!other) return [];
  const before = stateOf(other);
  const version = mistakeOfVersion(before, delivered, 'on the branch main');
  return [...(version ? [version] : []), ...mistakesAgainst(before, delivered, packsOf(before))];
}

/**
 * library.json from Git, each undefined when it was not there. main: on the branch main, on the server if that is known.
 * base: where this branch left main. previous: before its last change on main, and only when main has this commit. Two
 * branches can bring the same version, and Git joins them without a conflict.
 */
export function libraryOnMain(root) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 100_000_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const attempt = (...args) => {
    try {
      return git(...args).trim();
    } catch {
      return undefined; // the callers say what is missing
    }
  };
  const names = ['refs/remotes/origin/main', 'refs/heads/main'];
  const commit = names.map((name) => attempt('rev-parse', '--verify', '--quiet', `${name}^{commit}`)).find(Boolean);
  if (!commit)
    throw new Error('The branch main is not here, so the library cannot be compared with it. Run "git fetch"');
  const at = (one) =>
    git('ls-tree', '--name-only', one, '--', LIBRARY_FILE)
      ? JSON.parse(git('show', `${one}:${LIBRARY_FILE}`))
      : undefined;
  const start = attempt('merge-base', 'HEAD', commit);
  const isOnMain = start !== undefined && start === attempt('rev-parse', 'HEAD');
  const change = isOnMain && attempt('log', '-1', '--first-parent', '--format=%H', 'HEAD', '--', LIBRARY_FILE);
  const before = change && attempt('rev-parse', '--verify', '--quiet', `${change}^1`);
  return { main: at(commit), base: start && at(start), previous: before ? at(before) : undefined };
}

const withoutReturns = (text) => text.replaceAll('\r\n', '\n');
const wantedFiles = (root, library) => [
  { name: LIBRARY_FILE, source: `${SOURCE}/`, text: `${JSON.stringify(library, null, 2)}\n` },
  { name: SCHEMA_FILE, source: SCHEMA, text: withoutReturns(readFileSync(join(root, SCHEMA), 'utf8')) },
];

/** For the check command: files that somebody edited, or that are older than their source. */
export const outdatedFiles = (root, library) =>
  wantedFiles(root, library)
    .filter(({ name, text }) => {
      const file = join(root, name);
      return !existsSync(file) || withoutReturns(readFileSync(file, 'utf8')) !== text;
    })
    .map(({ name, source }) => `ADR-009 ${name} differs from ${source}. Run "npm run library-file"`);

export function writeFiles(root, library) {
  for (const { name, text } of wantedFiles(root, library)) writeFileSync(join(root, name), text);
}

/** Writes only when nothing is wrong. isCheck: never writes, and says what is outdated. */
export function runTool(root, { now, isCheck = false }) {
  const { library, problems } = mistakesInFiles(root, { now, earlier: libraryOnMain(root) });
  if (isCheck) return { library, problems: [...problems, ...outdatedFiles(root, library)] };
  if (problems.length === 0) writeFiles(root, library);
  return { library, problems };
}

if (import.meta.main) {
  const isCheck = process.argv.includes('--check');
  const root = resolve(import.meta.dirname, '../../..');
  const { library, problems } = runTool(root, { now: new Date(), isCheck });
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else if (!isCheck) console.log(`${LIBRARY_FILE}  version ${library.version}`);
}
