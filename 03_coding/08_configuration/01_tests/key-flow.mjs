// The key flow of models, packs and templates in a real browser, with SIA as it is started on a server: as a process of its own.
// From a limit to a saved draft of a model, and from a changed prompt to the next draft. A server of the test stands in the place
// of the provider, so nothing is ever sent to a real one (S09-7).
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'node:sqlite';
import { firstPerson, flowTests, installationOf, MEERA, personOn, RAJESH } from '../../01_project/01_tests/flow.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { approvedProject, meanwhile } from '../../02_run/01_tests/flow-parts.mjs';
import { PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { answerWith, TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { STAFFDESK } from '../../05_vision/01_tests/place.mjs';
import { providerOf, TO_THE_TEST } from './provider.mjs';

const MARKED = 'InventedSecretPart50';
const KEY = ['sk', 'ant', `${MARKED}x`].join('-');
const PROJECT = '#/projects/SDC';
const VISION = `${PROJECT}/runs/RUN-001/vision`;
const CONFIRM = 'dialog form .row button:not([data-cancel])';
const TARGET = ['1 day instead of 4', '2 days instead of 4'];
const OWN_WORDS = 'Write at most two goals, and name the department of each.';
const REASON = 'Fewer goals, agreed with the customer';
/** At the address of the provider and not in SIA. It stands for every model. */
const DRAFT = { text: answerWith(TEXTS.B) };
const OVERLOADED = { status: 529 };

async function keyFlow(t, { browser, folder, look }) {
  const provider = await providerOf(t, DRAFT);
  const { address, env, run, stop } = await installationOf(t, folder, {
    ...{ options: TO_THE_TEST, SIA_KEY_ANTHROPIC: KEY, TEST_PROVIDER: provider.address },
  });
  const link = await firstPerson(folder, env);
  await approvedProject(env, join(realpathSync.native(env.WORKSPACE_DIR), 'aismith', 'sdc'));
  await meanwhile(env, ({ runs, vision, database, person }) => {
    const rajesh = person(PEOPLE.rajesh, 'Project admin');
    runs.startRun(rajesh, 'SDC', { purpose: 'StaffDesk', replaces: null }, database.change);
    vision.saveAnswers(rajesh, 'SDC', 'RUN-001', STAFFDESK);
  });
  const sia = run();
  await sia.line('started');

  const waysOf = (one) => {
    const { read, until, use, titled } = one;
    const ready = () => until("document.querySelector('.skel') === null && document.querySelector('dialog') === null");
    /** On a phone the menu is closed until somebody opens it. */
    const fromMenu = async (href, title) => {
      if (!(await read("document.querySelector('.side').checkVisibility()"))) await use('#navbtn');
      await use(`.side a[href="${href}"]`);
      await titled(title);
      await ready();
    };
    return { ready, fromMenu };
  };

  // 1: Meera, platform admin, sets a limit for the project.
  const meera = await personOn(t, browser, look);
  const ofMeera = waysOf(meera);
  await meera.open(link);
  await meera.titled('Welcome to SIA');
  await meera.fill('password', PASSWORD);
  await meera.fill('repeated', PASSWORD);
  await meera.press('Enter');
  await meera.titled('Runs');
  await ofMeera.fromMenu(`${PROJECT}/calls`, 'Calls by SIA');
  await meera.look('no limit yet');
  await meera.use('[data-limit]');
  await meera.inDialog('Monthly limit');
  await meera.fill('limit', '20');
  await meera.use(CONFIRM);
  await meera.noDialog();
  await meera.until("document.querySelector('.kpi') !== null");
  await meera.look('the limit');

  // 2: Rajesh chooses "SIA asks a model" for chunk B, and reads who gets the prompt and what it costs at most.
  const rajesh = await personOn(t, browser, look);
  const { ready, fromMenu } = waysOf(rajesh);
  const { use, until, titled, read, fill, text, texts, press, reach, inDialog, noDialog, said } = rajesh;
  await rajesh.open(address);
  await rajesh.signIn(RAJESH, 'Runs');
  await ready();
  const toChunk = async () => {
    await fromMenu(`${PROJECT}/vision`, 'Vision canvas');
    await use(`a.chunk[href="${VISION}/B"]`);
    await until("document.querySelector('h1').textContent.startsWith('Chunk B:')");
    await ready();
  };
  const isChecked = () => until("document.activeElement.id === 'check'");
  /** SIA goes on to the next chunk by itself, which also closes the menu on a phone. */
  const saved = async () => {
    await said('Chunk B saved in r0.1.');
    await until("document.querySelector('h1').textContent.startsWith('Chunk C:')");
    await ready();
  };
  const written = () => read("document.querySelector('#text').value");
  const checks = () => texts('.checks li');
  await toChunk();
  await use('[data-way=model]');
  await until("document.querySelector('[data-send]') !== null");
  assert.match(
    await text('[data-by=model] dl'),
    /Claude Opus 5\.6.*Anthropic\. Keeps prompts and answers for 30 days.*Costs at most ?\$0\.\d\d at list price/,
  );
  await rajesh.look('who gets the prompt');

  // 3: the prompt is sent. He goes to the questions, and finds the answer when he comes back.
  await use('[data-send]');
  await provider.arrived(1);
  // The page moves the keyboard when it knows that the model writes. Only then does he go on with it.
  await until("document.activeElement.matches('[data-writing], #check')");
  await fromMenu(`${PROJECT}/vision`, 'Vision canvas');
  await toChunk();
  await isChecked();
  assert.ok(!(await checks()).some((one) => one.includes('Blocking')), 'nothing is blocking');
  assert.match(await text('[data-answered]'), /^The last answer came from Claude Opus 5\.6\./);
  await rajesh.look('the answer, checked');

  // 4: a word is corrected, and the text saved. A model saves nothing by itself.
  const textNow =
    "fetch('/api/v1/projects/SDC/runs/RUN-001/vision/chunks/B').then((one) => one.json()).then(({ data }) => data.text)";
  assert.equal(await read(textNow), null);
  const corrected = (await written()).replace(TARGET[0], TARGET[1]);
  assert.ok(corrected.includes(TARGET[1]));
  await fill('text', corrected);
  await use('[data-save=update]');
  await saved();

  // 5: what it has cost, as the provider reported it.
  await fromMenu(`${PROJECT}/usage`, 'Usage');
  await until("document.querySelector('[data-entries] tbody tr') !== null");
  assert.match(await text('[data-entries] tbody tr'), /Vision chunk B drafted.*9,730 ?,? ?Measured ?\$0\.14/);
  await rajesh.look('the usage');
  await fromMenu(`${PROJECT}/calls`, 'Calls by SIA');
  await until("document.querySelector('.kpi') !== null");
  assert.match(await text('.kpi'), /^Used ?\$0\.14 ?0% of the limit$/);

  // 6: the next drafts should be shorter. As project admin he makes an own template, changes what is asked, and tries it.
  await fromMenu('#/templates', 'Templates');
  await use('[data-scope=one]');
  await until(`location.hash === '${PROJECT}/templates'`);
  await ready();
  await use(`a[href="${PROJECT}/templates/vision"]`);
  await titled('Template: Vision');
  await ready();
  await use('[data-own]');
  await said('The project has its own template now, as a draft.');
  await use('[data-part="chunk B"]');
  await inDialog('Chunk B');
  await fill('instructions', OWN_WORDS);
  await use(CONFIRM);
  await said('Draft saved. Nobody uses it yet.');
  await noDialog();
  await rajesh.look('the draft of a template');
  await until("document.querySelector('#trial-run option[value=RUN-001]') !== null");
  await reach('#trial-run');
  await press('ArrowDown');
  await until("document.querySelector('#trial-run').value === 'RUN-001'");
  await reach('#trial-prompt');
  await press('ArrowDown');
  await press('ArrowDown');
  await until("document.querySelector('#trial-prompt').value === 'B'");
  await use('[data-trial-form] form button');
  await until("document.activeElement.matches('[data-trial] h3')");
  await use('[data-send]'); // the browser remembers the way
  await until("document.activeElement.id === 'trial-check'");
  assert.ok(provider.requests.at(-1).body.messages[0].content.includes(OWN_WORDS));
  await rajesh.look('the draft, tried');
  await use('[data-use]');
  await inDialog('Put Vision r0.1 into use?');
  assert.equal(await rajesh.has('[data-not-tried]'), false);
  await fill('reason', REASON);
  await use(CONFIRM);
  await said('Vision r0.1 is in use.');
  await noDialog();
  await rajesh.look('the own template');

  // 7: the next draft is made with it. Opus does not answer, also at two more attempts, so the next model does.
  provider.plan(OVERLOADED, OVERLOADED, OVERLOADED, DRAFT);
  const before = provider.requests.length;
  await toChunk();
  assert.ok((await read("document.querySelector('#prompt').value")).includes(OWN_WORDS));
  await use('[data-send]');
  await isChecked();
  const asked = provider.requests.slice(before);
  assert.deepEqual(
    asked.map(({ body }) => body.model),
    [...Array(3).fill('claude-opus-5-6'), 'claude-sonnet-5-6'],
  );
  assert.ok(asked.every(({ body }) => body.messages[0].content.includes(OWN_WORDS)));
  assert.match(await text('[data-answered]'), /^The last answer came from Claude Sonnet 5\.6\./);
  await rajesh.look('the second model');
  await use('[data-save=update]');
  await saved();
  assert.deepEqual([...meera.problems, ...rajesh.problems], []);
  await stop(sia);
  left(env, { link, lines: sia.lines });
}

/** What is left behind: whose template each draft was made with, what was counted, who did what, and nothing secret in the log. */
function left(env, { link, lines }) {
  const database = new Database(env.DATABASE_FILE, { readOnly: true });
  const all = (sql) => {
    const rows = database.prepare(sql).all();
    return rows.map((row) => ({ ...row }));
  };
  const [drafts, usage, entries, calls] = [
    all('SELECT chunk, template_revision, template_of FROM vision_draft'),
    all('SELECT activity_subtype, model_version, source, cost, is_call FROM usage ORDER BY id'),
    all(
      'SELECT action, user_name, project_id IS NOT NULL AS in_project FROM activity WHERE user_name IS NOT NULL ORDER BY id',
    ),
    all('SELECT status, answer FROM model_call WHERE is_active = 1'),
  ];
  database.close();
  assert.deepEqual(drafts, [{ chunk: 'B', template_revision: 1, template_of: 'project' }]);
  // 3,480 and 6,250 tokens, with $4 and $20 for Opus 5.6, and $2 and $10 for Sonnet 5.6. Every attempt that failed is free.
  const counted = { source: 'measured', is_call: 1 };
  assert.deepEqual(usage, [
    { activity_subtype: 'Chunk B', model_version: '5.6', cost: 138_920, ...counted },
    { activity_subtype: 'Tried a template', model_version: '5.6', cost: 138_920, ...counted },
    { activity_subtype: 'Chunk B', model_version: '5.6', cost: 69_460, ...counted },
  ]);
  const since = entries.slice(entries.findIndex(({ action }) => action === 'call_limit'));
  assert.deepEqual(
    since.map(({ action, user_name: name }) => [action, name]),
    [
      ['call_limit', 'Meera Shah'],
      ...[
        ...['model_ask', 'chunk_save', 'library_project_template_begin', 'library_project_draft_save', 'model_ask'],
        ...['library_project_use', 'model_ask', 'chunk_save'],
      ].map((action) => [action, 'Rajesh V']),
    ],
  );
  assert.ok(since.every((one) => one.in_project === 1));
  assert.ok(calls.every(({ answer }) => answer === null || answer.includes('SIA TEXT')));
  const log = JSON.stringify(lines);
  for (const secret of [MARKED, PASSWORD, link.split('/').at(-1), MEERA, RAJESH, OWN_WORDS, REASON, TARGET[1]])
    assert.ok(!log.includes(secret), `The log has something that it must not have, ${secret.length} characters long`);
  const problems = lines.filter(({ level }) => ['warn', 'error'].includes(level));
  assert.deepEqual(
    problems.map(({ event, model }) => [event, model]),
    [['model_call_failed', 'claude-opus-5-6']], // for whoever runs the server
  );
}

const TITLES = [
  'S09-3, BR-CFG-09, BR-CFG-10, BR-CFG-12, BR-CFG-14, BR-CFG-15, BR-CFG-16, BR-CFG-20, BR-CFG-23: the key flow with the keyboard, on a wide screen, light',
  'S09-3, S09-6, S11-7: the key flow with the keyboard, on a phone, dark',
];
/** name: Edge or Chrome. */
export const keyFlowTests = (name) => flowTests(name, TITLES, keyFlow);
