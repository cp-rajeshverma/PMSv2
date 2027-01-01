import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { buildNumber } from './build-number.mjs';
import { findScripts, openDatabase } from './database.mjs';
import { createExchange } from './exchange.mjs';
import { createFolders, overlaps } from './folders.mjs';
import { createJobs } from './jobs.mjs';
import { withLimit } from './limit.mjs';
import { createLog } from './log.mjs';
import { nightlyBackup } from './nightly.mjs';
import { readPages } from './pages.mjs';
import { createServer, stopServer } from './server.mjs';
import { absolutePath, ipAddress, port, readSettings, shortName, takeKeys, webAddress } from './settings.mjs';

const SETTINGS = {
  PORT: { read: port },
  // Only this computer by default: a web server in front handles the secure connection.
  HOST: { read: ipAddress, default: '127.0.0.1' },
  ADDRESS: { read: webAddress },
  WEB_SERVER: { read: ipAddress, default: null },
  DATABASE_FILE: { read: absolutePath },
  BACKUP_DIR: { read: absolutePath },
  EXCHANGE_DIR: { read: absolutePath },
  OWN_COMPANY: { read: shortName },
};
// RAM reads only what SIA publishes, so it has no workspace.
const MORE_SETTINGS = { sia: { WORKSPACE_DIR: { read: absolutePath } }, ram: {} };
const TIME_FOR_FOLDERS = 5000; // milliseconds
const SECONDS_TO_STOP = 10;
const CRASH = 'crash';
// The capabilities are here, in the source and in a build.
const CODE = resolve(import.meta.dirname, '../../..');

/**
 * Runs SIA or RAM until the process is asked to stop. The server log goes to the standard output.
 * connect({ database, now, log, settings, folders, exchange, jobs, keys }): makes the modules of this application, which declare
 * their kinds of job, and gives, with keys: those of the model providers by the name of their variable, only in SIA,
 * { check, features, apis } for the server, { removeOld, lostRows } for the start and the nightly job, see nightlyBackup,
 * { pages }: the folder with its pages, and { begin }: called when the server listens. It gives a function that ends what
 * began and can be waited for.
 */
export async function runApplication(app, connect = () => ({})) {
  const now = () => new Date();
  const log = createLog({ write: (line) => process.stdout.write(line), now });
  const crashed = (error) => {
    log.error('server', 'crashed', { error: error?.stack ?? String(error) });
    process.exitCode = 1;
  };
  process.on('uncaughtException', crashed);
  const { settings, keys } = await settingsOrNothing(app, log);
  if (!settings) return;
  let database;
  let server;
  let jobs;
  let end = async () => {};
  try {
    const build = buildNumber();
    database = await openDatabaseOf(app, settings, { now, log });
    if (!existsSync(settings.BACKUP_DIR)) log.warn('server', 'folder_missing', { setting: 'BACKUP_DIR' });
    const { parts, folders, exchange } = await openFolders(app, settings, log);
    const { DATABASE_FILE: databaseFile, BACKUP_DIR: backupFolder } = settings;
    jobs = createJobs({ database, now, log });
    const modules = connect({ database, now, log, settings, folders, exchange, jobs, keys });
    const { removeOld = () => {}, lostRows, pages: folder, begin, ...routes } = modules;
    const pages = folder && readPages(folder);
    if (folder && !pages) log.warn('server', 'pages_missing');
    const ofModules = { removeOld, lostRows };
    database.housekeeping(ofModules.removeOld);
    jobs.declare(nightlyBackup({ app, database, databaseFile, backupFolder, now, log, ...ofModules }));
    server = createServer({
      log,
      health: { database: database.check, ...parts },
      address: settings.ADDRESS,
      database,
      now,
      webServer: settings.WEB_SERVER ?? undefined,
      pages,
      ...routes,
    });
    const address = await server.listen({ port: settings.PORT, host: settings.HOST });
    log.info('server', 'started', { app, build, address });
    jobs.open();
    end = begin?.() ?? end;
  } catch (error) {
    log.error('server', 'start_failed', { error: error.message });
    process.exitCode = 1;
    database?.close();
    return;
  }
  onStopRequest(async (reason) => {
    log.info('server', 'stopping', { reason });
    const seconds = SECONDS_TO_STOP;
    // A folder on another computer can keep it waiting. The database is closed then, so nothing half is saved.
    const ended = () =>
      withLimit(end, seconds * 1000)().catch(({ message }) => log.warn('server', 'not_ended', { error: message }));
    await Promise.all([
      stopServer(server, { log, seconds }),
      jobs.close({ seconds, crashed: reason === CRASH }),
      ended(),
    ]);
    database.close();
    log.info('server', 'stopped');
  });
}

/**
 * Runs one command on the database while the application is stopped, and shows the text that it gives.
 * Only that text goes to the standard output. Problems go to the error output.
 * needsDatabase: what to do first. Then a database that is not there is not made.
 */
export async function runCommand(app, work, { needsDatabase } = {}) {
  const now = () => new Date();
  // A person reads this, so it is text and no JSON.
  const say = (_module, event, { problems, error }) =>
    process.stderr.write(`${(problems ?? [error ?? event]).join('\n')}\n`);
  // The server log does not have these, because only the command ran.
  const tell = (_module, event, details) => {
    if (event === 'backup_made') process.stderr.write(`The database was updated. Backup before it: ${details.file}\n`);
  };
  const log = { info: tell, warn: say, error: say };
  const { settings } = await settingsOrNothing(app, log); // no command needs a key
  if (!settings) return;
  let database;
  const { DATABASE_FILE: file } = settings;
  // A wrong path makes a new database, and the server would not use it.
  const isNew = !existsSync(file);
  try {
    if (isNew && needsDatabase) throw new Error(`There is no database yet: ${file}. ${needsDatabase}`);
    database = await openDatabaseOf(app, settings, { now, log });
    if (isNew) process.stderr.write('There was no database yet, so a new one was made.\n');
    process.stdout.write(`${work({ database, now, settings })}\n`);
  } catch ({ message }) {
    const hint = /in use by another program/.test(message) ? `. Stop ${app.toUpperCase()} and try again` : '';
    process.stderr.write(`${message}${hint}\n`);
    process.exitCode = 1;
  } finally {
    database?.close();
  }
}

const openDatabaseOf = (app, { DATABASE_FILE: file, BACKUP_DIR: backupFolder }, { now, log }) =>
  openDatabase({ app, file, backupFolder, scripts: findScripts({ root: CODE, app }), now, log });

/** The project folders and the exchange folder. A missing one is a warning (S08-5). Gives { parts: their checks for /health, exchange, folders: of the projects, only in SIA }. */
async function openFolders(app, settings, log) {
  const exchange = createExchange({ folder: settings.EXCHANGE_DIR, app, log });
  const starts = { EXCHANGE_DIR: exchange.open };
  const parts = { exchange: withLimit(exchange.check, TIME_FOR_FOLDERS) };
  let folders;
  if (app === 'sia') {
    folders = createFolders({ workspace: settings.WORKSPACE_DIR, platform: Object.values(platformOf(settings)) });
    starts.WORKSPACE_DIR = folders.check;
    parts.folders = withLimit(folders.check, TIME_FOR_FOLDERS);
  }
  await Promise.all(
    Object.entries(starts).map(([setting, start]) =>
      withLimit(start, TIME_FOR_FOLDERS)().catch((error) =>
        log.warn('server', 'folder_missing', { setting, reason: error.message }),
      ),
    ),
  );
  return { parts, folders, exchange };
}

/** Where the platform itself runs. No project may use these folders (RULE-PRJ-10). */
const platformOf = ({ DATABASE_FILE, BACKUP_DIR, EXCHANGE_DIR }) => ({
  'the code of the platform': CODE,
  DATABASE_FILE: dirname(DATABASE_FILE),
  BACKUP_DIR,
  EXCHANGE_DIR,
});

/** { settings, keys }, or nothing in it when something is wrong. */
async function settingsOrNothing(app, log) {
  try {
    // Everything that is wrong is named at once, so the problems of both come together.
    const problems = [];
    const attempt = (read) => {
      try {
        return read();
      } catch (error) {
        if (!error.problems) throw error;
        problems.push(...error.problems);
        return undefined;
      }
    };
    const keys = app === 'sia' ? attempt(() => takeKeys(process.env)) : undefined;
    const settings = attempt(() => readSettings(process.env, { ...SETTINGS, ...MORE_SETTINGS[app] }));
    if (problems.length > 0) throw Object.assign(new Error('The settings are wrong'), { problems });
    if (app === 'sia') {
      const same = (await overlaps(settings.WORKSPACE_DIR, platformOf(settings))).map(
        (name) => `WORKSPACE_DIR must be apart from ${name}: neither the same folder, nor inside or above it`,
      );
      if (same.length > 0) throw Object.assign(new Error('The settings are wrong'), { problems: same });
    }
    return { settings, keys };
  } catch (error) {
    if (!error.problems) throw error;
    log.error('server', 'settings_wrong', { problems: error.problems });
    process.exitCode = 1;
    return {};
  }
}

/**
 * Ctrl+C, closing the console on Windows, the stop signal on Linux, or the message "stop" from the program that started
 * this one. The message is there because Windows ends a process without telling it when another program sends a signal.
 * After an error that nobody expected the server also stops, because nobody knows what state it is in.
 */
function onStopRequest(stop) {
  let stopping = false;
  const request = async (reason) => {
    if (stopping) return;
    stopping = true;
    await stop(reason);
    if (process.connected) process.disconnect();
    // Ends by itself when nothing is left to do. If something is, for example a request that was cut off, it ends here.
    setTimeout(() => process.exit(), 500).unref();
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, request);
  process.on('uncaughtException', () => request(CRASH));
  process.on('message', (message) => {
    if (message === 'stop') request('message');
  });
}
