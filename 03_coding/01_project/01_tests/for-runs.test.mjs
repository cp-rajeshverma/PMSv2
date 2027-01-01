// What the module of the runs gets from the projects: whether work is possible, what counts now, and another customer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import deliveredLibrary from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { libraryService } from '../../08_configuration/02_code/sia/server/service.mjs';
import { PEOPLE, refusal, siaOf, withFeatures } from './place.mjs';

const { meera } = PEOPLE;
const FULL = { description: 'Teams order.', customer: 'AISMITH', packs: ['dpdp'], regions: ['in'] };

test('BR-PRJ-11, RULE-PRJ-20: only an approved project that is not archived is given for work', async (t) => {
  const { create, projects, setProject, projectId } = await siaOf(t);
  create({ customer: 'AISMITH' });
  const ask = () => projects.requireApproved('SDC');
  assert.deepEqual(refusal(ask), [422, 'not_approved', {}]);
  setProject("status = 'in_review'");
  assert.deepEqual(refusal(ask), [422, 'not_approved', {}]);
  setProject("status = 'approved'");
  assert.deepEqual(ask(), { id: projectId('SDC'), org_id: 2, code: 'SDC' });
  setProject('is_active = 0');
  assert.deepEqual(refusal(ask), [422, 'RULE-PRJ-20', {}]);
  assert.deepEqual(
    refusal(() => projects.requireApproved('NOPE')),
    [404, 'not_found', {}],
  );
});

test('RULE-PRJ-13: the output folder is the one of now, also of an archived project, and null without one', async (t) => {
  const { create, projects, setProject, inside, person, database } = await siaOf(t);
  create(FULL);
  assert.deepEqual([projects.outputFolder('SDC'), projects.outputFolder('NOPE')], [null, null]);
  const { profile } = projects.getProject(person(meera), 'SDC').data;
  for (const name of ['sia', 'other']) {
    const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
    const folders = { repository_folder: inside('sdc'), output_folder: inside('sdc', name) };
    const given = { version, save: 'revision', profile: { ...profile, ...folders } };
    await projects.saveWithFolders(person(meera), 'SDC', given);
    assert.equal(projects.outputFolder('SDC'), inside('sdc', name));
  }
  setProject('is_active = 0');
  assert.equal(projects.outputFolder('SDC'), inside('sdc', 'other'));
});

test('BR-PRJ-13: a snapshot names the revision, when it was saved, and the packs with their revision', async (t) => {
  const { create, projects } = await siaOf(t);
  create({ ...FULL, packs: ['iso-27001', 'dpdp'] });
  const { mark, packs, ...rest } = projects.snapshot('SDC');
  assert.deepEqual(rest, { revision: 'r0.1', saved_at: '2026-12-27T10:00:00Z' });
  assert.match(mark, /^[0-9a-f]{64}$/);
  assert.deepEqual(packs.map(({ id, revision }) => [id, revision]).sort(), [
    ['dpdp', 'r0.1'],
    ['iso-27001', 'r0.1'],
  ]);
  for (const pack of packs) {
    assert.deepEqual(Object.keys(pack), ['id', 'short_name', 'revision', 'mark']);
    assert.ok(pack.short_name && pack.mark);
  }
});

test('BR-PRJ-13: the mark of a snapshot changes with every save, whatever was saved', async (t) => {
  const { create, projects, save, later, inside, database, person } = await siaOf(t);
  create(FULL);
  const seen = new Set([projects.snapshot('SDC').mark]);
  const isNew = (what) => {
    const { size } = seen;
    seen.add(projects.snapshot('SDC').mark);
    assert.equal(seen.size, size + 1, what);
  };
  let given = FULL;
  // All within the same second: the content alone makes the difference.
  for (const [field, value] of Object.entries({
    ...{ title: 'Other', description: 'New', customer: 'SOFTSMITH', compliance_owner: 'Priya Das' },
    ...{ primary_domain: 'other', other_domain: 'Farming', secondary_domain: 'banking', other_sub_domains: 'Loans' },
    sub_domains: ['payments'],
    ...{ regions: ['eu'], data_types: ['personal'], packs: [] },
  })) {
    given = { ...given, [field]: value };
    save(given);
    isNew(field);
  }
  save(given, { as: 'revision' });
  isNew('a new revision without another word');
  const folders = { repository_folder: inside('sdc'), output_folder: inside('sdc', 'sia') };
  const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
  const profile = { ...projects.getProject(person(meera), 'SDC').data.profile, ...folders };
  await projects.saveWithFolders(person(meera), 'SDC', { version, save: 'update', profile });
  isNew('folders');
  // Back to an earlier text, at another time.
  save({ ...given, ...folders, title: 'Third' }, { folders });
  isNew('a third title');
  later(1);
  save({ ...given, ...folders });
  isNew('the second title again');
});

test('BR-PRJ-14: the mark stays the same when the project is archived and restored', async (t) => {
  const { create, approve, projects, later, person } = await siaOf(t);
  create(FULL);
  const draft = projects.snapshot('SDC');
  approve();
  assert.deepEqual(projects.snapshot('SDC'), draft); // nobody saved anything
  later(1);
  projects.archiveProject(person(meera), 'SDC', { version: 2 });
  assert.deepEqual(projects.snapshot('SDC'), draft);
  later(1);
  projects.restoreProject(person(meera), 'SDC', { version: 3 });
  assert.deepEqual(projects.snapshot('SDC'), draft);
});

test('BR-PRJ-04: other modules are told about another customer once, inside the change', async (t) => {
  const { create, projects, save, projectId, entries } = await siaOf(t);
  create(FULL);
  const told = [];
  projects.onCustomerChange((transaction, given) => {
    const { org_id } = transaction.get('SELECT org_id FROM project WHERE id = ?', [given.project.id]);
    told.push({ ...given, inside: org_id });
  });
  save({ ...FULL, title: 'Other' });
  save({ ...FULL, customer: 'aismith' });
  assert.deepEqual(told, []);
  const project = { id: projectId('SDC'), code: 'SDC' };
  save({ ...FULL, customer: 'Quite New' });
  save({ ...FULL, customer: '' }); // the owner of the platform, while there is none
  save({ ...FULL, customer: 'SOFTSMITH' }); // which is the same organization
  assert.deepEqual(told, [
    { project: { ...project, org_id: 3 }, inside: 3 },
    { project: { ...project, org_id: 1 }, inside: 1 },
  ]);
  const count = entries().length;
  projects.onCustomerChange(async () => {
    throw new Error('too late');
  });
  assert.throws(() => save({ ...FULL, customer: 'AISMITH' }), /onCustomerChange cannot be waited for/);
  assert.equal(projects.findProject('SDC').org_id, 1);
  assert.equal(entries().length, count);
});

test('BR-PRJ-04: what the activity log keeps about publishes and commits of the project gets the new customer', async (t) => {
  const { create, save, add, projectId, database, person } = await siaOf(t);
  create(FULL);
  create({ code: 'OTHER', title: 'Second', customer: 'AISMITH' }, person(meera));
  for (const code of ['SDC', 'OTHER']) {
    const common = { org_id: 2, project_id: projectId(code) };
    add('activity_publish', { ...common, sequence: 1, run_number: 1, last_activity_id: 1 });
    add('repository_commit', { ...common, hash: 'a', committed_at: 'x', author_name: 'A', text: 'x' });
  }
  save({ ...FULL, customer: 'SOFTSMITH' });
  for (const table of ['activity_publish', 'repository_commit'])
    assert.deepEqual(
      database.all(`SELECT org_id FROM ${table} ORDER BY id`).map(({ org_id }) => org_id),
      [1, 2],
      table,
    );
});

test('RULE-PRJ-04, RULE-CFG-16: a stage gets the project in words, with the names of today, also of what is no longer offered', async (t) => {
  const { create, projects, save, database, now, access } = await siaOf(t);
  create({ title: 'Teams' });
  const empty = { title: 'Teams', description: '', customer: '', domains: [], regions: [], data_types: [], packs: [] };
  assert.deepEqual(projects.describe('SDC'), empty);
  save({
    ...{ title: 'Teams', description: 'Teams order.\nTwo lines.', customer: 'AISMITH' },
    ...{ primary_domain: 'retail', secondary_domain: 'banking', sub_domains: ['payments', 'online-store'] },
    ...{
      other_sub_domains: 'Rentals',
      regions: ['eu', 'in'],
      data_types: ['cards', 'personal'],
      packs: ['togaf', 'dpdp'],
    },
  });
  const library = structuredClone(deliveredLibrary);
  library.version += 1;
  const dpdp = library.packs.find(({ id }) => id === 'dpdp');
  Object.assign(dpdp, { offered: false, name: 'New name' });
  library.regions.find(({ id }) => id === 'in').offered = false;
  const activity = activityService({ now });
  libraryService({ database, now, activity, access: withFeatures(access), library }).importLibrary({
    reason: 'Decided',
  });
  const { packs, ...words } = projects.describe('SDC');
  const { sub_domains: stores } = library.domains.find(({ id }) => id === 'retail');
  const nameOf = (id) => stores.find((one) => one.id === id).name;
  assert.deepEqual(words, {
    ...{ title: 'Teams', description: 'Teams order.\nTwo lines.', customer: 'AISMITH' },
    domains: [
      `Retail and e-commerce (${nameOf('online-store')})`,
      ...['Banking and financial services (Payments)', 'Rentals'],
    ],
    regions: ['India', 'European Union and EEA'],
    data_types: ['Personal data of people', 'Payment card data'],
  });
  assert.deepEqual(
    packs.map(({ id, short_name }) => [id, short_name]),
    [
      ['dpdp', 'DPDP'],
      ['togaf', 'TOGAF'],
    ],
  );
  assert.equal(packs[0].name, 'New name');
  // "Other" says nothing, so its description takes its place.
  const other = { title: 'Teams', primary_domain: 'other', other_domain: 'Space travel' };
  save(other);
  assert.deepEqual(projects.describe('SDC').domains, ['Space travel']);
  save({ ...other, other_domain: '' });
  assert.deepEqual(projects.describe('SDC').domains, ['Other']);
});

test('BR-PRJ-04: other modules get code, title and customer of several projects for a list', async (t) => {
  const { create, projects, projectId, setProject, save } = await siaOf(t);
  create({ customer: 'AISMITH' });
  create({ code: 'OCP', title: 'Open Capability Platform' });
  setProject('is_active = 0', 'OCP');
  save({ title: 'New title', customer: 'AISMITH' });
  const [sdc, ocp] = ['SDC', 'OCP'].map(projectId);
  assert.deepEqual(projects.overviewOf([ocp, 99, sdc]), [
    { id: sdc, code: 'SDC', title: 'New title', customer: 'AISMITH', archived: false },
    { id: ocp, code: 'OCP', title: 'Open Capability Platform', customer: null, archived: true },
  ]);
  assert.deepEqual(projects.overviewOf([]), []);
});
