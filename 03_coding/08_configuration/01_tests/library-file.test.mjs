// The tool: from the files in library/ to library.json, with all checks.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { stringify } from 'yaml';
import { folderWith } from '../../00_foundation/01_tests/folder.mjs';
import {
  libraryOnMain,
  mistakesInFiles,
  outdatedFiles,
  readLibrary,
  runTool,
  writeFiles,
} from '../02_code/library-file.mjs';
import deliveredLibrary from '../02_code/sia/server/library.json' with { type: 'json' };
import { next, packOf, small, withItems, withStage } from './place.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const NOW = new Date('2026-12-27T10:00:00Z');
const NOTHING = { main: undefined, base: undefined, previous: undefined };
const TARGET = '03_coding/08_configuration/02_code/sia/server';

function filesOfTemplate({ missing, draft, chunks, ...template }) {
  const fields = { ...template, chunks: chunks.map(({ text: _, ...chunk }) => chunk) };
  const files = {
    'template.yaml': stringify(fields),
    ...(missing === undefined ? {} : { 'missing.md': `${missing}\n` }),
    'draft.md': `${draft}\n`,
    ...Object.fromEntries(chunks.map(({ code, text }) => [`${code}.md`, `${text}\n`])),
  };
  return Object.fromEntries(
    Object.entries(files).map(([name, text]) => [`library/templates/${template.id}/${name}`, text]),
  );
}

/** The files of a library, as people write them. */
function filesOf({ format, version, packs, ...lists }) {
  const { domains, regions, data_types, not_covered, question_sets, templates } = lists;
  return {
    'library/library.yaml': stringify({ format, version }),
    'library/domains.yaml': stringify({ domains }),
    'library/regions.yaml': stringify({ regions }),
    'library/data-types.yaml': stringify({ data_types }),
    'library/not-covered.yaml': stringify({ not_covered }),
    ...Object.fromEntries(packs.map((pack) => [`library/compliance-packs/${pack.id}.yaml`, stringify(pack)])),
    ...Object.fromEntries(question_sets.map((set) => [`library/templates/${set.id}/questions.yaml`, stringify(set)])),
    ...Object.assign({}, ...templates.map(filesOfTemplate)),
  };
}
const SCHEMA = '02_design/08_configuration/02_contracts/library.schema.json';
const schemaText = readFileSync(join(ROOT, SCHEMA), 'utf8').replaceAll('\r\n', '\n');
const rootWith = (t, files) =>
  folderWith(t, { [SCHEMA]: schemaText.replaceAll('\n', '\r\n'), [`${TARGET}/.keep`]: '', ...files });
const problemsOf = (root, earlier = NOTHING) => mistakesInFiles(root, { now: NOW, earlier }).problems;

test('the files become one library, with the packs in the order of their ids', (t) => {
  const library = small((l) => {
    l.packs = ['iso', 'dpdp', 'iso-27001'].map((id, index) => ({
      ...packOf(l, 'iso'),
      id,
      rules: [{ ...packOf(l, 'iso').rules[0], id: `R${index}A-01` }],
    }));
  });
  const { library: read, problems } = readLibrary(rootWith(t, filesOf(library)));
  assert.deepEqual(problems, []);
  assert.deepEqual(
    read.packs.map(({ id }) => id),
    ['dpdp', 'iso', 'iso-27001'],
  );
  assert.deepEqual({ ...read, packs: [] }, { ...library, packs: [] });
});

test('BR-CFG-02: every mistake is named with its file or item, also when one file cannot be read', (t) => {
  const files = filesOf(
    small((l) => {
      packOf(l, 'iso').scope = '';
    }),
  );
  const root = rootWith(t, {
    ...files,
    'library/region.yaml': 'regions: []',
    'library/regions.yaml': 'regions: [{ id: in, id: eu }]',
    'library/data-types.yaml': files['library/data-types.yaml'].replace('data_types:', 'data_type:'),
    'library/compliance-packs/wrong.yaml': stringify({
      ...packOf(small()),
      id: 'dpdp2',
      rules: [{ ...packOf(small()).rules[0], id: 'X1-01' }],
    }),
    'library/compliance-packs/gdpr.yml': '',
    'library/compliance-packs/empty.yaml': '',
  });
  const problems = problemsOf(root);
  const expected = [
    /^library\/region\.yaml: this name is not known/,
    /^library\/compliance-packs\/gdpr\.yml: the name has to end with \.yaml/,
    /^library\/regions\.yaml: cannot be read: .*unique/,
    /^library\/data-types\.yaml: the field "data_type" is not known/,
    /^library\/data-types\.yaml: data_types is missing/,
    /^library\/compliance-packs\/empty\.yaml: has to hold fields/,
    /^library\/compliance-packs\/wrong\.yaml: the name of the file has to be the id of its pack, "dpdp2"/,
    /^Pack iso, scope: is empty/,
  ];
  for (const one of expected)
    assert.ok(
      problems.some((problem) => one.test(problem)),
      `${one}\n${problems.join('\n')}`,
    );
  assert.equal(problems.length, expected.length, problems.join('\n'));
});

test('a file that is missing is named', (t) => {
  const { 'library/library.yaml': _, ...files } = filesOf(small());
  assert.deepEqual(problemsOf(rootWith(t, files)), ['library/library.yaml: is missing']);
});

test('ADR-009: library.json or its schema that differs or is missing is reported, until it is written again', (t) => {
  const root = rootWith(t, filesOf(small()));
  const { library } = readLibrary(root);
  assert.equal(outdatedFiles(root, library).length, 2);
  writeFiles(root, library);
  assert.deepEqual(outdatedFiles(root, library), []);
  assert.equal(readFileSync(join(root, TARGET, 'library.schema.json'), 'utf8'), schemaText);
  writeFileSync(join(root, TARGET, 'library.json'), '{}');
  assert.match(outdatedFiles(root, library).join(), /library\.json differs from library\/.*npm run library-file/);
});

test('RULE-CFG-10, RULE-CFG-11: compared with main, a mistake is found before anything is delivered', (t) => {
  const found = (library, base = small()) =>
    problemsOf(rootWith(t, filesOf(library)), { main: small(), base }).join('\n');
  assert.equal(found(small()), '');
  assert.equal(
    found(
      next((l) => {
        l.regions[0].name = 'Bharat';
      }),
    ),
    '',
  );
  assert.match(
    found(
      small((l) => {
        l.regions[0].name = 'Bharat';
      }),
    ),
    /Version 1 is on the branch main already/,
  );
  assert.match(found(small((l) => l.packs.pop())), /Raise the version.*Pack iso: is not in the files/s);
  assert.match(
    found(
      next((l) => {
        packOf(l, 'iso').rules.push(packOf(l).rules.pop());
      }),
    ),
    /belongs to the pack dpdp/,
  );
  // main went on, and this branch did not touch the library, or did.
  const later = {
    main: next((l) => {
      l.regions[0].name = 'Bharat';
    }),
    base: small(),
  };
  assert.deepEqual(problemsOf(rootWith(t, filesOf(small())), later), []);
  const other = next((l) => {
    l.regions[1].name = 'Europe';
  });
  assert.match(problemsOf(rootWith(t, filesOf(other)), later).join(), /Version 2 is on the branch main already/);
});

const gitIn =
  (root) =>
  (...args) => {
    const as = ['-c', 'user.name=Test', '-c', 'user.email=test@x.example', '-c', 'commit.gpgsign=false'];
    return execFileSync('git', [...as, ...args], { cwd: root, stdio: 'pipe' });
  };
/** Writes the files of a library, and library.json with the tool, and commits them. */
function bring(root, library) {
  for (const [name, text] of Object.entries(filesOf(library))) writeFileSync(join(root, name), text);
  assert.deepEqual(runTool(root, { now: NOW }).problems, []);
  gitIn(root)('add', '.');
  gitIn(root)('commit', '-qm', 'x');
}

test('library.json on main comes from Git, and from the server when that is known', (t) => {
  const root = folderWith(t, { 'a.txt': 'a', [`${TARGET}/.keep`]: '' });
  const git = gitIn(root);
  const commit = (library) => {
    writeFileSync(join(root, TARGET, 'library.json'), JSON.stringify(library));
    git('add', '.');
    git('commit', '-qm', 'x');
  };
  git('init', '-q', '-b', 'work');
  git('add', '.');
  git('commit', '-qm', 'x');
  assert.throws(() => libraryOnMain(root), /branch main is not here/);
  git('branch', 'main');
  assert.deepEqual(libraryOnMain(root), NOTHING);
  commit(small());
  git('branch', '-f', 'main');
  commit(next());
  assert.deepEqual(libraryOnMain(root), { main: small(), base: small(), previous: undefined });
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  rmSync(join(root, TARGET, 'library.json')); // what is not committed does not count
  assert.deepEqual(libraryOnMain(root), { main: next(), base: next(), previous: small() });
});

test('BR-CFG-06: the real content of library/ has no mistake, and the numbers of the design', () => {
  const { library, problems } = mistakesInFiles(ROOT, { now: new Date(), earlier: NOTHING });
  assert.deepEqual(problems, []);
  const count = (list) => list.length;
  assert.ok(library.packs.length >= 12);
  assert.ok(count(library.domains.flatMap(({ sub_domains }) => sub_domains)) >= 55);
  assert.ok(count(library.packs.flatMap(({ rules }) => rules)) >= 73);
  // BR-CFG-06: a domain that no pack is bound to says so.
  const named = (list) => new Set(list.flatMap(({ domains = [] }) => domains));
  const covered = new Set([...named(library.packs), ...named(library.not_covered)]);
  assert.deepEqual(
    library.domains.map(({ id }) => id).filter((id) => !covered.has(id)),
    [],
  );
});

test('BR-CFG-02: text that YAML or the computer would change is refused, with its file', (t) => {
  const files = filesOf(small());
  const problems = problemsOf(
    rootWith(t, {
      ...files,
      'library/regions.yaml': 'regions: [{ id: in, name: *India* }]',
      'library/domains.yaml': Buffer.from('domains: [{ id: it, name: Caf\u00e9 }]', 'latin1'),
      'library/compliance-packs/sub.yaml/a.yaml': 'id: a',
      'library/compliance-pack/new.yaml': 'id: new',
    }),
  );
  for (const one of [
    /^library\/regions\.yaml: cannot be read: .*alias/i,
    /^library\/domains\.yaml: cannot be read: it is not saved as UTF-8/,
    /^library\/compliance-packs\/sub\.yaml: is a folder/,
    /^library\/compliance-pack: this name is not known/,
  ])
    assert.ok(
      problems.some((problem) => one.test(problem)),
      `${one}\n${problems.join('\n')}`,
    );
});

test('ADR-009: a changed schema is used at once, and written together with the library', (t) => {
  const schema = JSON.parse(schemaText);
  schema.properties.packs.items.properties.note = { type: 'string', maxLength: 5 };
  const library = small((l) => Object.assign(packOf(l), { note: 'short' }));
  const root = rootWith(t, { ...filesOf(library), [SCHEMA]: JSON.stringify(schema) });
  gitIn(root)('init', '-q', '-b', 'main');
  gitIn(root)('add', '.');
  gitIn(root)('commit', '-qm', 'x');
  assert.match(
    runTool(root, { now: NOW, isCheck: true }).problems.join(),
    /library\.json differs.*schema\.json differs/s,
  );
  assert.equal(existsSync(join(root, TARGET, 'library.json')), false); // a check never writes
  assert.deepEqual(runTool(root, { now: NOW }).problems, []);
  assert.deepEqual(runTool(root, { now: NOW, isCheck: true }).problems, []);
  packOf(library).note = 'too long';
  writeFileSync(join(root, 'library/compliance-packs/dpdp.yaml'), stringify(packOf(library)));
  const written = readFileSync(join(root, TARGET, 'library.json'), 'utf8');
  assert.match(runTool(root, { now: NOW }).problems.join(), /note: has more than 5 characters/);
  assert.equal(readFileSync(join(root, TARGET, 'library.json'), 'utf8'), written); // nor does a mistake
});

test('RULE-CFG-10: two branches with the same version are found, at the latest on main', (t) => {
  const root = rootWith(t, filesOf(small()));
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  git('commit', '-qm', 'x', '--allow-empty');
  bring(root, small());
  git('branch', 'b');
  bring(
    root,
    next((l) => {
      l.regions[0].name = 'Bharat';
    }),
  );
  assert.deepEqual(runTool(root, { now: NOW, isCheck: true }).problems, []);
  git('switch', '-q', 'b');
  const other = next((l) => {
    packOf(l).reason = 'New';
  });
  for (const [name, text] of Object.entries(filesOf(other))) writeFileSync(join(root, name), text);
  writeFiles(root, other);
  git('commit', '-qam', 'x');
  assert.match(runTool(root, { now: NOW, isCheck: true }).problems.join(), /Version 2 is on the branch main already/);
  git('switch', '-q', 'main');
  git('merge', '-q', '--no-edit', 'b'); // Git sees no conflict
  assert.match(runTool(root, { now: NOW, isCheck: true }).problems.join(), /Version 2 is on the branch main already/);
});

test('the questions and the template of a stage come from their folder, each text without the line break at its end', (t) => {
  const library = small(withStage);
  const files = filesOf(library);
  // As Git writes them on Windows.
  files['library/templates/vision/A.md'] = files['library/templates/vision/A.md'].replaceAll('\n', '\r\n');
  const { library: read, problems } = readLibrary(rootWith(t, files));
  assert.deepEqual([read, problems], [library, []]);
});

test('BR-CFG-02, DIS-02: a stage that never asks what is missing has no file for it, and the vision needs one', (t) => {
  const library = small((one) => [withItems, withStage].forEach((add) => void add(one)));
  const { library: read, problems } = readLibrary(rootWith(t, filesOf(library)));
  assert.deepEqual([read, problems], [library, []]);
  const { 'library/templates/vision/missing.md': _, ...others } = filesOf(small(withStage));
  assert.deepEqual(problemsOf(rootWith(t, others)), ['Template vision: missing is missing']);
});

test('BR-CFG-02: every mistake in the folder of a stage is named with its file', (t) => {
  const files = filesOf(small(withStage));
  const place = 'library/templates/vision';
  const { [`${place}/draft.md`]: _, ...others } = files;
  const problems = problemsOf(
    rootWith(t, {
      ...others,
      'library/templates/note.txt': 'x',
      'library/templates/ux/questions.yaml': files[`${place}/questions.yaml`],
      [`${place}/template.yaml`]: `${files[`${place}/template.yaml`]}missing: x\n`,
      [`${place}/question.yaml`]: 'x',
      [`${place}/C.md`]: 'x',
      [`${place}/B.md`]: Buffer.from('## 3. Size\nCaf\u00e9', 'latin1'),
    }),
  );
  for (const one of [
    `${place}/draft.md: is missing`,
    'library/templates/note.txt: is a file, and only folders are read',
    'library/templates/ux/questions.yaml: its id has to be the name of the folder, "ux"',
    'library/templates/ux/template.yaml: is missing',
    `${place}/template.yaml: missing belongs into missing.md`,
    `${place}/question.yaml: this name is not known, so nothing would read it`,
    `${place}/C.md: this name is not known, so nothing would read it`,
    `${place}/B.md: cannot be read: it is not saved as UTF-8`,
  ])
    assert.ok(problems.includes(one), `${one}\n${problems.join('\n')}`);
});

/** Every text of the delivered library with its place, without the prompts and templates of the stages. */
function* textsOf(value, place) {
  if (typeof value === 'string') yield [place, value];
  else if (value !== null && typeof value === 'object')
    for (const [name, part] of Object.entries(value)) yield* textsOf(part, `${place}/${part?.id ?? name}`);
}

test('RULE-CFG-02: the delivered library names no customer that is known here, and has no address of a person. Any other name is for the reviewer', () => {
  const KNOWN = /SOFTSMITH|AISMITH|RV Tech|StaffDesk/i;
  const ADDRESS = /[^\s@]+@[^\s@]+\.[a-z]{2,}|\+\d[\d ()-]{7,}/i;
  const found = [...textsOf(deliveredLibrary, '')].filter(([, text]) => KNOWN.test(text) || ADDRESS.test(text));
  assert.deepEqual(found, []);
});

test('RULE-CFG-06: each delivered pack is a short checklist without a quoted passage. Whether the words are our own is for the reviewer', () => {
  for (const { id, rules } of deliveredLibrary.packs) {
    assert.ok(rules.length > 0 && rules.length <= 12, `${id} has ${rules.length} rules`);
    for (const rule of rules) {
      assert.ok(rule.text.split(/\s+/).length <= 45, `${rule.id} is long`);
      assert.doesNotMatch(rule.text, /["“”«»]|\b(?:Article|Section|Clause|§)\s*\d/i, rule.id);
    }
  }
});
