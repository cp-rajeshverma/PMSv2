// Controls Edge or Chrome for a test, in files *.browser-test.mjs, without a package: both understand the Chrome DevTools Protocol.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { builtPages } from '../02_code/check/built-pages.mjs';
import { BROWSERS } from '../02_code/check/installed.mjs';
import { readPages } from '../02_code/packages/pages.mjs';
import { buildPages } from '../02_code/pages.mjs';

const SECONDS = 20;
const SECONDS_TO_START = 100;
/** For tidying up after a test. The runner gives a test a limit, but not what comes after it. */
const TO_TIDY_UP = { timeout: 60_000 };
/**
 * A page gives up a request after 15 seconds. That time also passes while the browser starts a program for another page, and
 * twice this failed the same two tests, which open a second tab. So here a request may take as much longer as such a start.
 * A page that really waits too long is still found, see "until".
 */
const MORE_TIME = `{ const limit = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = (time) => limit(time + ${SECONDS_TO_START * 1000}); }`;
const soon = () => new Promise((done) => setTimeout(done, 25));
/**
 * How long a page had. Before a browser shows a new page it starts a program for it. When the computer checks every
 * program that starts, this can take 48 seconds although the server has answered: measured on 28 December 2026, while
 * the page itself needed 0.2 seconds. So this time has a limit of its own. Meanwhile the other pages of the browser wait
 * too: on 29 December 2026 a save needed up to 8 seconds beside such a start, and 0.5 otherwise. So it counts for none
 * of them. now: gives milliseconds.
 */
export function pageTime(now) {
  const pages = new Set(); // that the browser has not shown yet
  let startedAt; // of the first one of them
  let before = 0;
  const starting = () => before + (startedAt === undefined ? 0 : now() - startedAt);
  const closed = (page) => {
    if (!pages.delete(page) || pages.size > 0) return;
    before = starting();
    startedAt = undefined;
  };
  return {
    closed,
    /** An event of a page. The wait for the server counts for the page, so this begins with its answer. */
    on(method, { type } = {}, page = undefined) {
      if (method === 'Network.responseReceived' && type === 'Document') {
        pages.add(page);
        startedAt ??= now();
      }
      if (method === 'Page.frameNavigated' || method === 'Page.frameStoppedLoading') closed(page);
    },
    /** A new wait. problem(): why it has been too long, or undefined. */
    start() {
      const [from, startingBefore] = [now(), starting()];
      return {
        problem() {
          const browser = (starting() - startingBefore) / 1000;
          const page = (now() - from) / 1000 - browser;
          if (page > SECONDS)
            return `The page had ${Math.round(page)} seconds, and the browser needed ${Math.round(browser)} more to start it`;
          if (browser > SECONDS_TO_START) return `The browser did not show the page in ${Math.round(browser)} seconds`;
          return undefined;
        },
      };
    },
  };
}

/**
 * Questions to a browser and its answers. onEvent(method, params, sessionId): what it says by itself.
 * When the connection closes, for example because the browser is gone after a standby, no answer comes any more. Then every
 * open question fails, and every later one. Otherwise a test would wait without an end.
 */
export function callsOver(socket, onEvent) {
  const waiting = new Map();
  let number = 0;
  let isClosed = false;
  const lost = () => (isClosed ? 'The connection to the browser is closed' : undefined);
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(data);
    if (method) onEvent(method, params, sessionId);
    if (!waiting.has(id)) return;
    const { done, failed } = waiting.get(id);
    waiting.delete(id);
    if (error) failed(new Error(error.message));
    else done(result);
  };
  socket.onclose = () => {
    isClosed = true;
    for (const { method, failed } of waiting.values()) failed(new Error(`${lost()}: ${method}`));
    waiting.clear();
  };
  const call = (method, params = {}, sessionId = undefined) =>
    new Promise((done, failed) => {
      if (isClosed) {
        failed(new Error(`${lost()}: ${method}`));
        return;
      }
      number += 1;
      waiting.set(number, { method, done, failed });
      socket.send(JSON.stringify({ id: number, method, params, sessionId }));
    });
  return { call, lost };
}

/** Starts a browser without a window. Gives { newPage, close }. */
async function startBrowser(file) {
  const folder = mkdtempSync(join(tmpdir(), 'sdlcpipe-browser-'));
  const onlyOnce = '--edge-skip-compat-layer-relaunch'; // Edge would start itself again, as a program nobody can end
  const options = ['--headless=new', '--remote-debugging-port=0', onlyOnce, '--no-first-run', '--disable-extensions'];
  const child = spawn(file, [...options, `--user-data-dir=${folder}`, 'about:blank'], { stdio: 'ignore' });
  const ended = new Promise((done) => child.on('exit', done));
  // With its helpers. Windows would leave them running.
  const kill = () =>
    process.platform === 'win32'
      ? spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', timeout: 50_000 })
      : child.kill();
  process.on('exit', kill); // also when a test failed before it could close the browser
  const known = join(folder, 'DevToolsActivePort');
  const end = Date.now() + SECONDS_TO_START * 1000;
  while (!existsSync(known) || !readFileSync(known, 'utf8').includes('/')) {
    if (Date.now() > end) throw new Error(`${file} did not start in ${SECONDS_TO_START} seconds`);
    await soon();
  }
  const [port, path] = readFileSync(known, 'utf8').trim().split(/\s+/);
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((done, failed) => {
    socket.onopen = done;
    socket.onerror = failed;
    setTimeout(() => failed(new Error(`${file} accepts no connection`)), SECONDS * 1000).unref();
  });

  const time = pageTime(Date.now); // one for all pages
  const listeners = new Map(); // of each page
  const { call, lost } = callsOver(socket, (method, params, page) => listeners.get(page)?.(method, params));

  return {
    /** A page that shares nothing with the other ones, neither cookies nor what is stored. */
    async newPage(t) {
      const { browserContextId } = await call('Target.createBrowserContext');
      const tabs = [];
      t.after(() => {
        for (const tab of tabs) time.closed(tab);
        return call('Target.disposeBrowserContext', { browserContextId });
      }, TO_TIDY_UP);
      const openTab = () => newTab(browserContextId, tabs);
      return { ...(await openTab()), openTab }; // openTab: another tab, with the same cookies and the same store
    },
    async close() {
      call('Browser.close').catch(() => {});
      const limit = setTimeout(kill, 2000);
      // Not without an end: a browser that cannot be ended must not keep the tests waiting.
      const longest = new Promise((done) => setTimeout(done, 30_000).unref());
      await Promise.race([ended, longest]);
      clearTimeout(limit);
      if (child.exitCode !== null || child.signalCode !== null) process.off('exit', kill);
      child.unref();
      socket.close();
      try {
        rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {} // a helper of the browser can hold a file a little longer. It is in the folder for temporary files
    },
  };

  async function newTab(browserContextId, tabs) {
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => call(method, params, sessionId);
    const problems = []; // what the browser refused or could not do
    tabs.push(sessionId);
    let shown = 0; // how many pages the browser has shown
    const inside = new Set(); // the sessions of frames that have a program of their own, see insideFrames
    listeners.set(sessionId, (method, params) => {
      time.on(method, params, sessionId);
      if (method === 'Target.attachedToTarget') inside.add(params.sessionId);
      if (method === 'Target.detachedFromTarget') inside.delete(params.sessionId);
      if (method === 'Page.frameNavigated') shown += 1;
      if (method === 'Runtime.exceptionThrown')
        problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(params.entry.text);
    });
    await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable'].map((method) => send(method)));
    await send('Page.addScriptToEvaluateOnNewDocument', { source: MORE_TIME });
    // Otherwise only one page of the browser has the focus.
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    /** The HTML of every frame of the page, also of one whose scripts are off and that the page cannot look into. */
    const insideFrames = async () => {
      await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
      const htmlOf = async (session) => {
        const ask = (method, params) => call(method, params, session);
        const { root } = await ask('DOM.getDocument', { depth: -1, pierce: true });
        const documents = [];
        const look = (node) => {
          if (node.contentDocument) documents.push(node.contentDocument);
          for (const one of [...(node.children ?? []), node.contentDocument].filter(Boolean)) look(one);
        };
        if (session === sessionId) look(root);
        else documents.push(root);
        return Promise.all(
          documents.map(
            async ({ nodeId }) => (await ask('DOM.getOuterHTML', { nodeId }).catch(() => ({}))).outerHTML ?? '',
          ),
        );
      };
      return (await Promise.all([sessionId, ...inside].map((one) => htmlOf(one).catch(() => [])))).flat();
    };
    return { ...pageOf(send, problems, { time, lost, shown: () => shown }), insideFrames };
  }
}

function pageOf(send, problems, { time, lost, shown }) {
  /** Gives the value of an expression in the page. */
  const read = async (expression) => {
    const options = { awaitPromise: true, returnByValue: true, userGesture: true };
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, ...options });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const wait = async (condition, wanted) => {
    const waiting = time.start();
    while (!(await condition())) {
      if (lost()) throw new Error(`${wanted} ${lost()}`);
      const problem = waiting.problem();
      if (problem) {
        // For example an error, because a request took longer than the page waits.
        const seen = await read("document.querySelector('main')?.innerText.slice(0, 300)").catch(() => undefined);
        const says = problems.join('; ') || 'nothing';
        throw new Error(`${wanted} ${problem}. The browser says: ${says}. The page shows: ${seen ?? 'nothing'}`);
      }
      await soon();
    }
  };
  /** Waits until an expression is true. */
  const until = (expression) => wait(() => read(expression).catch(() => false), `Never true: ${expression}.`);
  /** Loads an address from the beginning, and waits until the browser shows it. */
  const goTo = async (address) => {
    const before = shown();
    const withoutPart = (url) => url.split('#')[0];
    let failure;
    // Not awaited: it is answered only after the server has answered, and that could be never.
    const start = (method, params) =>
      send(method, params).then(
        ({ errorText }) => {
          failure = errorText;
        },
        ({ message }) => {
          failure = message;
        },
      );
    if (withoutPart(await read('location.href')) === withoutPart(address)) {
      // Another part after "#" alone loads nothing. A detour to another page would start two more programs.
      await read(`history.replaceState(null, '', ${JSON.stringify(address)})`);
      start('Page.reload');
    } else start('Page.navigate', { url: address });
    await wait(() => {
      if (failure) throw new Error(`${address}: ${failure}`);
      return shown() > before;
    }, `Never shown: ${address}.`);
  };
  return {
    ...{ read, until, problems },
    goTo,
    /** The same for a page whose scripts are off: nothing can be asked there. */
    async show(address) {
      const before = shown();
      await send('Page.navigate', { url: address });
      await wait(() => shown() > before, `Never shown: ${address}.`);
    },
    /** Goes to an address and waits for its title. */
    async open(address) {
      await goTo(address);
      await until("document.querySelector('h1') !== null");
    },
    /** One key, as a person presses it. */
    async press(key) {
      const codes = { Tab: 9, Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40, ' ': 32 };
      const event = { key, code: key, windowsVirtualKeyCode: codes[key], ...(key === 'Enter' ? { text: '\r' } : {}) };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    },
    /** One click of the mouse at this place of the window, also into a frame. */
    async clickAt(x, y) {
      const event = { x, y, button: 'left', clickCount: 1 };
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...event });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...event });
    },
    /** Types into the field with this name, in place of what is there. */
    async type(name, text) {
      await read(`(() => { const one = document.querySelector('[name="${name}"]'); one.focus(); one.select(); })()`);
      await send('Input.insertText', { text });
    },
    /**
     * Without a connection, or with one again. The browser says that it is done a little too early: 6 of 1000 times the
     * next request still went the other way. So this asks until it is true, and not with fetch, which a test can replace.
     */
    offline: async (offline) => {
      await send('Network.emulateNetworkConditions', {
        offline,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      });
      const isReached =
        "new Promise((done) => { const one = new XMLHttpRequest(); one.onload = () => done(true); one.onerror = () => done(false); one.open('HEAD', '/'); one.send(); })";
      await until(`${isReached}.then((isReached) => isReached !== ${offline})`);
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

/** Contrast of every visible text with what is behind it, the smallest one (S09-6). */
export const CONTRAST = `(() => {
  const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  const parts = (colour) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = colour; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const light = ([r, g, b]) => { const [x, y, z] = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
  const behind = (element) => { for (let one = element; one; one = one.parentElement) { const found = parts(getComputedStyle(one).backgroundColor); if (found[3] === 255) return found; } return [255, 255, 255]; };
  const texts = [...document.querySelectorAll('body *')].filter((one) => one.checkVisibility() && !one.closest('.sr, .skip') && [...one.childNodes].some((node) => node.nodeType === 3 && node.data.trim()));
  return Math.min(...texts.map((one) => { const [a, b] = [light(parts(getComputedStyle(one).color)), light(behind(one))].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); }));
})()`;
/** Nothing is wider than the window. */
export const FITS = 'document.documentElement.scrollWidth <= innerWidth';

/** As this check has built them, or built by this file. */
function pagesOf(app) {
  const built = builtPages(app);
  if (built) return readPages(built);
  const folder = mkdtempSync(join(tmpdir(), 'sdlcpipe-test-'));
  buildPages({ coding: resolve(import.meta.dirname, '../..'), app, target: join(folder, 'pages') });
  const pages = readPages(join(folder, 'pages'));
  rmSync(folder, { recursive: true });
  return pages;
}

/**
 * Runs tests of the pages of SIA, as built, in one browser. name: Edge or Chrome. tests: [[title, run]].
 * use({ browser, pages }): what the tests need. app: ram for the pages of RAM.
 */
export async function browserTests(name, tests, use, { app = 'sia' } = {}) {
  const file = BROWSERS.get(name);
  if (!file) {
    test(name, { skip: `${name} is not installed` }, () => {});
    return;
  }
  const pages = pagesOf(app);
  const browser = await startBrowser(file);
  after(browser.close, TO_TIDY_UP);
  use({ browser, pages });
  // Side by side, because each has a page that shares nothing with the others.
  test(name, { concurrency: 3 }, async (all) => {
    await Promise.all(tests.map(([title, run]) => all.test(title, run)));
  });
}
