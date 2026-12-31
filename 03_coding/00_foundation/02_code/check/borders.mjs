// Module borders: S01-3, S01-4, S01-5, S02-1 and S02-7.
import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, posix } from 'node:path';

const FOUNDATION = '00_foundation';
const DELIVERED = ['sia', 'ram', 'packages'];
// The formatter puts every statement on its own line, so an import starts a line. Comments are taken out before.
const COMMENT = /^\s*(?:\/\/|\/?\*).*$/gm;
const IMPORTS = [
  /^\s*(?:import|export)\b[^'"`;()]*?\bfrom\s*(['"])([^'"\n]+)\1/gm,
  /^\s*import\s*(['"])([^'"\n]+)\1/gm,
  /(?<![.\w$])import\s*\(\s*(['"])([^'"\n]+)\1\s*[,)]/g,
];
const COMPUTED_IMPORT = /(?<![.\w$])import\s*\((?!\s*(['"])[^'"\n]+\1\s*[,)])|\bcreateRequire\s*\(/;
const EXPORT = /^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([\w$]+)/gm;

/** Reads the build order of the capabilities from the feature list: { '01_project': 1 } */
export function buildOrder(featureList) {
  const rows = featureList.matchAll(/^\| (\d\d) \| `([a-z-]+)` \|.*\| ([^|]+) \|$/gm);
  return Object.fromEntries(
    [...rows].map(([, number, name, order]) => [
      `${number}_${name}`,
      /^\d/.test(order) ? Number.parseInt(order, 10) : Number.POSITIVE_INFINITY,
    ]),
  );
}

export function borders({ root, files, order, packages }) {
  const problems = files
    .filter((file) => /^03_coding\/.*\/02_code\/.*\.(tsx?|mts|cts|cjs|jsx)$/.test(file))
    .map((file) => `S02-1 ${file}: only JavaScript modules, no TypeScript and no CommonJS`);

  const sources = files
    .filter((file) => /^03_coding\/.*\.m?js$/.test(file))
    .map((file) => ({ file, ...placeOf(file), text: readFileSync(join(root, file), 'utf8').replace(COMMENT, '') }));
  const code = sources.filter((source) => source.capability);

  for (const source of code) {
    if (COMPUTED_IMPORT.test(source.text))
      problems.push(`${source.file}: an import with a computed name cannot be checked`);
    for (const name of importsOf(source.text)) {
      const problem = name.startsWith('.')
        ? borderProblem(source, placeOf(targetOf(source.file, name)), order)
        : packageProblem(source, name, packages);
      if (problem) problems.push(`${problem}: ${source.file} imports ${name}`);
    }
  }
  return [...problems, ...circles(code), ...unusedExports(code, sources)];
}

/** The names of all files and packages that a text imports, without its comments. */
export const importsOf = (text) => IMPORTS.flatMap((form) => [...text.matchAll(form)].map((match) => match[2]));
const targetOf = (file, name) => posix.join(posix.dirname(file), name);

/** 03_coding/01_project/02_code/sia/server/service.mjs: capability 01_project, part sia, inside server/service.mjs */
function placeOf(file) {
  const match = /^03_coding\/(\d\d_[^/]+)\/02_code\/(?:([^/]+)\/)?(.+)$/.exec(file);
  return match ? { capability: match[1], part: match[2] ?? '', inside: match[3] } : {};
}

function borderProblem(from, to, order) {
  if (!to.capability) return 'S01-3 only code in 02_code may be imported';
  const isApp = (part) => part === 'sia' || part === 'ram';
  // A tool that is not delivered may use the code of its own capability, for example to check a file with the same rules.
  const isOwnTool = from.capability === to.capability && !DELIVERED.includes(from.part);
  if (isApp(to.part) && from.part !== to.part && !isOwnTool)
    return 'S01-5 the other application, or an application from shared code';
  if (DELIVERED.includes(from.part) && !DELIVERED.includes(to.part)) return 'code that is not delivered';
  if (from.capability === to.capability) return undefined;
  if (to.capability === FOUNDATION) {
    return to.part === 'packages' ? undefined : 'S01-3 only the packages of the foundation may be imported';
  }
  if (from.capability === FOUNDATION && !isApp(from.part)) return 'S01-4 the foundation may not use a capability';
  if (order[from.capability] < order[to.capability]) return 'S01-4 a module that is built later';
  // What a module offers: its service on the server, its pages in the browser, in two files: those that others need at once,
  // and those that come when somebody opens one.
  const isBrowser = (place) => /(^|\/)browser\//.test(place.inside);
  const offered = isBrowser(from) ? ['pages.mjs', 'later.mjs'] : ['service.mjs'];
  if (!offered.includes(posix.basename(to.inside)) || isBrowser(from) !== isBrowser(to))
    return `S01-3 only the ${offered.join(' or ')} of another module may be imported`;
  return undefined;
}

/** What is delivered may use only packages that are delivered too. */
function packageProblem(source, name, { dependencies = {} }) {
  if (/\/browser\//.test(source.file)) return undefined; // the build puts it into the pages, see browser.mjs
  if (name.startsWith('node:') || builtinModules.includes(name) || !DELIVERED.includes(source.part)) return undefined;
  const parts = name.split('/');
  const packageName = parts.slice(0, name.startsWith('@') ? 2 : 1).join('/');
  return packageName in dependencies ? undefined : `${packageName} is not in "dependencies" of package.json`;
}

/** One line for each circle of capabilities. The start of an application connects them, so it does not count. */
function circles(code) {
  const uses = new Map();
  for (const { file, capability, text } of code) {
    if (capability === FOUNDATION) continue;
    if (!uses.has(capability)) uses.set(capability, new Set());
    for (const name of importsOf(text).filter((name) => name.startsWith('.'))) {
      const target = placeOf(targetOf(file, name)).capability;
      if (target && target !== capability && target !== FOUNDATION) uses.get(capability).add(target);
    }
  }
  const found = [];
  const done = new Set();
  const visit = (capability, path) => {
    if (path.includes(capability)) {
      found.push(
        `S01-4 modules use each other in a circle: ${[...path.slice(path.indexOf(capability)), capability].join(' > ')}`,
      );
      return;
    }
    if (done.has(capability)) return;
    for (const target of uses.get(capability) ?? []) visit(target, [...path, capability]);
    done.add(capability);
  };
  for (const capability of uses.keys()) visit(capability, []);
  return found;
}

/** Also the names in a list: export { a, b as c } */
function exportsOf(text) {
  const lists = [...text.matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap((match) => match[1].split(','));
  const listed = lists.map((entry) =>
    entry
      .trim()
      .split(/\s+as\s+/)
      .at(-1),
  );
  return [...[...text.matchAll(EXPORT)].map((match) => match[1]), ...listed.filter(Boolean)];
}

/** An export counts as used when a file that imports this file also contains the name. */
function unusedExports(code, sources) {
  const importers = new Map();
  for (const source of sources) {
    for (const name of importsOf(source.text).filter((name) => name.startsWith('.'))) {
      const target = targetOf(source.file, name);
      importers.set(target, [...(importers.get(target) ?? []), source.text]);
    }
  }
  return code.flatMap(({ file, text }) =>
    exportsOf(text)
      .filter(
        (name) =>
          !(importers.get(file) ?? []).some((user) =>
            new RegExp(`(?<![\\w$])${name.replaceAll('$', '\\$')}(?![\\w$])`).test(user),
          ),
      )
      .map((name) => `S02-7 ${file}: nobody uses the export ${name}`),
  );
}
