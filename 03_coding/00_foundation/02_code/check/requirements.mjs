// Every requirement and every rule has a test that carries its id in its name (S09-2).
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

/** Capabilities that are built completely. A capability is added by its last story. Of the others many ids still wait. */
const COMPLETE = ['01_project', '02_run', '05_vision', '06_usage', '08_configuration', '09_discovery'];

const BRD = /^01_mockup\/(\d\d_[^/]+)\/02_brd\/BRD\.md$/;
/** What npm run check starts. Other files with tests count only when one of these uses them. */
const STARTED = /^03_coding\/[^/]+\/01_tests\/.*\.(?:browser-)?test\.mjs$/;
const USED = /\bfrom\s+'(\.[^']+)'/g;
/** Where a BRD says what an id means: the first cell of a table, or the beginning of a point. */
const MEANING = /^(?:\| *|- \*\*)((?:BR|RULE)-[A-Z]+-\d+)(?= *\||\b)/;
/**
 * The name of a test begins with its ids: test('BR-PRJ-01, S03-8: ...', run), or in a list of tests ['BR-PRJ-01: ...', run].
 * Something has to follow that runs. So a comment, a message, and a test that is skipped or not ready do not count.
 */
const NAME =
  /^\s*(?:test\(\s*|\[\s*)?(['"`])((?:[A-Z]+[A-Z\d]*-[A-Z\d-]+(?:, )?)+): (?:\\.|(?!\1)[^\\])*\1,(?!\s*(?:\)|\{[^}]*\b(?:skip|todo)\b))/gm;
const ID = /\b(?:BR|RULE)-[A-Z]+-\d+\b/g;

/** complete: the folders of the capabilities in which no id may be without a test. */
export function requirements({ root, files, complete = COMPLETE }) {
  const read = (file) => readFileSync(join(root, file), 'utf8');
  const known = new Map(); // id: its capability
  for (const file of files) {
    const capability = BRD.exec(file)?.[1];
    if (!capability) continue;
    for (const line of read(file).split(/\r?\n/)) {
      const id = MEANING.exec(line)?.[1];
      if (id) known.set(id, capability);
    }
  }
  const tested = new Map(); // id: the first file with a test for it
  const running = new Set(files.filter((name) => STARTED.test(name)));
  // A set also goes through what is added meanwhile.
  for (const file of running)
    for (const [, path] of read(file).matchAll(USED)) {
      const used = posix.join(posix.dirname(file), path);
      if (used.includes('/01_tests/') && files.includes(used)) running.add(used);
    }
  for (const file of running)
    for (const [, , ids] of read(file).matchAll(NAME))
      for (const id of ids.match(ID) ?? []) if (!tested.has(id)) tested.set(id, file);
  return [
    ...complete
      .filter((capability) => ![...known.values()].includes(capability))
      .map((capability) => `S09-2 no requirements were found for ${capability}`),
    ...[...known]
      .filter(([id, capability]) => complete.includes(capability) && !tested.has(id))
      .map(([id, capability]) => `S09-2 ${id} of ${capability} has no test with this id in its name`),
    ...[...tested]
      .filter(([id]) => !known.has(id))
      .map(([id, file]) => `S09-2 ${file} has a test for ${id}, which is in no BRD`),
  ];
}
