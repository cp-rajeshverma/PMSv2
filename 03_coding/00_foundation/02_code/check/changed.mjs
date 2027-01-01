// npm run check:changed: which browser tests a change needs (S10-2). All other checks run in any case.
// "Uses" is read from the code: what a capability imports, what the start hands to its module, and what its browser tests
// import or name. When this cannot tell, everything runs.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { importsOf } from './borders.mjs';

const FOUNDATION = '00_foundation';
/** Everybody signs in, so its code is shared like the frame of the pages. */
const SIGN_IN = '04_user-access';
/** The files in library/ become library.json of this capability. */
const LIBRARY = '08_configuration';
const CODE = `03_coding/${FOUNDATION}/02_code`;
const THEME = /^01_mockup\/00_foundation\/theme\/(tokens|layout)\.css$/; // what theme-files.mjs copies
const BROWSER_TEST = /\.browser-test\.mjs$/;
const COMMENT = /^\s*(?:\/\/|\/?\*).*$/gm;
/** A test that starts all of SIA or RAM imports every service. That alone does not mean that it tests them. */
const ONLY_PUT_TOGETHER = /^\s*import\b[^;]*\/service\.mjs';$/gm;
const NO_BROWSER = [
  [/^(?:docs|_bmad|_bmad-output|\.claude)\/|\.md$|^skills-lock\.json$|^01_mockup\//, 'a document'],
  [/^02_design\/[^/]+\/01_solution\/tables(?:-[a-z]+)?\.sql$/, 'a document'],
  [/^03_coding\/biome\.json$/, 'only for the format'],
];
/** How much of a browser test runs. */
const [ONE, BOTH] = [1, 2];

/**
 * What differs from the branch main since this branch left it, also what is not committed: { files }, or { problem } when
 * that is not known. The own main counts only when there is no origin/main, and not for work that is on it already.
 */
export function changedFiles(root) {
  const options = { cwd: root, encoding: 'utf8', maxBuffer: 100_000_000, stdio: ['ignore', 'pipe', 'ignore'] };
  const git = (...args) => execFileSync('git', args, options);
  const asked = (...args) => {
    try {
      return git(...args).trim();
    } catch {
      return undefined; // there is none
    }
  };
  const main = ['refs/remotes/origin/main', 'refs/heads/main'].find((one) => asked('rev-parse', '--verify', one));
  if (!main) return { problem: 'the branch main is not here. Run "git fetch"' };
  const branch = asked('symbolic-ref', '--short', 'HEAD') ?? 'main'; // without a branch nobody knows
  if (main === 'refs/heads/main' && branch === 'main')
    return { problem: 'this is the branch main, and origin/main is not here to compare it with. Run "git fetch"' };
  const base = asked('merge-base', 'HEAD', main);
  if (!base) return { problem: 'this branch and main have no common commit here. Run "git fetch"' };
  const lists = [
    // Without renames: the earlier name counts as gone.
    git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD'), // what is pushed, also when the disk has it undone
    git('diff', '--name-only', '--no-renames', '-z', base),
    git('ls-files', '-z', '--others', '--exclude-standard', '--full-name', ':/'),
  ];
  return { files: [...new Set(lists.join('').split('\0').filter(Boolean))].sort() };
}

/**
 * The browser tests of check:changed: { run, lines }. run: the files, from 03_coding on. lines: what a person reads before the
 * first one starts. installed: names of the browsers that are there. changes: of changedFiles.
 */
export function chosenTests({ root, files, installed, changes }) {
  if (changes.problem)
    return {
      run: files.filter((file) => BROWSER_TEST.test(file)).map(inCoding),
      lines: [`All browser tests run, because nobody can tell what was changed: ${changes.problem}`],
    };
  // One browser is enough for shared code, but it has to be there: a test for a missing one does nothing.
  const one = installed.includes('Edge') || !installed.includes('Chrome') ? 'Edge' : 'Chrome';
  const { run, left, reasons } = browserChoice({ root, files, changed: changes.files, one });
  const list = (title, lines) => [title, ...(lines.length > 0 ? lines : ['none']).map((line) => `  ${line}`), ''];
  return {
    run: run.map(inCoding),
    lines: [
      ...list(`Changed since main (${changes.files.length}), and what this means for the browser tests:`, reasons),
      ...list(`Browser tests that run (${run.length} of ${run.length + left.length}):`, run.map(inCoding)),
      ...list(
        `Left out (${left.length}):`,
        left.map(({ file, why }) => `${inCoding(file)}: ${why}`),
      ),
    ],
  };
}
const inCoding = (file) => file.replace('03_coding/', '');

/**
 * root: of the repository. files: all that are there. changed: of changedFiles. one: the browser that is enough for shared code.
 * Gives { run, left: [{ file, why }], reasons }: the browser tests to run, those left out, and one line for each change.
 */
export function browserChoice({ root, files, changed, one }) {
  const code = readCode(root, files);
  const tests = files.filter((file) => BROWSER_TEST.test(file)).map((file) => ({ file, ...testOf(code, file) }));
  const amounts = new Map(tests.map(({ file }) => [file, 0]));
  const uses = usesOf(code);
  const inUse = code.reach(files.filter((file) => isStart(file) || BROWSER_TEST.test(file)));

  const reasons = changed.map((file) => {
    const { why, amount } = effectOf(file, { code, uses, inUse });
    for (const each of tests) amounts.set(each.file, Math.max(amounts.get(each.file), amount(each)));
    return `${file}: ${why}`;
  });
  const isOther = (file) => /-(edge|chrome)\./.test(file) && !file.includes(`-${one.toLowerCase()}.`);
  const run = [];
  const left = [];
  for (const [file, amount] of amounts) {
    if (amount === BOTH || (amount === ONE && !isOther(file))) run.push(file);
    else if (amount === ONE) left.push({ file, why: `only shared code that it uses was changed. ${one} is enough` });
    else left.push({ file, why: 'it does not use what was changed, or only through another capability' });
  }
  return { run, left, reasons };
}

const everything = (why) => ({ why: `cannot tell what uses it (${why}), so everything runs`, amount: () => BOTH });
const nothing = (why) => ({ why: `${why}, so no browser`, amount: () => 0 });
/** Shared code: both browsers where it belongs, one everywhere else. */
const shared = (why, owner) => ({ why, amount: ({ capability }) => (capability === owner ? BOTH : ONE) });

function effectOf(file, about) {
  if (file.startsWith('library/')) return ofCapability(LIBRARY, 'server', about);
  if (THEME.test(file)) return shared('the theme', FOUNDATION);
  const [, lane, capability, folder] = /^(\d\d_[^/]+)\/(\d\d_[^/]+)\/([^/]+)\//.exec(file) ?? [];
  if (lane === '03_coding' && folder === '02_code') return ofCode(file, capability, about);
  if (lane === '03_coding' && folder === '01_tests') return ofTest(file, capability, about);
  if (lane === '02_design' && capability === FOUNDATION && folder === '05_contracts')
    return shared('a contract that all others use', FOUNDATION);
  if (lane === '02_design' && folder === '02_contracts' && !file.endsWith('.md')) return ofContract(capability, about);
  const [, why] = NO_BROWSER.find(([pattern]) => pattern.test(file)) ?? [];
  return why ? nothing(why) : everything('a file that this check does not know');
}

/** Before the first code of its capability a contract is a document: no page can use it, only a test that reads its examples. */
function ofContract(capability, about) {
  if (about.code.capabilities.has(capability)) return ofCapability(capability, 'server', about);
  return {
    why: 'a contract of a capability without code is a document, so no browser, except for tests that read it',
    amount: ({ names }) => (names.has(capability) ? BOTH : 0),
  };
}

function ofCode(file, capability, about) {
  // SQL, styles and JSON are read by their place, so only a script can be known as not used.
  if (/\.mjs$/.test(file) && about.code.has(file) && !about.inUse.has(file))
    return nothing('neither SIA nor RAM nor a browser test uses it');
  if (capability === FOUNDATION) return shared('shared code', FOUNDATION);
  if (capability === SIGN_IN) return shared('signing in is shared code', SIGN_IN);
  return ofCapability(capability, file.includes('/browser/') ? 'pages' : 'server', about);
}

/** part: pages or server. The start hands only services to the modules, so a page is used only by an import or a test. */
function ofCapability(changed, part, { code, uses }) {
  if (!code.capabilities.has(changed)) return everything('a capability without code');
  if (uses.problem) return everything(uses.problem);
  const users = [...code.capabilities].filter((one) => uses[part].get(one)?.has(changed)).sort();
  return {
    why: `${changed}${users.length > 0 ? `, whose ${part} ${users.join(', ')} ${users.length > 1 ? 'use' : 'uses'}` : ''}`,
    amount: ({ capability, names }) =>
      capability === changed || users.includes(capability) || names.has(changed) ? BOTH : 0,
  };
}

function ofTest(file, owner, { code }) {
  if (/\.test\.mjs$/.test(file)) return nothing('a test without a browser');
  if (!/\.mjs$/.test(file)) return everything('a file of the tests that is no script');
  if (BROWSER_TEST.test(file)) return { why: 'a browser test', amount: (test) => (test.file === file ? BOTH : 0) };
  if (!code.has(file)) return everything('a test helper that is gone');
  return {
    why: 'a test helper, for whoever imports it',
    amount: ({ capability, helpers }) => (helpers.has(file) ? (capability === owner ? BOTH : ONE) : 0),
  };
}

/** What SIA and RAM start with, and what the build puts into every page. */
const isStart = (file) =>
  (file.startsWith(`${CODE}/sia/`) ||
    file.startsWith(`${CODE}/ram/`) ||
    file === `${CODE}/packages/browser/first.mjs`) &&
  file.endsWith('.mjs');

const capabilityOf = (file) => /^03_coding\/(\d\d_[^/]+)\//.exec(file)?.[1];

function readCode(root, files) {
  const texts = new Map(
    files
      .filter((file) => /^03_coding\/.*\.mjs$/.test(file))
      .map((file) => [file, readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n').replace(COMMENT, '')]),
  );
  const targets = new Map(
    [...texts].map(([file, text]) => [
      file,
      importsOf(text)
        .filter((name) => name.startsWith('.'))
        .map((name) => posix.join(posix.dirname(file), name)),
    ]),
  );
  /** These files and all that they import. goesOn(file): whether the imports of a file count too. */
  const reach = (from, goesOn = () => true) => {
    const found = new Set();
    const open = [...from];
    while (open.length > 0) {
      const file = open.pop();
      if (found.has(file)) continue;
      found.add(file);
      if (goesOn(file)) open.push(...(targets.get(file) ?? []));
    }
    return found;
  };
  return {
    ...{ texts, targets, reach },
    has: (file) => texts.has(file),
    capabilities: new Set([...texts.keys()].filter((file) => file.includes('/02_code/')).map(capabilityOf)),
  };
}

/** A browser test: its capability, the helpers that it imports, and the capabilities that they name, for example in a path. */
function testOf(code, file) {
  const all = code.reach([file], (one) => one.includes('/01_tests/'));
  const helpers = new Set([...all].filter((one) => one.includes('/01_tests/')));
  const text = [...helpers].map((one) => (code.texts.get(one) ?? '').replace(ONLY_PUT_TOGETHER, '')).join('\n');
  return { capability: capabilityOf(file), helpers, names: new Set(text.match(/\b\d\d_[a-z][a-z-]*/g)) };
}

/** { pages, server }: for each capability those that it uses. problem: when the start of an application cannot be read. */
function usesOf(code) {
  const [pages, server] = [new Map(), new Map()];
  const add = (map, user, used) => {
    if (user !== used) map.set(user, (map.get(user) ?? new Set()).add(used));
  };
  for (const [file, targets] of code.targets) {
    const user = capabilityOf(file);
    if (!file.includes('/02_code/') || user === FOUNDATION) continue;
    for (const used of targets.map(capabilityOf)) {
      if (!used) continue;
      add(pages, user, used);
      add(server, user, used);
    }
  }
  for (const app of ['sia', 'ram']) {
    const start = `${CODE}/${app}/modules.mjs`;
    if (!code.has(start)) continue;
    const handed = handedOver(code.texts.get(start));
    if (!handed) return { problem: `${start} makes a module in a way that this check cannot read` };
    for (const [user, used] of handed) add(server, user, used);
  }
  return { pages, server };
}

/**
 * Reads modules.mjs: [[capability, what it gets]], or undefined when a part of it cannot be understood. It knows this form:
 *   const runs = runService({ database, projects });      made once, and handed over only here
 *   const { template } = library;                          a part of what a service gave
 *   return { runs, library };                              at the end
 */
function handedOver(text) {
  const services = new Map(); // name of the function: capability
  for (const [all, what, from] of text.matchAll(/^import\s*([^'"]*?)\s*(?:\bfrom\s*)?(['"][^'"]+['"])/gm)) {
    const [capability] = /\/\d\d_[a-z][a-z-]*/.exec(from) ?? [];
    if (!capability || capability === `/${FOUNDATION}`) continue;
    if (!/^\{[^}]*\}$/.test(what) || !all.includes('from')) return undefined;
    for (const part of partsIn(what)) services.set(part, capability.slice(1));
  }
  let rest = text.replace(/^import\b[^;]*;/gm, '');
  const made = new Map(); // name of what a service gave, or of a part of it: capability
  const calls = [];
  for (const [service, capability] of services) {
    const found = [...rest.matchAll(new RegExp(`(?:\\b(?:const|let)\\s+)?\\b(\\w+)\\s*=\\s*${service}\\(`, 'g'))];
    if (found.length !== 1) return undefined;
    const [{ 0: start, 1: name, index }] = found;
    const given = insideOf(rest, index + start.length);
    made.set(name, capability);
    calls.push({ capability, given });
    rest = rest.slice(0, index) + rest.slice(index + start.length + given.length);
  }
  for (const [all, parts, from] of rest.matchAll(/\bconst\s*(\{[^}]*\})\s*=\s*(\w+)\s*;/g)) {
    if (!made.has(from)) continue;
    for (const part of partsIn(parts)) made.set(part, made.get(from));
    rest = rest.replace(all, '');
  }
  rest = rest.replace(/\breturn\s*\{[\w\s,]*\}\s*;/, '').replace(/\blet\s+\w+\s*;/g, '');
  const isNamed = (name, inside) => new RegExp(`\\b${name}\\b`).test(inside);
  // Whoever is named anywhere else could be handed over there, for example with a function of its own.
  if ([...services.keys(), ...made.keys()].some((name) => isNamed(name, rest))) return undefined;
  return calls.flatMap(({ capability, given }) =>
    [...made].filter(([name]) => isNamed(name, given)).map(([, used]) => [capability, used]),
  );
}

/** { a, b: c, d as e } gives a, c, e */
const partsIn = (text) =>
  text
    .slice(1, -1)
    .split(',')
    .map((part) =>
      part
        .split(/:|\sas\s/)
        .at(-1)
        .trim(),
    )
    .filter(Boolean);

/** The text from this place to the bracket that closes it. */
function insideOf(text, from) {
  let open = 1;
  let end = from;
  for (; end < text.length && open > 0; end += 1) {
    if (text[end] === '(') open += 1;
    if (text[end] === ')') open -= 1;
  }
  return text.slice(from, end);
}
