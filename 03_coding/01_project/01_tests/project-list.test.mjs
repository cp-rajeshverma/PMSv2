// The project list that SIA writes for RAM (AD-6): when, what is in it, and what happens when something goes wrong.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { completeOf } from './complete.mjs';
import { form, PEOPLE } from './place.mjs';

const { meera, rajesh } = PEOPLE;
const KIND = 'project_list_publish';
const contract = resolve(import.meta.dirname, '../../../02_design/01_project/02_contracts/project-list.schema.json');
const SCHEMAS = { 1: JSON.parse(readFileSync(contract, 'utf8')) };
const TITLE = 'Software Development Center';

async function place(t) {
  const site = await completeOf(t);
  const { database, outside, exchangeOf, step, runJobs } = site;
  const ram = exchangeOf('ram');
  const jobs = () => database.all('SELECT * FROM job WHERE kind = ? ORDER BY id', [KIND]).map((row) => ({ ...row }));
  const names = () => {
    const here = readdirSync(outside('exchange'));
    return here.includes('from-sia') ? readdirSync(outside('exchange', 'from-sia')).sort() : [];
  };
  /** The newest one, as RAM finds and checks it. */
  const newest = async () => {
    const [file] = await ram.newest('project-list');
    return file && ram.read(file, SCHEMAS);
  };
  /** What RAM would know after the jobs have run. */
  const published = async () => {
    await runJobs();
    return (await newest())?.projects.map(({ code, title, customer, status }) => [code, title, customer, status]);
  };
  const approve = async (more = {}) => {
    await step('send', { by: rajesh, ...more });
    const { status } = await step('approve', more);
    assert.equal(status, 200);
  };
  return { ...site, jobs, names, newest, published, approve };
}

test('AD-6, RULE-PRJ-20: RAM gets the complete list after approving, archiving and restoring', async (t) => {
  const { jobs, names, newest, published, approve, step } = await place(t);
  await step('send', { by: rajesh });
  await step('send-back', { comment: 'Name it.' });
  assert.deepEqual(jobs(), []);
  await approve();
  assert.deepEqual(
    jobs().map(({ status, input }) => [status, input]),
    [['waiting', '{}']],
  );
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'approved']]);
  assert.deepEqual(names(), ['project-list-00000001.json']);
  const { format, kind, sequence, time, project } = await newest();
  assert.deepEqual([format, kind, sequence, time, project], [1, 'project-list', 1, '2026-12-27T10:04:00Z', null]);
  await step('archive');
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'archived']]);
  await step('restore');
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'approved']]);
  assert.equal((await newest()).sequence, 3);
  assert.equal(jobs().length, 3);
});

test('a new title or customer of an approved project gives a new list, and nothing else does', async (t) => {
  const { jobs, published, approve, put, step } = await place(t);
  await put({ title: 'Draft title' });
  await put({ title: TITLE });
  await approve();
  await published();
  const count = () => jobs().length;
  const before = count();
  await put({ title: 'New title' });
  assert.equal(count(), before + 1);
  assert.deepEqual(await published(), [['SDC', 'New title', 'AISMITH', 'approved']]);
  await put({ title: 'NEW title' });
  await put({ title: 'NEW title', customer: 'Rv Tech' }, { by: meera });
  assert.equal(count(), before + 3);
  assert.deepEqual(await published(), [['SDC', 'NEW title', 'Rv Tech', 'approved']]);
  const same = { title: 'NEW title', customer: 'RV TECH' };
  await put({ ...same, description: 'Other.' }, { by: meera });
  await put(same, { by: meera, as: 'revision' });
  await put(same, { by: meera });
  assert.equal(count(), before + 3);
  // A draft is not in the list, so nothing changes there.
  for (const name of ['archive', 'restore']) assert.equal((await step(name, { code: 'OWN' })).status, 200);
  assert.equal(count(), before + 3);
});

test('AD-6: only projects that were approved are in the list, in the order in which they were created', async (t) => {
  const { projects, person, database, inside, published, approve, step, FULL } = await place(t);
  const add = (code, title) => {
    const folders = { repository_folder: inside(title), output_folder: inside(title, 'sia') };
    return projects.createWithFolders(person(rajesh), form({ ...FULL, code, title, ...folders }), database.change);
  };
  await add('AAA', 'one');
  await add('BBB', 'two');
  await approve({ code: 'BBB' });
  await approve({ code: 'AAA' });
  await step('send', { by: rajesh }); // SDC is only in review
  await step('archive', { code: 'OWN' }); // never approved
  await step('archive', { code: 'AAA' });
  assert.deepEqual(await published(), [
    ['AAA', 'one', 'AISMITH', 'archived'],
    ['BBB', 'two', 'AISMITH', 'approved'],
  ]);
});

test('AD-6: the number is the highest in the folder plus 1, and lists are written one after the other', async (t) => {
  const { outside, exchangeOf, names, newest, runJobs, approve, step, published } = await place(t);
  await approve();
  await published();
  const { sequence: _one, ...earlier } = await newest();
  await exchangeOf('sia').write({ ...earlier, sequence: 41 }, SCHEMAS);
  writeFileSync(outside('exchange', 'from-sia', 'project-list-00000090.json.unfinished'), 'x');
  for (const name of ['archive', 'restore', 'archive']) await step(name);
  await runJobs();
  assert.deepEqual(
    names().slice(1),
    [41, 42, 43, 44].map((number) => `project-list-000000${number}.json`),
  );
  const { projects } = await newest();
  assert.equal(projects[0].status, 'archived');
});

test('S08-5: without the exchange folder the project is approved, and the list follows when the folder is back', async (t) => {
  const { outside, jobs, names, later, published, approve, step, get, lines } = await place(t);
  await move(outside('exchange'), outside('gone'));
  await approve();
  await published().catch(() => {});
  assert.equal((await get()).data.status, 'approved');
  const [job] = jobs();
  assert.deepEqual([job.status, job.attempts], ['waiting', 1]);
  assert.match(job.last_error, /exchange folder/);
  assert.ok(!lines.join('').includes(outside()), 'S06-4');
  await step('archive'); // meanwhile
  await move(outside('gone'), outside('exchange'));
  later(5);
  // Each job writes what is true when it runs, so the earlier one says nothing old.
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'archived']]);
  assert.deepEqual(
    jobs().map(({ status }) => status),
    ['done', 'done'],
  );
  for (const name of names()) {
    const { projects } = JSON.parse(readFileSync(join(outside('exchange', 'from-sia'), name), 'utf8'));
    assert.equal(projects[0].status, 'archived', name);
  }
});

test('AD-6: when every attempt failed, the next night brings the list', async (t) => {
  const { outside, jobs, later, runJobs, approve, published } = await place(t);
  await move(outside('exchange'), outside('gone'));
  await approve();
  for (let attempt = 1; attempt <= 5; attempt++) {
    await runJobs();
    later(130);
  }
  assert.deepEqual([jobs()[0].status, jobs()[0].attempts], ['failed', 5]);
  await move(outside('gone'), outside('exchange'));
  later(24 * 60);
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'approved']]);
});

test('AD-6: when every attempt failed, a restart brings the list too, also after an earlier one of the same day', async (t) => {
  const { outside, later, runJobs, approve, published, step } = await place(t);
  await approve();
  await published();
  await move(outside('exchange'), outside('gone'));
  await step('archive');
  for (let attempt = 1; attempt <= 5; attempt++) {
    await runJobs();
    later(130);
  }
  await move(outside('gone'), outside('exchange'));
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'archived']]);
});

test('AD-6: a list says what is true when it is written, also when the folder was slow', async (t) => {
  const { exchange, projects, person, approve, versionOf, runJobs, outside, names } = await place(t);
  await approve();
  const { highest } = exchange;
  exchange.highest = async (...given) => {
    exchange.highest = highest;
    projects.archiveProject(person(meera), 'SDC', { version: versionOf('SDC') }); // meanwhile
    return highest(...given);
  };
  await runJobs();
  const first = JSON.parse(readFileSync(outside('exchange', 'from-sia', names()[0]), 'utf8'));
  assert.equal(first.projects[0].status, 'archived');
});

test('AD-6: a list that is lost with its folder comes again, once a day', async (t) => {
  const { outside, jobs, later, runJobs, approve, published, names } = await place(t);
  await approve();
  await published();
  const count = jobs().length;
  await runJobs();
  assert.equal(jobs().length, count); // not with each start of the same day
  await move(outside('exchange', 'from-sia'), outside('gone'));
  later(24 * 60);
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'approved']]);
  assert.deepEqual(names(), ['project-list-00000001.json']);
});

test('AD-6: SIA writes no list while no project was ever approved', async (t) => {
  const { runJobs, names, jobs, step } = await place(t);
  await step('archive');
  await runJobs();
  assert.deepEqual([names(), jobs().map(({ status }) => status)], [[], ['done']]);
});

test('AD-10: a job that was cut off after it wrote the file writes the same list again, with the next number', async (t) => {
  const { change, names, approve, published, later, jobs, outside } = await place(t);
  await approve();
  const first = await published();
  // The server was killed before the job could say that it is done.
  change((transaction) => transaction.run("UPDATE job SET status = 'running', ended_at = NULL WHERE kind = ?", [KIND]));
  later(1);
  assert.deepEqual(await published(), first);
  assert.deepEqual(names(), ['project-list-00000001.json', 'project-list-00000002.json']);
  const contents = names().map((name) => JSON.parse(readFileSync(outside('exchange', 'from-sia', name), 'utf8')));
  assert.deepEqual(contents[0].projects, contents[1].projects);
  assert.equal(jobs()[0].status, 'done');
});

test('AD-10: a refused or a repeated step starts no job', async (t) => {
  const { jobs, approve, step, projects, versionOf } = await place(t);
  await approve();
  assert.equal((await step('archive', { version: 1 })).status, 409);
  assert.equal(jobs().length, 1);
  projects.onArchive(() => {
    throw new Error('the run is stuck');
  });
  assert.equal((await step('archive')).status, 500);
  assert.equal(jobs().length, 1);
  const version = versionOf('SDC') - 1;
  assert.equal((await step('approve', { version })).status, 200); // a repeat
  assert.equal(jobs().length, 1);
});

test('S08-2: a list that could not be written is tried again, also when the folder itself was there', async (t) => {
  const { exchange, approve, runJobs, jobs, later, published } = await place(t);
  await approve();
  const { write } = exchange;
  exchange.write = async () => {
    exchange.write = write;
    throw new Error('the disk is full');
  };
  await runJobs();
  assert.deepEqual([jobs()[0].status, jobs()[0].last_error], ['waiting', 'the disk is full']);
  later(1);
  assert.deepEqual(await published(), [['SDC', TITLE, 'AISMITH', 'approved']]);
});
