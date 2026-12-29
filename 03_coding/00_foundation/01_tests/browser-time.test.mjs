// How long a browser test waits: 20 seconds of the page, without the time in which the browser only starts it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageTime } from './browser.mjs';

function clockOf() {
  let time = 0;
  const page = pageTime(() => time);
  const after = (seconds, event, more) => {
    time += seconds * 1000;
    if (event) page.on(event, more);
  };
  return { page, after };
}

test('a page has 20 seconds, and the message says so', () => {
  const { page, after } = clockOf();
  const wait = page.start();
  after(20);
  assert.equal(wait.problem(), undefined);
  after(1);
  assert.match(wait.problem(), /The page had 21 seconds/);
});

test('the time until the browser shows a new page does not count for the page', () => {
  const { page, after } = clockOf();
  const wait = page.start();
  after(5, 'Network.responseReceived', { type: 'Document' });
  after(30);
  assert.equal(wait.problem(), undefined);
  after(0, 'Page.frameNavigated');
  after(0, 'Page.frameStoppedLoading');
  after(15);
  assert.equal(wait.problem(), undefined);
  after(1);
  assert.match(wait.problem(), /The page had 21 seconds.*browser needed 30/);
});

test('while the browser starts another page, this one gets nothing done either', () => {
  const { page, after } = clockOf();
  const wait = page.start();
  page.on('Network.responseReceived', { type: 'Document' }, 'second');
  after(10);
  page.on('Network.responseReceived', { type: 'Document' }, 'third');
  after(10);
  page.on('Page.frameNavigated', {}, 'second');
  after(10);
  page.closed('third'); // before the browser showed it
  after(20);
  assert.equal(wait.problem(), undefined);
  after(1);
  assert.match(wait.problem(), /The page had 21 seconds.*browser needed 30/);
});

test('loading scripts counts for the page, also when it goes on for ever', () => {
  const { page, after } = clockOf();
  after(0, 'Network.responseReceived', { type: 'Document' });
  after(9, 'Page.frameNavigated');
  const wait = page.start();
  after(21);
  assert.match(wait.problem(), /The page had 21 seconds/);
});

test('a browser that never shows the page is named after 100 seconds, and not the page', () => {
  const { page, after } = clockOf();
  after(0, 'Network.responseReceived', { type: 'Document' });
  const wait = page.start();
  after(100);
  assert.equal(wait.problem(), undefined);
  after(1);
  assert.match(wait.problem(), /The browser did not show the page in 101 seconds/);
});

test('waiting for the server counts for the page, and an answer for a script starts nothing', () => {
  const { page, after } = clockOf();
  const wait = page.start();
  after(0, 'Page.frameStartedLoading');
  after(1, 'Network.responseReceived', { type: 'Script' });
  after(20);
  assert.match(wait.problem(), /The page had 21 seconds/);
});
