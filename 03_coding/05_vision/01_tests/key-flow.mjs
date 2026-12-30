// The key flow of the vision in a real browser, with SIA as it is started on a server: as a process of its own. From an idea
// in everyday words to 16 sections in RAM, with an assistant that answers from invented texts.
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'node:sqlite';
import { createExchange } from '../../00_foundation/02_code/packages/exchange.mjs';
import { firstPerson, flowTests, installationOf, MEERA, personOn, RAJESH } from '../../01_project/01_tests/flow.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { treeOf } from '../../02_run/01_tests/filing.mjs';
import { approvedProject, becomes, meanwhile, QUIET } from '../../02_run/01_tests/flow-parts.mjs';
import { SCHEMAS } from '../../02_run/01_tests/publishing.mjs';
import { PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { answerWith, TEXTS } from './drafts.mjs';

const RUN = '#/projects/SDC/runs/RUN-001';
const VISION = `${RUN}/vision`;
const CANVAS = 'Vision canvas';
const DOCUMENT = 'SDC-VISION-001';
const CONFIRM = 'dialog form .row button:not([data-cancel])';
const NEXT = '.row.under > button[data-go]:last-child';
const CHUNKS = ['A', 'B', 'C', 'D', 'E'];
const DESCRIPTION = 'Teams order parts.'; // of the project
/** What Rajesh writes. Q01 comes from the project, and Q08 stays empty. */
const ANSWERS = {
  ...{ Q02: 'HR keeps a spreadsheet.', Q03: 'It takes four days each month.', Q04: 'Human resources', Q06: 'India' },
  ...{ Q09: 'Salaries are ready faster', Q10: 'Employees and HR', Q12: 'Apply for leave' },
  ...{ Q18: 'The sign-in of our company', Q20: 'It must be easy' },
};
const GOAL = 'Salaries are ready faster, and nobody uses paper';
const [GROWN, WRONG] = ['| 330 | 380 | 436 | 502 | 577 |', '| 330 | 380 | 436 | 502 | 578 |'];
const question = (section, text, recommended) => ({
  section,
  question: text,
  why: 'The answers do not say it.',
  recommended,
});
const WHEN = question('5', 'By when are salaries ready faster?', 'Within a year.');
const WHERE = question('4', 'Where do the employees work?', 'In two offices.');
const RIVALS = question('7', 'Who else offers this?', 'Nobody that we know.');
const CORRECTED = 'By the end of March.';
const TARGET = ['1 day instead of 4', '2 days instead of 4'];

/** The file in the exchange folder as RAM finds, reads and checks it. */
async function ramOf(env) {
  const ram = createExchange({ folder: env.EXCHANGE_DIR, app: 'ram', log: QUIET });
  const [file] = await ram.newest('run');
  return file && ram.read(file, SCHEMAS);
}
const sectionsOf = (text) => [...text.matchAll(/^## (\d+)\. /gm)].map(([, number]) => Number(number));
const SIXTEEN = Array.from({ length: 16 }, (_, index) => index + 1);

async function keyFlow(t, { browser, folder, look }) {
  const { address, env, run, stop } = await installationOf(t, folder);
  const link = await firstPerson(folder, env);
  const repository = join(realpathSync.native(env.WORKSPACE_DIR), 'aismith', 'sdc');
  await approvedProject(env, repository);
  const lines = [];
  let sia = run();
  await sia.line('started');
  /** Meera switches the run while SIA is stopped. The page of Rajesh stays open and does not notice. */
  const meeraDoes = async (step) => {
    await stop(sia);
    lines.push(...sia.lines);
    await meanwhile(env, ({ runs, person }) => step(runs, person(PEOPLE.meera, 'Platform admin')));
    sia = run();
    await sia.line('started');
  };

  const rajesh = await personOn(t, browser, look);
  const { read, use, until, inDialog, noDialog, titled, text, texts, fill, said, reach } = rajesh;
  await rajesh.open(address);
  await rajesh.signIn(RAJESH, 'Runs');
  const ready = () => until("document.querySelector('.skel') === null && document.querySelector('dialog') === null");
  /** On a phone the menu is closed until somebody opens it. */
  const fromMenu = async (href, title) => {
    if (!(await read("document.querySelector('.side').checkVisibility()"))) await use('#navbtn');
    await use(`.side a[href="${href}"]`);
    await titled(title);
    await ready();
  };
  const toCanvas = async () => {
    await use(`.crumb a[href="${VISION}"]`);
    await titled(CANVAS);
    await ready();
  };
  const at = (part) => until(`location.hash === '${VISION}/${part}' && document.querySelector('.skel') === null`);
  const atChunk = async (chunk) => {
    await at(chunk);
    await until(`document.querySelector('h1').textContent.startsWith('Chunk ${chunk}:')`);
  };
  const toChunk = async (chunk) => {
    await use(`a.chunk[href="${VISION}/${chunk}"]`);
    await atChunk(chunk);
  };
  const statuses = () => texts('[data-card=vision] .badge').then((all) => all.map((one) => one.slice(1)));
  const written = () => read("document.querySelector('#text').value");
  const isOff = () => read("document.querySelector('[data-save=update]').disabled");
  /** The answer of the assistant is pasted and read. Gives what SIA says about it: [result, text]. */
  const readAnswer = async (content) => {
    await fill('pasted', content);
    await use('[data-card=answer] form button');
    await until("document.activeElement.id === 'check'");
    return read(
      "[...document.querySelectorAll('.checks li')].map((one) => [one.querySelector('.badge').textContent.slice(1), one.lastElementChild.textContent])",
    );
  };
  const blocking = (checks) => checks.filter(([result]) => result === 'Blocking').map(([, words]) => words);
  const saveChunk = async (chunk) => {
    await use('[data-save=update]');
    await said(`Chunk ${chunk} saved in r0.1.`);
  };

  // 1: the first run, so there is nothing to take over.
  await ready();
  await use('[data-new]');
  await fill('purpose', 'StaffDesk');
  await use(CONFIRM);
  await noDialog();
  await until("document.querySelector('tbody a') !== null");
  await fromMenu('#/projects/SDC/vision', CANVAS);
  assert.equal(await text('main .state h2'), 'No answers yet');
  assert.equal(await rajesh.has('[data-take-over]'), false);
  await rajesh.look('no answers yet');

  // 2: the questions, with what the project already says. Q08 stays empty.
  await use('main .state a.btn');
  await at('questions/Q01');
  await use('[data-use]');
  assert.equal(await read("document.querySelector('[name=answer]').value"), DESCRIPTION);
  await rajesh.look('a question');
  const goOnTo = async (place) => {
    while (!(await read(`location.hash.endsWith('/questions/${place}')`))) {
      const now = await read('location.hash');
      await use(NEXT);
      await until(`location.hash !== '${now}'`);
    }
  };
  for (const [id, words] of Object.entries(ANSWERS).filter(([one]) => one < 'Q13')) {
    await goOnTo(id);
    await fill('answer', words);
  }

  // 3: 330 people, and what that means in five years.
  await goOnTo('volumes');
  await fill('normal-0', '330');
  const years = () =>
    read("[...document.querySelectorAll('[data-five] tbody td')].map((one) => Number(one.textContent))");
  await becomes(years, [330, 380, 436, 502, 577], 'five years');
  await rajesh.look('the volumes');
  for (const [id, words] of Object.entries(ANSWERS).filter(([one]) => one > 'Q13')) {
    await goOnTo(id);
    await fill('answer', words);
  }
  await use('[data-save=update]');
  await said('Answers saved in r0.1.');
  await toCanvas();
  assert.match(await text('[data-card=answers]'), /Everything needed is answered/);

  // 4: two questions come back. One recommended answer is corrected, and both are used.
  await use('[data-card=missing] a');
  await titled('Ask me what is missing');
  await ready();
  assert.ok((await read("document.querySelector('#prompt').value")).includes(ANSWERS.Q09));
  await readAnswer(`=== SIA QUESTIONS ===\n${JSON.stringify([WHEN, WHERE])}\n=== SIA END ===`);
  await fill('answer-0', CORRECTED);
  await rajesh.look('what is missing');
  await use('[data-found] form button');
  await said('2 answers added.');
  await ready();
  await toCanvas();

  // 5: five chunks. B leaves a question open, and in D one figure differs from the table.
  await use('[data-next]');
  for (const chunk of CHUNKS) {
    await atChunk(chunk);
    const prompt = await read("document.querySelector('#prompt').value");
    if (chunk === 'B') {
      assert.ok(prompt.includes(CORRECTED), 'the prompt has what was answered later');
      assert.deepEqual(blocking(await readAnswer(answerWith(TEXTS.B, [RIVALS]))), []);
      assert.equal(await isOff(), true);
      await reach('[name="end-0"][value="use"]');
      await rajesh.press('ArrowDown');
      await until('document.querySelector(\'[name="end-0"][value=open]\').checked');
      await until("document.querySelector('[data-save=update]').disabled === false");
      await rajesh.look('a chunk with a question');
    } else if (chunk === 'D') {
      const tables = prompt.slice(prompt.lastIndexOf('## 10. Volumes'), prompt.indexOf('### 10.3'));
      assert.ok(tables.includes(GROWN), 'the prompt has the five years');
      const right = `${tables}### 10.3 Notes\n\nNone\n`;
      const [problem, ...others] = blocking(await readAnswer(answerWith(right.replace(GROWN, WRONG))));
      assert.deepEqual(others, []);
      for (const part of ['578', '577', 'VOL-01']) assert.ok(problem.includes(part), problem);
      assert.equal(await isOff(), true);
      await rajesh.look('a figure that differs');
      await fill('text', (await written()).replace(WRONG, GROWN));
      await use('[data-check-text]');
      await until(
        "document.activeElement.id === 'check' && document.querySelector('[data-save=update]').disabled === false",
      );
    } else {
      assert.deepEqual(blocking(await readAnswer(answerWith(TEXTS[chunk]))), []);
    }
    await saveChunk(chunk);
  }

  // 6: 16 sections, and every figure is one that Rajesh typed, or its five years.
  await titled(CANVAS);
  await ready();
  assert.deepEqual(await statuses(), Array(5).fill('Draft'));
  await use('[data-card=vision] h2 a');
  await titled('Vision');
  await ready();
  const document = (await texts('[data-text]')).join('\n');
  assert.deepEqual(sectionsOf(document), SIXTEEN);
  assert.ok(document.includes(GROWN) && !document.includes('578'));
  await rajesh.look('the document');

  // The open question gets its owner.
  await fromMenu('#/projects/SDC/vision', CANVAS);
  await use('[data-change="OQ-001"]');
  await inDialog(RIVALS.question);
  await fill('owner', 'Paul Weber');
  await fill('blocks', 'Section 7');
  await rajesh.look('the dialog of an open question');
  await use(CONFIRM);
  await noDialog();
  await said('OQ-001 saved.');

  // 7: another goal. B and E say that they need regeneration, and why.
  await use('[data-card=answers] a.btn');
  await at('questions/Q01');
  await goOnTo('Q09');
  await fill('answer', GOAL);
  assert.equal(await text('[data-marks]'), 'Chunks B and E will need regeneration.');
  await use('[data-save=update]');
  await said('Answers saved in r0.1.');
  await toCanvas();
  const [draft, again] = ['Draft', 'Needs regeneration'];
  assert.deepEqual(await statuses(), [draft, again, draft, draft, again]);
  await toChunk('B');
  assert.match(await text('[data-reason]'), /The answer to Q09 changed after (?:it|this) was drafted\./);
  assert.ok((await read("document.querySelector('#prompt').value")).includes(GOAL));
  await rajesh.look('needs regeneration');

  // If it fails: the run is deactivated while Rajesh types. The text stays, and is saved when the run is active again.
  const mine = (await written()).replace(TARGET[0], TARGET[1]);
  assert.ok(mine.includes(TARGET[1]));
  await fill('text', mine);
  await meeraDoes((runs, meera) =>
    runs.deactivateRun(meera, 'SDC', 'RUN-001', { version: runs.getRun(meera, 'SDC', 'RUN-001').data.version }),
  );
  await use('[data-save=update]');
  await until(
    "document.querySelector('[data-above]')?.textContent.includes('RUN-001 is not the active run, so nothing was saved.')",
  );
  // The browser itself names the refused save, and nothing else.
  assert.equal(rajesh.problems.length, 1);
  assert.match(rajesh.problems.pop(), /status of 422/);
  assert.equal(await written(), mine);
  assert.equal(await isOff(), true);
  await rajesh.look('the run is not active');
  await meeraDoes((runs, meera) =>
    runs.activateRun(meera, 'SDC', 'RUN-001', {
      version: runs.getRun(meera, 'SDC', 'RUN-001').data.version,
      replaces: null,
    }),
  );
  await rajesh.open(`${address}/${VISION}/B`);
  await atChunk('B');
  await until("document.querySelector('[data-back]') !== null");
  assert.equal(await written(), mine);
  await saveChunk('B');
  await atChunk('C');
  // The text of E is still right, so it is saved as it is.
  await toCanvas();
  assert.deepEqual(await statuses(), [draft, draft, draft, draft, again]);
  await toChunk('E');
  await saveChunk('E');
  await titled(CANVAS);
  await ready();
  assert.deepEqual(await statuses(), Array(5).fill(draft));

  // 8: RAM gets the vision with its open question.
  await fromMenu('#/projects/SDC/runs', 'Runs');
  await use(`main a[href="${RUN}"]`);
  await titled('RUN-001');
  await ready();
  await use('[data-publish=now]');
  await inDialog('Publish RUN-001?');
  await use(CONFIRM);
  await noDialog();
  await until("document.querySelector('#published')?.textContent.includes('no changes since')");
  await becomes(async () => (await ramOf(env))?.run.code, 'RUN-001', 'what RAM finds');
  const shown = await ramOf(env);
  const [{ code, chunks }, ...rest] = shown.documents;
  assert.deepEqual([code, rest, chunks.map(({ status }) => status)], [DOCUMENT, [], Array(5).fill('draft')]);
  const published = chunks.map((one) => one.text).join('\n');
  assert.deepEqual(sectionsOf(published), SIXTEEN);
  assert.ok(published.includes(TARGET[1]) && published.includes(GROWN));
  assert.deepEqual(
    shown.parts['open-questions'].questions.map((one) => [
      ...[one.question, one.document, one.chunk, one.section, one.text, one.answer],
      ...[one.blocks, one.owner, one.state],
    ]),
    [['OQ-001', DOCUMENT, 'B', '7', RIVALS.question, RIVALS.recommended, 'Section 7', 'Paul Weber', 'open']],
  );
  assert.deepEqual(rajesh.problems, []);
  await stop(sia);
  lines.push(...sia.lines);
  left(env, { repository, link, lines });
}

/** What is left behind: in the database, in the folder of the project and in the log. */
function left(env, { repository, link, lines }) {
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  try {
    const entries = database
      .prepare(
        `SELECT action, user_name, role FROM activity WHERE run_number = 1 AND action NOT LIKE 'run_%' ORDER BY id`,
      )
      .all()
      .map((row) => Object.values(row));
    // Who saved is known for every save, also for the marks (BR-VIS-13). Nobody made them, so they have no person.
    const saves = entries.filter(([, name]) => name === 'Rajesh V');
    assert.deepEqual(
      saves.map(([action]) => action),
      [
        ...['vision_save', 'vision_answer_later', 'chunk_save', 'chunk_save', 'question_raise', 'chunk_save'],
        ...['chunk_save', 'chunk_save', 'question_update', 'vision_save', 'chunk_save', 'chunk_save'],
      ],
    );
    assert.ok(saves.every(([, , role]) => role === 'Project admin'));
  } finally {
    database.close();
  }
  const root = join(repository, 'sia', 'runs', 'RUN-001');
  assert.deepEqual(Object.keys(treeOf(root)), [`${DOCUMENT}-r0.1.md`]);
  const file = readFileSync(join(root, `${DOCUMENT}-r0.1.md`), 'utf8');
  assert.ok(file.includes(`### OQ-001: ${RIVALS.question}`) && file.includes('Paul Weber'));
  const log = JSON.stringify(lines);
  const secrets = [PASSWORD, link.split('/').at(-1), MEERA, RAJESH, ...Object.values(ANSWERS), GOAL, CORRECTED];
  for (const secret of [...secrets, RIVALS.question, 'Paul Weber', TARGET[1], 'aismith'])
    assert.ok(!log.includes(secret), `The log has something that it must not have, ${secret.length} characters long`);
  assert.deepEqual(
    lines.filter(({ level }) => ['warn', 'error'].includes(level)),
    [],
  );
}

const TITLES = [
  'S09-3, BR-VIS-01, BR-VIS-02, BR-VIS-05, BR-VIS-06, BR-VIS-07, BR-VIS-09, BR-VIS-10: the key flow with the keyboard, on a wide screen, light',
  'S09-3, S09-6, S11-7: the key flow with the keyboard, on a phone, dark',
];
/** name: Edge or Chrome. */
export const keyFlowTests = (name) => flowTests(name, TITLES, keyFlow);
