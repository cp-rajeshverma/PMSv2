// The only door to SQLite (ADR-001). One process, one file, every change in one transaction (AD-4).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { backup, constants, Database } from 'node:sqlite';

const SCRIPT_TABLE = `CREATE TABLE foundation_script (
  id            INTEGER PRIMARY KEY,
  module        TEXT NOT NULL,
  number        INTEGER NOT NULL CHECK (number > 0),
  checksum      TEXT NOT NULL,
  installed_at  TEXT NOT NULL,
  UNIQUE (module, number)
) STRICT`;
// Written into the file, so that SIA never opens the database of RAM because of a wrong setting. ASCII for SIA1 and RAM1.
const OWNERS = { sia: 0x53494131, ram: 0x52414d31 };
const IN_USE = 5;
const NOT_ALLOWED = 23;

// SQLite asks these before it prepares a statement, so no way of writing it can hide what it does.
const READING = [constants.SQLITE_SELECT, constants.SQLITE_READ, constants.SQLITE_FUNCTION, constants.SQLITE_RECURSIVE];
const ENDS_OR_ESCAPES = [
  constants.SQLITE_TRANSACTION,
  constants.SQLITE_SAVEPOINT,
  constants.SQLITE_PRAGMA,
  constants.SQLITE_ATTACH,
  constants.SQLITE_DETACH,
];
const onlyReading = (action) => (READING.includes(action) ? constants.SQLITE_OK : constants.SQLITE_DENY);
// Tables and triggers change only with a script. Otherwise a change could remove what protects the activity log.
const CHANGING_ROWS = [...READING, constants.SQLITE_INSERT, constants.SQLITE_UPDATE, constants.SQLITE_DELETE];
const onlyRows = (action) => (CHANGING_ROWS.includes(action) ? constants.SQLITE_OK : constants.SQLITE_DENY);
// SQLite itself uses quick_check when a script adds a column. It only reads.
const insideTransaction = (action, name) =>
  ENDS_OR_ESCAPES.includes(action) && name !== 'quick_check' ? constants.SQLITE_DENY : constants.SQLITE_OK;

function allowed(connection, rule, message, work) {
  connection.setAuthorizer(rule);
  try {
    return work();
  } catch (error) {
    throw error.errcode === NOT_ALLOWED ? new Error(message) : error;
  } finally {
    connection.setAuthorizer(null);
  }
}

/**
 * Opens the database and installs the new scripts. When the structure changes, it makes a backup before.
 * Gives { get, all, change, housekeeping, check, close }.
 */
export async function openDatabase({ app, file, backupFolder, scripts, now, log }) {
  const { connection, empty } = connect(app, file);
  try {
    const missing = missingScripts(empty ? [] : installedScripts(connection), scripts);
    if (!empty && missing.length > 0) {
      const name = `${app}-${now().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-before-update.db`;
      await makeBackup(connection, backupFolder, name);
      log.info('database', 'backup_made', { file: name });
    }
    if (empty || missing.length > 0) install(connection, { app, empty, missing, now });
    for (const { module, name } of missing) log.info('database', 'script_installed', { script: `${module} ${name}` });
  } catch (error) {
    connection.close();
    throw error;
  }
  return access(connection);
}

function connect(app, file) {
  if (!existsSync(dirname(file))) throw new Error(`The folder of the database does not exist: ${dirname(file)}`);
  let connection;
  try {
    connection = new Database(file, { timeout: 1000 });
    // The lock stays until the end, so a second server or a tool cannot write (AD-4).
    connection.exec('PRAGMA locking_mode = EXCLUSIVE;');
    const empty = connection.prepare('SELECT count(*) AS objects FROM sqlite_schema').get().objects === 0;
    if (!empty) checkOwner(connection, app); // before anything is written, because the path can be wrong
    connection.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
    connection.exec('BEGIN IMMEDIATE; COMMIT;');
    const [first] = connection.prepare('PRAGMA quick_check(1)').all();
    if (first.quick_check !== 'ok') throw new Error(`it is damaged: ${first.quick_check}`);
    return { connection, empty };
  } catch (error) {
    connection?.close();
    const reason = error.errcode === IN_USE ? 'it is in use by another program' : error.message;
    throw new Error(`The database ${file} cannot be opened: ${reason}`);
  }
}

function checkOwner(connection, app) {
  const id = connection.prepare('PRAGMA application_id').get().application_id;
  if (id === OWNERS[app]) return;
  const owner = Object.keys(OWNERS).find((name) => OWNERS[name] === id);
  throw new Error(owner ? `it belongs to ${owner}, not to ${app}` : 'it was not made by sdlcpipe');
}

const installedScripts = (connection) =>
  connection.prepare('SELECT module, number, checksum FROM foundation_script ORDER BY module, number').all();

/** Compares what is installed with what this build brings, and gives what is new, in order (S04-6). Also used by the check command. */
export function missingScripts(installed, scripts) {
  const key = ({ module, number }) => `${module} ${number}`;
  const known = new Map(installed.map((one) => [key(one), one]));
  const brought = new Map();
  for (const script of scripts) {
    if (brought.has(key(script))) throw new Error(`Two scripts have the same number, ${key(script)} is there twice`);
    brought.set(key(script), script);
  }
  for (const one of installed) {
    const script = brought.get(key(one));
    if (!script) throw new Error(`The database was changed by a newer build: script ${key(one)} is not in this one`);
    if (checksum(script) !== one.checksum) {
      throw new Error(`S04-6 the script ${label(script)} was edited after it was installed. Write a new one instead`);
    }
  }
  const missing = scripts.filter((script) => !known.has(key(script)));
  for (const script of missing) {
    const later = installed.find((one) => one.module === script.module && one.number > script.number);
    if (later)
      throw new Error(`${label(script)} came after script ${later.number} was installed. Give it a higher number`);
  }
  return missing.toSorted((a, b) => (a.module === b.module ? a.number - b.number : a.module < b.module ? -1 : 1));
}

const label = ({ module, name }) => `${module} ${name}`;
const checksum = ({ sql }) => createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');

/** Under a temporary name first, so a backup is complete or not there (S08-3). */
async function makeBackup(connection, folder, name) {
  const unfinished = join(folder, `${name}.unfinished`);
  try {
    if (!existsSync(folder)) throw new Error('the folder does not exist');
    await backup(connection, unfinished);
    const copy = new Database(unfinished);
    const [first] = copy.prepare('PRAGMA quick_check(1)').all();
    copy.close();
    if (first.quick_check !== 'ok') throw new Error(`the copy is damaged: ${first.quick_check}`);
    renameSync(unfinished, join(folder, name));
  } catch (error) {
    rmSync(unfinished, { force: true });
    throw new Error(`The backup in ${folder} could not be made, so nothing was changed: ${error.message}`);
  }
}

/** One script inside a transaction. Also used by the check command. */
export function runScript(connection, script) {
  const message = 'it holds a statement that does not work inside the transaction of the update';
  try {
    allowed(connection, insideTransaction, message, () => connection.exec(script.sql));
  } catch (error) {
    throw new Error(`The script ${label(script)} failed, so nothing was changed: ${error.message}`);
  }
}

/** After all scripts, because references are off while they run. Also used by the check command. */
export function checkReferences(connection) {
  const [broken] = connection.prepare('PRAGMA foreign_key_check').all();
  if (broken) {
    throw new Error(
      `The update left ${broken.table} with a reference to a missing ${broken.parent}. It was taken back`,
    );
  }
}

/**
 * All new scripts are one transaction. References are checked at its end and not during it: a script that builds a
 * table again removes the earlier one, and with references on, SQLite would remove the rows that refer to it as well.
 */
function install(connection, { app, empty, missing, now }) {
  connection.exec('PRAGMA foreign_keys = OFF');
  connection.exec('BEGIN IMMEDIATE');
  try {
    if (empty) connection.exec(`PRAGMA application_id = ${OWNERS[app]}; ${SCRIPT_TABLE}`);
    const note = connection.prepare(
      'INSERT INTO foundation_script (module, number, checksum, installed_at) VALUES (?, ?, ?, ?)',
    );
    for (const script of missing) {
      runScript(connection, script);
      note.run(script.module, script.number, checksum(script), timeText(now()));
    }
    checkReferences(connection);
    connection.exec('COMMIT');
  } catch (error) {
    if (connection.isTransaction) connection.exec('ROLLBACK');
    throw error;
  } finally {
    connection.exec('PRAGMA foreign_keys = ON');
  }
}

/** A moment as it is stored: UTC, whole seconds (S04-8). */
export const timeText = (time) => `${time.toISOString().slice(0, 19)}Z`;

/** SQLite prepares only the first statement of a text and says nothing about the rest. */
function prepareOne(connection, sql) {
  const statement = connection.prepare(sql);
  if (sql.slice(statement.sourceSQL.length).trim())
    throw new Error('Only one statement at a time is possible, with nothing after it');
  return statement;
}

/** What modules get. They read directly, and write only inside change or housekeeping. */
function access(connection) {
  const prepared = (rule, message) => {
    const statements = new Map();
    return (sql) => {
      if (!statements.has(sql)) {
        statements.set(
          sql,
          allowed(connection, rule, message, () => prepareOne(connection, sql)),
        );
      }
      return statements.get(sql);
    };
  };
  const reader = prepared(onlyReading, 'This statement does more than reading. That is possible only inside a change');
  const writing = prepared(onlyRows, 'This statement is not allowed inside a change');
  const reading = {
    get: (sql, values = []) => reader(sql).get(...values),
    all: (sql, values = []) => reader(sql).all(...values),
  };

  const transact = (work, needsEntry) => {
    if (connection.isTransaction) throw new Error('A change cannot start inside another one. Pass its transaction on');
    let open = true;
    let hasEntry = false;
    // After some errors, for example a full disk, SQLite takes the whole change back by itself.
    const stillThere = () => {
      if (!connection.isTransaction) throw new Error('The database has taken back this change after an error');
    };
    const whileOpen =
      (action) =>
      (...given) => {
        if (!open) throw new Error('This transaction has ended');
        stillThere();
        return action(...given);
      };
    const transaction = {
      get: whileOpen((sql, values = []) => writing(sql).get(...values)),
      all: whileOpen((sql, values = []) => writing(sql).all(...values)),
      run: whileOpen((sql, values = []) => writing(sql).run(...values)),
      /** Called by the activity service only, when it has written an entry. */
      entryWritten: whileOpen(() => {
        hasEntry = true;
      }),
    };
    connection.exec('BEGIN IMMEDIATE');
    try {
      const result = work(transaction);
      if (typeof result?.then === 'function') {
        result.then(undefined, () => {}); // it fails, because its transaction has ended. That is said here already
        throw new Error('A change cannot wait for something. Do that before, or in a job');
      }
      stillThere();
      if (needsEntry && !hasEntry) throw new Error('AD-8 the change has no activity entry, so it was taken back');
      connection.exec('COMMIT');
      return result;
    } catch (error) {
      if (connection.isTransaction) connection.exec('ROLLBACK');
      throw error;
    } finally {
      open = false;
    }
  };

  return {
    ...reading,
    /** Changes data and gives what the work gives. Without an activity entry everything is taken back (AD-8). */
    change: (work) => transact(work, true),
    /** The same without an entry. Only for jobs, sessions and imports. The check command lists every use. */
    housekeeping: (work) => transact(work, false),
    /** Throws when the database cannot be used. */
    check: () => connection.prepare('SELECT count(*) FROM foundation_script').get(),
    close: () => {
      if (connection.isOpen) connection.close();
    },
  };
}

/** The numbered scripts of all capabilities: <capability>/02_code/<sia, ram or packages>/.../database/001_tables.sql */
export function findScripts({ root, app }) {
  const folders = readdirSync(root)
    .filter((name) => /^\d\d_/.test(name))
    .flatMap((module) => ['packages', app].map((part) => ({ module, folder: join(root, module, '02_code', part) })))
    .filter(({ folder }) => existsSync(folder));
  return folders.flatMap(({ module, folder }) =>
    readdirSync(folder, { recursive: true })
      .map((name) => name.replaceAll('\\', '/'))
      .filter((name) => /(^|\/)database\/[^/]+\.sql$/.test(name))
      .sort()
      .map((path) => {
        const name = path.split('/').at(-1);
        const number = Number(/^(\d{3})_/.exec(name)?.[1]);
        if (!number) throw new Error(`${module} ${name}: the name of a script starts with a number like 001_`);
        return { module, number, name, sql: readFileSync(join(folder, path), 'utf8') };
      }),
  );
}
