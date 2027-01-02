// The theme is designed in 01_mockup. The code has a copy without the parts that only a mockup needs (S11-3).
// Usage: npm run theme
import { readFileSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';

const SOURCE = '01_mockup/00_foundation/theme';
const TARGET = '03_coding/00_foundation/02_code/packages/browser';
const FILES = ['tokens.css', 'layout.css'];
/** The values of the theme for a page that the server makes itself: a mockup of 09_discovery. A server has no files of the browser. */
const FOR_SERVER = '../theme-tokens.json';

/** Without the bar with the controls of the mockup. Each of its rules has a line of its own. */
const withoutMockup = (text) =>
  text
    .replaceAll('\r\n', '\n')
    .replaceAll(' .mock,', '')
    .split('\n')
    .filter((line) => !/\.(has-)?mock\b|Mockup controls/.test(line))
    .join('\n');

const sourceOf = (root, name) => withoutMockup(readFileSync(join(root, SOURCE, name), 'utf8'));
const tokensIn = (text) =>
  text
    .replace(/\/\*.*?\*\//gs, '')
    .replace(/\s+/g, ' ')
    .trim();
const wanted = (root) => [
  ...FILES.map((name) => [name, sourceOf(root, name)]),
  [FOR_SERVER, `${JSON.stringify({ css: tokensIn(sourceOf(root, 'tokens.css')) }, null, 2)}\n`],
];

/** For the check command. */
export function outdatedTheme(root) {
  return wanted(root)
    .filter(([name, text]) => readFileSync(join(root, TARGET, name), 'utf8').replaceAll('\r\n', '\n') !== text)
    .map(([name]) => `S11-3 ${posix.join(TARGET, name)} differs from ${SOURCE}. Run "npm run theme"`);
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../../..');
  for (const [name, text] of wanted(root)) writeFileSync(join(root, TARGET, name), text);
}
