// Compliance packs on pages, through the API: drafts, putting into use, confirming, offering, the certified PDF, and who may do it.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { installation } from '../../00_foundation/01_tests/installation.mjs';
import { daysBefore, findScripts } from '../../00_foundation/02_code/packages/database.mjs';
import { insert } from '../../04_user-access/01_tests/place.mjs';
import { libraryService } from '../02_code/sia/server/service.mjs';
import { libraryPagesOf, meera, newRule, PDF, paul, REASON, rajesh, tom } from './library-place.mjs';

const dayOf = (now, days = 0) => daysBefore(now(), days).toISOString().slice(0, 10);
const placesOf = ({ data }) => data.draft.mistakes.map(({ place, text }) => `${place}: ${text}`);

test('BR-CFG-18, CFG-03: the list has every pack by its short name, with its state and the projects of this person', async (t) => {
  const { list, good, draft, choosePacks } = await libraryPagesOf(t);
  choosePacks('dpdp', 'togaf');
  await draft((content) => {
    content.scope = 'Another';
  });
  const { data, can } = await good(list());
  assert.deepEqual(
    data.map(({ short_name: name }) => name),
    data.map(({ short_name: name }) => name).toSorted(new Intl.Collator('en', { numeric: true }).compare),
  );
  const { rules, ...dpdp } = data.find(({ id }) => id === 'dpdp');
  assert.ok(rules > 0);
  assert.deepEqual(dpdp, {
    ...{ id: 'dpdp', short_name: 'DPDP', name: 'DPDP Act (India)', revision: 'r0.1', confirmed: null, offered: true },
    ...{ only_project: false, file: null, has_draft: true, projects: 1 },
  });
  assert.deepEqual(can, { add: { ok: true } });
  // Somebody who only reads does not learn that a change is waiting.
  const reader = await good(list({ by: paul }));
  assert.ok(reader.data.every(({ has_draft: has }) => !has));
  assert.equal(reader.can.add.ok, false);
});

test('RULE-CFG-44, BR-CFG-21: a draft can be saved with mistakes, which are named in plain words, and nothing uses it', async (t) => {
  const { draft, read, good, library, entriesOf, rows } = await libraryPagesOf(t);
  const before = library.current();
  const saved = await draft((content) => {
    Object.assign(content, { name: '', scope: 'x'.repeat(301) });
    content.rules[0].stages = [];
    content.rules[1].id = content.rules[2].id;
    content.rules.push(newRule('ISO27001-01', { text: '' }), newRule('dpdp-7'.toUpperCase()));
    content.data_types = [];
    content.domains = ['not-there'];
  });
  assert.deepEqual(placesOf(saved), [
    'Name: Enter a name.',
    'For whom: "For whom" has more than 300 characters.',
    'Rule DPDP-01: It names no stage.',
    'Rule ISO27001-01: Enter what has to be true.',
    'Rule DPDP-7: The id has to look like DPDP-07.',
    'Rule DPDP-03: This id is there twice.',
    'Rule ISO27001-01: This id belongs to the pack iso-27001. Take a new one.',
    'Domains: "not-there" does not exist.',
  ]);
  assert.deepEqual(saved.can.use, { ok: false, why: 'Correct 8 mistakes first.' });
  assert.deepEqual([saved.data.version, saved.data.revision, saved.data.draft.version], [1, 'r0.1', 1]);
  assert.deepEqual(library.current(), before);
  assert.deepEqual(entriesOf('library_draft_save'), [
    { text: 'saved a draft of the pack DPDP', reason: '', changed: [], by: meera },
  ]);
  assert.equal(rows('library_draft').length, 1);
  // Everybody who may change the pack works on the same one. Who only reads does not see it.
  const other = await good(read('dpdp', '', { by: tom }));
  assert.equal(other.data.draft.saved.by, 'Meera Shah');
  const reader = await good(read('dpdp', '', { by: paul }));
  assert.deepEqual([reader.data.draft, reader.can.change.ok], [null, false]);
});

test('RULE-CFG-44: what is pasted from a document becomes one line, and a repeated save is done only once', async (t) => {
  const { read, put, good, rows, entriesOf } = await libraryPagesOf(t);
  const { data } = await good(read());
  const content = { ...data.content, scope: '  Two\r\nlines \u00a0 here ' };
  const body = { seen: null, begun_from: 'r0.1', content };
  const first = await good(put(body));
  assert.equal(first.data.draft.content.scope, 'Two lines here');
  const before = rows('library_draft');
  assert.deepEqual(await good(put(body)), first); // the answer to the first one was lost
  assert.deepEqual([rows('library_draft'), entriesOf('library_draft_save').length], [before, 1]);
});

test('RULE-CFG-44, AD-9: a draft that somebody else saved, used or discarded is never overwritten', async (t) => {
  const { draft, put, read, good, refused, use, drop } = await libraryPagesOf(t);
  await draft((content) => {
    content.scope = 'One';
  });
  const { data } = await good(read());
  const body = (scope, seen = 1) => ({ seen, begun_from: 'r0.1', content: { ...data.content, scope } });
  await good(put(body('Two'), { by: tom }));
  const CHANGED = [409, 'changed', 'Tom Berg changed this in the meantime, so nothing was saved.', undefined];
  assert.deepEqual(await refused(() => put(body('Three'))), CHANGED);
  assert.deepEqual(await refused(() => put(body('Three', null))), CHANGED);
  assert.deepEqual(await refused(() => use({ version: 1, reason: REASON })), CHANGED);
  assert.deepEqual(await refused(() => drop(1)), CHANGED);
  await good(drop(2, { by: tom }));
  const [status, code, message] = await refused(() => put(body('Three', 2)));
  assert.deepEqual([status, code], [409, 'changed']);
  assert.match(message, /put into use or discarded in the meantime/);
  assert.equal((await refused(() => drop(2)))[0], 404);
});

test('RULE-CFG-44, AD-9: a page with an earlier draft never uses, saves or discards the next one of a colleague', async (t) => {
  const { draft, use, put, drop, good, refused, read, add, rows } = await libraryPagesOf(t);
  const scope = (text) => (content) => {
    content.scope = text;
  };
  const { data } = await draft(scope('Of Meera'));
  const seen = data.draft.version;
  const acts = [
    () => use({ version: seen, reason: REASON }),
    () => put({ seen, begun_from: 'r0.1', content: data.draft.content }),
    () => drop(seen),
  ];
  // Once after it was put into use, and once after it was discarded.
  await good(use({ version: seen, reason: REASON }));
  const second = await draft(scope('Of Tom'), { by: tom });
  for (const act of acts) assert.deepEqual((await refused(act)).slice(0, 2), [409, 'changed']);
  await good(drop(second.data.draft.version));
  await draft(scope('Of Tom again'), { by: tom });
  for (const act of acts) assert.deepEqual((await refused(act)).slice(0, 2), [409, 'changed']);
  assert.equal((await good(read())).data.draft.content.scope, 'Of Tom again');
  // Also when the whole pack was discarded, and somebody begins one with the same id.
  const house = { id: 'house', short_name: 'House' };
  const first = (await good(add(house))).data.draft.version;
  await good(drop(first, { id: 'house' }));
  const again = (await good(add(house, { by: tom }))).data.draft.version;
  assert.ok(again > first);
  assert.equal((await refused(() => drop(first, { id: 'house' })))[0], 409);
  assert.equal(rows('library_item').filter(({ code }) => code === 'house').length, 1);
});

test('BR-CFG-18, S05-2: the titles of projects are only for those who may see them', async (t) => {
  const { read, list, good, choosePacks } = await libraryPagesOf(t);
  choosePacks('dpdp'); // SDC
  const usedBy = async (by) => [
    (await good(read('dpdp', '', { by }))).data.projects.length,
    (await good(list({ by }))).data.find(({ id }) => id === 'dpdp').projects,
  ];
  assert.deepEqual(
    [await usedBy(meera), await usedBy(rajesh)],
    [
      [1, 1],
      [1, 1],
    ],
  );
  // Somebody with a role only in another project.
  const other = await libraryPagesOf(t, { onlyInOther: true });
  other.choosePacks('dpdp');
  const seen = await other.good(other.read('dpdp', '', { by: paul }));
  assert.deepEqual(seen.data.projects, []);
  assert.equal((await other.good(other.list({ by: paul }))).data.find(({ id }) => id === 'dpdp').projects, 0);
});

test('RULE-CFG-45, BR-CFG-18: putting into use needs a reason and a difference, and counts at once as the next revision', async (t) => {
  const { draft, use, good, refused, library, entriesOf, rows, choosePacks } = await libraryPagesOf(t);
  choosePacks('dpdp');
  await draft();
  assert.deepEqual(await refused(() => use({ version: 1, reason: REASON })), [
    422,
    'RULE-CFG-45',
    'Nothing has changed.',
    undefined,
  ]);
  await draft((content) => {
    content.rules[0].text = 'A new text.';
    content.rules.splice(1, 1);
    content.rules.push(newRule('DPDP-99', { stages: [3, 2] }));
  });
  for (const reason of [' ', '\n'])
    assert.deepEqual((await refused(() => use({ version: 2, reason }))).slice(0, 3), [
      422,
      'RULE-CFG-45',
      'Enter a reason.',
    ]);
  assert.equal((await refused(() => use({ version: 2, reason: REASON }, { by: rajesh })))[0], 403);
  const mark = library.current().packs.find(({ id }) => id === 'dpdp').mark;
  const { data, can } = await good(use({ version: 2, reason: 'Two\nlines' }));
  assert.deepEqual([data.version, data.revision, data.draft, can.use.why], [2, 'r0.2', null, 'Nothing has changed.']);
  assert.deepEqual(
    data.revisions.map(({ revision, saved }) => [revision, saved.by]),
    [
      ['r0.2', 'Meera Shah'],
      ['r0.1', null],
    ],
  );
  const now = library.current().packs.find(({ id }) => id === 'dpdp');
  assert.equal(now.revision, 'r0.2');
  assert.notEqual(now.mark, mark);
  const [pack] = library.rulesFor(null, ['dpdp'], { stage: 2, artifact: 'brd' });
  assert.equal(pack.rules.at(-1).id, 'DPDP-99');
  assert.deepEqual(entriesOf('library_use'), [
    {
      ...{ text: 'put the pack DPDP r0.2 into use', reason: 'Two lines', by: meera },
      changed: [
        ['Revision', 'r0.1', 'r0.2'],
        ['New rules', '', 'DPDP-99'],
        ['Changed rules', '', 'DPDP-01'],
        ['Removed rules', 'DPDP-02', ''],
      ],
    },
  ]);
  const last = rows('library_item_revision').at(-1);
  assert.deepEqual([last.import_id, last.created_by], [null, meera]);
});

test('RULE-CFG-45, S03-5: a repeated request puts a draft into use only once', async (t) => {
  const { draft, use, good, rows } = await libraryPagesOf(t);
  await draft((content) => {
    content.scope = 'Another';
  });
  const key = 'key-of-putting-into-use';
  const first = await good(use({ version: 1, reason: REASON }, { key }));
  const before = rows('library_item_revision').length;
  assert.deepEqual(await good(use({ version: 1, reason: REASON }, { key })), first);
  assert.equal(rows('library_item_revision').length, before);
});

test('BR-CFG-04, RULE-CFG-47: an earlier revision can be read, and the id of a removed rule is never used again', async (t) => {
  const { change, draft, read, good, refused } = await libraryPagesOf(t);
  await change((content) => content.rules.pop());
  const { data, can } = await good(read('dpdp', '?revision=r0.1'));
  const gone = data.content.rules.at(-1);
  assert.deepEqual([data.revision, can.change.ok, can.use.ok, data.draft], ['r0.1', false, false, null]);
  const saved = await draft((content) => content.rules.push(gone));
  assert.deepEqual(placesOf(saved), [`Rule ${gone.id}: This id was used for another rule before. Take a new one.`]);
  assert.equal((await refused(() => read('dpdp', '?revision=r0.9')))[0], 404);
});

test('BR-CFG-18, RULE-CFG-51: a new pack is a draft that nobody can choose, and its id is free again when it is discarded', async (t) => {
  const { add, read, list, good, refused, drop, library, draft, use, rows } = await libraryPagesOf(t);
  const ids = () => library.current().packs.map(({ id }) => id);
  const before = ids();
  const body = { id: 'eu-ai-act', short_name: 'EU AI Act' };
  const { data, can } = await good(add(body));
  assert.deepEqual([data.revision, data.content, data.draft.version, can.use.ok], [null, null, 1, false]);
  assert.ok(placesOf({ data }).includes('Rules: A pack needs at least one rule.'));
  assert.ok(placesOf({ data }).includes('Suggested for: Choose domains or kinds of data, or "For any project".'));
  assert.deepEqual(ids(), before);
  assert.deepEqual(library.lostRows(), []);
  for (const id of ['eu-ai-act', 'dpdp'])
    assert.deepEqual(await refused(() => add({ ...body, id })), [
      422,
      'RULE-CFG-51',
      'This id is not free. Take another one.',
      { id: 'This id is not free. Take another one.' },
    ]);
  assert.equal(
    (await refused(() => add({ id: 'other', short_name: '--' })))[3].short_name.slice(0, 18),
    'Enter a short name',
  );
  // Nobody else sees it.
  assert.equal((await refused(() => read('eu-ai-act', '', { by: paul })))[0], 404);
  assert.ok(!(await good(list({ by: paul }))).data.some(({ id }) => id === 'eu-ai-act'));
  assert.deepEqual((await good(drop(1, { id: 'eu-ai-act' }))).data, { id: 'eu-ai-act', item_is_gone: true });
  assert.equal(rows('library_item').find(({ code }) => code === 'eu-ai-act').is_active, 0);
  assert.ok(!(await good(list())).data.some(({ id }) => id === 'eu-ai-act'));
  assert.deepEqual(library.lostRows(), []);

  await good(add(body));
  await draft(
    (content) => {
      Object.assign(content, {
        name: 'AI Act',
        standard: 'Of 2024',
        scope: 'Anybody',
        reason: 'None',
        for_any_project: true,
      });
      content.rules = [newRule('AIA-01')];
    },
    { id: 'eu-ai-act' },
  );
  const used = await good(use({ version: 3, reason: REASON }, { id: 'eu-ai-act' }));
  assert.equal(used.data.revision, 'r0.1');
  assert.deepEqual(ids(), [...before, 'eu-ai-act']);
});

test('RULE-CFG-46, RULE-CFG-05: a confirmation names a position and a date, and ends with a changed text', async (t) => {
  const { confirm, draft, use, good, refused, now, change, entriesOf, read } = await libraryPagesOf(t);
  const body = { version: 1, by: 'Data protection officer', on: dayOf(now, 2) };
  assert.equal(
    (await refused(() => confirm({ ...body, by: '--' })))[3].by,
    'Enter the position of the expert, not a name.',
  );
  assert.match((await refused(() => confirm({ ...body, on: dayOf(now, -3) })))[3].on, /is in the future\.$/);
  assert.match((await refused(() => confirm({ ...body, on: '2026-02-30' })))[3].on, /is no date\.$/);
  await draft((content) => {
    content.reason = 'Another reason';
  });
  assert.match((await refused(() => confirm(body)))[2], /^A change is waiting/);
  // Another reason is no other text, so the confirmation would stay.
  await good(use({ version: 1, reason: REASON }));
  assert.equal((await refused(() => confirm(body)))[0], 409); // it is another version now
  const { data } = await good(confirm({ ...body, version: 2 }));
  assert.deepEqual([data.revision, data.confirmed], ['r0.3', { by: body.by, on: body.on }]);
  assert.match((await refused(() => confirm({ ...body, version: 3 })))[2], /recorded already/);
  assert.deepEqual(entriesOf('library_confirm')[0].changed, [
    ['Revision', 'r0.2', 'r0.3'],
    ['Confirmed', '', `${body.by}, ${body.on}`],
  ]);
  const same = await change((content) => {
    content.name = 'Another name';
  });
  assert.deepEqual(same.data.confirmed, data.confirmed);
  const waiting = await draft((content) => {
    content.rules[0].text = 'Another text.';
  });
  assert.equal(waiting.data.draft.ends_confirmation, true);
  const { data: after } = await good(use({ version: waiting.data.draft.version, reason: REASON }));
  assert.equal(after.confirmed, null);
  // The date of the earlier text cannot belong to this one.
  assert.match((await refused(() => confirm({ ...body, version: after.version })))[3].on, /needs a later date/);
  const again = await good(confirm({ ...body, version: after.version, on: dayOf(now, 1) }));
  assert.equal(again.data.confirmed.on, dayOf(now, 1));
  assert.equal((await good(read('dpdp', '?revision=r0.3'))).data.confirmed.on, body.on);
});

test('RULE-CFG-16, CFG-06: a pack can be offered no longer and again, with a reason and without a new revision', async (t) => {
  const { offer, good, refused, library, entriesOf, rows } = await libraryPagesOf(t);
  const isOffered = () => library.current().packs.find(({ id }) => id === 'dpdp').offered;
  assert.equal((await refused(() => offer({ version: 1, offered: false, reason: ' ' })))[3].reason, 'Enter a reason.');
  assert.match((await refused(() => offer({ version: 1, offered: true, reason: REASON })))[2], /offered already/);
  const body = { version: 1, offered: false, reason: REASON };
  const { data } = await good(offer(body));
  assert.deepEqual([data.offered, data.version, data.revision, isOffered()], [false, 2, 'r0.1', false]);
  assert.deepEqual((await good(offer(body))).data, data); // a lost answer
  assert.equal(entriesOf('library_offer').length, 1);
  assert.equal((await refused(() => offer(body, { by: tom })))[0], 409);
  await good(offer({ version: 2, offered: true, reason: REASON }));
  assert.equal(isOffered(), true);
  assert.equal(rows('library_item_revision').filter(({ created_by: by }) => by !== null).length, 0);
});

test('RULE-CFG-48, BR-CFG-19: the file comes back as it was, stays with its revision, and cannot be exchanged', async (t) => {
  const { attach, pdf, good, refused, change, read, list, entriesOf } = await libraryPagesOf(t);
  const { data } = await good(attach({ version: 1, name: 'dpdp checklist.pdf' }));
  const { added, ...file } = data.file;
  assert.deepEqual(file, { name: 'dpdp checklist.pdf', bytes: PDF.length, revision: 'r0.1' });
  assert.equal(added.by, 'Meera Shah');
  const back = Buffer.from((await good(pdf('r0.1', { by: paul }))).data.content, 'base64');
  assert.ok(back.equals(PDF));
  assert.match((await refused(() => attach({ version: 2, name: 'other.pdf' })))[2], /has its file already/);
  assert.equal(entriesOf('library_file_add').length, 1);
  const later = await change((content) => {
    content.scope = 'Another';
  });
  assert.deepEqual([later.data.revision, later.data.file.revision], ['r0.2', 'r0.1']);
  assert.deepEqual(
    later.data.revisions.map(({ has_file: has }) => has),
    [false, true],
  );
  assert.equal((await good(list())).data.find(({ id }) => id === 'dpdp').file.revision, 'r0.1');
  assert.equal((await refused(() => pdf('r0.2')))[0], 404);
  const second = await good(attach({ version: later.data.version, name: 'second.pdf' }));
  assert.equal(second.data.file.revision, 'r0.2');
  assert.equal((await good(read('dpdp', '?revision=r0.1'))).data.file.name, 'dpdp checklist.pdf');
});

test('RULE-CFG-48: only a complete PDF of at most 10 MB with a plain name is added', async (t) => {
  const { attach, pdf, good, refused, go } = await libraryPagesOf(t);
  const form = { version: 1, name: 'a.pdf' };
  for (const name of ['a.exe', '../a.pdf', 'C:\\a.pdf', '.pdf', 'a\u202efdp.pdf', ' .pdf'])
    assert.match((await refused(() => attach({ ...form, name })))[3].name, /has to end with \.pdf/, name);
  assert.equal(
    (await refused(() => attach({ ...form, content: Buffer.from('<html>no PDF') })))[2],
    'This file is no PDF.',
  );
  const raw = (content) => go('POST', '/packs/dpdp/pdf', { by: meera, body: { ...form, content } });
  assert.equal(
    (await refused(() => raw('JVBERi0xLjcK=')))[3].content,
    'The file did not arrive completely. Choose it again.',
  );
  const large = Buffer.alloc(10_000_000, 1);
  PDF.copy(large);
  assert.ok(
    [400, 422].includes(
      (await refused(() => attach({ ...form, content: Buffer.concat([large, Buffer.from('x')]) })))[0],
    ),
  );
  await good(attach({ ...form, content: large }));
  const hash = (content) => createHash('sha256').update(content).digest('hex');
  assert.equal(hash(Buffer.from((await good(pdf())).data.content, 'base64')), hash(large));
});

/** One for each action of the pages, in this order. A new action without one here fails the test. */
const TRIES = {
  library_draft_save: ({ draft }) => draft(other),
  library_draft_discard: ({ drop }) => drop(1),
  library_use: async ({ draft, use }) => {
    const { data } = await draft(other);
    return use({ version: data.draft.version, reason: REASON });
  },
  library_confirm: ({ confirm, now }) => confirm({ version: 2, by: 'Officer', on: dayOf(now) }),
  library_offer: ({ offer }) => offer({ version: 3, offered: false, reason: REASON }),
  library_file_add: ({ attach }) => attach({ version: 4, name: 'a.pdf' }),
};
const other = (content) => {
  content.scope = 'Another';
};

test('BR-ACT-01, BR-CFG-18: each change on a page has a declared action, and gives an entry that never goes to RAM', async (t) => {
  const place = await libraryPagesOf(t);
  const declared = [];
  const nothing = { declareFeatures() {}, rolesInProject: [] };
  libraryService({
    access: nothing,
    activity: { declare: (list) => declared.push(...list.map(({ action }) => action)) },
  });
  // Those of one project are in own-packs.test.mjs.
  assert.deepEqual(
    declared.slice(2).filter((action) => !action.startsWith('library_project_')),
    Object.keys(TRIES),
  );
  for (const [action, act] of Object.entries(TRIES)) {
    const { status = 200, body } = await act(place);
    assert.ok(status < 300, JSON.stringify(body));
    const entry = place.rows('activity').at(-1);
    assert.deepEqual([entry.action, entry.area, entry.ram_type, entry.project_id], [action, 'platform', null, null]);
  }
});

test('S04-6, S08-3: an installation that runs already gets the tables, and everything in it counts as coming from a file', async (t) => {
  const at = installation(t);
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const isNew = ({ module, number }) => module === '08_configuration' && number === 3;
  const before = await at.open({ scripts: scripts.filter((one) => !isNew(one)) });
  const AT = { created_at: '2026-12-27T09:00:00Z', changed_at: '2026-12-27T09:00:00Z' };
  before.housekeeping((transaction) => {
    const item = { org_id: 1, kind: 'pack', code: 'dpdp', revision: 2, sort_order: 1, is_offered: 0, ...AT };
    insert(transaction, 'library_item', item);
    for (const number of [1, 2])
      insert(transaction, 'library_item_revision', {
        org_id: 1,
        item_id: 1,
        number,
        content: '{}',
        content_hash: `hash ${number}`,
        ...AT,
      });
  });
  before.close();
  const database = await at.open();
  assert.equal(at.backups().length, 1);
  const { file_hash: hash, file_is_offered: offered, version } = database.get('SELECT * FROM library_item');
  assert.deepEqual([hash, offered, version], ['hash 2', 0, 1]);
  const again = (project) =>
    database.housekeeping((transaction) =>
      insert(transaction, 'library_item', {
        org_id: 1,
        kind: 'pack',
        code: 'dpdp',
        sort_order: 2,
        project_id: project,
        ...AT,
      }),
    );
  assert.throws(() => again(null), /UNIQUE/);
  again(1);
  again(2); // two projects can have the same id
  assert.throws(() => again(2), /UNIQUE/);
});

test('AD-7: only the route for a file takes more than 1 MB', async (t) => {
  const { add, refused } = await libraryPagesOf(t);
  const [status, , message] = await refused(() => add({ id: 'x', short_name: 'x'.repeat(1_100_000) }));
  assert.deepEqual([status, message], [400, 'The content of this request cannot be read.']);
});

test('RULE-ACC-10, BR-CFG-18: whoever is no platform admin changes nothing, whatever the page says', async (t) => {
  const { put, add, use, confirm, offer, attach, drop, read, good, refused, draft, now } = await libraryPagesOf(t);
  await draft((content) => {
    content.scope = 'Another';
  });
  const { content } = (await good(read())).data;
  for (const by of [rajesh, paul])
    for (const act of [
      () => add({ id: 'x', short_name: 'X' }, { by }),
      () => put({ seen: 1, begun_from: 'r0.1', content }, { by }),
      () => drop(1, { by }),
      () => use({ version: 1, reason: REASON }, { by }),
      () => confirm({ version: 1, by: 'Officer', on: dayOf(now) }, { by }),
      () => offer({ version: 1, offered: false, reason: REASON }, { by }),
      () => attach({ version: 1, name: 'a.pdf' }, { by }),
    ])
      assert.equal((await refused(act))[0], 403);
});
