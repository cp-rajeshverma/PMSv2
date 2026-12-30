// The key flow of runs in a real browser, with SIA as it is started on a server: as a process of its own.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Database } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';
import { createExchange } from '../../00_foundation/02_code/packages/exchange.mjs';
import { createFolders } from '../../00_foundation/02_code/packages/folders.mjs';
import { createJobs } from '../../00_foundation/02_code/packages/jobs.mjs';
import { modulesOf } from '../../00_foundation/02_code/sia/modules.mjs';
import { CHOICES } from '../../01_project/01_tests/complete.mjs';
import {
  addRajesh,
  firstPerson,
  flowTests,
  installationOf,
  MEERA,
  personOn,
  RAJESH,
} from '../../01_project/01_tests/flow.mjs';
import { form, PEOPLE } from '../../01_project/01_tests/place.mjs';
import { PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { contentOf, treeOf } from './filing.mjs';
import { SCHEMAS } from './publishing.mjs';
import { DOCUMENT, stageOf } from './stage.mjs';

const RUNS = '#/projects/SDC/runs';
const CONFIRM = 'dialog form .row button:not([data-cancel])';
const QUIET = { info() {}, warn() {}, error() {} };
const SECONDS = 20;
const LATEST = 8; // entries that the page of a run shows
/** The texts of both runs. Chunk A is the same in both, although a line breaks somewhere else. */
const SAME = ['Teams order parts in one place.', 'Teams order parts\nin one   place.'];
const [EARLIER, OTHER, LATER] = ['Goals of the first attempt', 'Goals of another attempt', 'Risks, written afterwards'];
const PURPOSES = ['First approach', 'Shorter chunks', 'A last idea'];

/**
 * What colleagues do while SIA is stopped, by the rules of the services: nobody else can open its database while it runs.
 * Documents come from the test stage, because no stage is built yet. The jobs stay in the database, and SIA does them after
 * its start. So the process of SIA has nothing of the test in it.
 */
async function meanwhile(env, work) {
  const now = () => new Date();
  const { DATABASE_FILE: file, BACKUP_DIR: backupFolder } = env;
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const database = await openDatabase({ app: 'sia', file, backupFolder, scripts, now, log: QUIET });
  try {
    const parts = {
      folders: createFolders({ workspace: env.WORKSPACE_DIR, platform: [] }),
      exchange: createExchange({ folder: env.EXCHANGE_DIR, app: 'sia', log: QUIET }),
      jobs: createJobs({ database, now, log: QUIET }), // never opened
    };
    const modules = modulesOf({ database, now, settings: env, log: QUIET, ...parts });
    const person = (id, role) => ({ id, name: id === PEOPLE.meera ? 'Meera Shah' : 'Rajesh V', role });
    await work({ ...modules, database, person });
  } finally {
    database.close();
  }
}

/**
 * SDC with real folders, created and approved by Meera, and sent by Rajesh, who gets an account in between. How they do it
 * on the pages is the flow of 01_project.
 */
async function approvedProject(env, repository) {
  const people = ({ person }) => [person(PEOPLE.meera, 'Platform admin'), person(PEOPLE.rajesh, 'Project admin')];
  await meanwhile(env, async (modules) => {
    modules.library.loadFirst(); // as the first start of SIA does it
    const folders = { repository_folder: repository, output_folder: join(repository, 'sia') };
    const given = { description: 'Teams order parts.', customer: 'AISMITH', ...CHOICES, ...folders };
    await modules.projects.createWithFolders(people(modules)[0], form(given), modules.database.change);
  });
  addRajesh(env);
  await meanwhile(env, async (modules) => {
    const { projects } = modules;
    const [meera, rajesh] = people(modules);
    const seen = () => ({ version: projects.getProject(meera, 'SDC').data.version });
    await projects.sendProject(rajesh, 'SDC', seen());
    projects.approveProject(meera, 'SDC', seen());
  });
}

/**
 * Waits until something is as wanted. Otherwise the test says what it is instead. A file can get its name, or go, between
 * the look into its folder and reading it: then the next look counts.
 */
async function becomes(get, wanted, what) {
  const end = Date.now() + SECONDS * 1000;
  const look = async () => {
    try {
      return await get();
    } catch (error) {
      if (!['ENOENT', 'EBUSY', 'EPERM'].includes(error.code)) throw error;
      return error.message;
    }
  };
  let found = await look();
  while (!isDeepStrictEqual(found, wanted) && Date.now() < end) {
    await sleep(50);
    found = await look();
  }
  assert.deepEqual(found, wanted, what);
}

/** The file of a run in the exchange folder as RAM finds, reads and checks it, as [run, its chunks], or null. */
function ramOf(env) {
  const ram = createExchange({ folder: env.EXCHANGE_DIR, app: 'ram', log: QUIET });
  return async () => {
    const [file] = await ram.newest('run');
    if (!file) return null;
    const { run, documents, published_by: by, project } = await ram.read(file, SCHEMAS);
    assert.deepEqual([project, by, documents.map(({ code }) => code)], ['SDC', 'Rajesh V', [DOCUMENT]]);
    return [run.code, run.purpose, ...documents[0].chunks.map(({ status, text }) => [status, text])];
  };
}

async function keyFlow(t, { browser, folder, look }) {
  const { address, env, run, stop } = await installationOf(t, folder);
  const link = await firstPerson(folder, env);
  const repository = join(realpathSync.native(env.WORKSPACE_DIR), 'aismith', 'sdc');
  await approvedProject(env, repository);
  const lines = [];
  let sia = run();
  await sia.line('started');
  /** Colleagues save something in the active run while SIA is stopped. The page stays open and does not notice. */
  const work = async (save) => {
    await stop(sia);
    lines.push(...sia.lines);
    await meanwhile(env, (modules) => save(stageOf(modules)));
    sia = run();
    await sia.line('started');
  };

  const rajesh = await personOn(t, browser, look);
  const { read, use, until, inDialog, noDialog, titled, text, texts, has } = rajesh;
  await rajesh.open(address);
  await rajesh.signIn(RAJESH, 'Runs');
  const ready = () => until("document.querySelector('.skel') === null && document.querySelector('dialog') === null");
  const listed = (...wanted) =>
    becomes(
      () =>
        read(
          "[...document.querySelectorAll('tbody tr')].map((row) => [row.querySelector('a').textContent, row.querySelector('.badge').textContent.slice(1), row.querySelector('.tag')?.textContent ?? ''])",
        ),
      wanted,
      'the list',
    );
  const toRuns = async () => {
    await use(`.crumb a[href="${RUNS}"]`);
    await titled('Runs');
    await ready();
  };
  const toRun = async (code) => {
    await use(`main a[href="${RUNS}/${code}"]`);
    await titled(code);
    await ready();
  };
  /** The page as it is after a new start of SIA. */
  const again = async (title) => {
    await rajesh.open(`${address}/${await rajesh.address()}`);
    await titled(title);
    await ready();
  };
  const answer = async (question, sentences) => {
    await inDialog(question);
    for (const sentence of sentences) await inDialog(sentence);
    await rajesh.look(question);
    await use(CONFIRM);
    await noDialog();
  };

  /* What has to be true after each step, also outside of the page. */
  const ram = ramOf(env);
  const inExchange = () => {
    const half = join(env.EXCHANGE_DIR, 'from-sia');
    return existsSync(half) ? readdirSync(half).filter((name) => name.startsWith('run-')) : [];
  };
  const inOutput = () => {
    const root = join(repository, 'sia', 'runs');
    return existsSync(root) ? treeOf(root) : {};
  };
  /** The latest activity that the server gives with each run, the newest first. */
  const activity = (runs) =>
    read(
      `Promise.all(${JSON.stringify(runs)}.map((one) => fetch('/api/v1/projects/SDC/runs/' + one).then((found) => found.json()).then(({ data }) => data.activity.map(({ by, text }) => by + ' ' + text))))`,
    );
  const now = { published: [], shown: null, files: {}, entries: {} };
  /** changes: what this step has changed. entries: { run: what was added }. Everything else has to be as before. */
  const check = async (step, { entries = {}, ...changes } = {}) => {
    Object.assign(now, changes);
    for (const [code, added] of Object.entries(entries)) {
      if (added === null) delete now.entries[code];
      else now.entries[code] = [...added.toReversed(), ...(now.entries[code] ?? [])];
    }
    await becomes(inExchange, now.published, `${step}: the exchange folder`);
    assert.deepEqual(await ram(), now.shown, `${step}: what RAM reads`);
    await becomes(inOutput, now.files, `${step}: the output folder`);
    const runs = Object.keys(now.entries);
    assert.deepEqual(
      await activity(runs),
      Object.values(now.entries).map((list) => list.slice(0, LATEST)),
      `${step}: the activity`,
    );
  };
  /** The folder of a run with its document. */
  const filesOf = (code, chunks) => ({
    [code]: 'folder',
    [`${code}/${DOCUMENT}-r0.1.md`]: contentOf(chunks, { run: code }),
  });
  const start = async (purpose, sentences) => {
    await use('[data-new]');
    await inDialog('The run starts empty, with the configuration of now.');
    await rajesh.fill('purpose', purpose);
    await answer('New run', sentences);
  };
  const publish = async (code, sentences) => {
    await use('[data-publish=now]');
    await answer(`Publish ${code}?`, sentences);
    await until("document.querySelector('#published')?.textContent.includes('no changes since')");
  };

  // Rajesh starts the first run, and the team works in it.
  await ready();
  assert.equal(await text('main .state h2'), 'No runs yet');
  await check('no run');
  await start(PURPOSES[0], []);
  await listed(['RUN-001', 'Active', '']);
  await check('the first run', { entries: { 'RUN-001': ['Rajesh V started the run'] } });
  await work(({ save, set }) => {
    save('A', SAME[0]);
    set('A', 'validated', { by: PEOPLE.meera });
    save('B', EARLIER);
  });
  await again('Runs');
  const first = filesOf('RUN-001', [SAME[0], EARLIER, null]);
  await check('work in the first run', {
    files: first,
    entries: {
      'RUN-001': [
        ...['Rajesh V saved Vision chunk A in r0.1', 'Meera Shah validated Vision chunk A'],
        'Rajesh V saved Vision chunk B in r0.1',
      ],
    },
  });

  // It is published, so there is something that the second run replaces.
  await toRun('RUN-001');
  assert.deepEqual(await texts('.chunk .badge'), ['✓Validated', '✎Draft', '○Not started']);
  await rajesh.look('the page of a run');
  await publish('RUN-001', [
    ...['1 document, 1 of 3 chunks validated. RAM shows nothing of this project yet.', '1 chunk has no text yet.'],
  ]);
  const inRam = ['RUN-001', PURPOSES[0], ['validated', SAME[0]], ['draft', EARLIER], ['not_started', null]];
  await check('the first publish', {
    ...{ published: ['run-SDC-00000001.json'], shown: inRam },
    entries: { 'RUN-001': ['Rajesh V published the run'] },
  });

  // 1 and 2: the second approach. The earlier run is deactivated and loses nothing, and RAM still shows it.
  await toRuns();
  await start(PURPOSES[1], ['RUN-001 is active and will be deactivated. Nothing in it is lost.']);
  await listed(['RUN-002', 'Active', ''], ['RUN-001', 'Inactive', 'In RAM']);
  await rajesh.look('the list');
  await check('the second run', {
    entries: {
      'RUN-001': ['Rajesh V deactivated the run, because RUN-002 was started'],
      'RUN-002': ['Rajesh V started the run'],
    },
  });
  await work(({ save, set }) => {
    const there = { run: 'RUN-002', by: PEOPLE.meera };
    save('A', SAME[1], there);
    save('B', OTHER, there);
    set('B', 'validated', there);
  });
  await again('Runs');
  const second = filesOf('RUN-002', [SAME[1], OTHER, null]);
  await check('work in the second run', {
    files: { ...first, ...second },
    entries: {
      'RUN-002': [
        ...['Meera Shah saved Vision chunk A in r0.1', 'Meera Shah saved Vision chunk B in r0.1'],
        'Meera Shah validated Vision chunk B',
      ],
    },
  });

  // 3 and 4: both runs side by side, and only what differs.
  for (const code of ['RUN-001', 'RUN-002']) await use(`[data-pick="${code}"]`, ' ');
  await use('[data-compare]');
  await titled('Compare RUN-001 and RUN-002');
  await ready();
  assert.equal(await text('[data-count]'), 'Chunks: 1 different, 1 the same, 0 only in one run.');
  const chunks = () =>
    read(
      "[...document.querySelectorAll('[data-result]')].filter((one) => one.checkVisibility()).map((one) => one.querySelector('.tag').textContent)",
    );
  assert.deepEqual(await chunks(), ['Same text', 'Different text', 'No text to compare']);
  await use('[data-only-different]', ' ');
  assert.deepEqual(await chunks(), ['Different text', 'No text to compare']);
  await use('[data-chunk="B"] summary');
  await until("document.querySelectorAll('[data-chunk=B] [data-text]').length === 2");
  assert.deepEqual(await texts('[data-chunk=B] [data-text]'), [EARLIER, OTHER]);
  await rajesh.look('the comparison');
  await check('comparing');

  // 5: the second one is better. It replaces the first one in RAM.
  await toRun('RUN-002');
  await publish('RUN-002', ['1 of 3 chunks validated. It replaces RUN-001 there.']);
  await check('the second publish', {
    published: ['run-SDC-00000001.json', 'run-SDC-00000002.json'],
    shown: ['RUN-002', PURPOSES[1], ['draft', SAME[1]], ['validated', OTHER], ['not_started', null]],
    entries: { 'RUN-002': ['Rajesh V published the run'] },
  });

  // If it fails: the first one was better. The team goes on where it stopped.
  await toRuns();
  await listed(['RUN-002', 'Active', 'In RAM'], ['RUN-001', 'Inactive', '']);
  await use('[data-switch=activate][data-run="RUN-001"]');
  await answer('Activate RUN-001?', [
    'RUN-002 is active and will be deactivated. Nothing in it is lost. The team then saves into RUN-001.',
  ]);
  await listed(['RUN-002', 'Inactive', 'In RAM'], ['RUN-001', 'Active', '']);
  // RAM shows the second one, so nobody can delete it.
  assert.equal(await has('[data-delete]'), false);
  assert.match(await text('[data-why]'), /^RAM shows RUN-002\. It can be deleted after another run was published\./);
  await check('the way back', {
    entries: {
      'RUN-002': ['Rajesh V deactivated the run, because RUN-001 was activated'],
      'RUN-001': ['Rajesh V activated the run'],
    },
  });
  await work(({ save }) => save('C', LATER));
  await again('Runs');
  const onwards = filesOf('RUN-001', [SAME[0], EARLIER, LATER]);
  await check('work after the way back', {
    files: { ...onwards, ...second },
    entries: { 'RUN-001': ['Rajesh V saved Vision chunk C in r0.1'] },
  });

  // Once the first one is in RAM again, the second one can be deleted.
  await toRun('RUN-001');
  assert.deepEqual(await texts('.chunk .badge'), ['✓Validated', '✎Draft', '✎Draft']);
  await publish('RUN-001', ['1 of 3 chunks validated. It replaces RUN-002 there.']);
  const third = ['RUN-001', PURPOSES[0], ['validated', SAME[0]], ['draft', EARLIER], ['draft', LATER]];
  await check('the third publish', {
    published: [1, 2, 3].map((number) => `run-SDC-0000000${number}.json`),
    ...{ shown: third, entries: { 'RUN-001': ['Rajesh V published the run'] } },
  });
  await toRuns();
  await use('[data-delete="RUN-002"]');
  await answer('Delete RUN-002?', [
    ...['1 document and all reviews of this run are deleted, also from the output folder', 'This cannot be undone.'],
  ]);
  await listed(['RUN-001', 'Active', 'In RAM']);
  assert.equal(await has('[data-left], [data-problem]'), false);
  await check('deleting a run that was replaced in RAM', {
    published: ['run-SDC-00000001.json', 'run-SDC-00000003.json'],
    ...{ files: onwards, entries: { 'RUN-002': null } },
  });

  // A run that was never published can be deleted at once. The number of the deleted one is not used again.
  await start(PURPOSES[2], ['RUN-001 is active and will be deactivated.']);
  await listed(['RUN-003', 'Active', ''], ['RUN-001', 'Inactive', 'In RAM']);
  await use('[data-switch=activate][data-run="RUN-001"]');
  await answer('Activate RUN-001?', []);
  await listed(['RUN-003', 'Inactive', ''], ['RUN-001', 'Active', 'In RAM']);
  await use('[data-delete="RUN-003"]');
  await answer('Delete RUN-003?', ['This run has no documents.']);
  await listed(['RUN-001', 'Active', 'In RAM']);
  await check('deleting a run that was never published', {
    entries: {
      'RUN-001': ['Rajesh V deactivated the run, because RUN-003 was started', 'Rajesh V activated the run'],
    },
  });
  // Nothing had to change in the folders. So what the job of this deletion has done counts, and not what was before it.
  const removals = () =>
    sia.lines.filter(({ event, kind }) => event === 'job_done' && kind === 'run_file_removal').length;
  await becomes(removals, 2, 'both deletions have removed their files');
  await check('after the last deletion');
  assert.deepEqual(rajesh.problems, []);
  await stop(sia);
  lines.push(...sia.lines);
  left(env, { repository, link, lines });
}

/** What is left behind: in the database, in the folders and in the log. */
function left(env, { repository, link, lines }) {
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  try {
    const rows = (sql) =>
      database
        .prepare(sql)
        .all()
        .map((row) => Object.values(row));
    assert.deepEqual(rows('SELECT number, purpose, is_active, deleted_at IS NOT NULL FROM run ORDER BY number'), [
      [1, PURPOSES[0], 1, 0],
      [2, '', 0, 1],
      [3, '', 0, 1],
    ]);
    assert.deepEqual(
      rows(`SELECT r.number, p.sequence, p.state, p.content FROM run_publish p JOIN run r ON r.id = p.run_id
        ORDER BY p.sequence`),
      [
        [1, 1, 'written', null],
        [2, 2, 'written', null],
        [1, 3, 'written', null],
      ],
    );
    assert.deepEqual(rows('SELECT text FROM chunk_text ORDER BY id'), [[SAME[0]], [EARLIER], [LATER]]);
    assert.deepEqual(rows('SELECT path, problem FROM document_file'), [[`runs/RUN-001/${DOCUMENT}-r0.1.md`, null]]);
    // Every action has its entry, with person and role, also those on runs that are deleted (BR-RUN-14).
    const [byRajesh, byMeera] = [
      ['Rajesh V', 'Project admin'],
      ['Meera Shah', 'Platform admin'],
    ];
    assert.deepEqual(
      rows('SELECT run_number, action, user_name, role FROM activity WHERE run_number IS NOT NULL ORDER BY id'),
      [
        [1, 'run_start', ...byRajesh],
        [1, 'chunk_save', ...byRajesh],
        [1, 'chunk_validate', ...byMeera],
        [1, 'chunk_save', ...byRajesh],
        [1, 'run_publish', ...byRajesh],
        [1, 'run_deactivate', ...byRajesh],
        [2, 'run_start', ...byRajesh],
        [2, 'chunk_save', ...byMeera],
        [2, 'chunk_save', ...byMeera],
        [2, 'chunk_validate', ...byMeera],
        [2, 'run_publish', ...byRajesh],
        [2, 'run_deactivate', ...byRajesh],
        [1, 'run_activate', ...byRajesh],
        [1, 'chunk_save', ...byRajesh],
        [1, 'run_publish', ...byRajesh],
        [2, 'run_delete', ...byRajesh],
        [1, 'run_deactivate', ...byRajesh],
        [3, 'run_start', ...byRajesh],
        [3, 'run_deactivate', ...byRajesh],
        [1, 'run_activate', ...byRajesh],
        [3, 'run_delete', ...byRajesh],
      ],
    );
  } finally {
    database.close();
  }
  // SIA has written nothing but this one file into the folders of the project.
  const files = Object.entries(treeOf(env.WORKSPACE_DIR)).filter(([, content]) => content !== 'folder');
  assert.deepEqual(
    files.map(([name]) => name),
    ['.keep', `aismith/sdc/sia/runs/RUN-001/${DOCUMENT}-r0.1.md`],
  );
  assert.ok(existsSync(repository));
  const log = JSON.stringify(lines);
  const secrets = [PASSWORD, link.split('/').at(-1), MEERA, RAJESH, ...SAME, EARLIER, OTHER, LATER, ...PURPOSES];
  for (const secret of [...secrets, 'aismith'])
    assert.ok(!log.includes(secret), `The log has something that it must not have, ${secret.length} characters long`);
  assert.deepEqual(
    lines.filter(({ level }) => ['warn', 'error'].includes(level)),
    [],
  );
}

const TITLES = [
  'S09-3, BR-RUN-01, BR-RUN-03, BR-RUN-04, BR-RUN-08, BR-RUN-09, BR-RUN-10, BR-RUN-12, BR-RUN-14: the key flow with the keyboard, on a wide screen, light',
  'S09-3, S09-6, S11-7: the key flow with the keyboard, on a phone, dark',
];
/** name: Edge or Chrome. */
export const keyFlowTests = (name) => flowTests(name, TITLES, keyFlow);
