// Copies the theme into each application, so neither loads files from the other.
//   node 01_mockup/00_foundation/theme/sync.mjs          copy
//   node 01_mockup/00_foundation/theme/sync.mjs --check  fail if a copy differs
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const files = ['tokens.css', 'layout.css', 'shell.js'];
const check = process.argv.includes('--check');
let different = 0;

for (const app of ['sia', 'ram']) {
  const target = join(here, '..', 'mockups', app, 'theme');
  mkdirSync(target, { recursive: true });
  for (const file of files) {
    const from = join(here, file), to = join(target, file);
    if (!check) copyFileSync(from, to);
    else if (!existsSync(to) || !readFileSync(from).equals(readFileSync(to))) { different++; console.error(`Differs: mockups/${app}/theme/${file}`); }
  }
}
console.log(check ? (different ? `${different} file(s) differ. Run sync.mjs without --check.` : 'Both copies match the theme.') : 'Theme copied to sia and ram.');
process.exit(different ? 1 : 0);
