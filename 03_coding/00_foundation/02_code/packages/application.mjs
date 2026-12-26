import { buildNumber } from './build-number.mjs';
import { createLog } from './log.mjs';
import { createServer, stopServer } from './server.mjs';
import { ipAddress, port, readSettings } from './settings.mjs';

const SETTINGS = {
  PORT: { read: port },
  // Only this computer by default: a web server in front handles the secure connection.
  HOST: { read: ipAddress, default: '127.0.0.1' },
};
const SECONDS_TO_STOP = 10;

/** Runs SIA or RAM until the process is asked to stop. The server log goes to the standard output. */
export async function runApplication(app) {
  const log = createLog({ write: (line) => process.stdout.write(line), now: () => new Date() });
  const crashed = (error) => {
    log.error('server', 'crashed', { error: error?.stack ?? String(error) });
    process.exitCode = 1;
  };
  process.on('uncaughtException', crashed);
  const settings = settingsOrNothing(log);
  if (!settings) return;
  const build = buildNumber();

  const server = createServer({ log, health: {} });
  try {
    const address = await server.listen({ port: settings.PORT, host: settings.HOST });
    log.info('server', 'started', { app, build, address });
  } catch (error) {
    log.error('server', 'start_failed', { error: error.message });
    process.exitCode = 1;
    return;
  }
  onStopRequest(async (reason) => {
    log.info('server', 'stopping', { reason });
    await stopServer(server, { log, seconds: SECONDS_TO_STOP });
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
  process.on('uncaughtException', () => request('crash'));
  process.on('message', (message) => {
    if (message === 'stop') request('message');
  });
}
