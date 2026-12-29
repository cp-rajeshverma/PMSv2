import assert from 'node:assert/strict';
import { test } from 'node:test';
import { borders, buildOrder } from '../../02_code/check/borders.mjs';
import { folderWith } from '../folder.mjs';

const order = { '01_project': 1, '02_run': 1, '03_activity-log': 1, '05_vision': 2 };
const packages = { dependencies: { ajv: '1.0.0' } };
const check = (t, files) => borders({ root: folderWith(t, files), files: Object.keys(files), order, packages });
const code = (capability, rest) => `03_coding/${capability}/02_code/${rest}`;

test('allowed imports give no problem', (t) => {
  const found = check(t, {
    [code('00_foundation', 'packages/database.mjs')]:
      "import 'node:sqlite';\nimport 'ajv/dist/2020.js';\nexport const open = 1;",
    [code('00_foundation', 'sia/start.mjs')]: "import '../../../01_project/02_code/sia/server/service.mjs';",
    [code('03_activity-log', 'sia/server/service.mjs')]: 'export const write = 1;',
    [code('01_project', 'sia/server/service.mjs')]:
      "import { open } from '../../../../00_foundation/02_code/packages/database.mjs';\n" +
      "import { write } from '../../../../03_activity-log/02_code/sia/server/service.mjs';\nopen(write);",
  });
  assert.deepEqual(found, []);
});

const refused = [
  ['S01-5: SIA imports RAM', /S01-5/, '00_foundation', 'sia/a.mjs', '../ram/b.mjs'],
  [
    'S01-5: RAM imports SIA of another capability',
    /S01-5/,
    '03_activity-log',
    'ram/a.mjs',
    '../../../01_project/02_code/sia/server/service.mjs',
  ],
  ['S01-5: a shared package imports an application', /S01-5/, '00_foundation', 'packages/a.mjs', '../sia/b.mjs'],
  [
    'S01-3: a file behind the service of another module',
    /S01-3/,
    '02_run',
    'sia/server/service.mjs',
    '../../../../01_project/02_code/sia/server/store.mjs',
  ],
  [
    'S01-3: a file behind the pages of another module',
    /S01-3.*pages\.mjs/,
    '02_run',
    'sia/browser/run.mjs',
    '../../../../01_project/02_code/sia/browser/form.mjs',
  ],
  [
    'S01-3: a file of the server that is called like the pages',
    /S01-3/,
    '02_run',
    'sia/browser/run.mjs',
    '../../../../01_project/02_code/sia/server/pages.mjs',
  ],
  [
    'S01-4: a module that is built later',
    /S01-4/,
    '01_project',
    'sia/server/service.mjs',
    '../../../../05_vision/02_code/sia/server/service.mjs',
  ],
  [
    'S01-4: the foundation imports a capability',
    /S01-4/,
    '00_foundation',
    'packages/a.mjs',
    '../../../01_project/02_code/packages/service.mjs',
  ],
  ['code that is not delivered', /not delivered/, '00_foundation', 'sia/a.mjs', '../check/versions.mjs'],
  ['a file directly in 02_code', /not delivered/, '01_project', 'sia/a.mjs', '../helper.mjs'],
  ['a package that is not delivered', /yaml.*dependencies/, '00_foundation', 'packages/a.mjs', 'yaml'],
];
for (const [name, message, capability, file, target] of refused) {
  test(`${name} is refused`, (t) => {
    const found = check(t, { [code(capability, file)]: `import '${target}';` });
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0], message);
    assert.ok(found[0].includes(code(capability, file)));
  });
}

test('S01-4: modules that use each other in a circle are refused', (t) => {
  const uses = (other) => `import '../../../../${other}/02_code/sia/server/service.mjs';`;
  const found = check(t, {
    [code('01_project', 'sia/server/service.mjs')]: uses('02_run'),
    [code('02_run', 'sia/server/service.mjs')]: uses('03_activity-log'),
    [code('03_activity-log', 'sia/server/service.mjs')]: uses('01_project'),
  });
  assert.equal(found.length, 1, found.join('\n'));
  assert.match(found[0], /S01-4.*circle/);
});

test('every way to import is seen: several lines, export and at run time', (t) => {
  const lines = [
    "import {\n  b,\n} from '../ram/b.mjs';",
    "export * from '../ram/b.mjs';",
    "await import('../ram/b.mjs');",
    "import '../ram/b.mjs';",
  ];
  for (const line of lines)
    assert.match(check(t, { [code('00_foundation', 'sia/a.mjs')]: line }).join(), /S01-5/, line);
  assert.match(check(t, { [code('00_foundation', 'sia/a.mjs')]: 'await import(name);' }).join(), /cannot be checked/);
});

test('S01-5: a tool may use the code of its own capability, and what is delivered may not use the tool', (t) => {
  const service = { [code('01_project', 'sia/server/check.mjs')]: 'export const check = 1;' };
  const line = (path) => `import { check } from '${path}';\ncheck();`;
  const tool = code('01_project', 'tool.mjs');
  assert.deepEqual(check(t, { ...service, [tool]: line('./sia/server/check.mjs') }), []);
  const other = check(t, {
    ...service,
    [code('02_run', 'tool.mjs')]: line('../../01_project/02_code/sia/server/check.mjs'),
  });
  assert.match(other.join(), /S01-5/);
  const back = { [tool]: 'export const check = 1;', [code('01_project', 'sia/a.mjs')]: line('../tool.mjs') };
  assert.match(check(t, back).join(), /not delivered/);
});

test('S02-7: an export that nobody uses is reported', (t) => {
  const found = check(t, { [code('00_foundation', 'packages/a.mjs')]: 'export function lonely() {}' });
  assert.equal(found.length, 1);
  assert.match(found[0], /S02-7.*lonely/);
});

test('S02-1: TypeScript and CommonJS files are refused', (t) => {
  assert.equal(
    check(t, {
      [code('01_project', 'sia/a.ts')]: '',
      [code('01_project', 'sia/b.cjs')]: '',
      [code('01_project', 'sia/c.jsx')]: '',
    }).length,
    3,
  );
});

test('the build order comes from the feature list', () => {
  const text =
    '| No. | Capability | Part | What | Build order |\n|---|---|---|---|---|\n' +
    '| 04 | `user-access` | Shared | Roles | 1 (basic) |\n| 23 | `customer` | Shared | Record | Later |';
  assert.deepEqual(buildOrder(text), { '04_user-access': 1, '23_customer': Number.POSITIVE_INFINITY });
});

test('text that only looks like an import is not one', (t) => {
  const lines = [
    "Buffer.from('hello', 'utf8');",
    "Array.from('abc');",
    'db.prepare(\'select id from "run_run"\');',
    "// text comes from 'settings'",
    "/** @param {import('yaml').Document} document */",
  ];
  assert.deepEqual(check(t, { [code('00_foundation', 'packages/a.mjs')]: lines.join('\n') }), []);
});

test('an import with a partly computed name, and createRequire, cannot be checked', (t) => {
  for (const line of ["await import('./parts/' + name);", "createRequire(import.meta.url)('yaml');"]) {
    assert.match(check(t, { [code('00_foundation', 'sia/a.mjs')]: line }).join(), /cannot be checked/, line);
  }
});

test('S02-7: names in an export list are looked at too', (t) => {
  const found = check(t, { [code('00_foundation', 'packages/a.mjs')]: 'const a = 1;\nexport { a as lonely };' });
  assert.match(found.join(), /S02-7.*lonely/);
});
