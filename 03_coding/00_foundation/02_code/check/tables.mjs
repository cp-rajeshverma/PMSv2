// Tables and SQL: S04-1, S04-5, S04-8, the owner of a table (AD-2) and the door to SQLite (ADR-001).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'node:sqlite';
import { checkReferences, findScripts, missingScripts, runScript } from '../packages/database.mjs';

const DOOR = '03_coding/00_foundation/02_code/packages/database.mjs';
const DELIVERED = /^03_coding\/\d\d_[^/]+\/02_code\/(sia|ram|packages)\/.*\.m?js$/;
// SQL starts with a word in capital letters, or has the form of a statement. "Update the run" is only a sentence.
const SQL =
  '\\s*(?:(?:SELECT|INSERT|UPDATE|DELETE|REPLACE|WITH|CREATE|ALTER|DROP|PRAGMA)\\s|' +
  '(?:FROM|WHERE|AND|OR|SET|VALUES|HAVING|LIMIT|ORDER\\s+BY|GROUP\\s+BY)\\s|' + // a part that is added later
  'select\\s[^`\'"]*\\sfrom\\s|(?:insert|replace)\\s+into\\s|update\\s+\\w+\\s+set\\s|delete\\s+from\\s)';
const PUT_TOGETHER = new RegExp(`\`${SQL}[^\`]*\\$\\{|(['"])${SQL}(?:(?!\\1).)*\\1\\s*\\+`, 'g');

export function tables({ root, files }) {
  const coding = join(root, '03_coding');
  const problems = existsSync(coding) ? ['sia', 'ram'].flatMap((app) => tableProblems(coding, app)) : [];
  for (const { file, text } of codeOf(root, files)) {
    if (/['"]node:sqlite['"]/.test(text)) problems.push(`ADR-001 ${file}: only the database module uses node:sqlite`);
    for (const match of text.matchAll(PUT_TOGETHER)) {
      problems.push(`S04-5 ${file}:${lineOf(text, match.index)} puts SQL together from text. Pass the values instead`);
    }
  }
  return [...new Set(problems)];
}

/** Changes without an activity entry are allowed only for jobs, sessions and imports, so a person can see them all. */
export function housekeepingUses({ root, files }) {
  return codeOf(root, files).flatMap(({ file, text }) =>
    [...text.matchAll(/\bhousekeeping\b/g)].map((match) => `${file}:${lineOf(text, match.index)}`),
  );
}

const codeOf = (root, files) =>
  files
    .filter((file) => DELIVERED.test(file) && file !== DOOR)
    .map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }));
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** Installs the scripts of one application in memory and looks at the tables that come out. */
function tableProblems(coding, app) {
  const problems = [];
  const owners = new Map(); // table or view: module
  const prefixes = new Map([['foundation', '00_foundation']]);
  const database = new Database(':memory:');
  const list = () =>
    database
      .prepare("SELECT name, strict FROM pragma_table_list WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all();
  const schema = () =>
    new Map(
      database
        .prepare('SELECT type, name, tbl_name AS target, sql FROM sqlite_schema')
        .all()
        .map((one) => [`${one.type} ${one.name}`, one]),
    );
  try {
    database.exec('PRAGMA foreign_keys = OFF; BEGIN'); // as at the start of a server
    let before = schema();
    for (const script of missingScripts([], findScripts({ root: coding, app }))) {
      const { module } = script;
      runScript(database, script);
      const after = schema();
      for (const target of touched(before, after)) {
        const owner = owners.get(target);
        if (owner && owner !== module) problems.push(`AD-2 ${module}: changes ${target}, which belongs to ${owner}`);
        if (!owner) owners.set(target, module);
      }
      before = after;
      for (const { name: table } of list().filter((one) => owners.get(one.name) === module)) {
        const prefix = table.split('_')[0];
        if (!prefixes.has(prefix)) prefixes.set(prefix, module);
        if (prefixes.get(prefix) !== module) {
          problems.push(`AD-2 ${module}: ${table} starts with ${prefix}_, which belongs to ${prefixes.get(prefix)}`);
        }
      }
    }
    checkReferences(database);
    for (const { name: table, strict } of list()) {
      const where = `${owners.get(table)}: ${table}`;
      if (!strict) problems.push(`S04-1 ${where} is not STRICT`);
      const columns = database.prepare('SELECT name, type, pk FROM pragma_table_info(?)').all(table);
      const keys = columns.filter((column) => column.pk > 0);
      if (keys.length !== 1 || keys[0].type !== 'INTEGER') {
        problems.push(`S04-1 ${where} has no INTEGER PRIMARY KEY`);
      }
      for (const { name: column, type } of columns.filter((one) => ['REAL', 'ANY'].includes(one.type))) {
        problems.push(`S04-8 ${where}: ${column} is ${type}. Whole numbers and money are INTEGER, time is TEXT`);
      }
      const targets = database.prepare('SELECT "table" AS target FROM pragma_foreign_key_list(?)').all(table);
      for (const { target } of targets.filter((one) => owners.get(one.target) !== owners.get(table))) {
        problems.push(`S04-1 ${where} refers to ${target}, a table of another module`);
      }
    }
    return problems;
  } catch (error) {
    return [...problems, `${error.message} (${app})`];
  } finally {
    database.close();
  }
}

/** The tables and views of which something is new, different or gone, triggers and indexes included. */
function touched(before, after) {
  const names = new Set([...before.keys(), ...after.keys()]);
  const different = [...names].filter((name) => before.get(name)?.sql !== after.get(name)?.sql);
  return new Set(different.map((name) => (after.get(name) ?? before.get(name)).target));
}
