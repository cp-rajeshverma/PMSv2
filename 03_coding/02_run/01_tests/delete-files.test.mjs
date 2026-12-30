// The files of a deleted run: in the output folder, where a person can have changed them, and in the exchange folder.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { hashOf } from '../../00_foundation/02_code/packages/folders.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { deletesOf, SECRET } from './deleting.mjs';
import { once } from './filing.mjs';

const FILE = (revision, run = 'RUN-001') => `runs/${run}/SDC-VISION-001-${revision}.md`;
const NAMES = ['r0.1', 'r0.2'].map((revision) => `SDC-VISION-001-${revision}.md`);
const REMOVE = 'run_file_removal';
const CHECK = 'run_file_removal_check';
const CLEAN = { files_kept: [], files_not_checked: false };
const leftOf = ({ data: { files_kept, files_not_checked } }) => ({ files_kept, files_not_checked });

test('BR-RUN-12, RULE-RUN-19: a job deletes the files, then the empty folder of the run, then the rows, and nothing else', async (t) => {
  const { deleted, runJobs, filesIn, leftRows, jobsOf, rows, inside } = await deletesOf(t);
  writeFileSync(inside('sdc', 'sia', 'runs', 'mine.md'), 'of a person');
  assert.deepEqual([filesIn(), filesIn('RUN-002')], [NAMES, NAMES.slice(0, 1)]);
  const others = rows('document_file').filter(({ path }) => path.startsWith('runs/RUN-002/'));
  assert.deepEqual(leftOf(await deleted()), CLEAN);
  // Switched off in the same change, and not lost when the server ends now.
  assert.deepEqual(filesIn(), NAMES);
  assert.deepEqual(
    leftRows()
      .map((row) => [row.path, row.document_id, row.problem, row.hash !== null, row.changed_by])
      .sort(),
    ['r0.1', 'r0.2'].map((revision) => [FILE(revision), null, null, true, 2]),
  );
  assert.deepEqual(
    jobsOf(REMOVE).map(({ input, status }) => [input, status]),
    [['{"run":1}', 'waiting']],
  );
  await runJobs();
  assert.deepEqual(readdirSync(inside('sdc', 'sia', 'runs')).sort(), ['RUN-002', 'mine.md']);
  assert.deepEqual(rows('document_file'), others);
  assert.equal(jobsOf(REMOVE)[0].status, 'done');
});

test('RULE-RUN-19, AD-5: a file that somebody changed by hand stays with its row and is named, also in a repeat', async (t) => {
  const { deleted, remove, runJobs, type, read, filesIn, leftRows, night, versionOf, inside } = await deletesOf(t);
  type('mine', 'r0.1');
  writeFileSync(inside('sdc', 'sia', 'runs', 'RUN-001', 'note.txt'), 'of a person');
  const version = versionOf('RUN-001');
  const answer = await deleted();
  assert.deepEqual(leftOf(answer), { files_kept: [FILE('r0.1')], files_not_checked: false });
  await runJobs();
  assert.deepEqual([filesIn(), read('r0.1')], [[NAMES[0], 'note.txt'], 'mine']);
  assert.deepEqual(
    leftRows().map(({ path, problem }) => [path, problem]),
    [[FILE('r0.1'), 'changed_by_hand']],
  );
  assert.deepEqual((await remove('RUN-001', { version })).body, answer);
  night();
  await runJobs();
  assert.equal(read('r0.1'), 'mine');
  assert.equal(leftRows().length, 1);
});

test('RULE-RUN-19: a file that was named as changed stays, also when it is put back before the job, and its row goes with it', async (t) => {
  const { deleted, runJobs, type, read, leftRows, fileOf, night } = await deletesOf(t);
  const text = read('r0.1');
  type('mine', 'r0.1');
  assert.deepEqual((await deleted()).data.files_kept, [FILE('r0.1')]);
  type(text, 'r0.1');
  await runJobs();
  assert.equal(read('r0.1'), text);
  rmSync(fileOf('r0.1'));
  night();
  await runJobs();
  assert.deepEqual(leftRows(), []);
});

test('RULE-RUN-19, AD-5: a file that somebody changes between the answer and the job stays too', async (t) => {
  const { deleted, remove, runJobs, type, read, versionOf, lines } = await deletesOf(t);
  const version = versionOf('RUN-001');
  assert.deepEqual(leftOf(await deleted()), CLEAN);
  type('mine', 'r0.2');
  await runJobs();
  assert.equal(read('r0.2'), 'mine');
  // The page did not name it, so at least the log says it, without a path.
  const said = lines.filter((line) => line.includes('files_of_deleted_run_stay'));
  assert.equal(said.length, 1);
  assert.ok(said[0].includes('"changed":1') && !said[0].includes('SDC-VISION'));
  assert.deepEqual((await remove('RUN-001', { version })).body.data.files_kept, [FILE('r0.2')]);
});

test('AD-5: other line endings, a file that is gone, and one that was put back since are no change by hand', async (t) => {
  const { deleted, runJobs, type, read, fileOf, filesIn, change } = await deletesOf(t);
  type(read('r0.1').replaceAll('\n', '\r\n'), 'r0.1');
  rmSync(fileOf('r0.2'));
  // The night found a change, and the person has put the file back since.
  change((transaction) => transaction.run("UPDATE document_file SET problem = 'changed_by_hand' WHERE revision = 1"));
  assert.deepEqual(leftOf(await deleted()), CLEAN);
  await runJobs();
  assert.equal(filesIn(), null);
});

test('RULE-RUN-19: files go from every output folder that the project had', async (t) => {
  const { useOutput, switched, activate, save, runJobs, published, deleted, filesIn } = await deletesOf(t);
  await switched(activate, 'RUN-001');
  useOutput('sdc', 'other');
  save('C', 'More', { as: 'revision' });
  await runJobs();
  await switched(activate, 'RUN-002');
  save('B', 'More', { run: 'RUN-002' });
  await published('RUN-002');
  const other = ['sdc', 'other'];
  assert.ok(filesIn('RUN-001', other).includes('SDC-VISION-001-r0.3.md'));
  assert.deepEqual(leftOf(await deleted()), CLEAN);
  await runJobs();
  assert.deepEqual([filesIn(), filesIn('RUN-001', other)], [null, null]);
  assert.notEqual(filesIn('RUN-002'), null);
});

test('S08-2: without the output folder the run is deleted, the answer says that SIA does not know, and a later night removes the files', async (t) => {
  const { deleted, remove, runJobs, inside, filesIn, leftRows, night, jobsOf, versionOf } = await deletesOf(t);
  const version = versionOf('RUN-001');
  await move(inside('sdc'), inside('away'));
  const answer = await deleted();
  assert.deepEqual(leftOf(answer), { files_kept: [], files_not_checked: true });
  await runJobs();
  assert.deepEqual(
    jobsOf(REMOVE).map(({ status }) => status),
    ['done'],
  ); // nothing to try again in a minute
  assert.equal(leftRows().length, 2);
  assert.deepEqual((await remove('RUN-001', { version })).body, answer);
  await move(inside('away'), inside('sdc'));
  assert.deepEqual(filesIn(), NAMES);
  night();
  await runJobs();
  assert.deepEqual([filesIn(), leftRows()], [null, []]);
  assert.deepEqual(leftOf((await remove('RUN-001', { version })).body), CLEAN);
});

test('S08-2: a file that cannot be removed does not stop the others, and is tried again', async (t) => {
  const { deleted, remove, runJobs, folders, filesIn, leftRows, wait, jobsOf, versionOf } = await deletesOf(t);
  const version = versionOf('RUN-001');
  await deleted();
  once(folders, 'remove', () => {
    throw new Error('in use');
  });
  await runJobs();
  assert.equal(filesIn().length, 1);
  assert.equal(jobsOf(REMOVE)[0].status, 'waiting');
  assert.deepEqual(leftOf((await remove('RUN-001', { version })).body), { files_kept: [], files_not_checked: true });
  wait(1);
  await runJobs();
  assert.deepEqual([filesIn(), leftRows(), jobsOf(REMOVE)[0].status], [null, [], 'done']);
});

test('S08-6: an output folder that does not answer holds up nobody for long, and the answer says so', async (t) => {
  const { deleted, folders, filesIn, runJobs } = await deletesOf(t);
  let goOn;
  once(folders, 'read', async (real) => {
    await new Promise((done) => {
      goOn = done;
    });
    return real();
  });
  const began = Date.now();
  assert.deepEqual(leftOf(await deleted()), { files_kept: [], files_not_checked: true });
  assert.ok(Date.now() - began < 7000);
  goOn();
  await runJobs();
  assert.equal(filesIn(), null);
});

/** RUN-001 is inactive and has a text that is not in its file yet. */
async function withLateText(t) {
  const place = await deletesOf(t, { isPublished: false });
  await place.switched(place.activate, 'RUN-001');
  place.save('A', 'Another text');
  await place.switched(place.activate, 'RUN-002');
  return place;
}
const moment = () => new Promise((done) => setTimeout(done, 300));

test('AD-5: while SIA looks at a file for the answer it does not write it, so its own text is no change by hand', async (t) => {
  const { folders, deleted, runJobs, filesIn, leftRows } = await withLateText(t);
  let jobs;
  once(folders, 'read', async (real) => {
    jobs = runJobs(); // the job of the save has to wait
    await moment();
    return real();
  });
  assert.deepEqual(leftOf(await deleted()), CLEAN);
  await jobs;
  await runJobs();
  assert.deepEqual([filesIn(), leftRows()], [null, []]);
});

test('AD-5, AD-10: a run that is deleted while SIA writes one of its files leaves no file', async (t) => {
  const { folders, deleted, runJobs, filesIn, leftRows } = await withLateText(t);
  let answer;
  // The text is prepared and not in the file yet. Writing takes longer than the person waits.
  once(folders, 'write', async (real) => {
    answer = await deleted();
    await moment(); // the job of the deletion is due now, and has to wait
    return real();
  });
  await runJobs();
  assert.deepEqual(leftOf(answer), { files_kept: [], files_not_checked: true });
  assert.deepEqual([filesIn(), leftRows()], [null, []]);
});

test('AD-5: when the server ended while it wrote a file, its text and the unfinished file go too', async (t) => {
  const { deleted, runJobs, type, filesIn, fileOf, change, leftRows } = await deletesOf(t);
  // It ended after the file was written and before its hash was noted, and at another file before the last step.
  type('new text', 'r0.1');
  change((transaction) =>
    transaction.run('UPDATE document_file SET next_hash = ? WHERE revision = 1', [hashOf('new text')]),
  );
  writeFileSync(`${fileOf('r0.2')}.unfinished`, SECRET);
  assert.deepEqual(leftOf(await deleted()), CLEAN);
  await runJobs();
  assert.deepEqual([filesIn(), leftRows()], [null, []]);
});

test('AD-10: jobs that were on their way for the run write nothing any more, and nothing fails', async (t) => {
  const { switched, activate, deactivate, save, deleted, runJobs, filesIn, database, night, rows } = await deletesOf(
    t,
    {
      isPublished: false,
    },
  );
  await switched(activate, 'RUN-001');
  save('C', 'Late', { as: 'revision' });
  await switched(deactivate, 'RUN-001');
  await deleted();
  await runJobs();
  night();
  await runJobs();
  assert.equal(filesIn(), null);
  assert.ok(rows('document_file').every(({ is_active }) => is_active === 1));
  assert.deepEqual(database.all("SELECT kind FROM job WHERE status = 'failed'"), []);
});

/* ---- The exchange folder ---- */
test('RULE-RUN-19, ADR-003: the earlier published files of the run go, those of others and the newest one stay', async (t) => {
  const { deleted, runJobs, switched, activate, save, published, numbers, ofRam, pathOf } = await deletesOf(t);
  await switched(activate, 'RUN-001');
  save('A', 'Again');
  await published('RUN-001');
  await switched(activate, 'RUN-002');
  save('B', 'More', { run: 'RUN-002' });
  await published('RUN-002');
  assert.deepEqual(numbers(), [1, 2, 3, 4]); // RUN-001, RUN-002, RUN-001, RUN-002
  await deleted();
  await runJobs();
  assert.deepEqual(numbers(), [2, 4]);
  assert.equal((await ofRam()).run.code, 'RUN-002');
  for (const name of readdirSync(pathOf())) assert.ok(!readFileSync(pathOf(name), 'utf8').includes(SECRET), name);
});

test('RULE-RUN-19: a file of the run that SIA does not know after a restore goes too, and an unfinished one', async (t) => {
  const { deleted, runJobs, putLater, published, numbers, pathOf, ofRam, save, names } = await deletesOf(t);
  const earlier = JSON.parse(readFileSync(pathOf('run-SDC-00000001.json'), 'utf8'));
  await putLater(9, { run: earlier.run, documents: earlier.documents });
  save('B', 'More', { run: 'RUN-002' });
  await published('RUN-002');
  writeFileSync(pathOf('run-SDC-00000003.json.unfinished'), SECRET);
  assert.deepEqual(numbers().slice(-2), [9, 10]);
  await deleted();
  await runJobs();
  assert.deepEqual(names(), ['run-SDC-00000002.json', 'run-SDC-00000010.json']);
  assert.equal((await ofRam()).run.code, 'RUN-002');
});

test('RULE-RUN-19, S08-2: when the exchange folder is away after the deletion, a later night removes the files, also one that SIA does not know', async (t) => {
  const {
    published,
    putLater,
    save,
    pathOf,
    deleted,
    allAttempts,
    outside,
    numbers,
    night,
    runJobs,
    jobsOf,
    lines,
    filesIn,
  } = await deletesOf(t);
  const { run, documents } = JSON.parse(readFileSync(pathOf('run-SDC-00000001.json'), 'utf8'));
  await putLater(9, { run, documents }); // after a restore
  save('B', 'More', { run: 'RUN-002' });
  await published('RUN-002');
  await deleted();
  await move(outside('exchange'), outside('gone'));
  await allAttempts();
  assert.equal(filesIn(), null); // the output folder does not wait for the other one
  assert.equal(jobsOf(REMOVE)[0].status, 'failed');
  assert.ok(lines.some((line) => line.includes('job_failed') && line.includes(REMOVE)));
  await move(outside('gone'), outside('exchange'));
  assert.deepEqual(numbers(), [1, 2, 9, 10]);
  night();
  await runJobs();
  assert.deepEqual(numbers(), [2, 10]);
  assert.ok(jobsOf(CHECK).at(-1).status === 'done');
});

test('RULE-RUN-19: a night leaves the file of another run alone that has a number of a failed publish of the deleted one', async (t) => {
  const { deleted, runJobs, night, change, numbers } = await deletesOf(t);
  await deleted();
  await runJobs();
  assert.deepEqual(numbers(), [2]);
  // After a restore a number can be taken: file 2 is of RUN-002, and by the rows of now it was tried for RUN-001.
  change((transaction) => transaction.run('UPDATE run_publish SET run_id = 1 WHERE sequence = 2'));
  night();
  await runJobs();
  assert.deepEqual(numbers(), [2]);
});

test('RULE-RUN-19: a file that is known as changed by hand is named, also when its folder is away', async (t) => {
  const { deleted, change, inside } = await deletesOf(t);
  change((transaction) => transaction.run("UPDATE document_file SET problem = 'changed_by_hand' WHERE revision = 1"));
  await move(inside('sdc'), inside('away'));
  assert.deepEqual(leftOf(await deleted()), { files_kept: [FILE('r0.1')], files_not_checked: true });
});

test('RULE-RUN-19: an output folder with a problem does not hide a changed file in another one', async (t) => {
  const { deleted, folders, change, inside, type } = await deletesOf(t);
  const other = inside('sdc', 'other'); // the one that SIA looks at first
  change((transaction) => transaction.run('UPDATE document_file SET output_folder = ? WHERE revision = 1', [other]));
  type('mine', 'r0.2');
  const { kept } = folders;
  folders.kept = async (output) => {
    if (output === other) throw new Error('it is a link');
    return kept(output);
  };
  assert.deepEqual(leftOf(await deleted()), { files_kept: [FILE('r0.2')], files_not_checked: true });
});

test('S08-2: at night a problem with the files of one project does not stop the others', async (t) => {
  const { deleted, exchange, create, approve, person, started, switched, deactivate, night, runJobs } =
    await deletesOf(t);
  const by = PEOPLE.meera;
  create({ code: 'OTHER', title: 'Other' }, person(by, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by, code: 'OTHER' });
  await switched(deactivate, 'RUN-001', { by, code: 'OTHER' });
  await deleted('RUN-001', { by, code: 'OTHER' });
  await deleted();
  await runJobs();
  const asked = [];
  exchange.removeEarlier = async (_kind, project) => {
    asked.push(project);
    throw new Error('in use');
  };
  night();
  await runJobs();
  assert.deepEqual(asked.sort(), ['OTHER', 'SDC']);
});

test('AD-10: at 04:00 every night SIA looks for what is left', async (t) => {
  const { night, runJobs, jobsOf, pathOf } = await deletesOf(t);
  const before = jobsOf(CHECK).length;
  night();
  await runJobs();
  await runJobs();
  assert.equal(jobsOf(CHECK).length, before + 1);
  assert.ok(existsSync(pathOf('run-SDC-00000001.json'))); // nothing was deleted, so nothing goes
});
