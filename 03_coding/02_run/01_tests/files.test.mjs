// The files of documents in the output folder: when they are written, what is in them, and what SIA leaves alone.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { lastTime } from '../../00_foundation/02_code/packages/jobs.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { CHECK, contentOf, filesOf, once, treeOf, WRITE } from './filing.mjs';
import { definitionOf } from './stage.mjs';

const { meera, tom } = PEOPLE;
const BRD = {
  document: 'SDC-BRD-PROJECT',
  definition: definitionOf({ type: 'brd', title: 'BRD', stage: 2 }),
};
const KILLED = 'the server ended';

test('AD-5: after a save a job writes the document into the output folder, and the page says so', async (t) => {
  const { save, read, said, jobsOf, fileRows, runJobs, inside, rows } = await filesOf(t);
  save('B', '  Goals\n\n- one\t|\n');
  assert.deepEqual([read(), await said()], [null, 'waiting']);
  assert.deepEqual(
    jobsOf().map(({ status, input }) => [status, input]),
    [['waiting', `{"document":${rows('document')[0].id}}`]], // S06-4: ids only
  );
  await runJobs();
  assert.equal(read(), contentOf([null, '  Goals\n\n- one\t|\n', null]));
  assert.equal(await said(), 'written');
  const [{ hash, id, ...row }] = fileRows();
  assert.match(hash, /^[0-9a-f]{64}$/);
  const at = '2026-12-27T10:01:00Z';
  assert.deepEqual(row, {
    ...{ org_id: 2, run_id: rows('run')[0].id, document_id: rows('document')[0].id, revision: 1 },
    ...{ output_folder: inside('sdc', 'sia'), path: 'runs/RUN-001/SDC-VISION-001-r0.1.md' },
    ...{ next_hash: null, problem: null, written_at: at, is_active: 1 },
    ...{ created_at: at, created_by: null, changed_at: at, changed_by: null },
  });
});

test('AD-5: another text in the same revision gets into its file, and every revision has a file of its own', async (t) => {
  const { save, set, read, runJobs, fileRows, said } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  save('A', 'Two');
  assert.equal(await said(), 'waiting'); // the file still has the earlier text
  await runJobs();
  assert.equal(read(), contentOf(['Two', null, null]));
  save('B', 'Three', { as: 'revision' });
  await runJobs();
  set('A', 'validated');
  save('A', 'Four'); // it is locked, so this starts r0.3
  await runJobs();
  assert.equal(read(), contentOf(['Two', null, null]));
  assert.equal(read({ revision: 'r0.2' }), contentOf(['Two', 'Three', null], { revision: 'r0.2' }));
  assert.equal(read({ revision: 'r0.3' }), contentOf(['Four', 'Three', null], { revision: 'r0.3' }));
  assert.deepEqual(
    fileRows().map(({ revision, written_at }) => [revision, written_at !== null]),
    [
      [1, true],
      [2, true],
      [3, true],
    ],
  );
});

test('a job that runs late still writes each revision with its own text', async (t) => {
  const { save, read, runJobs } = await filesOf(t);
  save('A', 'One');
  save('A', 'Two', { as: 'revision' });
  save('A', 'Three', { as: 'revision' });
  await runJobs();
  const texts = ['r0.1', 'r0.2', 'r0.3'].map((revision) => read({ revision }));
  assert.deepEqual(
    texts,
    ['One', 'Two', 'Three'].map((text, index) => contentOf([text, null, null], { revision: `r0.${index + 1}` })),
  );
});

test('AD-10: a save and its job are saved together, and a refused or repeated save or a status starts none', async (t) => {
  const { open, saveIn, set, jobsOf, runJobs, fileRows, said, runs, person } = await filesOf(t);
  const page = open('A');
  saveIn(page, 'One');
  await runJobs();
  const before = fileRows();
  saveIn(page, 'One'); // its answer was lost
  assert.throws(() => saveIn(page, 'Other', { by: tom }), { status: 409 });
  set('A', 'in_review');
  const { code, ...next } = open('A');
  const broken = (transaction) => {
    runs.saveChunk(transaction, person(tom), code, { ...next, text: 'Two', as: 'update' });
    throw new Error('the stage is broken');
  };
  assert.throws(() => runs.change(broken), /the stage is broken/);
  assert.deepEqual([jobsOf().length, fileRows(), await said()], [1, before, 'written']);
});

test('BR-PRJ-10, RULE-PRJ-13: after everything that a run can do, nothing outside the output folder has changed', async (t) => {
  const place = await filesOf(t);
  const { save, set, started, activate, switched, step, runJobs, night, outside, inside, useOutput } = place;
  await useOutput('sdc', 'sia');
  mkdirSync(inside('sdc', 'src'));
  writeFileSync(inside('sdc', 'src', 'main.js'), 'code of the application');
  writeFileSync(inside('sdc', 'SDC-VISION-001-r0.1.md'), 'has the same name');
  writeFileSync(inside('sdc', 'sia', 'notes.md'), 'of a person');
  await runJobs();
  // The exchange folder is not of the project: SIA writes its list for RAM there.
  const all = () => Object.entries(treeOf(outside())).filter(([path]) => !path.startsWith('exchange'));
  const before = all();
  save('A', 'One');
  await runJobs();
  save('A', '../../outside', { as: 'revision' });
  save('B', 'Two', BRD);
  set('A', 'validated');
  await started('Second', 'RUN-001');
  save('A', 'Other', { run: 'RUN-002' });
  await switched(activate, 'RUN-001');
  save('A', 'Three');
  await runJobs();
  assert.equal((await step('archive')).status, 200);
  night();
  await runJobs();
  assert.equal((await step('restore')).status, 200);
  night();
  await runJobs();
  const names = [
    ...['RUN-001/SDC-BRD-PROJECT-r0.1.md', 'RUN-001/SDC-VISION-001-r0.1.md', 'RUN-001/SDC-VISION-001-r0.2.md'],
    ...['RUN-001/SDC-VISION-001-r0.3.md', 'RUN-002/SDC-VISION-001-r0.1.md'],
  ];
  const isRun = ([path]) => path.startsWith('workspace/sdc/sia/runs');
  assert.deepEqual(
    all()
      .filter(isRun)
      .filter(([, content]) => content !== 'folder')
      .map(([path]) => path.slice('workspace/sdc/sia/runs/'.length)),
    names,
  );
  assert.deepEqual(
    all().filter((entry) => !isRun(entry)),
    before,
  );
});

test('AD-5: two saves shortly after each other: the file ends with the last text', async (t) => {
  for (const [name, isBefore] of [
    ['read', true],
    ['read', false],
    ['write', true],
    ['write', false],
  ]) {
    const { save, read, said, folders, runJobs, jobsOf } = await filesOf(t);
    save('A', 'One');
    // The second save comes while the job of the first one works.
    once(folders, name, async (work) => {
      if (isBefore) save('A', 'Two');
      const result = await work();
      if (!isBefore) save('A', 'Two');
      return result;
    });
    await runJobs();
    assert.deepEqual([read(), await said()], [contentOf(['Two', null, null]), 'written'], `${name} ${isBefore}`);
    assert.deepEqual(
      jobsOf().map(({ status, attempts }) => [status, attempts]),
      [
        ['done', 1],
        ['done', 1],
      ],
    );
  }
});

test('AD-5: while the file has an earlier text than the last save, the page says that it is waiting', async (t) => {
  const { save, said, folders, runJobs, fileRows } = await filesOf(t);
  save('A', 'One');
  let meanwhile;
  once(folders, 'write', async (work) => {
    const result = await work();
    save('A', 'Two');
    once(folders, 'read', async (next) => {
      meanwhile = [await said(), fileRows()[0].written_at]; // the first job is over, the second one begins
      return next();
    });
    return result;
  });
  await runJobs();
  assert.deepEqual([meanwhile, await said()], [['waiting', null], 'written']);
});

test('AD-5: when the server ends before or after it wrote the file, its own text is no change by hand', async (t) => {
  // Whether the file was written in the first attempt, and in the second one.
  for (const [isWritten, isWrittenAgain] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])
    for (const next of ['Two', 'Three']) {
      const { save, read, said, folders, runJobs, later, fileRows } = await filesOf(t);
      save('A', 'One');
      await runJobs();
      save('A', 'Two');
      once(folders, 'write', async (work) => {
        if (isWritten) await work();
        throw new Error(KILLED);
      });
      await runJobs();
      const [{ hash, next_hash, written_at }] = fileRows();
      assert.ok(hash && next_hash && hash !== next_hash && !written_at);
      assert.equal(read(), contentOf([isWritten ? 'Two' : 'One', null, null]));
      assert.equal(await said(), 'waiting');
      if (next !== 'Two') save('A', next); // somebody saves before the next attempt
      later(1);
      // The next attempt ends too, so one of three texts can be on the disk.
      once(folders, 'write', async (work) => {
        if (isWrittenAgain) await work();
        throw new Error(KILLED);
      });
      await runJobs();
      later(5);
      await runJobs();
      assert.deepEqual(
        [read(), await said()],
        [contentOf([next, null, null]), 'written'],
        `${isWritten} ${isWrittenAgain} ${next}`,
      );
      assert.equal(fileRows()[0].next_hash, null);
    }
});

test('AD-5: a file that somebody changed is left alone and says so, until it is as SIA wrote it or is gone', async (t) => {
  const { save, read, type, said, runJobs, night, pathOf, fileRows } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  const ours = read();
  type('of a person');
  save('A', 'Two');
  await runJobs();
  assert.deepEqual([read(), await said()], ['of a person', 'changed_by_hand']);
  const [known] = fileRows();
  // Every night and with every save it is looked at again.
  night();
  await runJobs();
  assert.deepEqual([read(), await said(), fileRows()[0]], ['of a person', 'changed_by_hand', known]);
  save('A', 'Three', { as: 'revision' }); // which gets a file of its own
  await runJobs();
  assert.deepEqual([read(), await said()], ['of a person', 'written']);
  // Put back: now SIA goes on with the text of this revision.
  type(ours);
  night();
  await runJobs();
  assert.equal(read(), contentOf(['Two', null, null]));
  type('of a person again');
  night();
  await runJobs();
  assert.equal(fileRows()[0].problem, 'changed_by_hand'); // seen without a save
  rmSync(pathOf());
  night();
  await runJobs();
  assert.equal(read(), contentOf(['Two', null, null]));
  assert.equal(fileRows()[0].problem, null);
});

test('AD-5: a change by hand between reading and writing is left alone too', async (t) => {
  const { save, read, type, said, folders, runJobs } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  const ours = read();
  save('A', 'Two');
  once(folders, 'write', (work) => {
    type('of a person');
    return work();
  });
  await runJobs();
  assert.deepEqual([read(), await said()], ['of a person', 'changed_by_hand']);
  type(ours);
  save('A', 'Three');
  await runJobs();
  assert.deepEqual([read(), await said()], [contentOf(['Three', null, null]), 'written']);
});

test('AD-5: a file that was there before SIA wrote one is left alone', async (t) => {
  const { save, read, type, said, runJobs, inside } = await filesOf(t);
  mkdirSync(inside('sdc', 'sia', 'runs', 'RUN-001'), { recursive: true });
  type('of a person');
  save('A', 'One');
  await runJobs();
  assert.deepEqual([read(), await said()], ['of a person', 'changed_by_hand']);
});

test('AD-5: other line endings are no change by hand', async (t) => {
  const { save, read, type, said, runJobs, night } = await filesOf(t);
  save('A', 'One\nmore');
  await runJobs();
  const other = read().replaceAll('\n', '\r\n');
  type(other);
  night();
  await runJobs();
  assert.deepEqual([read(), await said()], [other, 'written']); // nothing to do
  save('A', 'Two');
  await runJobs();
  assert.deepEqual([read(), await said()], [contentOf(['Two', null, null]), 'written']);
});

test('AD-5: at 04:00 every night a missing file is written again, of every revision', async (t) => {
  const { save, read, pathOf, runJobs, later, jobsOf, now, fileRows } = await filesOf(t);
  save('A', 'One');
  save('A', 'Two', { as: 'revision' });
  await runJobs();
  rmSync(pathOf());
  rmSync(pathOf({ revision: 'r0.2' }));
  const count = jobsOf(CHECK).length;
  const next = new Date(lastTime(4, now()));
  next.setDate(next.getDate() + 1);
  const minutes = (next - now()) / 60_000;
  later(minutes - 1);
  await runJobs();
  assert.deepEqual([read(), jobsOf(CHECK).length], [null, count]);
  later(1);
  await runJobs();
  assert.equal(jobsOf(CHECK).length, count + 1);
  assert.equal(read(), contentOf(['One', null, null]));
  assert.equal(read({ revision: 'r0.2' }), contentOf(['Two', null, null], { revision: 'r0.2' }));
  assert.ok(fileRows().every(({ written_at, problem }) => written_at && !problem));
});

test('S08-2: without the output folder the file waits, then it failed, and the next save brings it', async (t) => {
  const { save, read, said, runJobs, later, jobsOf, inside, outside, lines } = await filesOf(t);
  save('A', 'One');
  await move(inside('sdc'), outside('gone')); // moved away: SIA does not build it up again
  await runJobs();
  assert.deepEqual([await said(), jobsOf()[0].status], ['waiting', 'waiting']);
  later(1);
  await runJobs();
  assert.equal(await said(), 'waiting');
  later(5);
  await runJobs();
  assert.deepEqual([await said(), jobsOf()[0].status, jobsOf()[0].attempts], ['failed', 'failed', 3]);
  assert.ok(jobsOf()[0].last_error);
  for (const text of [lines.join(''), jobsOf()[0].last_error]) assert.ok(!text.includes('sdc'), 'S06-4');
  await move(outside('gone'), inside('sdc'));
  save('A', 'Two', { as: 'revision' });
  assert.equal(await said(), 'waiting');
  await runJobs();
  assert.equal(await said(), 'written');
  assert.equal(read(), contentOf(['One', null, null])); // also what failed before
});

test('S08-2: what failed is written the next night, also a file that is gone together with its folder', async (t) => {
  const { save, read, said, runJobs, later, night, inside, outside, jobsOf, fileRows } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  await move(inside('sdc'), outside('gone'));
  save('A', 'Two', { as: 'revision' });
  night();
  for (const minutes of [1, 5, 1]) {
    await runJobs();
    later(minutes);
  }
  assert.equal(await said(), 'failed');
  assert.equal(jobsOf(CHECK).at(-1).status, 'failed');
  assert.deepEqual(
    fileRows().map(({ revision, problem, written_at }) => [revision, problem, written_at !== null]),
    [
      [1, 'failed', false],
      [2, 'failed', false],
    ],
  );
  await move(outside('gone'), inside('sdc'));
  night();
  await runJobs();
  assert.deepEqual([await said(), jobsOf(CHECK).at(-1).status], ['written', 'done']);
  assert.equal(read({ revision: 'r0.2' }), contentOf(['Two', null, null], { revision: 'r0.2' }));
});

test('S08-2: one file that cannot be written does not stop the others, and only that one failed', async (t) => {
  const { save, get, runJobs, later, night, inside, fileRows } = await filesOf(t);
  mkdirSync(inside('sdc', 'sia', 'runs', 'RUN-001', 'SDC-VISION-001-r0.1.md'), { recursive: true }); // a folder
  save('A', 'One');
  save('A', 'Two', BRD);
  night();
  for (const minutes of [1, 5, 1]) {
    await runJobs();
    later(minutes);
  }
  const { documents } = (await get('/RUN-001')).body.data;
  assert.deepEqual(
    documents.map(({ code, file }) => [code, file]),
    [
      ['SDC-VISION-001', 'failed'],
      ['SDC-BRD-PROJECT', 'written'],
    ],
  );
  assert.equal(fileRows().length, 2);
});

test('S08-2: a missing file that cannot be written again is not shown as written', async (t) => {
  const { save, said, runJobs, later, night, pathOf, folders } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  rmSync(pathOf());
  night();
  const { write } = folders;
  folders.write = async () => {
    throw new Error('the disk is full');
  };
  const seen = [];
  for (const minutes of [1, 5, 1]) {
    await runJobs();
    seen.push(await said());
    later(minutes);
  }
  assert.deepEqual(seen, ['waiting', 'waiting', 'failed']);
  folders.write = write;
  night();
  await runJobs();
  assert.equal(await said(), 'written');
});

test('S08-2: an output folder that does not answer is asked once a night, and what was written there stays written', async (t) => {
  const { save, runJobs, later, night, folders, said, jobsOf } = await filesOf(t);
  save('A', 'One');
  save('A', 'Two', BRD);
  await runJobs();
  let reads = 0;
  const { read } = folders;
  folders.read = (...given) => {
    reads += 1;
    return read(...given);
  };
  let asked = 0;
  folders.kept = async () => {
    asked += 1;
    throw new Error('no answer');
  };
  night();
  for (const minutes of [1, 5, 1]) {
    await runJobs();
    later(minutes);
  }
  assert.deepEqual([asked, reads, await said()], [3, 0, 'written']);
  assert.deepEqual([jobsOf(CHECK).at(-1).status, jobsOf(CHECK).at(-1).last_error], ['failed', 'no answer']);
});

test('AD-5, S08-2: a file changed by hand still says so when the output folder does not answer', async (t) => {
  const { save, runJobs, later, night, folders, said, type, read, jobsOf } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  type('Mine');
  night();
  await runJobs();
  assert.equal(await said(), 'changed_by_hand');
  const { kept } = folders;
  folders.kept = async () => {
    throw new Error('no answer');
  };
  night();
  for (const minutes of [1, 5, 1]) {
    await runJobs();
    later(minutes);
  }
  assert.deepEqual([jobsOf(CHECK).at(-1).status, await said(), read()], ['failed', 'changed_by_hand', 'Mine']);
  folders.kept = kept;
});

test('S08-2: the server does other work while a whole project is marked as failed at night', async (t) => {
  const { save, runJobs, later, night, folders, said, database, change } = await filesOf(t);
  for (let count = 0; count < 20; count += 1) save('A', `Text ${count}`, { as: 'revision' });
  // Only the nightly job is left, and the folder does not answer. So no file is read, and nothing makes it wait.
  change((transaction) => transaction.run('DELETE FROM job WHERE kind = ?', [WRITE]));
  folders.kept = async () => {
    throw new Error('no answer');
  };
  night();
  for (const minutes of [1, 5]) {
    await runJobs();
    later(minutes);
  }
  const failed = () => database.get("SELECT count(*) AS n FROM document_file WHERE problem = 'failed'").n;
  assert.equal(failed(), 0);
  const seen = new Set();
  let isOver = false;
  const look = () => {
    if (isOver) return;
    seen.add(failed());
    setImmediate(look);
  };
  look();
  await runJobs();
  isOver = true;
  assert.deepEqual([await said(), failed()], ['failed', 20]);
  assert.ok(seen.size > 10, `seen in between: ${[...seen]}`);
});

test('BR-PRJ-10: after the project got another output folder, new files go there and earlier ones stay', async (t) => {
  const { save, read, said, runJobs, night, useOutput, fileRows, inside, jobsOf } = await filesOf(t);
  const other = ['sdc', 'other'];
  save('A', 'One');
  await runJobs();
  await useOutput(...other);
  night();
  await runJobs();
  assert.deepEqual([read(), read({ output: other }), await said()], [contentOf(['One', null, null]), null, 'written']);
  assert.ok(jobsOf(CHECK).every(({ status }) => status === 'done'));
  // The same revision once more: the earlier file stays as it was.
  save('A', 'Two');
  assert.equal(await said(), 'waiting');
  await runJobs();
  assert.equal(read(), contentOf(['One', null, null]));
  assert.deepEqual([read({ output: other }), await said()], [contentOf(['Two', null, null]), 'written']);
  assert.deepEqual(
    fileRows().map(({ output_folder, hash }) => [output_folder, hash !== null]),
    [
      [inside('sdc', 'sia'), true], // both known, for deleting the run
      [inside(...other), true],
    ],
  );
  // Back again: the file there is older than the last save, and gets its text.
  await useOutput('sdc', 'sia');
  assert.equal(await said(), 'waiting');
  night();
  await runJobs();
  assert.deepEqual([read(), await said()], [contentOf(['Two', null, null]), 'written']);
});

test('BR-PRJ-10: the folder of the moment counts, also when it changes between a save and its job or while it runs', async (t) => {
  const { save, read, said, runJobs, useOutput, folders, fileRows } = await filesOf(t);
  const [second, third] = [
    ['sdc', 'second'],
    ['sdc', 'third'],
  ];
  save('A', 'One');
  await useOutput(...second);
  once(folders, 'read', async (work) => {
    const found = await work();
    await useOutput(...third);
    return found;
  });
  await runJobs();
  assert.deepEqual([read(), read({ output: second })], [null, null]);
  assert.deepEqual([read({ output: third }), await said()], [contentOf(['One', null, null]), 'written']);
  assert.equal(fileRows().length, 1);
});

test('RULE-RUN-07, RULE-RUN-10: what was saved is still written after the run was deactivated or the project archived', async (t) => {
  const { save, read, said, runJobs, step, night, pathOf, deactivate, switched } = await filesOf(t);
  save('A', 'One');
  await switched(deactivate, 'RUN-001');
  assert.equal((await step('archive')).status, 200);
  await runJobs();
  assert.deepEqual([read(), await said()], [contentOf(['One', null, null]), 'written']);
  rmSync(pathOf());
  night();
  await runJobs();
  assert.equal(read(), contentOf(['One', null, null]));
});

test('S04-4: the rows of files get the customer of their project, before and after they were made', async (t) => {
  const { save, runJobs, fileRows, projects, person, database, change } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  // People of a customer keep it from changing.
  change((transaction) => transaction.run('UPDATE user_role_map SET is_active = 0 WHERE project_id IS NOT NULL'));
  const { version } = database.get("SELECT version FROM project WHERE code = 'SDC'");
  const { profile } = projects.getProject(person(meera), 'SDC').data;
  save('A', 'Two', { as: 'revision' });
  const given = { version, save: 'update', profile: { ...profile, customer: 'SOFTSMITH' } };
  await projects.saveWithFolders(person(meera, 'Platform admin'), 'SDC', given);
  await runJobs();
  assert.deepEqual(
    fileRows().map(({ org_id }) => org_id),
    [1, 1],
  );
});

test('nothing is written for a run that is deleted by now', async (t) => {
  const { save, read, runJobs, change, jobsOf, night, fileRows } = await filesOf(t);
  save('A', 'One');
  change((transaction) => transaction.run("UPDATE run SET deleted_at = '2026-12-27T10:00:00Z', is_active = 0"));
  await runJobs();
  night();
  await runJobs();
  assert.deepEqual([read(), fileRows(), jobsOf()[0].status], [null, [], 'done']);
});

test('a project without an output folder has no files, and nothing fails', async (t) => {
  const { save, said, runJobs, change, jobsOf, fileRows } = await filesOf(t);
  change((transaction) => transaction.run("UPDATE project_revision SET output_folder = ''"));
  save('A', 'One');
  await runJobs();
  assert.deepEqual([await said(), jobsOf()[0].status, fileRows()], ['waiting', 'done', []]);
});

test('the job of a save and the nightly one never work on files at the same time', async (t) => {
  const { save, read, said, folders, runJobs, night, jobsOf } = await filesOf(t);
  let [now, most] = [0, 0];
  for (const name of ['read', 'write']) {
    const real = folders[name];
    folders[name] = async (...given) => {
      now += 1;
      most = Math.max(most, now);
      try {
        return await real(...given);
      } finally {
        now -= 1;
      }
    };
  }
  save('A', 'One');
  save('A', 'Two', BRD);
  night(); // so both kinds are due
  await runJobs();
  assert.deepEqual([most, read(), await said()], [1, contentOf(['One', null, null]), 'written']);
  assert.ok([...jobsOf(WRITE), ...jobsOf(CHECK)].every(({ status }) => status === 'done'));
});

test('AD-5: a text gets into the file exactly as it is saved, also with signs of many languages', async (t) => {
  const { save, runJobs, pathOf } = await filesOf(t);
  const text = '| a | b |\n|---|---|\n\n    code  \n```\n<script>alert(1)</script>\n```\nनमस्ते 😀 ü';
  save('C', text);
  await runJobs();
  assert.deepEqual(readFileSync(pathOf()), Buffer.from(contentOf([null, null, text]), 'utf8'));
});
