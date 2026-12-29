// What the module declares at start: its actions, its features and its tables.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { insert } from '../../04_user-access/01_tests/place.mjs';
import { projectService } from '../02_code/sia/server/service.mjs';
import { form, PEOPLE, siaOf } from './place.mjs';

/** One for each action, as it is carried out once. A new action without one here fails the test. */
const TRIES = {
  project_create: ({ create }) => create(),
  project_save: ({ create, save }) => {
    create();
    save({ description: 'New' });
  },
  project_save_revision: ({ create, save }) => {
    create();
    save({}, { as: 'revision' });
  },
  project_prepare_folders: async ({ projects, person, database, inside }) => {
    const folders = { repository_folder: inside('a'), output_folder: inside('a', 'sia') };
    await projects.createWithFolders(person(PEOPLE.meera, 'Platform admin'), form(folders), database.change);
  },
  project_send: (place) => sent(place),
  project_withdraw: async (place) => place.projects.withdrawProject(await sent(place), 'SDC', { version: 2 }),
  project_send_back: async (place) =>
    place.projects.sendProjectBack(await sent(place), 'SDC', { version: 2, comment: 'Name the owner.' }),
  project_approve: async (place) => place.projects.approveProject(await sent(place), 'SDC', { version: 2 }),
  project_archive: ({ create, projects, person }) => {
    create();
    projects.archiveProject(person(PEOPLE.meera), 'SDC', { version: 1 });
  },
  project_restore: ({ create, projects, person }) => {
    create();
    projects.archiveProject(person(PEOPLE.meera), 'SDC', { version: 1 });
    projects.restoreProject(person(PEOPLE.meera), 'SDC', { version: 2 });
  },
};
/** A complete project in review. Gives who sent it. */
async function sent({ projects, person, database, inside }) {
  const meera = person(PEOPLE.meera, 'Platform admin');
  const complete = {
    ...{ description: 'x', customer: 'AISMITH', primary_domain: 'it', regions: ['in'], data_types: ['none'] },
    ...{ repository_folder: inside('a'), output_folder: inside('a', 'sia') },
  };
  await projects.createWithFolders(meera, form(complete), database.change);
  await projects.sendProject(meera, 'SDC', { version: 1 });
  return meera;
}

test('BR-ACT-01: each declared action has a try, and gives one entry', async (t) => {
  const { access } = await siaOf(t);
  const declared = [];
  const activity = { declare: (list) => declared.push(...list.map(({ action }) => action)) };
  projectService({ activity, access: { ...access, declareFeatures() {} } });
  assert.deepEqual(declared.sort(), Object.keys(TRIES).sort());
  for (const [action, act] of Object.entries(TRIES)) {
    const place = await siaOf(t);
    await act(place);
    assert.equal(place.entries().filter((entry) => entry.action === action).length, 1);
  }
});

test('RULE-PRJ-16, RULE-PRJ-19: the features have the roles of the design, and two are locked', async (t) => {
  const { database } = await siaOf(t);
  const rows = database.all(
    `SELECT f.code, f.is_locked, r.code AS role, r.scope FROM feature f
     JOIN role_feature_map m ON m.feature_id = f.id JOIN role r ON r.id = m.role_id WHERE f.module = '01_project'`,
  );
  const rolesOf = (code) => rows.filter((row) => row.code === code).map(({ role }) => role);
  const admins = ['project_admin', 'platform_admin'];
  for (const code of ['read', 'update', 'send', 'create', 'prepare', 'archive'])
    assert.deepEqual(rolesOf(`project.${code}`), admins, code);
  assert.deepEqual(rolesOf('project.approve'), ['platform_admin']);
  assert.equal(rolesOf('project.list').length, 13); // everybody but the initiator
  assert.ok(!rolesOf('project.list').includes('initiator'));
  const locked = new Set(rows.filter((row) => row.is_locked === 1).map(({ code }) => code));
  assert.deepEqual([...locked].sort(), ['project.approve', 'project.archive']);
});

test('S04-3: codes, titles, folders, numbers and ticks are there once', async (t) => {
  const { change } = await siaOf(t);
  const common = { org_id: 1, created_at: 'x', changed_at: 'x' };
  const project = { ...common, code: 'AAA', title_key: 'a', repository_key: 'd:\\a', status: 'draft' };
  for (const [table, row, other] of [
    ['project', project, { code: 'BBB', title_key: 'b', repository_key: 'd:\\b' }],
    ['project_revision', { ...common, project_id: 1, number: 1, title: 'a' }, { number: 2 }],
    ['project_choice', { ...common, revision_id: 1, kind: 'pack', value: 'a' }, { value: 'b' }],
  ]) {
    const add = (values) => change((transaction) => insert(transaction, table, values));
    add(row);
    assert.throws(() => add(row), /UNIQUE/, table);
    add({ ...row, ...other });
  }
  for (const [part, value] of Object.entries({ code: 'AAA', title_key: 'a', repository_key: 'd:\\a' })) {
    const row = { ...project, code: 'CCC', title_key: 'c', repository_key: 'd:\\c', [part]: value };
    assert.throws(() => change((transaction) => insert(transaction, 'project', row)), /UNIQUE/, part);
  }
});
