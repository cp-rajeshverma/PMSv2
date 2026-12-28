// Controls Edge or Chrome for a test, in files *.browser-test.mjs, without a package: both understand the Chrome DevTools Protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PLACES = {
  Edge: [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/microsoft-edge',
  ],
  Chrome: ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'],
};
/** The file of each, or undefined when it is not installed. */
export const BROWSERS = new Map(
  Object.entries(PLACES).map(([name, files]) => [name, files.find((one) => existsSync(one))]),
);

const SECONDS = 20;
const soon = () => new Promise((done) => setTimeout(done, 25));
async function waitFor(condition, problem) {
  const end = Date.now() + SECONDS * 1000;
  while (!(await condition())) {
    if (Date.now() > end) throw new Error(problem());
    await soon();
  }
}

/** Starts a browser without a window. Gives { newPage, close }. */
export async function startBrowser(file) {
  const folder = mkdtempSync(join(tmpdir(), 'sdlcpipe-browser-'));
  const onlyOnce = '--edge-skip-compat-layer-relaunch'; // Edge would start itself again, as a program nobody can end
  const options = ['--headless=new', '--remote-debugging-port=0', onlyOnce, '--no-first-run', '--disable-extensions'];
  const child = spawn(file, [...options, `--user-data-dir=${folder}`, 'about:blank'], { stdio: 'ignore' });
  const ended = new Promise((done) => child.on('exit', done));
  const kill = () => child.kill();
  process.on('exit', kill); // also when a test failed before it could close the browser
  const known = join(folder, 'DevToolsActivePort');
  await waitFor(
    () => existsSync(known) && readFileSync(known, 'utf8').includes('/'),
    () => `${file} did not start`,
  );
  const [port, path] = readFileSync(known, 'utf8').trim().split(/\s+/);
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((done, failed) => {
    socket.onopen = done;
    socket.onerror = failed;
  });

  const waiting = new Map();
  const listeners = new Map(); // of each page
  let number = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(data);
    if (method) listeners.get(sessionId)?.(method, params);
    if (!waiting.has(id)) return;
    const { done, failed } = waiting.get(id);
    waiting.delete(id);
    if (error) failed(new Error(error.message));
    else done(result);
  };
  const call = (method, params = {}, sessionId = undefined) =>
    new Promise((done, failed) => {
      number += 1;
      waiting.set(number, { done, failed });
      socket.send(JSON.stringify({ id: number, method, params, sessionId }));
    });

  return {
    /** A page that shares nothing with the other ones, neither cookies nor what is stored. */
    async newPage(t) {
      const { browserContextId } = await call('Target.createBrowserContext');
      t.after(() => call('Target.disposeBrowserContext', { browserContextId }));
      const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
      const send = (method, params) => call(method, params, sessionId);
      const problems = []; // what the browser refused or could not do
      listeners.set(sessionId, (method, params) => {
        if (method === 'Runtime.exceptionThrown')
          problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
        if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(params.entry.text);
      });
      await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable'].map((method) => send(method)));
      // Otherwise only one page of the browser has the focus.
      await send('Emulation.setFocusEmulationEnabled', { enabled: true });
      return pageOf(send, problems);
    },
    async close() {
      call('Browser.close').catch(() => {});
      const limit = setTimeout(() => child.kill(), 2000);
      await ended;
      clearTimeout(limit);
      process.off('exit', kill);
      socket.close();
      try {
        rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {} // a helper of the browser can hold a file a little longer. It is in the folder for temporary files
    },
  };
}

function pageOf(send, problems) {
  /** Gives the value of an expression in the page. */
  const read = async (expression) => {
    const options = { awaitPromise: true, returnByValue: true, userGesture: true };
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, ...options });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  /** Waits until an expression is true. */
  const until = (expression) =>
    waitFor(
      () => read(expression).catch(() => false),
      () => `Never true: ${expression}. The browser says: ${problems.join('; ') || 'nothing'}`,
    );
  const goTo = async (address) => {
    const navigate = async (url) => {
      const { errorText } = await send('Page.navigate', { url });
      if (errorText) throw new Error(`${url}: ${errorText}`);
    };
    // Otherwise another part after "#" loads nothing. A new page is there already, and must not go there twice.
    if ((await read('location.href')) !== 'about:blank') {
      await navigate('about:blank');
      await until("location.href === 'about:blank' && document.readyState === 'complete'");
    }
    await navigate(address);
  };
  return {
    ...{ read, until, problems },
    goTo,
    /** Goes to an address and waits for its title. */
    async open(address) {
      await goTo(address);
      await until("document.querySelector('h1') !== null");
    },
    /** One key, as a person presses it. */
    async press(key) {
      const codes = { Tab: 9, Enter: 13, Escape: 27 };
      const event = { key, code: key, windowsVirtualKeyCode: codes[key], ...(key === 'Enter' ? { text: '\r' } : {}) };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    },
    /** Waits until the page has been drawn with it, because only then its scripts know. */
    async size(width, height = 800) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await read('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
    },
    /** light or dark: what the system of the person prefers. */
    prefers: (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] }),
    /** A picture of the page, for a person who compares it with the mockup. */
    picture: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
  };
}
