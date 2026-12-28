// Tables and SQL: S04-1, S04-4, S04-5, S04-8, RULE-ACT-03, the owner of a table (AD-2) and the door to SQLite (ADR-001).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'node:sqlite';
import { findScripts, missingScripts, runScript } from '../packages/database.mjs';

const DOOR = '03_coding/00_foundation/02_code/packages/database.mjs';
const DELIVERED = /^03_coding\/(\d\d_[^/]+)\/02_code\/(sia|ram|packages)\/.*\.m?js$/;
// SQL starts with a word in capital letters, or has the form of a statement. "Update the run" is only a sentence.
const SQL =
  '\\s*(?:(?:SELECT|INSERT|UPDATE|DELETE|REPLACE|WITH|CREATE|ALTER|DROP|PRAGMA)\\s|' +
  '(?:FROM|JOIN|LEFT|INNER|WHERE|AND|OR|SET|VALUES|HAVING|LIMIT|ORDER\\s+BY|GROUP\\s+BY)\\s|' + // a part that is added later
  'select\\s[^`\'"]*\\sfrom\\s|(?:insert|replace)\\s+into\\s|update\\s+\\w+\\s+set\\s|delete\\s+from\\s)';
const FOUNDATION = '00_foundation'; // its tables are technical
const COMMON = ['org_id', 'is_active', 'created_at', 'created_by', 'changed_at', 'changed_by'];
const LOG = 'activity';
const OF_AN_ENTRY = ['created_at', 'created_by']; // it never changes
const NAME = '(?:main\\s*\\.\\s*)?["[`]?'; // what can stand before the name of a table
const USED_TABLE = new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE(?:\\s+OR\\s+\\w+)?)\\s+${NAME}(\\w+)`, 'gi');
// The tables after the first one in "FROM run r, project p".
const MORE_TABLES = new RegExp(
  `\\bFROM\\s+[^,()]+?(?:,\\s*${NAME}\\w+[^,()]*?)+(?=\\)|$|\\b(?:WHERE|ORDER|GROUP|LIMIT)\\b)`,
  'gi',
);
const NAMED_HERE = /\b(\w+)\s*(?:\([^()]*\)\s*)?AS\s*(?:NOT\s+)?(?:MATERIALIZED\s*)?\(\s*(?:SELECT|VALUES)/gi; // WITH role AS (SELECT
const CHANGED_LOG = new RegExp(
  `\\b(?:UPDATE\\s+(?:OR\\s+\\w+\\s+)?|DELETE\\s+FROM\\s+|(?:REPLACE|INSERT\\s+OR\\s+\\w+)\\s+INTO\\s+)${NAME}${LOG}\\b|` +
    `\\bINTO\\s+${NAME}${LOG}\\b[^;]*\\bDO\\s+UPDATE\\b`,
  'gi',
);
const CODE_PARTS = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g;
const IS_SQL = new RegExp(`^['"\`]${SQL}`);
const SCRIPT = /^03_coding\/\d\d_[^/]+\/02_code\/(?:sia|ram|packages)\/(?:.*\/)?database\/[^/]+\.sql$/;
const PUT_TOGETHER = new RegExp(`\`${SQL}[^\`]*\\$\\{|(['"])${SQL}(?:(?!\\1).)*\\1\\s*\\+`, 'g');

export function tables({ root, files }) {
  const coding = join(root, '03_coding');
  const problems = [];
  const owners = {}; // of the tables of each application
  for (const app of ['sia', 'ram']) {
    owners[app] = new Map();
    if (existsSync(coding)) problems.push(...tableProblems(coding, app, owners[app]));
  }
  for (const { file, text } of codeOf(root, files)) {
    if (/['"]node:sqlite['"]/.test(text)) problems.push(`ADR-001 ${file}: only the database module uses node:sqlite`);
    for (const match of text.matchAll(PUT_TOGETHER)) {
      problems.push(`S04-5 ${file}:${lineOf(text, match.index)} puts SQL together from text. Pass the values instead`);
    }
    for (const { sql, start } of sqlIn(text)) {
      const at = (index) => `${file}:${lineOf(text, start + index)}`;
      problems.push(...changesOfLog(sql, at), ...foreignTables(file, sql, at, owners));
    }
  }
  for (const file of files.filter((name) => SCRIPT.test(name))) {
    const sql = readFileSync(join(root, file), 'utf8').replace(/--[^\n]*/g, '');
    problems.push(...changesOfLog(sql, (index) => `${file}:${lineOf(sql, index)}`));
  }
  return [...new Set(problems)];
}

/** The texts in the code that are SQL, without comments and messages. */
const sqlIn = (text) =>
  [...text.matchAll(CODE_PARTS)]
    .filter(([part]) => IS_SQL.test(part))
    .map((match) => ({ sql: match[0].slice(1, -1), start: match.index + 1 }));

const changesOfLog = (sql, at) =>
  [...sql.matchAll(CHANGED_LOG)].map(
    ({ index }) => `RULE-ACT-03 ${at(index)} can change, replace or leave out entries of the activity log`,
  );

/** A module reads and writes only its own tables (AD-2). */
function foreignTables(file, sql, at, owners) {
  const [, module, part] = DELIVERED.exec(file);
  const apps = part === 'packages' ? Object.keys(owners) : [part];
  const here = new Set([...sql.matchAll(NAMED_HERE)].map((match) => match[1].toLowerCase()));
  const more = [...sql.matchAll(MORE_TABLES)].flatMap((match) =>
    [...match[0].matchAll(new RegExp(`,\\s*${NAME}(\\w+)`, 'gi'))].map(([, name]) => ({ name, index: match.index })),
  );
  const used = [...sql.matchAll(USED_TABLE)].map((match) => ({ name: match[1], index: match.index }));
  return [...used, ...more].flatMap(({ name, index }) => {
    const table = name.toLowerCase();
    const owner = apps.map((app) => owners[app].get(table)).find((one) => one && one !== module);
    return owner && !here.has(table) ? [`AD-2 ${at(index)} uses ${table}, a table of ${owner}`] : [];
  });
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

/** Installs the scripts of one application in memory and looks at the tables that come out. owners: gets table or view: module. */
function tableProblems(coding, app, owners) {
  const problems = [];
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
    database.exec('PRAGMA foreign_keys = OFF; BEGIN'); // as in a server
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
    }
    for (const { type, name, target } of schema().values()) {
      if (type === 'trigger') problems.push(`S04-1 ${owners.get(target)}: ${target} has the trigger ${name}`);
    }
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
      if (database.prepare('SELECT 1 FROM pragma_foreign_key_list(?)').get(table)) {
        problems.push(`S04-1 ${where} has a foreign key`);
      }
      const wanted = owners.get(table) === FOUNDATION ? [] : table === LOG ? OF_AN_ENTRY : COMMON;
      const missing = wanted.filter((name) => !columns.some((column) => column.name === name));
      if (missing.length > 0) problems.push(`S04-4 ${where} has no ${missing.join(', ')}`);
    }
    return problems;
  } catch (error) {
    return [...problems, `${error.message} (${app})`];
  } finally {
    database.close();
  }
}

/** The tables and views of which something is new, different or gone, indexes included. */
function touched(before, after) {
  const names = new Set([...before.keys(), ...after.keys()]);
  const different = [...names].filter((name) => before.get(name)?.sql !== after.get(name)?.sql);
  return new Set(different.map((name) => (after.get(name) ?? before.get(name)).target));
}
