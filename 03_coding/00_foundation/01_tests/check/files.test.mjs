import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileAccess, networkAccess } from '../../02_code/check/files.mjs';
import { folderWith } from '../folder.mjs';

const run = (t, files) => fileAccess({ root: folderWith(t, files), files: Object.keys(files) });
const PACKAGES = '03_coding/00_foundation/02_code/packages';
const STORE = '03_coding/01_project/02_code/sia/server/store.mjs';

test('AD-11: a module that touches files or starts programs by itself is reported', (t) => {
  for (const line of [
    "import { readFileSync } from 'node:fs';",
    "import { readFile } from 'node:fs/promises';",
    'import fs from "fs";',
    "import * as fs from 'fs/promises';",
    "const fs = await import('node:fs');",
    "export { rm } from 'node:fs';",
    "import { execFile } from 'node:child_process';",
    "const fs = process.getBuiltinModule('fs');",
    'const fs = process.getBuiltinModule(name);',
    "import { writeWhole } from '../../../../00_foundation/02_code/packages/files.mjs';",
  ]) {
    assert.match(run(t, { [STORE]: line }).join(), /AD-11 .*store\.mjs/, line);
  }
  assert.deepEqual(run(t, { [STORE]: "import { join } from 'node:path';\nconst text = 'fs';" }), []);
});

test('AD-11: tools and tests are not delivered, so the rule is not about them', (t) => {
  const line = "import { writeFileSync } from 'node:fs';";
  const files = { '03_coding/00_foundation/02_code/build.mjs': line, '03_coding/01_project/01_tests/a.test.mjs': line };
  assert.deepEqual(run(t, files), []);
});

test('S08-3: only one file may write', (t) => {
  for (const name of [
    'writeFile',
    'writeFileSync',
    'appendFile',
    'createWriteStream',
    'open',
    'openSync',
    'copyFile',
    'cp',
  ]) {
    const line = `import { existsSync, ${name} } from 'node:fs';`;
    assert.match(run(t, { [`${PACKAGES}/nightly.mjs`]: line }).join(), /S08-3 .*nightly\.mjs/, name);
    assert.deepEqual(run(t, { [`${PACKAGES}/files.mjs`]: line }), []);
  }
  assert.match(run(t, { [`${PACKAGES}/nightly.mjs`]: "import { open as look } from 'node:fs';" }).join(), /S08-3/);
  const reading = "import { existsSync, readFileSync } from 'node:fs';";
  assert.deepEqual(run(t, { [`${PACKAGES}/nightly.mjs`]: reading }), []);
});

test('S08-3: an import that hides what is used is reported, also in an allowed file', (t) => {
  for (const line of [
    "import * as fs from 'node:fs';",
    "import fs from 'node:fs';",
    "import { promises as fs } from 'node:fs';",
    "import { default as fs } from 'node:fs';",
    "import fs, { rm } from 'node:fs';",
    "const { open } = await import('node:fs');",
  ])
    assert.match(run(t, { [`${PACKAGES}/nightly.mjs`]: line }).join(), /S08-3 .*nightly/, line);
});

test('AD-11: a capability may have a file with the same name', (t) => {
  const own = "import { a } from '../packages/files.mjs';";
  assert.deepEqual(run(t, { '03_coding/02_run/02_code/sia/service.mjs': own }), []);
});

test('ADR-013: only the model module asks another server or knows the package of a provider', (t) => {
  const asks = (files) => networkAccess({ root: folderWith(t, files), files: Object.keys(files) });
  const sender = '03_coding/08_configuration/02_code/sia/server/send.mjs';
  const page = '03_coding/01_project/02_code/sia/browser/pages.mjs';
  for (const line of [
    "const answer = await fetch('/x');",
    "import { request } from 'node:https';",
    "const { get } = await import('http');",
    "import Anthropic from '@anthropic-ai/sdk';",
    "import { Agent } from 'undici';",
    'new WebSocket(address);',
  ]) {
    assert.match(asks({ [STORE]: line }).join(), /ADR-013 .*store\.mjs/, line);
    assert.deepEqual(asks({ [sender]: line, [page]: line }), []);
  }
  assert.deepEqual(asks({ [STORE]: "import { isIP } from 'node:net';\n// It would fetch the text." }), []);
});
