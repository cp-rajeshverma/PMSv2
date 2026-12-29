// Domains, regions, data types and packs of a project: what can be saved, and what stays. With the real library.
// What an import of another library means for projects is in 08_configuration/01_tests/projects.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, PEOPLE, refusal, siaOf } from './place.mjs';

const { rajesh } = PEOPLE;
const SHOP = {
  title: 'Shop Orders',
  description: 'A web shop.',
  customer: 'AISMITH',
  primary_domain: 'retail',
  secondary_domain: 'banking',
  sub_domains: ['online-store', 'payments'],
  other_sub_domains: 'Gift cards',
  regions: ['eu', 'in'],
  data_types: ['cards', 'personal'],
  packs: ['dpdp', 'gdpr', 'iso-27001'],
  packs_removed: ['wcag'],
};
const LISTS = ['sub_domains', 'regions', 'data_types', 'packs', 'packs_removed'];

/** SDC with everything chosen. */
async function chosen(t, given = SHOP) {
  const place = await siaOf(t);
  place.create(given);
  const { database, entries } = place;
  const revisions = () => database.all('SELECT * FROM project_revision ORDER BY number').map((row) => ({ ...row }));
  /** The ticks of one revision that count, as kind and value. */
  const ticks = (number) =>
    database
      .all(
        `SELECT c.kind, c.value FROM project_choice c JOIN project_revision r ON r.id = c.revision_id
         WHERE r.number = ? AND c.is_active = 1 ORDER BY c.kind, c.value`,
        [number],
      )
      .map(({ kind, value }) => `${kind} ${value}`);
  const rows = (number) =>
    database
      .all(
        'SELECT c.* FROM project_choice c JOIN project_revision r ON r.id = c.revision_id WHERE r.number = ? ORDER BY c.id',
        [number],
      )
      .map((row) => ({ ...row }));
  const profile = () => place.projects.getProject(place.person(PEOPLE.meera), 'SDC').data.profile;
  const changes = () => JSON.parse(entries().at(-1).changed);
  return { ...place, revisions, ticks, rows, profile, changes };
}
/** A refused request changes nothing. */
function refused(place, work) {
  const before = place.all();
  const answer = refusal(work);
  assert.deepEqual(place.all(), before);
  return answer;
}

test('PRJ-03 to PRJ-05: everything that was chosen is saved, found again, and no longer missing', async (t) => {
  const { create, database, person, projects, ticks, profile } = await chosen(t, { code: 'FIRST', title: 'First' });
  const answer = create(SHOP);
  assert.ok(fits(answer), JSON.stringify(fits.errors));
  for (const [name, value] of Object.entries(SHOP)) assert.deepEqual(answer.data.profile[name], value, name);
  assert.deepEqual(answer.data.missing, ['a passed folder check']);
  assert.deepEqual(projects.getProject(person(PEOPLE.meera), 'SDC'), answer);
  assert.deepEqual(profile(), answer.data.profile);
  assert.equal(ticks(1).length, 10);
  const row = database.get("SELECT * FROM project_choice WHERE value = 'dpdp'");
  assert.deepEqual([row.org_id, row.is_active, row.created_by, row.changed_by], [2, 1, 1, 1]);
  assert.deepEqual([row.created_at, row.changed_at], ['2026-12-27T10:00:00Z', '2026-12-27T10:00:00Z']);
});

test('PRJ-10: the list names the primary domain', async (t) => {
  const { create, projects, person } = await chosen(t);
  create({ code: 'NONE', title: 'None yet' });
  const { data } = projects.listProjects(person(PEOPLE.meera), { limit: 100 });
  assert.deepEqual(
    data.map(({ domain }) => domain),
    ['Retail and e-commerce', null],
  );
});

test('S04-2: an id that does not exist is refused, for a new project and for a saved one', async (t) => {
  const place = await chosen(t);
  const text = 'This choice does not exist. Load the page again.';
  const wrong = {
    primary_domain: 'Retail',
    secondary_domain: 'in',
    sub_domains: ['online-store', 'retail'],
    regions: ['eu', 'mars'],
    data_types: ['pack'],
    packs: ['dpdp', 'DPDP'],
    packs_removed: ['retail'],
  };
  for (const [name, value] of Object.entries(wrong)) {
    const expected = [422, 'unknown_choice', { [name]: text }];
    const given = { ...SHOP, [name]: value };
    assert.deepEqual(
      refused(place, () => place.save(given)),
      expected,
    );
    assert.deepEqual(
      refused(place, () => place.create({ ...given, code: 'NEW', title: 'New' })),
      expected,
    );
  }
});

test('the second domain differs from the first', async (t) => {
  const place = await chosen(t);
  const [status, , fields] = refused(place, () => place.save({ ...SHOP, secondary_domain: 'retail' }));
  assert.deepEqual([status, fields], [422, { secondary_domain: 'Choose another domain than the primary one.' }]);
});

test('PRJ-04: a sub-domain belongs to one of the chosen domains', async (t) => {
  const place = await chosen(t);
  const { save, ticks } = place;
  const fieldsOf = (given) => refused(place, () => save({ ...SHOP, ...given }))[2];
  assert.deepEqual(fieldsOf({ secondary_domain: null }), {
    sub_domains: 'Not a part of the chosen domains: Banking and financial services: Payments.',
  });
  assert.deepEqual(Object.keys(fieldsOf({ sub_domains: ['travel-loyalty'] })), ['sub_domains']);
  assert.deepEqual(Object.keys(fieldsOf({ primary_domain: null, secondary_domain: null })), ['sub_domains']);
  save({ ...SHOP, primary_domain: 'banking', secondary_domain: 'retail', sub_domains: ['retail-loyalty', 'cards'] });
  assert.deepEqual(ticks(1).slice(-2), ['sub_domain cards', 'sub_domain retail-loyalty']);
});

test('RULE-CFG-04: "None of these" stands alone, and is an answer', async (t) => {
  const place = await chosen(t);
  const { save } = place;
  assert.deepEqual(Object.keys(refused(place, () => save({ ...SHOP, data_types: ['none', 'personal'] }))[2]), [
    'data_types',
  ]);
  const { data } = save({ ...SHOP, data_types: ['none'] });
  assert.deepEqual([data.profile.data_types, data.missing], [['none'], ['a passed folder check']]);
});

test('RULE-CFG-04: "Other" needs a description, and without "Other" none is kept', async (t) => {
  const { save, ticks, database } = await chosen(t);
  const missing = (given) => save({ ...SHOP, sub_domains: [], ...given }).data.missing;
  const wanted = 'a description of the domain "Other"';
  assert.ok(missing({ primary_domain: 'other' }).includes(wanted));
  assert.ok(missing({ secondary_domain: 'other', other_domain: '  ' }).includes(wanted));
  assert.ok(!missing({ primary_domain: 'other', other_domain: ' Space  travel ' }).includes(wanted));
  assert.equal(database.get('SELECT other_domain FROM project_revision').other_domain, 'Space travel');
  save({ ...SHOP, other_domain: 'Space travel' });
  assert.equal(database.get('SELECT other_domain FROM project_revision').other_domain, '');
  assert.equal(ticks(1).filter((one) => one.startsWith('sub_domain')).length, 2);
});

test('the two texts are checked like the others', async (t) => {
  const place = await chosen(t);
  for (const [name, value] of [
    ['other_domain', '---'],
    ['other_domain', 'A\u200bB'],
    ['other_sub_domains', 'A\nB'],
    ['other_sub_domains', 'x'.repeat(201)],
  ]) {
    const given = { ...SHOP, primary_domain: 'other', sub_domains: [], [name]: value };
    const [status, , fields] = refused(place, () => place.save(given));
    assert.deepEqual([status, Object.keys(fields)], [400, [name]]);
  }
  assert.equal(place.save({ ...SHOP, other_sub_domains: ` ${'𝒜'.repeat(200)} ` }).data.version, 2);
});

test('RULE-PRJ-07, RULE-CFG-17: a pack that a person removed stays removed, also when the request forgets it', async (t) => {
  const { save, profile, ticks } = await chosen(t);
  const { packs_removed: _removed, ...rest } = SHOP;
  save({ ...rest, packs: ['gdpr'] }); // names no removed pack at all
  assert.deepEqual([profile().packs, profile().packs_removed], [['gdpr'], ['dpdp', 'iso-27001', 'wcag']]);
  save({ ...rest, packs: ['gdpr'] }, { as: 'revision' });
  assert.deepEqual(profile().packs_removed, ['dpdp', 'iso-27001', 'wcag']);
  assert.equal(ticks(2).filter((one) => one.startsWith('pack_removed')).length, 3);
  // Only a person takes the decision back, by choosing it again.
  save({ ...rest, packs: ['gdpr', 'wcag'] });
  assert.deepEqual(
    [profile().packs, profile().packs_removed],
    [
      ['gdpr', 'wcag'],
      ['dpdp', 'iso-27001'],
    ],
  );
});

test('a pack in both lists counts as chosen', async (t) => {
  const { create, database } = await siaOf(t);
  const { data } = create({ packs: ['dpdp'], packs_removed: ['dpdp', 'gdpr'] });
  assert.deepEqual([data.profile.packs, data.profile.packs_removed], [['dpdp'], ['gdpr']]);
  assert.equal(database.get("SELECT count(*) AS n FROM project_choice WHERE value = 'dpdp'").n, 1);
});

test('each choice alone is a difference, and the same ones in another order are none', async (t) => {
  const place = await chosen(t);
  const { save, changes, all } = place;
  const before = all();
  const turned = Object.fromEntries(LISTS.map((name) => [name, SHOP[name].toReversed()]));
  assert.equal(save({ ...SHOP, ...turned }).data.version, 1);
  assert.deepEqual(all(), before);
  const steps = [
    [{ regions: ['in'] }, ['Regions', 'India, European Union and EEA', 'India']],
    [
      { data_types: ['personal'] },
      ['Sensitive data', 'Personal data of people, Payment card data', 'Personal data of people'],
    ],
    [
      { sub_domains: [] },
      ['Sub-domains', 'Retail and e-commerce: Online store, Banking and financial services: Payments', ''],
    ],
    [{ secondary_domain: 'other' }, ['Secondary domain', 'Banking and financial services', 'Other']],
    [{ other_domain: 'Art' }, ['Description of the domain', '', 'Art']],
    [{ primary_domain: 'it' }, ['Primary domain', 'Retail and e-commerce', 'Information Technology']],
    [{ other_sub_domains: '' }, ['Other sub-domains', 'Gift cards', '']],
    [
      { packs: ['dpdp', 'gdpr', 'iso-27001', 'togaf'] },
      ['Compliance packs', 'DPDP, GDPR, ISO 27001', 'DPDP, GDPR, ISO 27001, TOGAF'],
    ],
    [{ packs_removed: ['wcag', 'sox'] }, ['Removed packs', 'WCAG', 'SOX, WCAG']],
  ];
  let given = SHOP;
  for (const [index, [one, change]] of steps.entries()) {
    given = { ...given, ...one };
    assert.equal(save(given).data.version, index + 2);
    assert.deepEqual(changes(), [change]); // BR-ACT-04
  }
});

test('S04-4: a tick that is taken away stays as a row, and comes back as the same one', async (t) => {
  const { save, later, rows, person, giveRole, projectId } = await chosen(t);
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  const before = rows(1);
  later(1);
  save({ ...SHOP, regions: ['in'] }, { by: person(rajesh) });
  const of = (list) => list.find(({ value }) => value === 'eu');
  const now = { changed_at: '2026-12-27T10:01:00Z', changed_by: rajesh };
  assert.deepEqual(of(rows(1)), { ...of(before), is_active: 0, ...now });
  const others = (list) => list.filter(({ value }) => value !== 'eu');
  assert.deepEqual(others(rows(1)), others(before)); // nobody touched them
  save(SHOP);
  assert.equal(rows(1).length, before.length);
  assert.equal(of(rows(1)).is_active, 1);
});

test('RULE-PRJ-17, BR-PRJ-13: a new revision has ticks of its own, and those of the earlier one stay as they are', async (t) => {
  for (const [as, approves] of [
    ['revision', false],
    ['update', true],
  ]) {
    const { save, approve, rows, ticks, revisions, later } = await chosen(t);
    save({ ...SHOP, regions: ['in'] }); // so there is a tick that was taken away
    if (approves) approve();
    const [first, before] = [revisions()[0], rows(1)];
    later(1);
    const { data } = save({ ...SHOP, regions: ['uk'], packs: ['gdpr'] }, { as });
    assert.equal(data.revision, 'r0.2');
    assert.deepEqual([rows(1), revisions()[0]], [before, first]);
    assert.deepEqual(data.profile.regions, ['uk']);
    assert.deepEqual(
      ticks(2).filter((one) => one.startsWith('region')),
      ['region uk'],
    );
    assert.equal(rows(2).length, ticks(2).length); // nothing that was taken away before
    assert.deepEqual([rows(2)[0].org_id, rows(2)[0].created_at], [2, '2026-12-27T10:01:00Z']);
  }
});

test('RULE-PRJ-14: an approved project cannot lose what the approval needed', async (t) => {
  const place = await chosen(t);
  const { save, approve } = place;
  approve();
  const losses = {
    primary_domain: [{ primary_domain: null, sub_domains: [] }, 'An approved project needs the primary domain.'],
    other_domain: [
      { primary_domain: 'other', sub_domains: [] },
      'An approved project needs a description of the domain "Other".',
    ],
    regions: [{ regions: [] }, 'An approved project needs at least one region.'],
    data_types: [{ data_types: [] }, 'An approved project needs the sensitive data types, or "None of these".'],
  };
  const tryAll = () => {
    for (const [field, [given, text]] of Object.entries(losses))
      for (const as of ['update', 'revision'])
        assert.deepEqual(
          refused(place, () => save({ ...SHOP, ...given }, { as })),
          [422, 'RULE-PRJ-14', { [field]: text }],
        );
  };
  tryAll();
  save({ ...SHOP, regions: ['uk'], packs: [] }); // others are free, and packs are not needed
  tryAll(); // also when the revision itself is not the approved one
});

test('S03-4: a repeat of a save gets the saved project, and other choices are a conflict', async (t) => {
  const place = await chosen(t);
  const { save } = place;
  const given = { ...SHOP, packs: ['gdpr'], packs_removed: [] }; // the server adds the removed ones
  const first = save(given, { version: 1 });
  const before = place.all();
  assert.deepEqual(save(given, { version: 1 }), first);
  assert.deepEqual(place.all(), before);
  assert.equal(refused(place, () => save({ ...given, regions: ['in'] }, { version: 1 }))[0], 409);
});

test('S04-2: every night the ids of the library that exist nowhere are named', async (t) => {
  const { projects, change, save } = await chosen(t);
  save({ ...SHOP, regions: ['in'] });
  assert.deepEqual(projects.lostRows(), []);
  change((transaction) => {
    transaction.run("UPDATE project_revision SET primary_domain = 'gone', secondary_domain = 'in'");
    transaction.run(
      "UPDATE project_choice SET value = 'lost' WHERE kind IN ('pack_removed', 'data_type') AND value <> 'cards'",
    );
    transaction.run("UPDATE project_choice SET value = 'nowhere' WHERE is_active = 0"); // nothing uses it
  });
  assert.deepEqual(projects.lostRows(), [
    { table: 'project_revision', column: 'primary_domain', rows: 1 },
    { table: 'project_revision', column: 'secondary_domain', rows: 1 },
    { table: 'project_choice', column: 'value', rows: 2 },
  ]);
});
