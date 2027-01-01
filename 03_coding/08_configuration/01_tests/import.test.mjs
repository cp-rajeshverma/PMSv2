// Loading, preview, import and current, in the service with a real database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryOf, newRule, next, packOf, small } from './place.mjs';

const REASON = 'Decided by the platform admin';
const ITEMS = 13;
/** A place in which the small library is loaded. */
async function loadedOf(t) {
  const place = await libraryOf(t);
  place.serviceWith(small()).loadFirst();
  return place;
}
const changedOf = (entry) => JSON.parse(entry.changed);

test('BR-CFG-01, RULE-CFG-08: the first start after the first person loads everything, once', async (t) => {
  const { serviceWith, rows, entries, everything, lines } = await libraryOf(t);
  serviceWith(small()).loadFirst();
  assert.equal(rows('library_item').length, ITEMS);
  assert.equal(rows('library_item_revision').length, ITEMS);
  assert.deepEqual(
    rows('library_import').map(({ version, org_id, created_by }) => ({ version, org_id, created_by })),
    [{ version: 1, org_id: 1, created_by: null }],
  );
  const [entry, ...others] = entries();
  assert.deepEqual(others, []);
  const { action, area, user_name, created_by, reason } = entry;
  assert.deepEqual(
    { action, area, user_name, created_by, reason },
    {
      action: 'library_load',
      area: 'platform',
      user_name: 'SIA',
      created_by: null,
      reason: 'The library of a new installation',
    },
  );
  assert.deepEqual(changedOf(entry), [
    ['Version', '', '1'],
    ['Domains', '', '3'],
    ['Sub-domains', '', '3'],
    ['Regions', '', '2'],
    ['Kinds of data', '', '2'],
    ['Notices', '', '1'],
    ['Packs', '', '2'],
    ['Questions', '', '0'],
    ['Templates', '', '0'],
  ]);
  const before = everything();
  serviceWith(small()).loadFirst();
  assert.equal(everything(), before);
  assert.deepEqual(lines, []);
});

test('RULE-CFG-08: before the first person nothing is loaded and nothing is said', async (t) => {
  const { serviceWith, rows, lines } = await libraryOf(t, { hasOwner: false });
  const library = serviceWith(small());
  library.loadFirst();
  assert.deepEqual([rows('library_item'), rows('activity'), lines], [[], [], []]);
  for (const act of [() => library.previewLibrary(), () => library.importLibrary({ reason: REASON })])
    assert.throws(act, /First make the first person/);
  assert.deepEqual(library.current(), { domains: [], regions: [], data_types: [], packs: [], not_covered: [] });
});

test('RULE-CFG-08, RULE-CFG-09: a wrong library is never loaded, and the start names every mistake', async (t) => {
  const { serviceWith, everything, lines } = await libraryOf(t);
  const before = everything();
  const wrong = small((library) => {
    library.regions[0].name = '';
    packOf(library).regions = ['uae'];
  });
  assert.throws(() => serviceWith(wrong).loadFirst(), /library of this build is wrong/);
  assert.equal(everything(), before);
  assert.deepEqual(lines, [
    {
      level: 'error',
      module: 'library',
      event: 'library_wrong',
      problems: ['Region in, name: is empty', 'Pack dpdp, regions: "uae" does not exist'],
    },
  ]);
});

test('BR-CFG-03: another library in the build changes nothing at the start, and the log says which it is', async (t) => {
  const { serviceWith, everything, lines } = await loadedOf(t);
  serviceWith(next()).importLibrary({ reason: REASON });
  const before = everything();
  const lineOf = (library) => {
    lines.length = 0;
    serviceWith(library).loadFirst();
    assert.equal(everything(), before);
    assert.ok(lines.length <= 1);
    return lines[0];
  };
  const at = { level: 'warn', module: 'library' };
  assert.equal(lineOf(next()), undefined);
  assert.deepEqual(
    lineOf(
      small((l) => {
        l.version = 3;
      }),
    ),
    { ...at, event: 'library_waiting', loaded: 2, delivered: 3 },
  );
  assert.deepEqual(
    lineOf(
      next((l) => {
        l.regions[0].name = 'Bharat';
      }),
    ),
    { ...at, event: 'library_differs', version: 2 },
  );
  assert.deepEqual(lineOf(small()), { ...at, event: 'library_older', loaded: 2, delivered: 1 });
  const wrong = lineOf(
    next((l) => {
      l.version = 3;
      l.regions[0].name = '';
    }),
  );
  assert.deepEqual([wrong.level, wrong.event, wrong.problems.length], ['error', 'library_wrong', 1]);
});

test('RULE-CFG-10: another order of the fields, or "offered: true", is no other content', async (t) => {
  const { serviceWith, lines } = await loadedOf(t);
  const same = small((library) => {
    library.regions = library.regions.map(({ id, name }) => ({ offered: true, name, id }));
  });
  serviceWith(same).loadFirst();
  assert.deepEqual(lines, []);
  assert.equal(serviceWith(same).previewLibrary().isSame, true);
});

const version2 = () =>
  next((library) => {
    const pack = packOf(library);
    pack.rules = [pack.rules[0], { ...pack.rules[1], text: 'Another text' }, newRule('DPDP-04')];
    pack.confirmed = { by: 'Data protection officer', on: '2026-12-20' };
    library.domains[1].words = ['shop', 'webstore'];
    library.domains[0].sub_domains[1].offered = false;
    library.regions.push({ id: 'uk', name: 'United Kingdom' });
  });

test('RULE-CFG-12, BR-CFG-04: only what changed gets its next revision, and the earlier wording stays', async (t) => {
  const { serviceWith, rows, item, revisions, everything } = await loadedOf(t);
  const earlier = rows('library_item_revision');
  serviceWith(version2()).importLibrary({ reason: REASON });
  const changed = rows('library_item').filter(({ revision }) => revision === 2);
  assert.deepEqual(changed.map(({ code }) => code).sort(), ['dpdp', 'retail']);
  assert.deepEqual(rows('library_item_revision').slice(0, ITEMS), earlier);
  assert.equal(rows('library_item_revision').length, ITEMS + 3);
  const [first, second] = revisions('pack', 'dpdp').map(({ content }) => JSON.parse(content));
  assert.equal(first.rules[1].text, 'Text of DPDP-02');
  assert.equal(second.rules[1].text, 'Another text');
  assert.deepEqual(
    revisions('pack', 'dpdp').map(({ import_id }) => import_id),
    [1, 2],
  );
  assert.equal(item('region', 'uk').revision, 1);
  const cloud = item('sub_domain', 'cloud');
  assert.deepEqual([cloud.is_offered, cloud.is_active, cloud.revision], [0, 1, 1]);
  const before = everything();
  assert.equal(serviceWith(version2()).importLibrary({ reason: REASON }).isSame, true);
  assert.equal(everything(), before);
});

test('BR-CFG-07, RULE-CFG-14: an import has one entry with its reason, both revisions and every rule', async (t) => {
  const { serviceWith, entries } = await loadedOf(t);
  serviceWith(version2()).importLibrary({ reason: ` ${REASON} ` });
  const entry = entries().at(-1);
  assert.equal(entries().length, 2);
  const { action, area, user_name, created_by, reason, text } = entry;
  assert.deepEqual(
    { action, area, user_name, created_by, reason, text },
    {
      action: 'library_import',
      area: 'platform',
      user_name: 'SIA',
      created_by: null,
      reason: REASON,
      text: 'imported version 2 of the library',
    },
  );
  assert.deepEqual(changedOf(entry), [
    ['Version', '1', '2'],
    ['Changed', 'Domain Retail r0.1', 'Domain Retail r0.2'],
    ['Changed', 'Pack DPDP r0.1', 'Pack DPDP r0.2'],
    ['New', '', 'Region United Kingdom r0.1'],
    ['No longer offered', 'Sub-domain Cloud (cloud) r0.1', 'Sub-domain Cloud (cloud) r0.1'],
    ['New rules', '', 'DPDP-04'],
    ['Changed rules', '', 'DPDP-02'],
    ['Removed rules', 'DPDP-03', ''],
  ]);
});

test('RULE-CFG-14: without a good reason nothing is imported', async (t) => {
  const { serviceWith, everything } = await loadedOf(t);
  const before = everything();
  for (const reason of [undefined, '', '  ', '...', 'x'.repeat(1001), 'a\nb'])
    assert.throws(() => serviceWith(version2()).importLibrary({ reason }), /reason/, String(reason));
  assert.equal(everything(), before);
});

test('RULE-CFG-13: the preview shows everything that the import then does, and changes nothing', async (t) => {
  const { serviceWith, everything } = await loadedOf(t);
  const before = everything();
  const preview = serviceWith(version2()).previewLibrary();
  assert.equal(everything(), before);
  assert.deepEqual([preview.loaded, preview.delivered, preview.isSame], [1, 2, false]);
  assert.deepEqual(serviceWith(version2()).importLibrary({ reason: REASON }).changes, preview.changes);
});

test('when nothing is loaded yet, the import loads with the given reason', async (t) => {
  const { serviceWith, entries, rows } = await libraryOf(t);
  const library = serviceWith(small());
  const preview = library.previewLibrary();
  assert.deepEqual([preview.loaded, preview.changes.added.length], [null, ITEMS]);
  assert.equal(rows('library_item').length, 0);
  library.importLibrary({ reason: REASON });
  assert.equal(rows('library_item').length, ITEMS);
  assert.deepEqual(
    entries().map(({ action, reason }) => [action, reason]),
    [['library_load', REASON]],
  );
});

/** Each is refused by the import and the preview, and changes nothing. */
const REFUSED = [
  [
    'RULE-CFG-10: a version that is no version',
    () =>
      small((l) => {
        l.version = 0;
      }),
    /version: is below 1/,
  ],
  [
    'RULE-CFG-10: the same version with other content',
    () =>
      small((l) => {
        l.regions[0].name = 'Bharat';
      }),
    /Version 1 .*Raise the version/,
  ],
  ['RULE-CFG-10: the same version in another order', () => small((l) => l.regions.reverse()), /Raise the version/],
  ['RULE-CFG-11: a pack that is gone', () => next((l) => l.packs.pop()), /Pack iso.*offered: false/],
  [
    'RULE-CFG-11: a sub-domain that is gone',
    () => next((l) => l.domains[0].sub_domains.pop()),
    /Sub-domain cloud.*offered: false/,
  ],
  [
    'RULE-CFG-11: a sub-domain in another domain',
    () => next((l) => l.domains[1].sub_domains.push(l.domains[0].sub_domains.pop())),
    /Sub-domain cloud.*has to stay in the domain it/,
  ],
  [
    'RULE-CFG-01: a rule id of another pack',
    () =>
      next((l) => {
        packOf(l, 'iso').rules.push(packOf(l).rules.pop());
      }),
    /DPDP-03.*pack dpdp/,
  ],
  [
    'RULE-CFG-09: one mistake in the file',
    () =>
      next((l) => {
        l.regions[0].name = '';
        packOf(l).scope = 'New';
      }),
    /Region in, name: is empty/,
  ],
];
for (const [name, library, expected] of REFUSED) {
  test(`BR-CFG-02: ${name} is refused, and nothing has changed`, async (t) => {
    const { serviceWith, everything } = await loadedOf(t);
    const before = everything();
    assert.throws(() => serviceWith(library()).previewLibrary(), expected);
    assert.throws(() => serviceWith(library()).importLibrary({ reason: REASON }), expected);
    assert.equal(everything(), before);
  });
}

test('RULE-CFG-10: a lower version is refused, also with the content that was loaded before', async (t) => {
  const { serviceWith, everything } = await loadedOf(t);
  serviceWith(version2()).importLibrary({ reason: REASON });
  const before = everything();
  assert.throws(() => serviceWith(small()).importLibrary({ reason: REASON }), /lower than version 2/);
  assert.equal(everything(), before);
  // The way back: the earlier content with a higher version. DPDP-03 was removed, so it does not come back.
  const back = small((l) => {
    l.version = 3;
    packOf(l).rules.pop();
    l.regions.push({ id: 'uk', name: 'United Kingdom' });
  });
  assert.equal(serviceWith(back).importLibrary({ reason: REASON }).loaded, 2);
});

test('RULE-CFG-01: a rule id that was removed is not used again, also after further versions', async (t) => {
  const { serviceWith, everything } = await loadedOf(t);
  serviceWith(next((l) => packOf(l).rules.pop())).importLibrary({ reason: REASON });
  serviceWith(
    small((l) => {
      l.version = 3;
      packOf(l).rules.pop();
      packOf(l).scope = 'New';
    }),
  ).importLibrary({ reason: REASON });
  const before = everything();
  for (const id of ['dpdp', 'iso']) {
    const again = small((l) => {
      l.version = 4;
      packOf(l).rules.pop();
      packOf(l, id).rules.push(newRule('DPDP-03'));
    });
    assert.throws(() => serviceWith(again).importLibrary({ reason: REASON }), /DPDP-03/, id);
  }
  assert.equal(everything(), before);
});

test('RULE-CFG-05: a confirmation does not outlive a change of the text, also over several versions', async (t) => {
  const { serviceWith, everything } = await loadedOf(t);
  const confirmed = (on) => ({ by: 'Officer', on });
  const version = (number, edit) =>
    small((l) => {
      l.version = number;
      edit(packOf(l));
    });
  const bring = (library) => serviceWith(library).importLibrary({ reason: REASON });
  bring(
    version(2, (pack) => {
      pack.confirmed = confirmed('2026-12-01');
    }),
  );
  const before = everything();
  for (const change of [{ scope: 'New' }, { standard: 'New' }, { rules: [newRule('DPDP-01')] }]) {
    const with_ = (on) => version(3, (pack) => Object.assign(pack, change, { confirmed: confirmed(on) }));
    for (const on of ['2026-12-01', '2026-11-30'])
      assert.throws(() => bring(with_(on)), /Pack dpdp.*confirm/, Object.keys(change)[0]);
  }
  assert.equal(everything(), before);
  // Another reason for the suggestion is not what the expert confirmed.
  bring(version(3, (pack) => Object.assign(pack, { reason: 'New', confirmed: confirmed('2026-12-01') })));
  bring(
    version(4, (pack) => {
      pack.scope = 'New';
    }),
  );
  // As a starter in between: the earlier date still belongs to the earlier text.
  assert.throws(
    () => bring(version(5, (pack) => Object.assign(pack, { scope: 'New', confirmed: confirmed('2026-12-01') }))),
    /confirm/,
  );
  bring(version(5, (pack) => Object.assign(pack, { scope: 'New', confirmed: confirmed('2026-12-02') })));
});

test('RULE-CFG-09: when saving fails in the middle, nothing of the import stays', async (t) => {
  const { serviceWith, everything } = await loadedOf(t);
  const before = everything();
  const broken = {
    declare() {},
    write() {
      throw new Error('disk full');
    },
  };
  const library = serviceWith(version2(), { activity: broken });
  assert.throws(() => library.importLibrary({ reason: REASON }), /disk full/);
  assert.equal(everything(), before);
});

test('RULE-CFG-15: current gives the lists in their order, each item in its current revision', async (t) => {
  const { serviceWith } = await loadedOf(t);
  const before = serviceWith(small()).current();
  const library = serviceWith(
    next((l) => {
      l.domains = [l.domains[1], l.domains[0], l.domains[2]];
      l.domains[1].sub_domains.reverse();
      l.domains[0].name = 'Retail and shops';
    }),
  );
  library.importLibrary({ reason: REASON });
  const now = library.current();
  assert.deepEqual(Object.keys(now), ['domains', 'regions', 'data_types', 'packs', 'not_covered']);
  assert.deepEqual(
    before.domains.map(({ id }) => id),
    ['it', 'retail', 'other'],
  );
  assert.deepEqual(
    now.domains.map(({ id }) => id),
    ['retail', 'it', 'other'],
  );
  const [retail, it] = now.domains;
  assert.deepEqual(
    it.sub_domains.map(({ id, name }) => [id, name]),
    [
      ['cloud', 'Cloud'],
      ['tools', 'Tools'],
    ],
  );
  assert.deepEqual(
    [retail.name, retail.words, retail.revision, retail.offered],
    ['Retail and shops', ['shop'], 'r0.2', true],
  );
  // Another order is no other content.
  assert.deepEqual([it.revision, it.mark], ['r0.1', before.domains[0].mark]);
  assert.notEqual(retail.mark, before.domains[1].mark);
  const { mark, ...pack } = now.packs[0];
  assert.match(mark, /^[0-9a-f]{64}$/);
  assert.deepEqual(pack, {
    id: 'dpdp',
    offered: true,
    revision: 'r0.1',
    own: false,
    short_name: 'DPDP',
    name: 'DPDP Act',
    reason: 'Personal data in India',
    confirmed: null,
    for_any_project: false,
    domains: [],
    data_types: ['personal'],
    regions: ['in'],
  });
  assert.equal(now.packs[1].for_any_project, true);
  const { text, domains, data_types, regions } = now.not_covered[0];
  assert.deepEqual([text, domains, data_types, regions], [small().not_covered[0].text, ['it'], [], []]);
});

test('RULE-CFG-15: the mark of a pack changes only with what gets into prompts', async (t) => {
  const { serviceWith } = await loadedOf(t);
  const first = serviceWith(small()).current().packs[0];
  const bring = (version, edit) => {
    const library = serviceWith(
      small((l) => {
        l.version = version;
        edit(packOf(l));
      }),
    );
    library.importLibrary({ reason: REASON });
    return library.current().packs[0];
  };
  const other = { reason: 'New', regions: ['in', 'eu'], confirmed: { by: 'Officer', on: '2026-12-01' } };
  const second = bring(2, (pack) => Object.assign(pack, other));
  assert.deepEqual([second.revision, second.mark], ['r0.2', first.mark]);
  assert.deepEqual(second.confirmed, other.confirmed);
  const marks = [first.mark];
  const { rules } = packOf(small());
  const changes = [{ short_name: 'X' }, { name: 'X' }, { standard: 'X' }, { scope: 'X' }, { rules: rules.slice(1) }];
  changes.forEach((change, index) => {
    marks.push(
      bring(3 + index, (pack) => Object.assign(pack, { rules: rules.slice(index === 4 ? 1 : 0) }, change)).mark,
    );
  });
  assert.equal(new Set(marks).size, 6);
});

test('BR-CFG-05, RULE-CFG-16: what is no longer offered keeps its name and revision, and can be offered again', async (t) => {
  const { serviceWith, entries } = await loadedOf(t);
  const library = serviceWith(
    next((l) => {
      packOf(l).offered = false;
    }),
  );
  const { changes } = library.importLibrary({ reason: REASON });
  assert.deepEqual([changes.withdrawn.length, changes.changed.length], [1, 0]);
  const [pack] = library.current().packs;
  assert.deepEqual([pack.offered, pack.name, pack.revision], [false, 'DPDP Act', 'r0.1']);
  const again = serviceWith(
    small((l) => {
      l.version = 3;
    }),
  );
  assert.equal(again.importLibrary({ reason: REASON }).changes.offeredAgain.length, 1);
  assert.equal(again.current().packs[0].offered, true);
  assert.deepEqual(changedOf(entries().at(-1))[1], ['Offered again', 'Pack DPDP r0.1', 'Pack DPDP r0.1']);
});

test('RULE-CFG-17: an import changes no choice of a project, and no table of another module', async (t) => {
  const { serviceWith, database, insertRow } = await loadedOf(t);
  const common = { org_id: 1, created_at: 'x', changed_at: 'x' };
  // A project that chose one pack and removed the other.
  insertRow('project', { ...common, code: 'AAA', title_key: 'a', repository_key: 'd:\\a', status: 'draft' });
  insertRow('project_revision', { ...common, project_id: 1, number: 1, title: 'a' });
  insertRow('project_choice', { ...common, revision_id: 1, kind: 'pack', value: 'iso' });
  insertRow('project_choice', { ...common, revision_id: 1, kind: 'pack_removed', value: 'dpdp' });
  const others = () =>
    database
      .all("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'library_%' AND name <> 'activity'")
      .map(({ name }) => [name, database.all(`SELECT * FROM "${name}"`)]);
  const before = JSON.stringify(others());
  assert.equal(others().find(([name]) => name === 'project_choice')[1].length, 2);
  serviceWith(version2()).importLibrary({ reason: REASON });
  assert.equal(JSON.stringify(others()), before);
});

test('a higher version without a changed item is recorded, so the line in the log ends', async (t) => {
  const { serviceWith, rows, entries, lines } = await loadedOf(t);
  serviceWith(next()).importLibrary({ reason: REASON });
  assert.deepEqual(
    rows('library_import').map(({ version }) => version),
    [1, 2],
  );
  assert.equal(rows('library_item_revision').length, ITEMS);
  assert.deepEqual(changedOf(entries().at(-1)), [['Version', '1', '2']]);
  serviceWith(next()).loadFirst();
  assert.deepEqual(lines, []);
});

test('BR-ACT-01: loading and importing are two declared actions, and each gives one entry', async (t) => {
  const { serviceWith, entries } = await libraryOf(t);
  const declared = [];
  serviceWith(small(), { activity: { declare: (list) => declared.push(...list.map(({ action }) => action)) } });
  serviceWith(small()).loadFirst();
  serviceWith(next()).importLibrary({ reason: REASON });
  assert.deepEqual(
    entries().map(({ action }) => action),
    declared.slice(0, 2), // the others are changes on a page, see packs.test.mjs
  );
});

test('S04-2: every night, rows of the library that point to nothing are found', async (t) => {
  const { serviceWith, change, insertRow } = await loadedOf(t);
  const library = serviceWith(small());
  assert.deepEqual(library.lostRows(), []);
  const common = { created_at: 'x', changed_at: 'x' };
  insertRow('library_import', { ...common, org_id: 77, version: 9, content_hash: 'x' });
  insertRow('library_item_revision', {
    ...common,
    org_id: 1,
    item_id: 99,
    import_id: 98,
    number: 1,
    content: '{}',
    content_hash: 'x',
  });
  change((transaction) => transaction.run("UPDATE library_item SET revision = 5 WHERE code = 'dpdp'"));
  assert.deepEqual(library.lostRows(), [
    { table: 'library_import', column: 'org_id', rows: 1 },
    { table: 'library_item', column: 'revision', rows: 1 },
    { table: 'library_item_revision', column: 'import_id', rows: 1 },
    { table: 'library_item_revision', column: 'item_id', rows: 1 },
  ]);
});

test('S04-3: an item, a revision number and a version are there once', async (t) => {
  const { insertRow } = await libraryOf(t);
  const common = { org_id: 1, created_at: 'x', changed_at: 'x' };
  for (const [table, row, other] of [
    ['library_item', { ...common, kind: 'pack', code: 'a', sort_order: 1 }, { kind: 'domain' }],
    ['library_item_revision', { ...common, item_id: 1, number: 1, content: '{}', content_hash: 'x' }, { number: 2 }],
    ['library_import', { ...common, version: 1, content_hash: 'x' }, { version: 2 }],
  ]) {
    insertRow(table, row);
    assert.throws(() => insertRow(table, row), /UNIQUE/, table);
    insertRow(table, { ...row, ...other });
  }
});
