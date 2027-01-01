// What a new version of the library means for projects: they keep their choice, and use the current text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PEOPLE, refusal, siaOf, withFeatures } from '../../01_project/01_tests/place.mjs';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import deliveredLibrary from '../02_code/sia/server/library.json' with { type: 'json' };
import { libraryService } from '../02_code/sia/server/service.mjs';

const SHOP = {
  description: 'A web shop.',
  customer: 'AISMITH',
  primary_domain: 'retail',
  secondary_domain: 'banking',
  sub_domains: ['online-store', 'payments'],
  regions: ['in', 'eu'],
  data_types: ['personal', 'cards'],
  packs: ['dpdp', 'gdpr', 'iso-27001'],
  packs_removed: ['pci-dss'],
};
const by = (id) => (one) => one.id === id;
const withdraw = (list, id) => {
  list.find(by(id)).offered = false;
};

/** SDC with these choices, and import(edit): the next version of the library, as the command brings it. */
async function projectOf(t) {
  const place = await siaOf(t);
  const { create, projects, person, database, now, access } = place;
  create(SHOP);
  const library = structuredClone(deliveredLibrary);
  const importNext = (edit) => {
    library.version += 1;
    edit(library);
    const activity = activityService({ now });
    return libraryService({ database, now, activity, access: withFeatures(access), library }).importLibrary({
      reason: 'Decided',
    });
  };
  const meera = person(PEOPLE.meera, 'Platform admin');
  const options = async () => (await projects.getProjectOptions()).data;
  const suggest = async (given = {}) => {
    const { title, ...profile } = { ...projects.getProject(meera, 'SDC').data.profile, ...given };
    return (await projects.suggest(meera, { ...profile, title, code: 'SDC' })).data;
  };
  const projectRows = () =>
    ['project', 'project_revision', 'project_choice'].map((table) =>
      database.all(`SELECT * FROM ${table} ORDER BY id`).map((row) => ({ ...row })),
    );
  const profile = () => projects.getProject(meera, 'SDC').data.profile;
  return { ...place, importNext, options, suggest, projectRows, profile };
}
/** A refused request changes nothing. */
function refused(place, work) {
  const before = place.all();
  const answer = refusal(work);
  assert.deepEqual(place.all(), before);
  return answer;
}
/** One item of each kind that SDC has. */
const withdrawAll = (library) => {
  withdraw(library.domains, 'retail');
  withdraw(library.domains.find(by('banking')).sub_domains, 'payments');
  withdraw(library.regions, 'in');
  withdraw(library.data_types, 'cards');
  withdraw(library.packs, 'dpdp');
  withdraw(library.packs, 'iso-27001');
};

test('BR-CFG-05, RULE-CFG-16: a project keeps what is no longer offered, with its name, and can be saved', async (t) => {
  const place = await projectOf(t);
  const { importNext, options, save, approve, projectRows, profile, projects } = place;
  const before = projectRows();
  importNext(withdrawAll);
  assert.deepEqual(projectRows(), before); // RULE-CFG-17: an import never touches a project
  const { domains, regions } = await options();
  const { sub_domains: _parts, ...retail } = domains.find(by('retail'));
  assert.deepEqual(retail, { id: 'retail', name: 'Retail and e-commerce', offered: false });
  assert.deepEqual(regions.find(by('in')), { id: 'in', name: 'India', offered: false });
  const kept = profile();
  save({ ...SHOP, description: 'Changed.' });
  save({ ...SHOP, description: 'Changed.' }, { as: 'revision' });
  approve();
  save({ ...SHOP, description: 'After the approval.' });
  // The two domains can change places, because the project has both.
  save({ ...SHOP, primary_domain: 'banking', secondary_domain: 'retail', description: 'Turned.' });
  for (const name of ['sub_domains', 'regions', 'data_types', 'packs', 'packs_removed'])
    assert.deepEqual(profile()[name], kept[name], name);
  assert.deepEqual(projects.lostRows(), []);
});

test('RULE-CFG-16: nobody else can choose it', async (t) => {
  const place = await projectOf(t);
  const { create, save, importNext } = place;
  create({ code: 'OTHER', title: 'Second', primary_domain: 'banking' });
  importNext(withdrawAll);
  const tries = {
    primary_domain: ['retail', 'Retail and e-commerce is no longer offered. Choose another one.'],
    secondary_domain: ['retail', 'Retail and e-commerce is no longer offered. Choose another one.'],
    sub_domains: [['payments', 'cards'], 'No longer offered: Banking and financial services: Payments.'],
    regions: [['in', 'eu'], 'No longer offered: India.'],
    data_types: [['cards'], 'No longer offered: Payment card data.'],
    packs: [['iso-27001', 'dpdp'], 'No longer offered: DPDP, ISO 27001.'],
  };
  for (const [name, [value, text]] of Object.entries(tries)) {
    const given = { title: 'Second', primary_domain: 'banking', [name]: value };
    const expected = [422, 'RULE-CFG-16', { [name]: text }];
    assert.deepEqual(
      refused(place, () => save(given, { code: 'OTHER' })),
      expected,
    );
    assert.deepEqual(
      refused(place, () => create({ ...given, code: 'NEW', title: 'New' })),
      expected,
    );
  }
  // A decision against it can still be saved.
  save({ title: 'Second', primary_domain: 'banking', packs_removed: ['dpdp'] }, { code: 'OTHER' });
});

test('RULE-CFG-16: what a project gave back is gone, also when an earlier revision had it', async (t) => {
  const place = await projectOf(t);
  const { save, importNext, suggest } = place;
  importNext(withdrawAll);
  const packs = async (given) => (await suggest(given)).packs.filter(({ offered }) => !offered);
  const before = await packs();
  assert.deepEqual(
    before.map(({ id, group, chosen }) => [id, group, chosen]),
    [
      ['dpdp', 'chosen_earlier', true], // although it still matches
      ['iso-27001', 'chosen_earlier', true], // although it is for any project
    ],
  );
  for (const { reason, check_region } of await packs({ regions: [] }))
    assert.deepEqual([/it cannot be chosen again\.$/.test(reason), check_region], [true, false]);
  const less = { ...SHOP, regions: ['eu'], packs: ['gdpr'] };
  assert.deepEqual(
    (await packs({ packs: ['gdpr'], packs_removed: ['dpdp', 'iso-27001'] })).map(({ chosen }) => chosen),
    [false, false], // not saved yet, so the person can take it back
  );
  save(less, { as: 'revision' });
  assert.deepEqual(await packs(), []);
  assert.equal(refused(place, () => save({ ...less, packs: ['gdpr', 'dpdp'] }))[1], 'RULE-CFG-16');
  assert.equal(refused(place, () => save({ ...less, regions: ['eu', 'in'] }))[1], 'RULE-CFG-16');
});

test('RULE-CFG-16: domains and notices that are no longer offered are not suggested', async (t) => {
  const { importNext, suggest } = await projectOf(t);
  const text = { title: 'A shop with a wallet', description: '' };
  const before = await suggest(text);
  assert.deepEqual(
    before.domains.map(({ id }) => id),
    ['retail', 'banking'],
  );
  const notice = 'There is no pack yet for consumer protection and e-commerce rules.';
  assert.ok(before.not_covered.includes(notice));
  importNext((library) => {
    withdraw(library.domains, 'retail');
    withdraw(library.not_covered, 'retail');
    withdraw(library.packs, 'wcag');
  });
  const after = await suggest(text);
  assert.deepEqual(
    after.domains.map(({ id }) => id),
    ['banking'],
  );
  assert.ok(!after.not_covered.includes(notice));
  assert.ok(!after.packs.some(({ id }) => id === 'wcag')); // the project never had it
});

test('RULE-CFG-17: a pack that a project removed stays removed, also after a new revision and a new offer', async (t) => {
  const { importNext, suggest, save, profile } = await projectOf(t);
  const cards = async () => (await suggest()).packs.find(by('pci-dss'));
  assert.equal((await cards()).chosen, false);
  importNext((library) => {
    library.packs.find(by('pci-dss')).rules[0].text += ' Changed.';
  });
  assert.equal((await cards()).chosen, false);
  importNext((library) => withdraw(library.packs, 'pci-dss'));
  assert.equal(await cards(), undefined);
  save({ ...SHOP, description: 'Meanwhile.', packs_removed: [] });
  importNext((library) => {
    library.packs.find(by('pci-dss')).offered = true;
  });
  assert.equal((await cards()).chosen, false);
  assert.deepEqual(profile().packs_removed, ['pci-dss']);
});

test('RULE-CFG-15, RULE-CFG-05: a project shows the current name, revision and confirmation at once', async (t) => {
  const { importNext, options, suggest, projectRows } = await projectOf(t);
  const before = projectRows();
  const confirmed = { by: 'Data protection officer', on: '2026-12-20' };
  importNext((library) => {
    Object.assign(library.packs.find(by('dpdp')), { name: 'DPDP Act and Rules (India)', confirmed });
  });
  const { packs } = await options();
  assert.deepEqual(packs.find(by('dpdp')), {
    ...{ id: 'dpdp', short_name: 'DPDP', name: 'DPDP Act and Rules (India)' },
    ...{ revision: 'r0.2', confirmed, offered: true, own: false },
  });
  const shown = (await suggest()).packs.find(by('dpdp'));
  assert.deepEqual([shown.name, shown.confirmed, shown.chosen], ['DPDP Act and Rules (India)', confirmed, true]);
  assert.deepEqual(projectRows(), before);
});
