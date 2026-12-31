// The key flow of usage in a real browser, with SIA and RAM as they are started on two servers: each as a process of its own,
// with nothing in common but the exchange folder. From a pasted answer to the sums in RAM.
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { firstPerson, flowTests, installationOf, MEERA, personOn, RAJESH } from '../../01_project/01_tests/flow.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { approvedProject, meanwhile } from '../../02_run/01_tests/flow-parts.mjs';
import { PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { answerWith, TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { STAFFDESK } from '../../05_vision/01_tests/place.mjs';
import { costOf, numberOf, tokensOf } from './site.mjs';

const PURPOSE = 'StaffDesk';
const RUN = '#/projects/SDC/runs/RUN-001';
const VISION = `${RUN}/vision`;
const USAGE = '#/projects/SDC/usage';
const CONFIRM = 'dialog form .row button:not([data-cancel])';
/** How often somebody presses the arrow in the list of the models: "Not stated" is the first one. */
const TO_OPUS = 3;

async function keyFlow(t, { browser, folder, look }) {
  const sia = await installationOf(t, folder);
  await firstPerson(folder, sia.env);
  await approvedProject(sia.env, join(realpathSync.native(sia.env.WORKSPACE_DIR), 'aismith', 'sdc'));
  await meanwhile(sia.env, ({ runs, vision, database, person }) => {
    const rajesh = person(PEOPLE.rajesh, 'Project admin');
    runs.startRun(rajesh, 'SDC', { purpose: PURPOSE, replaces: null }, database.change);
    vision.saveAnswers(rajesh, 'SDC', 'RUN-001', STAFFDESK);
  });
  const siaNow = sia.run();
  await siaNow.line('started');

  const rajesh = await personOn(t, browser, look);
  const { use, until, titled, read, fill, text, texts, press, reach, inDialog, noDialog, said } = rajesh;
  const ready = () => until("document.querySelector('.skel') === null && document.querySelector('dialog') === null");
  const fromMenu = async (href, title) => {
    if (!(await read("document.querySelector('.side').checkVisibility()"))) await use('#navbtn');
    await use(`.side a[href="${href}"]`);
    await titled(title);
    await ready();
  };
  await rajesh.open(sia.address);
  await rajesh.signIn(RAJESH, 'Runs');
  await ready();

  // 1 and 2: the answer to chunk B is pasted, with its model. It is checked and saved as always.
  /** Gives what the entry is calculated from: the characters of prompt and answer. */
  const pasteAnswer = async (chunk, { steps }) => {
    await fromMenu('#/projects/SDC/vision', 'Vision canvas');
    await use(`a.chunk[href="${VISION}/${chunk}"]`);
    await until(`document.querySelector('h1').textContent.startsWith('Chunk ${chunk}:')`);
    await ready();
    const prompt = await read("[...document.querySelector('#prompt').value].length");
    const content = answerWith(TEXTS[chunk]);
    await fill('pasted', content);
    await reach('#model');
    for (let step = 0; step < steps; step += 1) await press('ArrowDown');
    await use('[data-card=answer] form button');
    await until("document.activeElement.id === 'check'");
    return { prompt, answer: [...content].length };
  };
  const b = await pasteAnswer('B', { steps: TO_OPUS });
  await rajesh.look('the chunk with its answer');
  await use('[data-save=update]');
  await said('Chunk B saved in r0.1.');
  const tokensOfB = tokensOf(b, 2.7);
  const sumOf = (parts) => parts.reduce((sum, one) => sum + one, 0);
  const cost = costOf(tokensOfB);

  // 3: the page of the run has the sum.
  const toRun = async () => {
    await fromMenu('#/projects/SDC/runs', 'Runs');
    await use(`main a[href="${RUN}"]`);
    await titled('RUN-001');
    await ready();
  };
  await toRun();
  const line = `${numberOf(sumOf(tokensOfB))} tokens, ${cost}, estimated`;
  assert.ok((await text('main .kv')).includes(line), line);

  // If it fails: nobody says which model it was. The sum says that a price is missing in it.
  const model = () => read("document.querySelector('#model').value");
  await fromMenu('#/projects/SDC/vision', 'Vision canvas');
  await use(`a.chunk[href="${VISION}/C"]`);
  await until("document.querySelector('h1').textContent.startsWith('Chunk C:')");
  await ready();
  assert.equal(await model(), 'claude-opus-5-6'); // it is remembered
  const promptOfC = await read("[...document.querySelector('#prompt').value].length");
  const answerOfC = answerWith(TEXTS.C);
  await fill('pasted', answerOfC);
  await reach('#model');
  for (let step = 0; step < TO_OPUS; step += 1) await press('ArrowUp');
  assert.equal(await model(), '');
  await use('[data-card=answer] form button');
  await until("document.activeElement.id === 'check'");
  await use('[data-save=update]');
  await said('Chunk C saved in r0.1.');
  const tokensOfC = tokensOf({ prompt: promptOfC, answer: [...answerOfC].length }, 3);
  const all = sumOf([...tokensOfB, ...tokensOfC]);

  // 4 and 5: Rajesh can calculate the figure again.
  await fromMenu(USAGE, 'Usage');
  await reach('#u-run');
  await press('ArrowDown');
  await until(`location.hash === '${USAGE}/run=RUN-001'`);
  const row =
    "[...document.querySelectorAll('[data-entries] tbody tr')].find((one) => one.textContent.includes('chunk B'))";
  await until(`${row} !== undefined`);
  await until("document.querySelectorAll('[data-entries] tbody tr').length === 2");
  while (!(await read(`document.activeElement === ${row}.querySelector('summary')`))) await press('Tab');
  await press('Enter');
  await until(`${row}.querySelector('details').open`);
  const how = await read(`${row}.querySelector('details').textContent.replace(/\\s+/g, ' ')`);
  const [input, output] = tokensOfB;
  assert.ok(how.includes(`${numberOf(b.prompt)} characters ÷ 2.7 = ${numberOf(input)} tokens`), how);
  assert.ok(how.includes(`${numberOf(b.answer)} characters ÷ 2.7 = ${numberOf(output)} tokens`), how);
  assert.ok(how.includes('$4 in and $20 out'), how);
  await rajesh.look('how it was counted');
  const tilesOfSia = await texts('.kpi');
  assert.ok(tilesOfSia[0].includes(numberOf(all)), tilesOfSia[0]);
  assert.ok(tilesOfSia[1].includes(cost) && tilesOfSia[1].includes('1 entry has no price'), tilesOfSia[1]);

  // 6: Rajesh publishes the run.
  await toRun();
  await use('[data-publish=now]');
  await inDialog('Publish RUN-001?');
  await use(CONFIRM);
  await noDialog();
  await until("document.querySelector('#published')?.textContent.includes('no changes since')");
  assert.deepEqual(rajesh.problems, []);
  await sia.stop(siaNow);
}

const TITLES = [
  'S09-3, BR-USE-01, BR-USE-02, BR-USE-07, BR-USE-11: the key flow with the keyboard, on a wide screen, light',
  'S09-3, S09-6, S11-7: the key flow with the keyboard, on a phone, dark',
];
/** name: Edge or Chrome. */
export const keyFlowTests = (name) => flowTests(name, TITLES, keyFlow, { withRam: false });
