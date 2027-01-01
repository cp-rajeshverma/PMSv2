// Packs that belong to one project, through the API (BR-CFG-23): nobody else sees, chooses or gets anything of them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryService } from '../02_code/sia/server/service.mjs';
import { libraryPagesOf, meera, newRule, PDF, paul, REASON, rajesh, tom } from './library-place.mjs';

const ABOUT = { stage: 2, artifact: 'brd' };
const idsOf = ({ data }) => data.map(({ id }) => id);
/** The pack as the form of Project setup has it. */
const optionsOf = async ({ go, good }, query, by = rajesh) =>
  (await good(go('GET', `/project-options${query}`, { by }))).data.packs;

test('BR-CFG-23, CFG-05, RULE-CFG-51: a project admin adds a pack, and only this project sees it', async (t) => {
  const place = await libraryPagesOf(t);
  const { ofProject, good, list, read, rows, entriesOf, refused, go } = place;
  const own = ofProject();
  assert.deepEqual((await good(own.list())).data, []);
  const added = await good(own.add({ id: 'house-rules', short_name: 'House rules' }));
  assert.deepEqual(
    [added.data.only_project, added.data.revision, added.data.draft.content.for_any_project],
    [true, null, true],
  );
  assert.deepEqual(
    added.data.draft.mistakes.map(({ place: where }) => where),
    ['Name', 'Standard', 'For whom', 'Reason', 'Rules'],
  );
  // Nobody can choose it before it is in use.
  assert.ok(!(await optionsOf(place, '?code=SDC')).some(({ id }) => id === 'house-rules'));
  const { data } = await own.change(
    (content) =>
      Object.assign(content, {
        ...{ name: 'Hosting rules', standard: 'Internal, 2026', scope: 'This project', reason: 'Agreed' },
        ...{ for_any_project: false, domains: ['it'], rules: [newRule('HOST-01')] },
      }),
    { id: 'house-rules' },
  );
  // It is never suggested, whatever a page sends (RULE-CFG-03).
  assert.deepEqual([data.revision, data.content.for_any_project, data.content.domains], ['r0.1', true, []]);
  const [row] = (await good(own.list())).data;
  assert.deepEqual([row.id, row.only_project, row.rules, row.projects], ['house-rules', true, 1, 0]);

  // Everybody with a role in the project reads it, and only an admin changes it.
  const reader = await good(own.read('house-rules', '', { by: paul }));
  assert.deepEqual([reader.data.draft, reader.can.change.ok], [null, false]);
  assert.match((await good(own.list({ by: paul }))).can.add.why, /project admin/);
  assert.equal((await refused(() => own.add({ id: 'mine', short_name: 'Mine' }, { by: paul })))[0], 403);

  // Nothing of it is anywhere else.
  assert.ok(!idsOf(await good(list())).includes('house-rules'));
  assert.equal((await refused(() => read('house-rules')))[0], 404);
  const other = ofProject('OCP');
  assert.deepEqual((await good(other.list())).data, []);
  assert.equal((await refused(() => other.read('house-rules')))[0], 404);
  assert.equal((await refused(() => other.list({ by: rajesh })))[0], 404); // no role in that project
  assert.ok(!(await optionsOf(place, '?code=OCP', meera)).some(({ own: isOwn }) => isOwn));
  assert.ok((await optionsOf(place, '?code=SDC')).some(({ id, own: isOwn }) => id === 'house-rules' && isOwn));
  // Without the right to open the project its packs are not told either.
  assert.ok(!(await optionsOf(place, '?code=OCP')).some(({ own: isOwn }) => isOwn));
  assert.equal((await go('GET', '/project-options?code=x', { by: rajesh })).status, 400);

  const item = rows('library_item').find(({ code }) => code === 'house-rules');
  assert.deepEqual([item.org_id, item.project_id !== null, item.file_hash], [2, true, null]);
  assert.deepEqual(
    entriesOf('library_project_use').map(({ text, reason, by }) => [text, reason, by]),
    [['put the pack House rules r0.1 into use', REASON, rajesh]],
  );
});

test('RULE-CFG-51, RULE-CFG-54: two projects can have the same id for different packs, and each gets only its own rules in a prompt', async (t) => {
  const { ofProject, choosePacks, library, projects, projectId, rows, good, refused } = await libraryPagesOf(t);
  const [sdc, ocp] = [projectId('SDC'), projectId('OCP')];
  await ofProject().pack('house-rules', [newRule('HOST-01', { text: 'Of SDC.' })], { short_name: 'Ours' });
  await ofProject('OCP').pack('house-rules', [newRule('HOST-01', { text: 'Of OCP.' })], { short_name: 'Theirs' });
  choosePacks('dpdp', 'house-rules');
  const rules = (project) =>
    library.rulesFor(project, ['house-rules'], ABOUT).map((one) => [one.short_name, one.rules[0].text]);
  assert.deepEqual([rules(sdc), rules(ocp), rules(null)], [[['Ours', 'Of SDC.']], [['Theirs', 'Of OCP.']], []]);
  assert.deepEqual(
    projects.describe('SDC').packs.map(({ short_name: name }) => name),
    ['DPDP', 'Ours'],
  );
  // What a run records, so it says when the own pack changes (RULE-RUN-11).
  const before = projects.snapshot('SDC').packs;
  assert.deepEqual(
    before.map(({ id, revision }) => [id, revision]),
    [
      ['dpdp', 'r0.1'],
      ['house-rules', 'r0.1'],
    ],
  );
  await ofProject().change(
    (content) => {
      content.rules[0].text = 'Another.';
    },
    { id: 'house-rules' },
  );
  assert.notEqual(projects.snapshot('SDC').packs[1].mark, before[1].mark);
  // "Used by" names no other project.
  const { data } = await good(ofProject('OCP').read('house-rules'));
  assert.deepEqual(data.projects, []);
  assert.deepEqual((await good(ofProject().read('house-rules'))).data.projects, ['Software Development Center']);
  // The platform sees no rules of a project as its own.
  assert.ok(!library.current().packs.some(({ id }) => id === 'house-rules'));
  assert.equal(rows('library_item').filter(({ code }) => code === 'house-rules').length, 2);
  const taken = await refused(() => ofProject().add({ id: 'house-rules', short_name: 'x' }));
  assert.deepEqual([taken[0], taken[1]], [422, 'RULE-CFG-51']);
});

test('RULE-CFG-51, RULE-CFG-01: an id of the platform is not free for a project, and the other way round, without saying who has it', async (t) => {
  const { ofProject, add, good, refused, delivered } = await libraryPagesOf(t);
  const own = ofProject();
  const wrong = await refused(() => own.add({ id: 'dpdp', short_name: 'Mine' }));
  assert.deepEqual(wrong, [
    ...[422, 'RULE-CFG-51', 'This id is not free. Take another one.'],
    { id: 'This id is not free. Take another one.' },
  ]);
  await good(own.add({ id: 'house-rules', short_name: 'House rules' }));
  const other = await refused(() => add({ id: 'house-rules', short_name: 'x' }));
  assert.equal(other[2], 'This id is not free. Take another one.');
  // A file cannot take it either.
  const next = delivered((library) => {
    library.packs.push({ ...structuredClone(library.packs[0]), id: 'house-rules', rules: [newRule('NEW-01')] });
  });
  assert.throws(() => next.previewLibrary(), /Pack house-rules: a project has a pack of its own with this id/);
  // A rule is known by its id, so an own pack takes none of the platform.
  const { data } = await own.draft(
    (content) => {
      content.rules = [newRule('DPDP-01')];
    },
    { id: 'house-rules' },
  );
  assert.ok(data.draft.mistakes.some(({ text }) => text === 'This id belongs to the pack dpdp. Take a new one.'));
  // Discarded before it was ever in use: its id is free again.
  assert.equal((await good(own.drop(2, { id: 'house-rules' }))).data.item_is_gone, true);
  await good(add({ id: 'house-rules', short_name: 'x' }));
});

test('RULE-CFG-51, RULE-CFG-45: a mistake in one own pack does not stop another one, and nobody learns about other projects', async (t) => {
  const { ofProject, delivered, add, put, read, good } = await libraryPagesOf(t);
  const own = ofProject();
  await own.pack('first', [newRule('HOST-01')]);
  await own.pack('second', [newRule('CODE-01')]);
  // Later the platform brings a rule with an id that the first one has.
  delivered((library) => {
    library.packs[0].rules.push(newRule('HOST-01'));
  }).importLibrary({ reason: REASON });
  // The one in use says it too, because both rules get into a prompt now. The other one has nothing to say.
  const clashesOf = async (id) => (await good(own.read(id))).data.clashes;
  assert.deepEqual(await clashesOf('second'), []);
  assert.deepEqual(
    (await clashesOf('first')).map(({ place }) => place),
    ['Rule HOST-01'],
  );
  const second = await own.draft(
    (content) => {
      content.scope = 'Another';
    },
    { id: 'second' },
  );
  assert.deepEqual([second.data.draft.mistakes, second.can.use.ok], [[], true]);
  const first = await own.draft(
    (content) => {
      content.scope = 'Another';
    },
    { id: 'first' },
  );
  assert.ok(first.data.draft.mistakes.length > 0);
  // A platform admin who uses an id of a project gets no hint about it.
  await good(add({ id: 'of-all', short_name: 'All' }));
  const { data } = await good(read('of-all'));
  const content = { ...data.draft.content, rules: [newRule('CODE-01')] };
  const saved = await good(put({ seen: 1, begun_from: null, content }, { id: 'of-all' }));
  assert.ok(!JSON.stringify(saved.data.draft.mistakes).includes('second'));
});

test('RULE-CFG-46, RULE-CFG-48, RULE-CFG-16: an own pack is confirmed, gets its PDF, and is no longer offered, like one of the platform', async (t) => {
  const place = await libraryPagesOf(t);
  const { ofProject, good, choosePacks, entriesOf, refused, now } = place;
  const own = ofProject();
  await own.pack('house-rules');
  const at = { id: 'house-rules' };
  const on = now().toISOString().slice(0, 10);
  const confirmed = await good(own.confirm({ version: 2, by: 'Security officer', on }, at));
  assert.deepEqual([confirmed.data.revision, confirmed.data.confirmed], ['r0.2', { by: 'Security officer', on }]);
  const withFile = await good(own.attach({ version: confirmed.data.version, name: 'rules.pdf' }, at));
  const file = await good(own.pdf('r0.2', { ...at, by: paul }));
  assert.deepEqual(Buffer.from(file.data.content, 'base64'), PDF);
  assert.equal((await refused(() => ofProject('OCP').pdf('r0.2', at)))[0], 404);
  choosePacks('house-rules');
  const body = { version: withFile.data.version, offered: false, reason: REASON };
  assert.equal((await good(own.offer(body, at))).data.offered, false);
  const shown = (await optionsOf(place, '?code=SDC')).find(({ id }) => id === 'house-rules');
  assert.deepEqual([shown.offered, shown.own], [false, true]);
  for (const action of ['confirm', 'file_add', 'offer'])
    assert.equal(entriesOf(`library_project_${action}`).length, 1, action);
});

test('RULE-PRJ-20, RULE-ACC-10: nothing changes in an archived project, and a role that was taken away counts at once', async (t) => {
  const { ofProject, choosePacks, good, refused, setProject, database, projectId } = await libraryPagesOf(t);
  const own = ofProject();
  await own.pack('house-rules');
  choosePacks('house-rules');
  setProject('is_active = 0');
  const { data, can } = await good(own.read('house-rules'));
  assert.deepEqual(data.projects, ['Software Development Center']); // it still has its pack
  assert.deepEqual([can.change.ok, can.change.why], [false, 'The project is archived. Restore it first.']);
  for (const act of [
    () => own.add({ id: 'next', short_name: 'Next' }),
    () => own.confirm({ version: 2, by: 'x', on: '2026-12-01' }, { id: 'house-rules' }),
    () => own.begin(),
  ])
    assert.equal((await refused(act))[1], 'RULE-PRJ-20');
  setProject('is_active = 1');
  database.housekeeping((transaction) =>
    transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id = ?', [
      rajesh,
      projectId('SDC'),
    ]),
  );
  assert.equal((await refused(() => own.add({ id: 'next', short_name: 'Next' })))[0], 404);
});

test('RULE-CFG-54, BR-PRJ-04: with another customer own packs and templates go with the project, and nothing of other projects', async (t) => {
  const { ofProject, rows, database, saveProject, library, good, choosePacks, projectId } = await libraryPagesOf(t);
  const [own, other] = [ofProject(), ofProject('OCP')];
  await own.pack('house-rules');
  await own.pack('second', [newRule('CODE-01')]);
  await good(own.attach({ version: 2, name: 'rules.pdf' }, { id: 'house-rules' }));
  await good(own.begin()); // two drafts
  await other.pack('house-rules');
  const orgs = (project) => {
    const items = rows('library_item').filter(({ project_id: id }) => id === projectId(project));
    const ids = items.map(({ id }) => id);
    const revisions = rows('library_item_revision').filter(({ item_id: id }) => ids.includes(id));
    const drafts = rows('library_draft').filter(({ item_id: id }) => ids.includes(id));
    const files = rows('library_file').filter(({ revision_id: id }) => revisions.some((one) => one.id === id));
    return [items, revisions, drafts, files].map((list) => [list.length, [...new Set(list.map((one) => one.org_id))]]);
  };
  const before = orgs('SDC');
  assert.deepEqual(before, [
    [4, [2]],
    [2, [2]],
    [2, [2]],
    [1, [2]],
  ]);
  const ofOthers = [orgs('OCP'), rows('library_item').filter(({ project_id: id }) => id === null)];
  // Paul of the earlier customer has a role, so he has to leave first.
  database.housekeeping((transaction) =>
    transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [paul]),
  );
  saveProject({ description: 'x', customer: 'SOFTSMITH', packs: ['house-rules'] });
  assert.deepEqual(
    orgs('SDC'),
    before.map(([count]) => [count, [1]]),
  );
  assert.deepEqual([orgs('OCP'), rows('library_item').filter(({ project_id: id }) => id === null)], ofOthers);
  assert.equal((await good(own.read('house-rules'))).data.revision, 'r0.1');
  assert.deepEqual(library.lostRows(), []);
  choosePacks();
  assert.equal(library.rulesFor(projectId('SDC'), ['house-rules'], ABOUT).length, 1);
});

/** One for each action about what belongs to one project, in an order in which they are possible. */
const AT = { id: 'house-rules' };
const TRIES = {
  library_project_draft_save: ({ own }) => own.add({ id: 'house-rules', short_name: 'House rules' }),
  library_project_use: ({ own }) =>
    own.change(
      (content) =>
        Object.assign(content, { name: 'x', standard: 'x', scope: 'x', reason: 'x', rules: [newRule('HOST-01')] }),
      AT,
    ),
  library_project_confirm: ({ own, now }) =>
    own.confirm({ version: 2, by: 'Security officer', on: now().toISOString().slice(0, 10) }, AT),
  library_project_file_add: ({ own }) => own.attach({ version: 3, name: 'x.pdf' }, AT),
  library_project_offer: ({ own }) => own.offer({ version: 4, offered: false, reason: REASON }, AT),
  library_project_draft_discard: async ({ own }) => {
    const { data } = await own.draft((content) => {
      content.scope = 'Another';
    }, AT);
    return own.drop(data.draft.version, AT);
  },
  library_project_template_begin: ({ own }) => own.begin(),
  library_project_template_end: async ({ own, good }) => {
    const { version, draft } = (await good(own.template())).data;
    return own.end(version, { draft: draft.version });
  },
};
test('BR-ACT-01, BR-ACT-08: each change of what belongs to a project has an entry in the log of that project, and never goes to RAM', async (t) => {
  const place = await libraryPagesOf(t);
  const declared = [];
  libraryService({
    access: { declareFeatures() {}, rolesInProject: [] },
    activity: { declare: (list) => declared.push(...list.map(({ action }) => action)) },
  });
  const wanted = declared.filter((action) => action.startsWith('library_project_'));
  assert.deepEqual(wanted.sort(), Object.keys(TRIES).sort());
  for (const [action, act] of Object.entries(TRIES)) {
    await place.good(
      act({ ...place, own: place.ofProject() }).then((answer) =>
        answer.status ? answer : { status: 200, body: answer },
      ),
    );
    const entry = place.rows('activity').at(-1);
    assert.deepEqual(
      [entry.action, entry.area, entry.ram_type, entry.project_id, entry.created_by],
      [action, 'setup', null, place.projectId('SDC'), rajesh],
    );
  }
});

test('RULE-CFG-51: the packs of a project are chosen in Project setup, and another project cannot have them', async (t) => {
  const { ofProject, saveProject, projects, person, go, good } = await libraryPagesOf(t);
  await ofProject().pack('house-rules');
  const saved = saveProject({ description: 'x', customer: 'AISMITH', packs: ['house-rules'] });
  assert.deepEqual(saved.data.profile.packs, ['house-rules']);
  assert.deepEqual(projects.lostRows(), []);
  assert.throws(
    () => saveProject({ title: 'Own company project', packs: ['house-rules'] }, { code: 'OCP' }),
    ({ more }) => more.fields.packs === 'This choice does not exist. Load the page again.',
  );
  const { title, description, customer, primary_domain, secondary_domain, ...profile } = saved.data.profile;
  const { regions, data_types, packs, packs_removed } = profile;
  const given = { title, description, customer, primary_domain, secondary_domain, regions, data_types };
  const suggest = async (more, by = rajesh) =>
    (await good(go('POST', '/project-suggestions', { by, body: { ...given, packs, packs_removed, ...more } }))).data
      .packs;
  const [line] = (await suggest({ code: 'SDC' })).filter(({ group }) => group === 'only_project');
  assert.deepEqual([line.id, line.chosen, line.reason, line.check_region], ['house-rules', true, 'Agreed', false]);
  // Never ticked by SIA, and not there without its project or for somebody who may not open it.
  const [free] = (await suggest({ code: 'SDC', packs: [] })).filter(({ group }) => group === 'only_project');
  assert.equal(free.chosen, false);
  for (const more of [{}, { code: 'OCP' }])
    assert.ok(!(await suggest(more)).some(({ group }) => group === 'only_project'));
  // No longer offered: it goes on counting, and stands with the others that were chosen earlier.
  const { data } = await good(ofProject().read('house-rules'));
  await good(ofProject().offer({ version: data.version, offered: false, reason: REASON }, { id: 'house-rules' }));
  const gone = (await suggest({ code: 'SDC' })).find(({ id }) => id === 'house-rules');
  assert.deepEqual([gone.group, gone.offered], ['chosen_earlier', false]);
  assert.equal(projects.getProject(person(tom), 'SDC').data.profile.packs.length, 1);
});
