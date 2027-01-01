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
const TEMPLATES = 'templates';
// The last three are for later parts of this capability. Nothing reads them yet.
const FOLDERS = [PACKS, TEMPLATES, 'llm-models', 'rubrics', 'metrics'];
const QUESTIONS_FILE = 'questions.yaml';
const TEMPLATE_FILE = 'template.yaml';
/** The prompts of a template: the field and its file. Not every stage asks what is missing: the checks know which one does. */
const PROMPTS = { missing: 'missing.md', draft: 'draft.md' };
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
  const stages = readTemplates(folder);
  library.question_sets = stages.question_sets;
  library.templates = stages.templates;
  return { library, problems: [...problems, ...stages.problems] };
}

/** Each folder in templates/ holds the questions and the template of one stage. Its name is the id of both. */
function readTemplates(folder) {
  const found = { question_sets: [], templates: [], problems: [] };
  const place = join(folder, TEMPLATES);
  if (!existsSync(place)) return found;
  for (const entry of readdirSync(place, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const name = `${TEMPLATES}/${entry.name}`;
    if (!entry.isDirectory()) found.problems.push(`${SOURCE}/${name}: is a file, and only folders are read`);
    else readStage(folder, name, entry.name, found);
  }
  return found;
}

function readStage(folder, place, id, { question_sets, templates, problems }) {
  const names = readdirSync(join(folder, place)).filter((name) => !name.startsWith('.'));
  const report = (file, problem) => problems.push(`${SOURCE}/${place}/${file}: ${problem}`);
  const read = (file, reader) => {
    const { content, problem } = reader(join(folder, place, file));
    if (problem) report(file, problem);
    else if (reader === readYaml && content.id !== id) report(file, `its id has to be the name of the folder, "${id}"`);
    return content;
  };
  // Without this a file with a wrong name would be left out, and nobody would know. No stage has to ask questions.
  const questions = names.includes(QUESTIONS_FILE) ? read(QUESTIONS_FILE, readYaml) : undefined;
  if (questions) question_sets.push(questions);
  const template = read(TEMPLATE_FILE, readYaml);
  if (!template) return;
  const { chunks, ...fields } = template;
  const texts = Object.entries(PROMPTS);
  for (const [field, file] of texts.filter(([name]) => name in fields))
    report(TEMPLATE_FILE, `${field} belongs into ${file}`);
  const isChunk = (chunk) => typeof chunk?.code === 'string' && /^[\w-]+$/.test(chunk.code); // it is the name of a file
  const withText = (chunk) => {
    if (!isChunk(chunk)) return chunk; // the schema says what is wrong
    if ('text' in chunk) report(TEMPLATE_FILE, `the text of the chunk ${chunk.code} belongs into ${chunk.code}.md`);
    return { ...chunk, text: read(`${chunk.code}.md`, readLines) };
  };
  templates.push({
    ...fields,
    ...Object.fromEntries(
      texts
        .filter(([field, file]) => field !== 'missing' || names.includes(file))
        .map(([field, file]) => [field, read(file, readLines)]),
    ),
    chunks: Array.isArray(chunks) ? chunks.map(withText) : chunks,
  });
  const known = [QUESTIONS_FILE, TEMPLATE_FILE, ...Object.values(PROMPTS)];
  if (Array.isArray(chunks)) known.push(...chunks.filter(isChunk).map(({ code }) => `${code}.md`));
  for (const name of names.filter((one) => !known.includes(one)))
    report(name, 'this name is not known, so nothing would read it');
}

/** A text of several lines, without the line break at its end. */
function readLines(file) {
  const { text, problem } = readUtf8(file);
  return problem ? { problem } : { content: text.replaceAll('\r\n', '\n').replace(/\n$/, '') };
}

function readUtf8(file) {
  if (!existsSync(file)) return { problem: 'is missing' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file)) };
  } catch (error) {
    if (error.code !== 'ERR_ENCODING_INVALID_ENCODED_DATA') throw error;
    return { problem: 'cannot be read: it is not saved as UTF-8' }; // otherwise letters would be replaced
  }
}

function readYaml(file) {
  const { text, problem } = readUtf8(file);
  if (problem) return { problem };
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
