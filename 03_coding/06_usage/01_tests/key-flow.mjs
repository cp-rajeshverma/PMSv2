// The key flow of usage in a real browser, with SIA and RAM as they are started on two servers: each as a process of its own,
// with nothing in common but the exchange folder. From a pasted answer to the sums in RAM.
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'node:sqlite';
import { firstPerson, flowTests, installationOf, MEERA, personOn, RAJESH } from '../../01_project/01_tests/flow.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { approvedProject, meanwhile } from '../../02_run/01_tests/flow-parts.mjs';
import { cheapHash, PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { answerWith, TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { STAFFDESK } from '../../05_vision/01_tests/place.mjs';
import { costOf, NOT_SHOWN, numberOf, TRACE, tokensOf } from './site.mjs';

const PURPOSE = 'StaffDesk';
const RUN = '#/projects/SDC/runs/RUN-001';
const VISION = `${RUN}/vision`;
const USAGE = '#/projects/SDC/usage';
const CONFIRM = 'dialog form .row button:not([data-cancel])';
/** How often somebody presses the arrow in the list of the models: "Not stated" is the first one. */
const TO_OPUS = 3;

const TITLE = 'Software Development Center';
const ELENA = 'elena@aismith.example';

/** Nobody can be invited to RAM yet. So Elena of the customer gets account and role here, while RAM is stopped. */
function addElena(env) {
  const database = new Database(env.DATABASE_FILE);
  const at = new Date().toISOString().replace(/\.\d+/, '');
  try {
    // The customer and the project came from SIA.
    const { id, org_id } = database.prepare("SELECT id, org_id FROM project WHERE code = 'SDC'").get();
    const { name } = database.prepare('SELECT name FROM organization WHERE id = ?').get(org_id);
    assert.equal(name, 'AISMITH');
    const added = database
      .prepare(`INSERT INTO user (org_id, code, name, email, password_hash, created_at, changed_at)
        VALUES (?1, 'elena-rossi', 'Elena Rossi', ?2, ?3, ?4, ?4)`)
      .run(org_id, ELENA, cheapHash(PASSWORD), at);
    database
      .prepare(`INSERT INTO user_role_map (org_id, user_id, role_id, project_id, created_at, changed_at)
        SELECT ?1, ?2, id, ?3, ?4, ?4 FROM role WHERE code = 'project_admin'`)
      .run(org_id, added.lastInsertRowid, id, at);
  } finally {
    database.close();
  }
}

async function keyFlow(t, { browser, folder, ramFolder, look }) {
  const sia = await installationOf(t, folder);
  await firstPerson(folder, sia.env);
  await approvedProject(sia.env, join(realpathSync.native(sia.env.WORKSPACE_DIR), 'aismith', 'sdc'));
  await meanwhile(sia.env, ({ runs, vision, database, person }) => {
    const rajesh = person(PEOPLE.rajesh, 'Project admin');
    runs.startRun(rajesh, 'SDC', { purpose: PURPOSE, replaces: null }, database.change);
    vision.saveAnswers(rajesh, 'SDC', 'RUN-001', STAFFDESK);
  });

  // RAM runs before SIA has published anything. Meera, its first person, chooses a password and signs in.
  const ram = await installationOf(t, ramFolder, { app: 'ram', EXCHANGE_DIR: sia.env.EXCHANGE_DIR });
  const link = await firstPerson(ramFolder, ram.env);
  const ramLines = [];
  let ramNow = ram.run();
  await ramNow.line('started');
  const stopRam = async () => {
    await ram.stop(ramNow);
    ramLines.push(...ramNow.lines);
  };
  const startRam = async () => {
    ramNow = ram.run();
    await ramNow.line('started');
  };
  const meera = await personOn(t, browser, look);
  await meera.open(link);
  await meera.titled('Welcome to RAM');
  await meera.fill('password', PASSWORD);
  await meera.fill('repeated', PASSWORD);
  await meera.press('Enter');
  await meera.titled('Overview');
  assert.equal(await meera.text('main .state h2'), 'No approved project yet');
  await meera.look('no project in RAM');

  // SIA starts and publishes its projects. The page that is open notices it when Meera comes back to it.
  const siaNow = sia.run();
  await siaNow.line('started');
  await meera.until(
    `(document.dispatchEvent(new Event('visibilitychange')), document.querySelector('h1').textContent === '${TITLE}')`,
  );
  await meera.until("document.querySelector('main .state h2')?.textContent === 'Nothing published yet'");
  await meera.look('nothing published');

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
  /** A save leads to the next chunk. Before that page is there, its arrival would close the menu again. */
  const atNext = async (chunk) => {
    await until(`document.querySelector('h1').textContent.startsWith('Chunk ${chunk}:')`);
    await ready();
  };
  const b = await pasteAnswer('B', { steps: TO_OPUS });
  await rajesh.look('the chunk with its answer');
  await use('[data-save=update]');
  await said('Chunk B saved in r0.1.');
  await atNext('C');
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
  await atNext('D');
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

  // 6: Rajesh publishes the run. RAM is stopped meanwhile.
  await meera.goTo('about:blank'); // an open page would ask while RAM is stopped
  await stopRam();
  await toRun();
  await use('[data-publish=now]');
  await inDialog('Publish RUN-001?');
  await use(CONFIRM);
  await noDialog();
  await until("document.querySelector('#published')?.textContent.includes('no changes since')");
  assert.deepEqual(rajesh.problems, []);
  await siaNow.line('exchange_written', { file: 'run-SDC-00000001.json' });

  // RAM finds the publish by itself after its start, and needs no SIA for its pages.
  await sia.stop(siaNow);
  await startRam();
  const inRam =
    "fetch('/api/v1/projects/SDC/overview').then((one) => one.json()).then(({ data }) => data?.published?.run)";
  await meera.open(ram.address);
  await meera.until(`${inRam}.then((run) => run === 'RUN-001')`);
  await meera.open(ram.address);
  await meera.titled(TITLE);
  await meera.until("document.querySelector('main .kv') !== null");
  const overview = await meera.text('main .kv');
  for (const part of ['AISMITH', 'RUN-001', PURPOSE, 'by Rajesh V']) assert.ok(overview.includes(part), overview);
  await meera.look('the overview of RAM');
  await meera.use(`main a[href="${USAGE}"]`);
  await meera.titled('Usage');
  await meera.until("document.querySelectorAll('.kpi').length === 3");
  // The same sums as in SIA, with what is estimated and what has no price.
  assert.deepEqual((await meera.texts('.kpi')).slice(0, 2), tilesOfSia.slice(0, 2));
  const stages = await meera.texts('[data-stages] tbody tr');
  assert.equal(stages.length, 2);
  assert.match(stages[0], /^0 Initiation & Governance/);
  for (const row of stages) assert.ok(row.includes(numberOf(all)) && row.includes(cost), row);
  const sessions = await meera.text('[data-sessions]');
  assert.match(sessions, /1 session\b.*Vision chunk B drafted · Vision chunk C drafted.*Claude Opus 5\.6/);
  assert.doesNotMatch(await meera.text('#view'), /Rajesh/); // no name of a person (RULE-USE-20)
  await meera.look('usage in RAM');
  assert.deepEqual(meera.problems, []);

  // 7: Elena, of the customer, opens the same project and finds nothing about tokens or cost.
  await stopRam();
  addElena(ram.env);
  await startRam();
  const elena = await personOn(t, browser, look);
  await elena.open(ram.address);
  await elena.signIn(ELENA, TITLE, 'RAM');
  await elena.until("document.querySelector('main .kv') !== null");
  assert.doesNotMatch(await elena.text('body'), TRACE);
  await elena.look('the overview of a customer');
  await elena.read(`location.hash = '${USAGE}'`);
  await elena.until("document.querySelector('main .state h2')?.textContent === 'Usage is not shown to you'");
  assert.equal(await elena.text('main .state p'), NOT_SHOWN);
  await elena.look('usage is not shown');
  // The browser itself names the refused request, and nothing else.
  assert.equal(elena.problems.length, 1);
  assert.match(elena.problems[0], /status of 403/);

  await stopRam();
  assert.deepEqual(
    [...siaNow.lines, ...ramLines].filter(({ level }) => ['warn', 'error'].includes(level)),
    [],
  );
  const log = JSON.stringify([...siaNow.lines, ...ramLines]);
  for (const secret of [PASSWORD, link.split('/').at(-1), MEERA, RAJESH, ELENA, 'AISMITH', PURPOSE])
    assert.ok(!log.includes(secret), `The log has something that it must not have, ${secret.length} characters long`);
}

const TITLES = [
  'S09-3, BR-USE-01, BR-USE-02, BR-USE-07, BR-USE-09, BR-USE-11, BR-DSH-01, BR-DSH-06: the key flow with the keyboard, on a wide screen, light',
  'S09-3, S09-6, S11-7: the key flow with the keyboard, on a phone, dark',
];
/** name: Edge or Chrome. */
export const keyFlowTests = (name) => flowTests(name, TITLES, keyFlow, { withRam: true });
