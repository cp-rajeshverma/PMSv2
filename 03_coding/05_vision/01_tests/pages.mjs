// The pages of the vision canvas in a real browser, with the real modules of SIA. One file for each browser uses it. This
// file has the menu, the active run and the overview. The questions are in question-pages.mjs, text that is not saved in
// unsaved-pages.mjs, the table in volume-pages.mjs, what is missing in missing-pages.mjs, the chunks in chunk-pages.mjs and
// chunk-unsaved-pages.mjs, and open questions and the context in open-question-pages.mjs.
import assert from 'node:assert/strict';
import { browserTests, CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import library from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { ask, chunkPageTests } from './chunk-pages.mjs';
import { chunkUnsavedPageTests } from './chunk-unsaved-pages.mjs';
import { missingPageTests } from './missing-pages.mjs';
import { openQuestionPageTests } from './open-question-pages.mjs';
import { questionPageTests } from './question-pages.mjs';
import { ANSWERED, CANVAS, NEEDED, OCP, PROJECT, SDC, siteOf, TITLES, VISION } from './site.mjs';
import { unsavedPageTests } from './unsaved-pages.mjs';
import { volumePageTests } from './volume-pages.mjs';

const { meera, rajesh, paul } = PEOPLE;
let browser;
let pages;
const site = (t, given) => siteOf(t, { browser, pages, ...given });
const ANSWERS = Object.fromEntries(NEEDED.map((id) => [id, `Answer to ${id}`]));

/** Looks at the page that is shown: contrast, width, and names of the fields, wide and on a phone, light and dark. */
const lookAt =
  ({ read, size }) =>
  async (what) => {
    for (const width of [1280, 390]) {
      await size(width);
      for (const mode of ['light', 'dark']) {
        await read(`document.documentElement.dataset.theme = '${mode}'`);
        const contrast = await read(CONTRAST);
        assert.ok(contrast >= 4.5, `${what} ${width} ${mode}: ${contrast}`);
      }
      assert.equal(await read(FITS), true, `${what} ${width}`);
      const nameless =
        "[...document.querySelectorAll('#view input, #view textarea, #view progress, dialog input, dialog textarea')].filter((one) => !one.labels?.length && !one.getAttribute('aria-label') && !one.getAttribute('aria-labelledby')).length";
      assert.equal(await read(nameless), 0, `${what} ${width}`);
    }
  };

const tests = [
  [
    'BR-VIS-01, VIS-01: the menu has "Vision canvas", which opens the active run and is marked there, and "Runs" is not',
    async (t) => {
      const place = await site(t, { id: rajesh, part: '', title: 'Runs' });
      const { texts, text, read, click, titled, ready, goOn, until, press, problems } = place;
      const marked = () => texts('.side [aria-current] .t');
      await place.size(1280); // on a narrow one the menu is in the closed drawer
      const ENTRY = `.side a[href="${PROJECT}/vision"]`;
      assert.deepEqual(await texts('.side a .t'), [
        'Runs',
        'Section review',
        'Usage',
        CANVAS,
        'Expectations',
        'Journeys and screens',
        'Project setup',
        'Calls by SIA',
        'Model prices',
        'Templates',
        'Compliance packs',
        'Your account',
      ]);
      assert.deepEqual(await texts('.side .grp'), ['Work', 'Stages', 'Configuration', 'You']);
      assert.deepEqual(await marked(), ['Runs']);
      await read(`document.querySelector('${ENTRY}').focus()`);
      await press('Enter');
      await titled(CANVAS);
      await ready();
      await until(`location.hash === '${VISION}'`);
      assert.deepEqual([await marked(), await read('document.activeElement.tagName')], [[CANVAS], 'H1']);
      assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, CANVAS]);
      for (const [part, title] of [
        ['/questions/Q04', 'Questions'],
        ['/questions/volumes', 'Questions'],
        ['/missing', 'Ask me what is missing'],
        ['/A', TITLES.A],
        ['/context', 'For the next stage'],
      ]) {
        await goOn(`${VISION}${part}`, title);
        assert.deepEqual(await marked(), [CANVAS], part);
      }
      for (const [hash, title] of [
        [`${PROJECT}/runs/RUN-002`, 'RUN-002'],
        [`${PROJECT}/runs`, 'Runs'],
      ]) {
        await goOn(hash, title);
        assert.deepEqual(await marked(), ['Runs'], hash);
      }
      // The entry leaves one step in the history: Back leads to where the person came from.
      await click(ENTRY);
      await until(`location.hash === '${VISION}'`);
      await ready();
      await read('history.back()');
      await titled('Runs');
      // It always leads to the run that is active now.
      place.activateRun('RUN-001');
      await click(ENTRY);
      await until(`location.hash === '${PROJECT}/runs/RUN-001/vision'`);
      await titled(CANVAS);
      assert.match(await text('.head p'), /RUN-001\.$/);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-PRJ-11, VIS-01: choosing another project on a page of the vision opens that one, and the menu then leads to its vision',
    async (t) => {
      const place = await site(t, { id: rajesh });
      const { read, until, titled, ready, text, click, inPage, goTo } = place;
      await read(
        `{ const one = document.querySelector('#project'); one.value = [...one.options].find((option) => option.text === '${OCP}').value; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
      );
      await until("location.hash === '#/projects/OCP/runs'");
      await titled('Runs');
      assert.ok((await inPage('.side a', "one.getAttribute('href')")).includes('#/projects/OCP/vision'));
      await ready();
      await click('.side a[href="#/projects/OCP/vision"]');
      await titled(CANVAS);
      await ready();
      assert.equal(await text('.state h2'), 'This project has no run yet');
      assert.deepEqual(await inPage('.state a', "one.getAttribute('href')"), ['#/projects/OCP/runs']);
      assert.equal(await text('.side [aria-current] .t'), CANVAS);
      await goTo('#/projects/NOPE/vision');
      await titled('Project not found');
    },
  ],
  [
    'RULE-RUN-07, BR-VIS-03: without an active run the entry says so with a link to Runs, and everything can still be read',
    async (t) => {
      const place = await site(t, {
        async before({ saveAs, deactivateRun }) {
          await saveAs(rajesh, { answers: { Q01: 'An app' } });
          deactivateRun('RUN-002');
        },
        part: `${PROJECT}/vision`,
      });
      const { text, read, click, titled, goOn, texts, atQuestion, step, activateRun } = place;
      assert.equal(await text('.state h2'), 'No run is active');
      assert.match(await text('[data-notices]'), /^No run is active\./);
      assert.equal(await read('location.hash'), `${PROJECT}/vision`);
      await click('.state a');
      await titled('Runs');

      await goOn(VISION, CANVAS);
      const WHY = 'No run is active, so nothing can be saved. A project admin can activate one.';
      const isReadOnly = async (notice, why) => {
        assert.match(await text('[data-notices]'), notice);
        assert.equal(await text('[data-card=answers] [data-why]'), why);
        assert.equal(await read("document.querySelector('[data-notices] a').getAttribute('href')"), `${PROJECT}/runs`);
        assert.equal(await read("document.querySelector('[data-card=missing] a') === null"), true);
        await goOn(`${VISION}/questions/Q01`, 'Questions');
        await atQuestion('Q01');
        assert.match(await text('[data-notices]'), notice);
        assert.equal(await place.typedIn('answer'), 'An app');
        assert.equal(await read("document.querySelector('#answer').readOnly"), true);
        const buttons = "[...document.querySelectorAll('[data-save]')].map((one) => one.disabled)";
        assert.deepEqual([await read(buttons), await text('#why')], [[true, true], why]);
        await goOn(`${VISION}/missing`, 'Ask me what is missing');
        assert.equal(await text('.state h2'), 'Nothing can be asked now');
        assert.equal(await text('.state p'), why);
        await goOn(VISION, CANVAS);
      };
      await isReadOnly(/^No run is active\./, WHY);
      activateRun('RUN-001');
      await goOn(`${PROJECT}/runs`, 'Runs');
      await goOn(VISION, CANVAS);
      const other = await text('[data-card=answers] [data-why]');
      assert.match(other, /RUN-002/);
      await isReadOnly(/^This run is not active\./, other);
      step('archive');
      await goOn(`${PROJECT}/runs`, 'Runs');
      await goOn(VISION, CANVAS);
      await isReadOnly(/^This project is archived\./, await text('[data-card=answers] [data-why]'));
      assert.deepEqual(await texts('.crumb li'), ['Stages', 'SDC', CANVAS]);
      await goOn(`${PROJECT}/vision`, CANVAS);
      assert.match(await text('[data-notices]'), /^This project is archived\./);
    },
  ],
  [
    'BR-VIS-01, RULE-VIS-01: the overview counts as by hand, links what is still needed, and leads to the next chunk',
    async (t) => {
      const place = await site(t);
      const { text, texts, inPage, click, atQuestion, goOn, saveAs, problems } = place;
      assert.equal(await text('.state h2'), 'No answers yet');
      assert.match(await text('.state p'), /^There are 20 questions in 7 steps\./);
      assert.deepEqual(await texts('.state .btn, .state button'), ['Start with the questions']);
      await click('.state a');
      await atQuestion('Q01');

      const { Q13: _byTable, Q02: _open, ...others } = ANSWERS;
      await saveAs(rajesh, { answers: { ...others, Q07: null, Q03: 'Growth' }, figures: { 'VOL-01': [330, null] } });
      await goOn(VISION, CANVAS);
      // Q01, Q04, Q09, Q10, Q12, then Q03, Q07 that does not apply, and Q13 by the table.
      assert.equal(await text('[data-card=answers] .num'), '8 of 20 questions answered');
      assert.deepEqual(
        await inPage('[data-card=answers] progress', "[one.value, one.max, one.getAttribute('aria-label')].join()"),
        ['8,20,8 of 20 questions answered'],
      );
      const needed = await inPage('[data-card=answers] p a', "[one.textContent, one.getAttribute('href')].join()");
      assert.deepEqual(needed, [`Q02,${VISION}/questions/Q02`]);
      assert.match(
        await text('[data-card=answers]'),
        /Still needed: Q02 Saved (today|yesterday), \d\d:\d\d, Rajesh V|Still needed: Q02\s?Saved/,
      );
      assert.deepEqual(await texts('.card h2'), [
        '1. Your answers r0.1',
        '2. Ask me what is missing',
        '3. The vision SDC-VISION-001',
        '4. Open questions 0 open',
        '5. For the next stage',
      ]);
      assert.equal(await text('[data-card=vision] [data-why]'), 'Answer Q02 first.');
      assert.match(await text('[data-card=questions] p'), /^None\./);
      const chunks = await texts('[data-card=vision] .chunk');
      assert.equal(chunks.length, 5);
      assert.ok(chunks.every((one) => one.endsWith('○Not started')));
      assert.match(chunks[1], /^B§5–§7 Objectives, Products and services, Market/);
      assert.deepEqual(
        await inPage('[data-card=vision] a', "one.getAttribute('href')"),
        ['A', 'B', 'C', 'D', 'E'].map((chunk) => `${VISION}/${chunk}`),
      );

      await click('[data-card=answers] .btn');
      await atQuestion('Q02');
      await saveAs(rajesh, { answers: { Q02: 'By hand' } });
      await goOn(VISION, CANVAS);
      assert.match(await text('[data-card=answers] .badge'), /Everything needed is answered$/);
      assert.equal(await text('[data-next]'), 'Draft chunk A');
      await click('[data-card=missing] .btn');
      await place.titled('Ask me what is missing');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-VIS-04, RULE-VIS-06: the answers of the newest earlier run are taken over after a question, with the keyboard, and that run stays as it is',
    async (t) => {
      const place = await site(t, {
        before: ({ saveAs }) => saveAs(rajesh, { run: 'RUN-001', answers: { Q01: 'Earlier', Q07: null }, growth: 20 }),
      });
      const { text, texts, read, press, inDialog, noDialog, said, says, answersNow, visionNow, click, confirm } = place;
      const TAKE = 'Take over the answers of RUN-001';
      assert.deepEqual(await texts('.state .btn, .state button'), ['Start with the questions', TAKE]);
      const before = await visionNow('RUN-001');
      const ask = async () => {
        await read("document.querySelector('[data-take-over]').focus()");
        await press('Enter');
        await inDialog(`${TAKE}?`);
      };
      await ask();
      assert.equal(
        await text('dialog p'),
        'All answers and volumes of RUN-001 are copied, also what was answered later. You can change them here, and RUN-001 stays as it is. Its draft is not copied.',
      );
      await press('Escape');
      await noDialog();
      assert.deepEqual(await answersNow(), {});

      // The server does it, and its answer gets lost. The same again copies nothing twice.
      await ask();
      await place.rule('lose', 'POST', 'take-over');
      await confirm();
      await place.noticed('The server did not answer.');
      await confirm();
      await said('Answers of RUN-001 taken over.');
      await says('[data-card=answers]', '2 of 20 questions answered');
      const keys = (await place.sentTo('take-over', 'POST')).map(({ key }) => key);
      assert.equal(keys.length, 2);
      assert.equal(keys[0], keys[1]);
      const { data, can } = await visionNow();
      assert.deepEqual([await answersNow(), data.growth, data.revision], [{ Q01: 'Earlier', Q07: 'none' }, 20, 'r0.1']);
      assert.equal(can.take_over.ok, false);
      assert.deepEqual((await visionNow('RUN-001')).data, before.data);
      assert.equal(await read("document.querySelector('[data-take-over]') === null"), true);
      await click('[data-card=answers] .btn');
      assert.deepEqual(
        place.problems.filter((one) => !one.includes('lost')),
        [],
      );
    },
  ],
  [
    'RULE-VIS-06, RULE-VIS-04: when somebody has saved meanwhile, nothing is taken over, and the page says who and shows it',
    async (t) => {
      const place = await site(t, {
        before: ({ saveAs }) => saveAs(rajesh, { run: 'RUN-001', answers: { Q01: 'Earlier' } }),
      });
      const { click, inDialog, confirm, says, noDialog, text, answersNow, saveAs } = place;
      await click('[data-take-over]');
      await inDialog('Take over the answers of RUN-001?');
      await saveAs(meera, { answers: { Q01: 'Faster' } });
      await confirm();
      await says('[data-problem]', 'Meera Shah');
      await noDialog();
      assert.match(
        await text('[data-problem]'),
        /in the meantime, so nothing was .*That was (today|yesterday), \d\d:\d\d\.$/,
      );
      assert.match(await text('[data-card=answers]'), /1 of 20 questions answered/);
      assert.deepEqual(await answersNow(), { Q01: 'Faster' });
    },
  ],
  [
    'BR-VIS-12, S11-4: a role that only reads sees everything, changes nothing, and reads who can write',
    async (t) => {
      const place = await site(t, {
        id: paul,
        async before({ saveAs }) {
          await saveAs(rajesh, { run: 'RUN-001', answers: { Q01: 'Earlier' } });
        },
      });
      const { text, texts, read, goOn, atQuestion, next, saveAs, addLater, typedIn } = place;
      assert.deepEqual(await texts('.state .btn, .state button'), ['See the questions']);
      const why = await text('[data-why]');
      assert.match(why, /[Aa]sk|write/);
      await saveAs(rajesh, { answers: { Q01: 'An app', Q07: null }, figures: { 'VOL-01': [330, 400] } });
      await addLater(rajesh, [['5', 'By when?', 'In March']]);
      await goOn(`${VISION}/questions/Q01`, 'Questions');
      const nothingToChange = async (what) => {
        const open =
          "[...document.querySelectorAll('#view input, #view textarea')].filter((one) => !one.readOnly).length + document.querySelectorAll('#view button:not([data-go]):not([disabled])').length";
        assert.equal(await read(open), 0, what);
        assert.equal(await text('#why'), why, what);
      };
      await nothingToChange('Q01');
      assert.equal(await typedIn('answer'), 'An app');
      assert.equal(await read("document.querySelector('[data-notices]') === null"), true);
      await next('Q02');
      await goOn(`${VISION}/questions/Q07`, 'Questions');
      await atQuestion('Q07');
      assert.equal(await text('[data-none]'), 'This does not apply. It counts as an answer.');
      await nothingToChange('Q07');
      await goOn(`${VISION}/questions/volumes`, 'Questions');
      await atQuestion('volumes');
      assert.equal(await typedIn('normal-0'), '330');
      assert.match(await text('[data-five]'), /330\s?380\s?436\s?502\s?577/);
      await nothingToChange('volumes');
      await goOn(`${VISION}/questions/later`, 'Questions');
      await atQuestion('later');
      assert.equal(await typedIn('LA-01'), 'In March');
      await nothingToChange('later');
      await goOn(`${VISION}/missing`, 'Ask me what is missing');
      assert.equal(await text('.state h2'), 'Nothing can be asked now');
      assert.deepEqual(await place.sentTo('prompts', 'GET'), []);
    },
  ],
  [
    'BR-VIS-01, S11-5: without the questions of the library every page says who can load them, and nothing fails',
    async (t) => {
      // An installation that has not imported version 2 of the library.
      const earlierLibrary = { ...library, version: 1, question_sets: [], templates: [] };
      const place = await site(t, { earlierLibrary });
      const { goOn, text, read, texts, problems } = place;
      for (const [part, title] of [
        ['/questions', 'Questions'],
        ['', CANVAS],
        ['/missing', 'Ask me what is missing'],
        ['/questions/Q03', 'Questions'],
        ['/B', 'Chunk B'],
      ]) {
        await goOn(`${VISION}${part}`, title);
        assert.equal(
          await text('[data-notices]'),
          'The questions of the vision are not loaded yet. A platform admin imports the library first.',
        );
        assert.equal(await read("document.querySelectorAll('#view textarea, #view input, #view button').length"), 0);
        assert.deepEqual(await texts('#view .card'), []);
      }
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S11-5, S03-8: loading, load error and trying again, and a run that does not exist or that this person cannot open',
    async (t) => {
      const place = await site(t, { before: ({ startRun }) => startRun('In OCP', { code: 'OCP' }) });
      const { rule, goTo, goOn, titled, read, isHeld, release, until, text, click, ready, noRules } = place;
      const parts = [
        [`${VISION}`, CANVAS],
        [`${VISION}/questions/Q02`, 'Questions'],
        [`${VISION}/missing`, 'Ask me what is missing'],
      ];
      let held = 0;
      for (const [hash, title] of parts) {
        await goOn(`${PROJECT}/runs`, 'Runs');
        await rule('hold', 'GET', '/vision$');
        await goTo(hash);
        await isHeld(held + 1);
        await titled(title);
        assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
        await release(held);
        held += 1;
        await ready();
        await goOn(`${PROJECT}/runs`, 'Runs');
        await rule('fail', 'GET', '/vision$');
        await goTo(hash);
        await until(
          "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
        );
        await click('[data-again]');
        await until("document.querySelector('.note.bad') === null");
        await ready();
        await titled(title);
        await noRules();
      }
      for (const hash of [
        `${PROJECT}/runs/RUN-009/vision`,
        '#/projects/OCP/runs/RUN-001/vision',
        '#/projects/OCP/runs/RUN-001/vision/questions/Q01',
        '#/projects/NOPE/runs/RUN-001/vision/missing',
      ]) {
        await goOn(hash, 'Run not found');
        assert.equal(await text('.state a'), 'Go to the runs');
      }
      await goOn(`${VISION}/questions/Q77`, 'Questions');
      assert.equal(await text('.state h2'), 'This question does not exist');
    },
  ],
  [
    'S05-6: script text in an answer, a volume, a question that came back and a prompt is shown as text',
    async (t) => {
      const SCRIPT = '<img src=x onerror=alert(1)> & "Co"';
      const place = await site(t, {
        async before({ saveAs, addLater }) {
          await saveAs(rajesh, { answers: { Q01: SCRIPT } });
          await addLater(rajesh, [['5', SCRIPT, SCRIPT]]);
        },
      });
      const { goOn, read, typedIn, problems } = place;
      const isText = async () => assert.equal(await read("document.querySelector('img') === null"), true);
      await goOn(`${VISION}/questions/Q01`, 'Questions');
      assert.equal(await typedIn('answer'), SCRIPT);
      await isText();
      await goOn(`${VISION}/questions/later`, 'Questions');
      assert.equal(await typedIn('LA-01'), SCRIPT);
      await isText();
      await goOn(`${VISION}/missing`, 'Ask me what is missing');
      assert.ok((await read("document.querySelector('#prompt').value")).includes(SCRIPT));
      await isText();
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields on every page, wide and on a phone, light and dark',
    async (t) => {
      const long = 'W'.repeat(190);
      const place = await site(t, {
        async before({ saveAs }) {
          await saveAs(rajesh, { run: 'RUN-001', answers: { Q01: 'Earlier' } });
        },
      });
      const { read, goOn, goTo, titled, saveAs, addLater, atQuestion, type, choose, says, until } = place;
      const wideAndPhone = lookAt(place);
      await wideAndPhone('empty');
      await saveAs(rajesh, {
        answers: { ...ANSWERS, Q01: long, Q07: null },
        figures: { 'VOL-01': [1_000_000_000_000, 5], 'VOL-05': [40, 120] },
        growth: 500,
      });
      await addLater(rajesh, [['5', long, long]]);
      await goOn(`${PROJECT}/runs`, 'Runs');
      await goOn(VISION, CANVAS);
      await wideAndPhone('overview');
      for (const one of ['Q01', 'Q07', 'Q13', 'volumes', 'later']) {
        await goOn(`${VISION}/questions/${one}`, 'Questions');
        await atQuestion(one);
        await read("document.querySelector('details').open = true");
        await wideAndPhone(one);
      }
      await goOn(`${VISION}/questions/volumes`, 'Questions');
      await atQuestion('volumes');
      await type('normal-1', '1.5');
      await place.click('nav [data-go=Q18]');
      await place.next('Q19');
      await place.next('Q20');
      await place.next('later');
      await type('LA-01', `${long}2`);
      await saveAs(meera, { drop: ['LA-01'] });
      await place.click('[data-save=update]');
      await atQuestion('volumes'); // the wrong figure is said first
      await type('normal-1', '');
      await place.click('[data-save=update]');
      await until("document.querySelector('[data-no-place]') !== null");
      await wideAndPhone('a conflict with a text that has no place');
      await place.click('[data-keep-mine]');
      await until("document.querySelector('[data-gone]') !== null");
      await wideAndPhone('a text without a place');
      await place.click('[data-dismiss=LA-01]');
      await until("document.querySelector('[data-gone]') === null");
      await goOn(`${VISION}/questions/volumes`, 'Questions');
      await atQuestion('volumes');
      await type('normal-1', '1.5');
      await choose('Add a row');
      await wideAndPhone('a wrong figure');
      await saveAs(meera, { answers: { Q01: `${long}2` }, figures: { 'VOL-01': [7, 7] } });
      await goTo(`${VISION}/missing`);
      await place.inDialog('Leave without saving?');
      await place.click('dialog .danger');
      await titled('Ask me what is missing');
      await place.ready();
      await wideAndPhone('missing');
      const questions = [{ section: '5', question: long, why: long, recommended: long }];
      await type('pasted', `=== SIA QUESTIONS ===\n${JSON.stringify(questions)}\n=== SIA END ===`);
      await choose('Read the answer');
      await until("document.querySelector('#check') !== null");
      await wideAndPhone('questions that came back');
      await type('pasted', 'Half');
      await choose('Read the answer');
      await says('[data-found]', 'Blocking');
      await wideAndPhone('a blocking problem');
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields on every state of a chunk page, the open questions and the context, wide and on a phone, light and dark',
    async (t) => {
      const long = 'W'.repeat(190);
      const place = await site(t, {
        async before({ saveAs, saveChunkAs, changeQuestionAs }) {
          await saveAs(rajesh, ANSWERED);
          await saveChunkAs(rajesh, 'B', { open: [['5', long, long]] });
          await saveChunkAs(rajesh, 'C', { open: [['9', 'Short?', '']] });
          await changeQuestionAs(rajesh, 'OQ-001', { owner: 'W'.repeat(80), blocks: long, state: 'answered' });
        },
      });
      const { goOn, goTo, atChunk, click, read, until, readAnswer, answerFor, type, saveAs, saveChunkAs } = place;
      const wideAndPhone = lookAt(place);
      const openChunk = async (chunk) => {
        await goOn(VISION, CANVAS);
        await goTo(`${VISION}/${chunk}`);
        await atChunk(chunk);
      };
      await wideAndPhone('overview with open questions');
      await click('[data-change=OQ-001]');
      await place.inDialog('OQ-001');
      await place.changeQuestionAs(meera, 'OQ-001', { owner: 'Meera' });
      await place.confirm();
      await until("document.querySelector('dialog [data-now] dl') !== null");
      await wideAndPhone('the dialog after a conflict');
      await place.press('Escape');
      await place.noDialog();
      await place.ready();
      await goOn(`${VISION}/context`, 'For the next stage');
      await wideAndPhone('context');
      await goOn(`${PROJECT}/runs/RUN-002/read/SDC-VISION-001`, 'Vision');
      await wideAndPhone('the document with its questions');
      await openChunk('E');
      await wideAndPhone('a chunk before its prompt was copied');
      await saveAs(meera, { answers: { Q09: 'Another goal' } });
      await openChunk('B');
      await read("document.querySelector('[data-card=prompt] details').open = true");
      await wideAndPhone('needs regeneration');
      await readAnswer((await answerFor('B', [ask('5', long, long, long)])).replace('OBJ-02', long));
      await wideAndPhone('checks and questions');
      await readAnswer('Half');
      await wideAndPhone('a blocking problem');
      await type('text', long);
      await saveChunkAs(meera, 'B', { text: `${await place.textFor('B')}\n${long}` });
      await place.reload(TITLES.B);
      await until("document.querySelector('[data-conflict]') !== null");
      await wideAndPhone('a conflict');
      place.deactivateRun('RUN-002');
      await place.reload(TITLES.B);
      await wideAndPhone('a conflict without an active run');
      await click('[data-use-saved]');
      await until("document.querySelector('#text') !== null");
      await wideAndPhone('a text to read');
      await openChunk('A');
      await wideAndPhone('no text and no prompt');
    },
  ],
];

const given = { siteOf: site };
/** Two files for each browser, because one would need nearly all the time that a file has. name: Edge or Chrome. */
const run = (name, some) =>
  browserTests(name, some, (parts) => {
    ({ browser, pages } = parts);
  });
export const runTests = (name) =>
  run(name, [...tests, ...questionPageTests(given), ...unsavedPageTests(given), ...volumePageTests(given)]);
export const chunkTests = (name) =>
  run(name, [
    ...missingPageTests(given),
    ...chunkPageTests(given),
    ...chunkUnsavedPageTests(given),
    ...openQuestionPageTests(given),
  ]);
