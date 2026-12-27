import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildNumber } from './build-number.mjs';
import { findScripts, openDatabase } from './database.mjs';
import { createJobs } from './jobs.mjs';
import { createLog } from './log.mjs';
import { nightlyBackup } from './nightly.mjs';
import { createServer, stopServer } from './server.mjs';
import { absolutePath, ipAddress, port, readSettings, webAddress } from './settings.mjs';

const SETTINGS = {
  PORT: { read: port },
  // Only this computer by default: a web server in front handles the secure connection.
  HOST: { read: ipAddress, default: '127.0.0.1' },
  ADDRESS: { read: webAddress },
  DATABASE_FILE: { read: absolutePath },
  BACKUP_DIR: { read: absolutePath },
};
const SECONDS_TO_STOP = 10;
const CRASH = 'crash';
// The capabilities are here, in the source and in a build.
const CODE = resolve(import.meta.dirname, '../../..');

/** Runs SIA or RAM until the process is asked to stop. The server log goes to the standard output. */
export async function runApplication(app) {
  const now = () => new Date();
  const log = createLog({ write: (line) => process.stdout.write(line), now });
  const crashed = (error) => {
    log.error('server', 'crashed', { error: error?.stack ?? String(error) });
    process.exitCode = 1;
  };
  process.on('uncaughtException', crashed);
  const settings = settingsOrNothing(log);
  if (!settings) return;
  let database;
  let server;
  let jobs;
  try {
    const build = buildNumber();
    database = await openDatabase({
      app,
      file: settings.DATABASE_FILE,
      backupFolder: settings.BACKUP_DIR,
      scripts: findScripts({ root: CODE, app }),
      now,
      log,
    });
    if (!existsSync(settings.BACKUP_DIR)) log.warn('server', 'folder_missing', { setting: 'BACKUP_DIR' });
    const { DATABASE_FILE: databaseFile, BACKUP_DIR: backupFolder } = settings;
    jobs = createJobs({ database, now, log });
    jobs.declare(nightlyBackup({ app, database, databaseFile, backupFolder, now, log }));
    server = createServer({
      log,
      health: { database: database.check },
      address: settings.ADDRESS,
      database,
      now,
    });
    const address = await server.listen({ port: settings.PORT, host: settings.HOST });
    log.info('server', 'started', { app, build, address });
    jobs.open();
  } catch (error) {
    log.error('server', 'start_failed', { error: error.message });
    process.exitCode = 1;
    database?.close();
    return;
  }
  onStopRequest(async (reason) => {
    log.info('server', 'stopping', { reason });
    const seconds = SECONDS_TO_STOP;
    await Promise.all([stopServer(server, { log, seconds }), jobs.close({ seconds, crashed: reason === CRASH })]);
    database.close();
    log.info('server', 'stopped');
  });
}

function settingsOrNothing(log) {
  try {
    return readSettings(process.env, SETTINGS);
  } catch (error) {
    if (!error.problems) throw error;
    log.error('server', 'settings_wrong', { problems: error.problems });
    process.exitCode = 1;
    return undefined;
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
