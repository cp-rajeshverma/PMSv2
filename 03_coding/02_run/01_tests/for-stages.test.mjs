// What a stage gets from this module to show and to keep something of a run, besides its texts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { laterModules } from '../02_code/sia/server/later-modules.mjs';
import { deletesOf } from './deleting.mjs';
import { switchesOf } from './switching.mjs';

test('RULE-RUN-07, BR-PRJ-11: a stage says the same about a run as its page, with the reason why nothing can be saved', async (t) => {
  const { runs, rows, projectId, get, switched, deactivate, step, setProject } = await switchesOf(t);
  const [first, second] = rows('run');
  const isAsPage = async (run, why) => {
    const place = runs.placeOf('SDC', run);
    assert.equal(place.why, why);
    assert.deepEqual(place.notices, (await get(`/${run}`)).body.data.notices);
    return place;
  };
  const project = { org_id: 2, project_id: projectId('SDC') };
  const active = await isAsPage('RUN-002', undefined);
  assert.deepEqual(active, { id: second.id, number: 2, ...project, why: undefined, notices: [] });
  const inactive = await isAsPage('RUN-001', 'RUN-001 is not the active run, so nothing can be saved.');
  assert.deepEqual([inactive.id, inactive.number, inactive.notices.length], [first.id, 1, 1]);
  await switched(deactivate, 'RUN-002');
  await isAsPage('RUN-002', 'No run is active, so nothing can be saved. A project admin can activate one.');
  assert.equal((await step('archive')).status, 200);
  const { notices } = await isAsPage('RUN-002', 'The project is archived. Restore it first.');
  assert.match(notices[0].text, /^This project is archived\./);
  setProject("is_active = 1, status = 'draft'");
  await isAsPage('RUN-002', 'The project is not approved yet.');
  assert.throws(() => runs.placeOf('SDC', 'RUN-009'), { status: 404 });
});

test('BR-RUN-12: what a later module keeps for a run goes in the change that deletes it, or the run stays', async (t) => {
  const { runs, deleted, remove, rows, everything } = await deletesOf(t);
  const got = [];
  let work = () => {
    throw new Error('disk full');
  };
  runs.register({ remove: (transaction, given) => work(transaction, given) });
  const { id } = rows('run')[0];
  assert.ok(runs.hasRun(id));
  for (const broken of [work, async () => {}]) {
    work = broken;
    const before = everything();
    assert.equal((await remove('RUN-001')).status, 500);
    assert.deepEqual(everything(), before);
  }
  work = (transaction, given) => {
    const { count } = transaction.get('SELECT count(*) AS count FROM document WHERE run_id = ?', [given.run]);
    got.push([given, count]);
  };
  await remove('RUN-002'); // active, so it is refused
  assert.deepEqual(got, []);
  await deleted('RUN-001');
  assert.deepEqual(got, [[{ run: id }, 1]]); // its own rows are still there then
  assert.deepEqual([runs.hasRun(id), runs.hasRun(99)], [false, false]);
});

test('S01-4: each part of a later module can be registered alone, and nothing else', () => {
  const parts = [];
  const later = laterModules({ parts: { add: (part) => parts.push(part) } });
  const publish = { name: 'notes' };
  later.register({ publish });
  later.register({ remove() {} });
  later.register({ publish, remove() {} });
  assert.deepEqual(parts, [publish, publish]);
  for (const wrong of [{}, { remove: 'x' }, { page: {} }, { publish, facts() {} }])
    assert.throws(() => later.register(wrong), /registered|has to be a function/);
  assert.equal(parts.length, 2);
});
