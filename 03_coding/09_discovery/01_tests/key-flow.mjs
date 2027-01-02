// The key flow of stage 1 in a real browser, with SIA as it is started on a server: as a process of its own. From the wishes of colleagues to a
// journey that people walk through, and back: one of them wants something else. An assistant answers from invented texts, and nothing is sent.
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
import { cheapHash, PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { STAFFDESK } from '../../05_vision/01_tests/place.mjs';
import { mockupAnswer } from './mockups.mjs';
import { journeyText, planText, screenText, textAnswer } from './planning.mjs';
import { answerWith, business, item, question, technical } from './site.mjs';

const PROJECT = '#/projects/SDC';
const RUN = `${PROJECT}/runs/RUN-001`;
const JOURNEYS = `${RUN}/journeys`;
const [EXPECTATIONS, OVERVIEW] = ['Expectations', 'Journeys and screens'];
const [UXJ, MOCKUPS] = ['SDC-UXJ-001', 'SDC-MOCKUP-001'];
const CONFIRM = 'dialog form .row button:not([data-cancel])';
const RAVI = 'ravi@softsmith.example';

/* ---- What people say, and what the assistant answers ---- */
const WISHES = [
  ['I want to see how many days are left, and all of it on my phone.', 'Meera Shah'],
  ['Half a day should be possible too. And it must be clear who approved it.', 'Tom Berg'],
  ['I want to swap a day with a colleague.', 'Elena Rossi'],
];
const FIRST = 'An employee can apply for leave.';
const HALF = 'An employee can apply for leave, also for half a day.';
const AUDIT = 'It is known who approved a request, and when.';
const SWAP = 'An employee can swap a day off with a colleague.';
const HOURS = 'An employee can apply for leave by the hour.';
const MAIL = 'An employee gets a mail before every day off.';
const ITEMS = [
  item(
    'EXP-002',
    'You see the days that are left, and everything works on a phone.',
    business('An employee sees the days that are left.', { user: 'PER-01' }),
    business('An employee sees the state of each request.', { user: 'PER-01' }),
    technical('Every page works in the browser of a phone.'),
  ),
  item(
    'EXP-003',
    'You apply for half a day too, and everybody can see who approved it.',
    business(HALF, { action: 'replace', of: 'NT-0001', user: 'PER-01' }),
    business(AUDIT, { belongs_to: 'application' }),
  ),
  item('EXP-004', 'You give a day off to a colleague and get another one.', business(SWAP, { belongs_to: 'new' })),
];
const HOW_LONG = question('EXP-003', 'How long is half a day?', 'Four hours');
const CORRECTED = 'Half of the hours that were agreed for that day';

/** NT-0004 replaces NT-0001, NT-0005 happens in the background, and NT-0006 is the new feature. */
const planWith = ({ apply = 'NT-0004', without = [['NT-0005', 'Happens in the background']] } = {}) =>
  planText({
    journeys: [
      ['UJ-01', 'Apply for leave', 'PER-01', `NT-0002, NT-0003, ${apply}`, 'SCR-01, SCR-02'],
      ['UJ-02', 'Swap a day', 'PER-01', 'NT-0006', 'SCR-03'],
    ],
    screens: [
      ['SCR-01', 'My requests', 'See what was asked for'],
      ['SCR-02', 'New request', 'Ask for days off'],
      ['SCR-03', 'Swap a day', 'Find a colleague'],
    ],
    without,
  });
const dateField = (name) => [name, 'Date', 'Yes', 'The person'];
const applyWith = ({ apply = 'NT-0004', field = 'Half a day' } = {}) =>
  journeyText({
    steps: [
      ['1', 'Looks at the requests', 'Shows them with the days that are left', 'SCR-01', 'NT-0002, NT-0003'],
      ['2', 'Asks for days off', 'Saves the request', 'SCR-02', apply],
      ['3', '', 'Tells the manager', 'Background', ''],
    ],
    screens: [
      screenText('SCR-01', {
        ...{
          name: 'My requests',
          purpose: 'See what was asked for.',
          fields: [['Days left', 'Text', 'Shown', 'The application']],
        },
        actions: [['New request', 'PER-01', 'SCR-02']],
      }),
      screenText('SCR-02', {
        ...{
          name: 'New request',
          purpose: 'Ask for days off.',
          fields: [dateField('First day'), [field, 'Tick box', 'No', 'The person']],
        },
        actions: [['Send', 'PER-01', 'SCR-01']],
      }),
    ],
  });
const SWAPPING = journeyText({
  steps: [['1', 'Chooses a colleague', 'Asks the colleague', 'SCR-03', 'NT-0006']],
  screens: [
    screenText('SCR-03', { name: 'Swap a day', fields: [dateField('My day')], actions: [['Ask', 'PER-01', 'Stays']] }),
  ],
});
const REQUESTS = `<h1>My requests</h1><p class="notice ok">Days left: 12</p>
<table><thead><tr><th scope="col">Day</th><th scope="col">State</th></tr></thead><tbody><tr><td>8 February</td><td><span class="tag ok">Approved</span></td></tr></tbody></table>
<button class="main">New request</button>`;
const requestWith = (
  field = 'Half a day',
) => `<h1>New request</h1><label>First day <input type="date" value="2027-02-08"></label>
<label class="tick"><input type="checkbox" checked> ${field}</label>
<div class="row"><button class="main">Send</button></div>`;
const SWAPPED = '<h1>Swap a day</h1><label>My day <input type="date"></label><button class="main">Ask</button>';

/** The file in the exchange folder as RAM finds, reads and checks it. */
async function ramOf(env) {
  const ram = createExchange({ folder: env.EXCHANGE_DIR, app: 'ram', log: QUIET });
  const [file] = await ram.newest('run');
  return file && ram.read(file, SCHEMAS);
}

/** Nobody can be invited yet, so Ravi gets account and role here, as Rajesh does in flow.mjs. */
function addRavi(env) {
  const database = new Database(env.DATABASE_FILE);
  const at = new Date().toISOString().replace(/\.\d+/, '');
  database
    .prepare(`INSERT INTO user (id, org_id, code, name, email, password_hash, created_at, changed_at)
      VALUES (3, 1, 'ravi-menon', 'Ravi Menon', ?, ?, ?3, ?3)`)
    .run(RAVI, cheapHash(PASSWORD), at);
  database
    .prepare(`INSERT INTO user_role_map (org_id, user_id, role_id, project_id, created_at, changed_at)
      SELECT 1, 3, role.id, project.id, ?1, ?1 FROM role, project WHERE role.code = 'product_owner'`)
    .run(at);
  database.close();
}

/** RUN-001 with users and features in its vision, and one requirement that was confirmed before: NT-0001. */
const begun = (env) =>
  meanwhile(env, ({ runs, vision, discovery, database, person }) => {
    const rajesh = person(PEOPLE.rajesh, 'Project admin');
    const where = ['SDC', 'RUN-001'];
    runs.startRun(rajesh, 'SDC', { purpose: 'Leave', replaces: null }, database.change);
    vision.saveAnswers(rajesh, ...where, STAFFDESK);
    for (const chunk of ['B', 'C']) {
      const { seen } = vision.readVisionChunk(rajesh, ...where, chunk).data;
      const { made_from } = vision.readPrompt(...where, chunk).data;
      vision.saveVisionChunk(rajesh, ...where, chunk, {
        ...{ as: 'update', seen, text: TEXTS[chunk], made_from, open_questions: [] },
      });
    }
    const added = [{ text: 'I want to ask for days off without paper.', raised_by: 'Tom Berg' }];
    const { change } = database;
    discovery.saveExpectations(rajesh, ...where, { as: 'update', seen: null, added, changed: [], removed: [] }, change);
    const { made_from } = discovery.readTranslationPrompt(...where).data;
    const content = answerWith([item('EXP-001', 'You apply in the application.', business(FIRST, { user: 'PER-01' }))]);
    const [entry] = discovery.saveTranslation(rajesh, ...where, { content, made_from }, change).data.expectations;
    const requirements = entry.requirements.map(({ requirement: { id, version } }) => ({ id, version }));
    discovery.confirmExpectation(rajesh, ...where, 'EXP-001', {
      version: entry.version,
      requirements,
      on_behalf_of: '',
    });
  });

async function keyFlow(t, { browser, folder, look }) {
  const { address, env, run, stop } = await installationOf(t, folder);
  const link = await firstPerson(folder, env);
  const repository = join(realpathSync.native(env.WORKSPACE_DIR), 'aismith', 'sdc');
  await approvedProject(env, repository);
  addRavi(env);
  await begun(env);
  const sia = run();
  await sia.line('started');

  const rajesh = await personOn(t, browser, look);
  const { read, use, until, inDialog, noDialog, titled, text, texts, fill, said, has, insideFrames } = rajesh;
  await rajesh.open(address);
  await rajesh.signIn(RAJESH, 'Runs');
  const readyOn = (page) =>
    page.until("document.querySelector('.skel') === null && document.querySelector('dialog') === null");
  const ready = () => readyOn(rajesh);
  /** On a phone the menu is closed until somebody opens it. */
  const fromMenu = async (page, name, title) => {
    if (!(await page.read("document.querySelector('.side').checkVisibility()"))) await page.use('#navbtn');
    await page.use(`.side a[href="${PROJECT}/${name}"]`);
    await page.titled(title);
    await readyOn(page);
  };
  const toExpectations = () => fromMenu(rajesh, 'expectations', EXPECTATIONS);
  const toOverview = () => fromMenu(rajesh, 'journeys', OVERVIEW);
  await ready();

  /** The answer of the assistant is pasted and read. Gives what is blocking. */
  const readAnswer = async (content) => {
    await until("document.querySelector('#pasted') !== null");
    await fill('pasted', content);
    await use('[data-card=answer] form button');
    await until("document.activeElement.id === 'check'");
    return (await texts('.checks li'))
      .filter((one) => one.includes('Blocking'))
      .map((one) => one.replace(/^.*?Blocking\s*/s, ''));
  };
  const promptNow = () => read("document.querySelector('#prompt').value");
  const isOff = () => read("document.querySelector('[data-save=update]').disabled");
  const at = (chunk) =>
    until(
      `location.hash === '${JOURNEYS}/${chunk}' && document.querySelector('.skel') === null && document.querySelector('h1').textContent.includes('${chunk === 'PLAN' ? 'Plan' : chunk}')`,
    );
  const toChunk = async (chunk) => {
    await use(`main a[href="${JOURNEYS}/${chunk}"]`);
    await at(chunk);
  };
  const save = async (what) => {
    await use('[data-save=update]');
    await said(`${what} saved in r0.1.`);
  };
  const framed = (html) =>
    becomes(async () => (await insideFrames()).some((one) => one.includes(html)), true, `a frame with ${html}`);
  const statusOf = async (selector) => (await text(`${selector} .badge`)).slice(1).trim();
  const confirmCard = async (id) => {
    await use(`[data-yes="${id}"]`);
    await inDialog(`Confirm ${id}?`);
    const behalf = await read("document.querySelector('[name=behalf]').value");
    await use(CONFIRM);
    await said(`${id} confirmed.`);
    await noDialog();
    return behalf;
  };
  const add = async ([wish, name]) => {
    await fill('wish', wish);
    await fill('raised', name);
    await use('[data-add]');
    await until("document.querySelector('[name=wish]').value === ''");
  };
  const translate = async () => {
    await use('[data-translate] a.btn');
    await titled('Translate expectations');
    await ready();
  };
  const showThem = async () => {
    await use('[data-show]');
    await titled(EXPECTATIONS);
    await ready();
  };

  // 1: three wishes of colleagues, with their names.
  await toExpectations();
  for (const wish of WISHES) await add(wish);
  await rajesh.look('three wishes that are not saved');
  await use('[data-save=update]');
  await said('Expectations saved in r0.1.');

  // 2: six requirements come back, and one question. The recommended answer is corrected, and the prompt made again.
  await translate();
  assert.ok((await promptNow()).includes(WISHES[1][0]));
  assert.deepEqual(await readAnswer(answerWith(ITEMS, [HOW_LONG])), []);
  await rajesh.look('what SIA understood, with a question');
  await fill('answer-0', CORRECTED);
  await use('[data-card=questions] form button');
  await said('1 answer added. The prompt is new.');
  await until(`document.querySelector('#prompt')?.value.includes('${CORRECTED}') === true`);
  assert.deepEqual(await readAnswer(answerWith(ITEMS)), []);
  await showThem();

  // 3: the first card is confirmed for Meera. The second changes something that counts already, so both texts are there.
  assert.equal(await confirmCard('EXP-002'), 'Meera Shah');
  const second = '[data-waiting="EXP-003"]';
  assert.ok((await text(`${second} [data-today]`)).includes(FIRST));
  assert.ok((await text(`${second} [data-proposed]`)).includes(HALF));
  await rajesh.look('today and proposed');
  assert.equal(await confirmCard('EXP-003'), 'Tom Berg');

  // 4: the third is a new feature. Rajesh, a project admin, cannot decide. Ravi, the product owner, does.
  assert.match(await text('[data-feature="NT-0006"]'), /It is not in the vision\..*Ravi Menon/);
  assert.deepEqual([await has('[data-yes="EXP-004"]'), await has('[data-confirm-feature]')], [false, false]);
  await rajesh.look('a new feature, for somebody who cannot decide');
  const ravi = await personOn(t, browser, look);
  await ravi.open(address);
  await ravi.signIn(RAVI, 'Runs');
  await readyOn(ravi);
  await fromMenu(ravi, 'expectations', EXPECTATIONS);
  await ravi.look('a new feature, for the product owner');
  await ravi.use('[data-confirm-feature="NT-0006"]');
  await ravi.inDialog('Confirm the new feature NT-0006?');
  await ravi.use(CONFIRM);
  await ravi.noDialog();
  await ravi.until("document.querySelector('[data-waiting]') === null");

  // 5: the plan. The check names the requirement that is in no journey, and Rajesh says why.
  await toOverview();
  await use('[data-next]');
  await at('PLAN');
  const [lost, ...others] = await readAnswer(textAnswer(planWith({ without: [] })));
  assert.match(lost, /^NT-0005 is in no journey\./);
  assert.deepEqual([others, await isOff()], [[], true]);
  await rajesh.look('a requirement that is in no journey');
  await fill('text', planWith());
  await use('[data-check-text]');
  await until(
    "document.activeElement.id === 'check' && document.querySelector('[data-save=update]').disabled === false",
  );
  await save('Plan');

  // 6: the journeys, and then the mockups. The first answer has a script.
  await at('UJ-01');
  assert.deepEqual(await readAnswer(textAnswer(applyWith())), []);
  await save('UJ-01');
  await at('UJ-02');
  assert.deepEqual(await readAnswer(textAnswer(SWAPPING)), []);
  await save('UJ-02');
  await titled(OVERVIEW);
  await ready();
  await use('[data-next]');
  await at('SCR-01');
  assert.deepEqual(await readAnswer(mockupAnswer(REQUESTS)), []);
  await save('Mockup of SCR-01');
  await at('SCR-02');
  const [refused] = await readAnswer(mockupAnswer(`${requestWith()}<script>send()</script>`));
  assert.match(refused, /^Line \d+ of the code has the element "script"\./);
  assert.deepEqual([await has('iframe'), await isOff()], [false, true]);
  await rajesh.look('a mockup that is refused');
  assert.deepEqual(await readAnswer(mockupAnswer(requestWith())), []);
  await framed('Half a day');
  await rajesh.look('a mockup before it is saved');
  await save('Mockup of SCR-02');
  await at('SCR-03');
  assert.deepEqual(await readAnswer(mockupAnswer(SWAPPED)), []);
  await save('Mockup of SCR-03');
  await titled(OVERVIEW);
  await ready();
  assert.equal(await has('[data-next]'), false);

  // 7: Rajesh walks through the journey with Meera, who sees the wish as a page.
  await use('[data-journey="UJ-01"] [data-walk]');
  await titled('Walk through: Apply for leave');
  await ready();
  await framed('Days left: 12');
  await rajesh.look('the first step');
  await use('[data-go="1"]');
  await framed('Half a day');
  assert.equal(await text('#step'), 'Asks for days off');
  await rajesh.look('the second step');
  await use('[data-go="2"]');
  assert.match(await text('[data-background]'), /Tells the manager/);
  await use('[data-card=steps] a.btn');
  await titled(OVERVIEW);
  await ready();

  // 8: Meera wants hours instead. The card says what follows, and the plan and UJ-01 say why they need regeneration.
  await toExpectations();
  await add(['Not half a day. I need single hours. And a mail before the day.', 'Meera Shah']);
  await use('[data-save=update]');
  await said('Expectations saved in r0.1.');
  await translate();
  const again = item(
    'EXP-005',
    'You apply by the hour, and a mail reminds you.',
    business(HOURS, { action: 'replace', of: 'NT-0004', user: 'PER-01' }),
    business(MAIL, { belongs_to: 'new' }),
  );
  assert.deepEqual(await readAnswer(answerWith([again])), []);
  await showThem();
  assert.match(await text('[data-waiting="EXP-005"] [data-affects]'), /UJ-01.*NT-0004/);
  await rajesh.look('what follows from the change');
  assert.equal(await confirmCard('EXP-005'), 'Meera Shah');
  // If it fails: Ravi declines the other part, and the expectation says so. Everything else goes on.
  await fromMenu(ravi, 'journeys', OVERVIEW);
  await fromMenu(ravi, 'expectations', EXPECTATIONS);
  await ravi.use('[data-decline="NT-0008"]');
  await ravi.inDialog('Decline NT-0008?');
  await ravi.fill('why', 'Nobody reads such mails.');
  await ravi.use(CONFIRM);
  await ravi.noDialog();
  await toOverview();
  await toExpectations();
  assert.equal(await text('[data-declined]'), 'NT-0008 was declined: Nobody reads such mails.');
  await toOverview();
  assert.match(await text('[data-card=plan] [data-reason]'), /NT-0007 replaced NT-0004 after this was drafted\./);
  assert.match(await text('[data-journey="UJ-01"] [data-reason]'), /NT-0007 replaced NT-0004/);
  assert.equal(await statusOf('[data-journey="UJ-02"]'), 'Draft');
  await rajesh.look('needs regeneration');

  // It is followed through: the plan, its journey, and the mockup of the one screen that is another one now.
  await use('[data-next]');
  await at('PLAN');
  const NEXT = { apply: 'NT-0007', field: 'Hours' };
  assert.deepEqual(await readAnswer(textAnswer(planWith(NEXT))), []);
  await save('Plan');
  await at('UJ-01');
  assert.deepEqual(await readAnswer(textAnswer(applyWith(NEXT))), []);
  assert.match(await text('[data-changes]'), /The mockup of SCR-02 will need regeneration\./);
  await save('UJ-01');
  await at('UJ-02');
  await toOverview();
  const mockups = () =>
    Promise.all(['SCR-01', 'SCR-02', 'SCR-03'].map((screen) => statusOf(`[data-screen="${screen}"]`)));
  assert.deepEqual(await mockups(), ['Draft', 'Needs regeneration', 'Draft']);
  await toChunk('SCR-02');
  assert.match(await text('[data-reason]'), /The UX summary of SCR-02 changed after this was drafted\./);
  assert.ok((await promptNow()).includes('| Hours | Tick box |'));
  assert.deepEqual(await readAnswer(mockupAnswer(requestWith('Hours'))), []);
  await save('Mockup of SCR-02');
  await at('SCR-03');
  await toOverview();
  assert.deepEqual([await mockups(), await has('[data-next]')], [['Draft', 'Draft', 'Draft'], false]);

  // 9: RAM gets journeys, mockups and both requirement packs.
  await fromMenu(rajesh, 'runs', 'Runs');
  await use(`main a[href="${RUN}"]`);
  await titled('RUN-001');
  await ready();
  await use('[data-publish=now]');
  await inDialog('Publish RUN-001?');
  await use(CONFIRM);
  await noDialog();
  await until("document.querySelector('#published')?.textContent.includes('no changes since')");
  await becomes(async () => (await ramOf(env))?.run.code, 'RUN-001', 'what RAM finds');
  published(await ramOf(env));
  assert.deepEqual([...rajesh.problems, ...ravi.problems], []);
  await stop(sia);
  left(env, { repository, link, lines: sia.lines });
}

/** What RAM reads. */
function published({ documents, parts }) {
  const chunksOf = (code) => documents.find((one) => one.code === code).chunks;
  assert.deepEqual(
    chunksOf(UXJ).map(({ code, status }) => `${code} ${status}`),
    ['PLAN draft', 'UJ-01 draft', 'UJ-02 draft'],
  );
  const mockups = chunksOf(MOCKUPS);
  assert.deepEqual(
    mockups.map(({ code, title }) => `${code} ${title}`),
    ['SCR-01 My requests', 'SCR-02 New request', 'SCR-03 Swap a day'],
  );
  assert.ok(mockups[1].text.includes('Hours') && !mockups[1].text.includes('Half a day'));
  const { packs, to_confirm: waiting } = parts.requirements;
  assert.equal(waiting, 0);
  // RULE-DIS-22: only what counts. NT-0001 and NT-0004 were replaced, and NT-0008 was declined.
  assert.deepEqual(
    packs.map(({ requirements }) => requirements.map(({ code }) => code)),
    [['NT-0002', 'NT-0003', 'NT-0005', 'NT-0006', 'NT-0007'], ['T-0001']],
  );
  const [feature, hours] = packs[0].requirements.slice(3);
  assert.deepEqual([feature.confirmed_by, feature.confirmed_role], ['Ravi Menon', 'Product owner']);
  assert.deepEqual([hours.text, hours.replaces, hours.confirmed_by], [HOURS, 'NT-0004', 'Rajesh V']);
}

/** What is left behind: who did what, the files of the project, and nothing of the texts in the log. */
function left(env, { repository, link, lines }) {
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  const entries = database
    .prepare("SELECT action, user_name, text FROM activity WHERE area = 'stage_1' ORDER BY id")
    .all()
    .map((row) => ({ ...row }));
  database.close();
  const since = entries.slice(entries.findIndex(({ action }) => action === 'requirement_confirm') + 1); // after NT-0001
  assert.deepEqual(
    since
      .filter(({ action }) => action !== 'chunk_needs_regeneration')
      .map(({ action, user_name: name }) => `${action} ${name}`),
    [
      ...[
        'expectation_save',
        'expectation_answer',
        'expectation_translate',
        'requirement_confirm',
        'requirement_confirm',
      ].map((action) => `${action} Rajesh V`),
      'feature_confirm Ravi Menon',
      ...Array(6).fill('chunk_save Rajesh V'),
      ...['expectation_save', 'expectation_translate', 'requirement_confirm'].map((action) => `${action} Rajesh V`),
      'feature_decline Ravi Menon',
      ...Array(3).fill('chunk_save Rajesh V'),
    ],
  );
  assert.deepEqual(
    since
      .filter(({ action }) => action === 'chunk_needs_regeneration')
      .map(({ text, user_name: name }) => `${text} ${name}`),
    [
      ...['PLAN', 'UJ-01'].map((chunk) => `set ${OVERVIEW} chunk ${chunk} to Needs regeneration SIA`),
      'set Mockups chunk SCR-02 to Needs regeneration SIA',
    ],
  );
  const root = join(repository, 'sia', 'runs', 'RUN-001');
  assert.deepEqual(
    Object.keys(treeOf(root)).sort(),
    [`${MOCKUPS}-r0.1.md`, `${UXJ}-r0.1.md`, 'SDC-VISION-001-r0.1.md'].sort(),
  );
  assert.ok(readFileSync(join(root, `${MOCKUPS}-r0.1.md`), 'utf8').includes('<h1>Swap a day</h1>'));
  const log = JSON.stringify(lines);
  const secrets = [
    PASSWORD,
    link.split('/').at(-1),
    MEERA,
    RAJESH,
    RAVI,
    'Meera Shah',
    CORRECTED,
    'Nobody reads such mails',
  ];
  for (const secret of [...secrets, ...WISHES.map(([wish]) => wish), HALF, HOURS, SWAP, 'Days left', '<h1>'])
    assert.ok(!log.includes(secret), `The log has something that it must not have, ${secret.length} characters long`);
  assert.deepEqual(
    lines.filter(({ level }) => ['warn', 'error'].includes(level)),
    [],
  );
}

const TITLES = [
  'S09-3, BR-DIS-01, BR-DIS-03, BR-DIS-04, BR-DIS-05, BR-DIS-06, BR-DIS-09, BR-DIS-11, BR-DIS-12, BR-DIS-14, RULE-DIS-24: the key flow with the keyboard, on a wide screen, light',
  'S09-3, S09-6, S11-7: the key flow with the keyboard, on a phone, dark',
];
/** name: Edge or Chrome. */
export const keyFlowTests = (name) => flowTests(name, TITLES, keyFlow);
