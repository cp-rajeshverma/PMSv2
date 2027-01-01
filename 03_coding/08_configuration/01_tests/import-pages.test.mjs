// An import after a change on a page (BR-CFG-22): the five cases, decisions, questions with their template, and open drafts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previewText } from '../02_code/sia/server/service.mjs';
import { libraryPagesOf, newRule, pack, REASON, visionIn } from './library-place.mjs';

const scope = (text) => (one) => {
  one.scope = text;
};
const scopeOf = async ({ read, good }) => (await good(read())).data.content.scope;
const ofFile = (text) => (library) => scope(text)(pack(library));
const last = (rows, code) => rows('library_item').find((row) => row.kind === 'pack' && row.code === code);

test('BR-CFG-22, RULE-CFG-49: what only a page changed stays, and what only the file changed is imported', async (t) => {
  const place = await libraryPagesOf(t);
  const { change, delivered, rows } = place;
  await change(scope('From a page'));
  const service = delivered((library) => scope('From the file')(pack(library, 'togaf')));
  const preview = previewText(service.previewLibrary());
  assert.match(preview, /Changed on a page {3}Pack DPDP +stays/);
  const { changes, toDecide } = service.importLibrary({ reason: REASON });
  assert.deepEqual([changes.changed.map(({ item }) => item.code), toDecide], [['togaf'], []]);
  assert.equal(await scopeOf(place), 'From a page');
  assert.equal(last(rows, 'dpdp').revision, 2);
  // The next file without a change of this pack leaves it alone again.
  delivered((library) => scope('From the file')(pack(library, 'togaf'))).importLibrary({ reason: REASON });
  assert.equal(await scopeOf(place), 'From a page');
});

test('BR-CFG-22, RULE-CFG-49: when both changed it, the import stops and names it until somebody decides, and asks only once', async (t) => {
  const place = await libraryPagesOf(t);
  const { change, delivered, everything, entriesOf, rows } = place;
  await change(scope('From a page'));
  const both = ofFile('From the file');
  const before = everything();
  const service = delivered(both);
  assert.match(
    previewText(service.previewLibrary()),
    /To decide +pack\/dpdp +a page and the file changed it: --keep pack\/dpdp or --take pack\/dpdp/,
  );
  assert.throws(() => service.importLibrary({ reason: REASON }), /pack\/dpdp: a page and the file changed it/);
  for (const wrong of [{ keep: ['pack/togaf'] }, { keep: ['pack/dpdp'], take: ['pack/dpdp'] }])
    assert.throws(() => service.importLibrary({ reason: REASON, ...wrong }), /nothing to decide|only once/);
  assert.equal(everything(), before);
  service.importLibrary({ reason: REASON, keep: ['pack/dpdp'] });
  assert.deepEqual([await scopeOf(place), last(rows, 'dpdp').revision], ['From a page', 2]);
  assert.deepEqual(entriesOf('library_import').at(-1).changed.at(-1), ['Kept from a page', '', 'pack/dpdp']);
  // The same file again is no new question. Another one is.
  assert.deepEqual(delivered(both).importLibrary({ reason: REASON }).toDecide, []);
  const next = delivered(ofFile('Once more'));
  next.importLibrary({ reason: REASON, take: ['pack/dpdp'] });
  assert.deepEqual([await scopeOf(place), last(rows, 'dpdp').revision], ['Once more', 3]);
  assert.ok(rows('library_item_revision').some(({ content }) => content.includes('From a page'))); // the history has it
  // From now on the file is in use, so its next change is imported by itself.
  delivered(ofFile('By itself')).importLibrary({ reason: REASON });
  assert.equal(await scopeOf(place), 'By itself');
});

test('RULE-CFG-49: when the file brings what the page has already, nothing changes and nothing is asked', async (t) => {
  const place = await libraryPagesOf(t);
  await place.change(scope('The same'));
  const service = place.delivered(ofFile('The same'));
  const { changes, toDecide } = service.importLibrary({ reason: REASON });
  assert.deepEqual([changes.changed, toDecide, last(place.rows, 'dpdp').revision], [[], [], 2]);
  const { file_hash: ofLastFile } = last(place.rows, 'dpdp');
  assert.equal(ofLastFile, place.rows('library_item_revision').at(-1).content_hash);
});

test('RULE-CFG-49, RULE-CFG-16: "no longer offered" is compared in the same way', async (t) => {
  const { offer, good, delivered, rows } = await libraryPagesOf(t);
  const isOffered = (code = 'dpdp') => last(rows, code).is_offered;
  await good(offer({ version: 1, offered: false, reason: REASON }));
  delivered(() => {}).importLibrary({ reason: REASON });
  assert.equal(isOffered(), 0); // only the page said it
  const both = (library) => {
    pack(library).offered = false;
    pack(library, 'togaf').offered = false;
  };
  delivered(both).importLibrary({ reason: REASON });
  assert.deepEqual([isOffered(), isOffered('togaf')], [0, 0]);
  delivered(() => {}).importLibrary({ reason: REASON });
  assert.deepEqual([isOffered(), isOffered('togaf')], [1, 1]); // the file offers both again
});

test('RULE-CFG-49: what stays from a page and what the file brings have to fit together', async (t) => {
  const { change, delivered, everything } = await libraryPagesOf(t);
  await change((content) => content.rules.push(newRule('NEW-01')));
  const before = everything();
  const service = delivered((library) => pack(library, 'togaf').rules.push(newRule('NEW-01')));
  assert.throws(() => service.importLibrary({ reason: REASON }), /Rule NEW-01: the id is there twice/);
  assert.equal(everything(), before);
});

test('RULE-CFG-49, RULE-CFG-11: a pack that was made on a page is not missed in the file, and one with the same id is a question', async (t) => {
  const { add, draft, use, good, delivered, rows, library, read } = await libraryPagesOf(t);
  const made = { id: 'house', short_name: 'House' };
  const fill = (content) => {
    Object.assign(content, {
      name: 'House',
      standard: 'Ours',
      scope: 'Anybody',
      reason: 'None',
      for_any_project: true,
    });
    content.rules = [newRule('HOUSE-01')];
  };
  await good(add(made));
  const ofSameId = (one) =>
    one.packs.push({
      ...structuredClone(pack(one, 'togaf')),
      id: 'house',
      short_name: 'H2',
      rules: [newRule('HTWO-01')],
    });
  // Only a draft yet.
  const early = delivered(ofSameId);
  assert.deepEqual(early.previewLibrary().toDecide, ['pack/house']);
  await draft(fill, { id: 'house' });
  await good(use({ version: 2, reason: REASON }, { id: 'house' }));
  delivered(() => {}).importLibrary({ reason: REASON }); // without it
  assert.ok(library.current().packs.some(({ id, offered }) => id === 'house' && offered));
  const service = delivered(ofSameId);
  assert.throws(() => service.importLibrary({ reason: REASON }), /pack\/house: a page and the file changed it/);
  service.importLibrary({ reason: REASON, take: ['pack/house'] });
  const { data } = await good(read('house'));
  assert.deepEqual([data.revision, data.content.short_name], ['r0.2', 'H2']);
  assert.notEqual(last(rows, 'house').file_hash, null);
  assert.throws(
    () => delivered(() => {}).importLibrary({ reason: REASON }),
    /Pack house: is not in the files any more/,
  ); // from now on it is one from a file
});

test('RULE-CFG-49: a pack that is only a draft can stay one, or is taken from the file', async (t) => {
  for (const decision of ['keep', 'take']) {
    const { add, good, delivered, read, library } = await libraryPagesOf(t);
    await good(add({ id: 'house', short_name: 'House' }));
    const service = delivered((one) =>
      one.packs.push({
        ...structuredClone(pack(one, 'togaf')),
        id: 'house',
        short_name: 'H2',
        rules: [newRule('HTWO-01')],
      }),
    );
    service.importLibrary({ reason: REASON, [decision]: ['pack/house'] });
    const { data, can } = await good(read('house'));
    assert.deepEqual([data.revision, data.draft.content.short_name], [decision === 'keep' ? null : 'r0.1', 'House']);
    if (decision === 'take') assert.match(can.use.why, /newer/);
    assert.deepEqual(library.lostRows(), []);
  }
});

test('RULE-CFG-49, RULE-CFG-45: an open draft stays, and is put into use only after the person has seen the newer text', async (t) => {
  const { draft, delivered, read, use, put, good, refused } = await libraryPagesOf(t);
  await draft(scope('From a page'));
  delivered(ofFile('From the file')).importLibrary({ reason: REASON });
  const { data, can } = await good(read());
  assert.deepEqual(
    [data.revision, data.draft.begun_from, data.content.scope, data.draft.content.scope],
    ['r0.2', 'r0.1', 'From the file', 'From a page'],
  );
  assert.match(can.use.why, /^The pack is r0\.2 now, which is newer/);
  assert.deepEqual((await refused(() => use({ version: 1, reason: REASON }))).slice(0, 2), [409, 'newer_revision']);
  const body = { seen: 1, begun_from: 'r0.1', content: { ...data.draft.content, name: 'Name' } };
  const saved = await good(put(body)); // it can be saved, and still has to look at both
  assert.equal(saved.data.draft.begun_from, 'r0.1');
  await good(put({ ...body, seen: 2, begun_from: 'r0.2' }));
  assert.equal((await refused(() => put({ ...body, seen: 3 })))[1], 'RULE-CFG-44'); // never back
  for (const begun_from of ['r0.9', null])
    assert.equal((await refused(() => put({ ...body, seen: 3, begun_from })))[0], 422);
  assert.equal((await good(use({ version: 3, reason: REASON }))).data.revision, 'r0.3');
});

test('RULE-CFG-49, BR-CFG-20: questions and their template are decided together, and a file with other questions moves the revision', async (t) => {
  const { changeTemplate, draftTemplate, delivered, template, good, rows } = await libraryPagesOf(t);
  const textOf = ({ data }) => data.content.questions[0].text;
  const edit = (text) => (library) => {
    library.question_sets[0].steps[0].questions[0].text = text;
  };
  const first = delivered(edit('From the file?'));
  assert.match(previewText(first.previewLibrary()), /Template Vision +r0\.1 -> r0\.2\n +with its questions/);
  first.importLibrary({ reason: REASON });
  let now = await good(template());
  assert.deepEqual([now.data.revision, textOf(now)], ['r0.2', 'From the file?']);
  await changeTemplate((content) => {
    content.questions[0].text = 'From a page?';
  });
  await draftTemplate((content) => {
    content.chunks[0].instructions = 'Waiting.';
  });
  const service = delivered((library) => {
    edit('Once more?')(library);
    visionIn(library).chunks[0].instructions = 'From the file.';
  });
  assert.deepEqual(service.previewLibrary().toDecide, ['template/vision']);
  service.importLibrary({ reason: REASON, take: ['template/vision'] });
  now = await good(template());
  assert.deepEqual(
    [now.data.revision, textOf(now), now.data.content.chunks[0].instructions, now.data.draft.begun_from],
    ['r0.4', 'Once more?', 'From the file.', 'r0.3'],
  );
  assert.equal(rows('library_item').find(({ kind }) => kind === 'question_set').revision, 4);
});

test('RULE-CFG-49: a decision about the questions counts for the template too, also when only the file changed that', async (t) => {
  const { changeTemplate, delivered, template, good } = await libraryPagesOf(t);
  await changeTemplate((content) => {
    content.questions[0].text = 'From a page?';
  });
  const before = (await good(template())).data.content;
  const service = delivered((library) => {
    library.question_sets[0].steps[0].questions[0].text = 'From the file?';
    visionIn(library).chunks[0].instructions = 'From the file.';
  });
  service.importLibrary({ reason: REASON, keep: ['template/vision'] });
  assert.deepEqual((await good(template())).data.content, before);
});

test('RULE-CFG-49, RULE-CFG-44: a pack that is only a draft is asked for once, can still be saved, and comes from the file when it is discarded', async (t) => {
  const { add, good, delivered, read, put, drop } = await libraryPagesOf(t);
  await good(add({ id: 'house', short_name: 'House' }));
  const same = (one) =>
    one.packs.push({
      ...structuredClone(pack(one, 'togaf')),
      ...{ id: 'house', short_name: 'H2', rules: [newRule('HTWO-01')] },
    });
  const where = { id: 'house' };
  delivered(same).importLibrary({ reason: REASON, keep: ['pack/house'] });
  assert.deepEqual(delivered(same).importLibrary({ reason: REASON }).toDecide, []);
  assert.equal((await good(read('house'))).data.revision, null);
  const other = (one) => {
    same(one);
    pack(one, 'house').name = 'Another';
  };
  delivered(other).importLibrary({ reason: REASON, take: ['pack/house'] });
  const { data } = await good(read('house'));
  assert.equal(data.revision, 'r0.1');
  const saved = await good(put({ seen: 1, begun_from: null, content: data.draft.content }, where));
  assert.deepEqual([saved.data.draft.begun_from, saved.can.use.ok], [null, false]);
  await good(drop(2, where));
  // One that was discarded is no question: nobody wants it any more.
  await good(add({ id: 'yard', short_name: 'Yard' }));
  await good(drop(1, { id: 'yard' }));
  delivered((one) => {
    other(one);
    one.packs.push({
      ...structuredClone(pack(one, 'togaf')),
      id: 'yard',
      short_name: 'Y',
      rules: [newRule('YARD-01')],
    });
  }).importLibrary({ reason: REASON });
  assert.equal((await good(read('yard'))).data.revision, 'r0.1');
});

test('S04-2: a draft, a file or an item that points to nothing is found in the night', async (t) => {
  const { draft, attach, good, library, database, add } = await libraryPagesOf(t);
  await draft(scope('Another'));
  await good(attach({ version: 1, name: 'a.pdf' }));
  await good(add({ id: 'house', short_name: 'House' }));
  assert.deepEqual(library.lostRows(), []);
  database.housekeeping((transaction) => {
    transaction.run(
      'UPDATE library_draft SET begun_from = 999, item_id = 998, changed_by = 997 WHERE begun_from IS NOT NULL',
    );
    transaction.run('UPDATE library_file SET revision_id = 999');
    transaction.run("DELETE FROM library_draft WHERE item_id = (SELECT id FROM library_item WHERE code = 'house')");
  });
  assert.deepEqual(
    library.lostRows().map(({ table, column, rows }) => [table, column, rows]),
    [
      ['library_draft', 'changed_by', 1],
      ['library_draft', 'begun_from', 1],
      ['library_draft', 'item_id', 1],
      ['library_file', 'revision_id', 1],
      ['library_item', 'draft', 1],
    ],
  );
});
