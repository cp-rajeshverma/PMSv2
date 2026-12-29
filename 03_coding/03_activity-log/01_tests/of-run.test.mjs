// The latest entries of a run, for its page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityService } from '../02_code/sia/server/service.mjs';
import { databaseOf } from './place.mjs';

const RAJESH = { id: 1, name: 'Rajesh V', role: 'Project admin' };
const SDC = { id: 7, code: 'SDC' };

async function sia(t) {
  const { database } = await databaseOf(t, 'sia');
  const activity = activityService({ database, now: () => new Date('2026-12-27T10:30:15.900Z') });
  activity.declare([
    { action: 'run_start', area: 'runs' },
    { action: 'project_save', area: 'setup' },
  ]);
  const write = (text, given = {}) =>
    database.change((transaction) =>
      activity.write(transaction, { action: 'run_start', person: RAJESH, project: SDC, run: 3, text, ...given }),
    );
  return { activity, write, database };
}
const textsOf = (list) => list.map(({ text }) => text);

test('RULE-ACT-16: the latest entries of a run come newest first, only so many as asked for', async (t) => {
  const { activity, write } = await sia(t);
  assert.deepEqual(activity.ofRun(7, 3, 8), []);
  for (const text of ['one', 'two', 'three']) write(text); // in the same second
  assert.deepEqual(textsOf(activity.ofRun(7, 3, 8)), ['three', 'two', 'one']);
  assert.deepEqual(textsOf(activity.ofRun(7, 3, 2)), ['three', 'two']);
  const entry = { at: '2026-12-27T10:30:15Z', by: 'Rajesh V', role: 'Project admin', text: 'three' };
  assert.deepEqual(activity.ofRun(7, 3, 1), [entry]);
});

test('BR-ACT-03: entries of another run, of another project and of no run are left out', async (t) => {
  const { activity, write } = await sia(t);
  write('mine');
  write('another run', { run: 4 });
  write('another project', { project: { id: 8, code: 'OTHER' } });
  write('no run', { action: 'project_save', run: undefined });
  assert.deepEqual(textsOf(activity.ofRun(7, 3, 8)), ['mine']);
});

test('RULE-ACT-05: an entry of SIA itself says so in the place of the role', async (t) => {
  const { activity, write, database } = await sia(t);
  write('could not publish the run', { person: null, reason: 'The folder is missing.' });
  const [{ by, role }] = activity.ofRun(7, 3, 8);
  assert.deepEqual([by, role], ['SIA', 'by itself']);
  assert.equal(database.get('SELECT role FROM activity').role, null);
});
