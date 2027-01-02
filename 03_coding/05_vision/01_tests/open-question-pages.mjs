// The open questions on the overview with their dialog, where a document is read, and what the next stage gets, in a real
// browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { objectives, TEXTS } from './drafts.mjs';
import { ANSWERED, CANVAS, PROJECT, SDC, VISION } from './site.mjs';

const { meera, rajesh, paul } = PEOPLE;
const [WHEN, WHO] = ['By when should there be no more paper registers?', 'Who approves the leave of a manager?'];
const CONTEXT = 'For the next stage';
const TODAY = '(today|yesterday), \\d\\d:\\d\\d';
const LOST = 'The server did not answer.';

export const openQuestionPageTests = ({ siteOf }) => {
  /** B raised OQ-001, and C raised OQ-002, whose owner and what it blocks nobody has said yet. */
  const onOverview = async (t, { before = () => {}, ...more } = {}) => {
    const site = await siteOf(t, {
      async before(place) {
        await place.saveAs(rajesh, ANSWERED);
        await place.saveChunkAs(rajesh, 'B', { open: [['5', WHEN, 'In March.']] });
        await place.saveChunkAs(rajesh, 'C', { open: [['9', WHO, '']] });
        await place.changeQuestionAs(rajesh, 'OQ-001', { owner: 'Anil Rao', blocks: 'Plan' });
        await before(place);
      },
      ...more,
    });
    /** The cells of a question, without the button. */
    const rowOf = (question) => site.texts(`[data-question=${question}] td:not(.act)`);
    const openDialog = async (question) => {
      await site.read(`document.querySelector('[data-change=${question}]').focus()`);
      await site.press('Enter');
      await site.inDialog(question);
    };
    const inDialogNow = () => site.texts('dialog [data-now] dd');
    const find = async (question) => (await site.questionsNow()).find((one) => one.question === question);
    const count = () => site.text('[data-card=questions] h2 .tag');
    return { ...site, rowOf, openDialog, inDialogNow, find, count };
  };
  const refusedIn = '[data-notice]';

  return [
    [
      'BR-VIS-10, RULE-VIS-24, RULE-VIS-25: the overview shows each open question with what is missing, and with the keyboard one gets an owner, and its final answer',
      async (t) => {
        const site = await onOverview(t);
        const { texts, rowOf, count, openDialog, text, type, press, said, noDialog, focused, find, read, until } = site;
        assert.deepEqual(await texts('.card h2'), [
          '1. Your answers r0.1',
          '2. Ask me what is missing',
          '3. The vision SDC-VISION-001 r0.1 Read the vision',
          '4. Open questions 2 open',
          '5. For the next stage',
        ]);
        assert.deepEqual(await rowOf('OQ-001'), ['OQ-001', `${WHEN}Chunk B, §5`, 'In March.', 'Plan', 'Anil Rao']);
        assert.deepEqual(await rowOf('OQ-002'), [
          ...['OQ-002', `${WHO}Chunk C, §9`, 'No answer yet', 'Not said yet', 'No owner yet'],
        ]);
        await openDialog('OQ-002');
        assert.equal(await text('dialog h2'), `OQ-002: ${WHO}`);
        assert.equal(await focused(), 'owner');
        assert.match(await text('dialog #answer-hint'), /Draft chunk C again if the answer changes its text\.$/);
        await type('owner', 'Meera Shah');
        await press('Enter');
        await said('OQ-002 saved.');
        await noDialog();
        await site.says('[data-question=OQ-002]', 'Meera Shah');
        assert.equal((await rowOf('OQ-002'))[4], 'Meera Shah');
        assert.equal(await read('document.activeElement.dataset.change'), 'OQ-002'); // the keyboard is where it was

        await openDialog('OQ-002');
        await read("document.querySelector('dialog [name=final]').click()");
        await read("document.querySelector('dialog form').requestSubmit()");
        await until("document.querySelector('dialog #answer')?.getAttribute('aria-invalid') === 'true'");
        assert.equal(await text('dialog #answer-hint'), 'Write the final answer first.');
        await type('answer', 'The head of the department.');
        await read("document.querySelector('dialog form').requestSubmit()");
        await noDialog();
        await until("document.querySelector('[data-question=OQ-002] .badge') !== null");
        assert.equal((await rowOf('OQ-002'))[2], '✓AnsweredThe head of the department.');
        assert.equal(await count(), '1 open'); // it stays in the list
        assert.deepEqual([(await find('OQ-002')).state, (await find('OQ-002')).owner], ['answered', 'Meera Shah']);
        // It can be opened again.
        await openDialog('OQ-002');
        assert.equal(await read("document.querySelector('dialog [name=final]').checked"), true);
        await read("document.querySelector('dialog [name=final]').click()");
        await read("document.querySelector('dialog form').requestSubmit()");
        await noDialog();
        await until("document.querySelector('[data-question=OQ-002] .badge') === null");
        assert.deepEqual([await count(), (await find('OQ-002')).state], ['2 open', 'open']);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'BR-VIS-10: the overview shows only the questions of the vision, and another document only its own',
      async (t) => {
        const BRD = 'SDC-BRD-PROJECT';
        const site = await onOverview(t, {
          before({ runs, person }) {
            const given = { run: 'RUN-002', document: BRD, chunk: 'A' };
            const chunks = [{ code: 'A', title: 'Part A' }];
            const definition = { type: 'brd', title: 'BRD', stage: 2, position: 1, chunks };
            const built_with = runs.configurationMarks('SDC');
            const by = person(rajesh, 'Project admin');
            const saved = { ...given, text: 'Text', as: 'update', seen: null, built_with, definition };
            const questions = [{ section: '1', text: 'Of the BRD?', answer: 'Yes' }];
            runs.change((transaction) => {
              const state = runs.saveChunk(transaction, by, 'SDC', saved);
              runs.addQuestions(transaction, by, 'SDC', { ...given, questions });
              return state;
            });
          },
        });
        const ids = () => site.inPage('[data-question]', 'one.dataset.question');
        assert.equal((await site.questionsNow()).length, 3);
        assert.deepEqual([await ids(), await site.count()], [['OQ-001', 'OQ-002'], '2 open']);
        await site.goOn(`${PROJECT}/runs/RUN-002/read/${BRD}`, 'BRD');
        assert.deepEqual(await ids(), ['OQ-003']);
      },
    ],
    [
      'AD-9, BR-VIS-03: when somebody changed the question meanwhile, the dialog says who with what is saved now, keeps the typed text, and saving again replaces it',
      async (t) => {
        const site = await onOverview(t);
        const { openDialog, type, changeQuestionAs, confirm, says, text, inDialogNow, typedIn, find, noDialog } = site;
        await openDialog('OQ-001');
        await type('answer', 'In April.');
        await changeQuestionAs(meera, 'OQ-001', { answer: 'In May.', owner: '' });
        await confirm();
        await says(`dialog ${refusedIn}`, 'Meera Shah changed OQ-001 in the meantime, so nothing was saved.');
        assert.match(
          await text(`dialog ${refusedIn}`),
          new RegExp(`That was ${TODAY}\\. Your text is still here\\. Saving again replaces what is saved now\\.$`),
        );
        assert.deepEqual(await inDialogNow(), ['No owner yet', 'In May.', 'Plan', 'Open']);
        assert.deepEqual([await typedIn('answer'), (await find('OQ-001')).answer], ['In April.', 'In May.']);
        await confirm();
        await noDialog();
        assert.deepEqual([(await find('OQ-001')).answer, (await find('OQ-001')).owner], ['In April.', 'Anil Rao']);
        // Cancel after a conflict: nothing is written, and the page shows what is saved now.
        await openDialog('OQ-001');
        await changeQuestionAs(meera, 'OQ-001', { answer: 'In June.' });
        await confirm();
        await says(`dialog ${refusedIn}`, 'Meera Shah');
        await site.press('Escape');
        await noDialog();
        await says('[data-question=OQ-001]', 'In June.');
      },
    ],
    [
      'S03-4: a change that failed or lost its answer can be sent again, and is made once',
      async (t) => {
        const site = await onOverview(t);
        const { openDialog, type, rule, confirm, says, find, noDialog, until, typedIn, press } = site;
        await openDialog('OQ-001');
        await type('owner', 'Elena Rossi');
        const { version } = await find('OQ-001');
        const isReady = "!document.querySelector('dialog form').hasAttribute('aria-busy')";
        for (const how of ['fail', 'lose']) {
          await rule(how, 'PUT', '/questions/OQ-001$');
          await confirm();
          await until(`window.rules.every((one) => one.left === 0) && ${isReady}`);
          await says(`dialog ${refusedIn}`, LOST);
          assert.equal(await typedIn('owner'), 'Elena Rossi');
        }
        await confirm();
        await noDialog();
        assert.deepEqual([(await find('OQ-001')).version, (await find('OQ-001')).owner], [version + 1, 'Elena Rossi']);
        // Closed after a lost answer: the page shows what the server has.
        await openDialog('OQ-001');
        await type('owner', 'Tom Berg');
        await rule('lose', 'PUT', '/questions/OQ-001$');
        await confirm();
        await until(`window.rules.every((one) => one.left === 0) && ${isReady}`);
        await press('Escape');
        await noDialog();
        await says('[data-question=OQ-001]', 'Tom Berg');
      },
    ],
    [
      'RULE-RUN-07, BR-VIS-12: a change is refused when the run was deactivated, the typed text stays in the dialog, and who only reads has no button',
      async (t) => {
        const site = await onOverview(t);
        const { openDialog, type, deactivateRun, confirm, says, typedIn, press, noDialog, has, find, until, rowOf } =
          site;
        await openDialog('OQ-001');
        await type('answer', 'x'.repeat(1001));
        await confirm();
        await until("document.querySelector('dialog #answer')?.getAttribute('aria-invalid') === 'true'");
        assert.equal(await site.text('dialog #answer-hint'), 'Enter at most 1000 characters.');
        await type('answer', 'In April.');
        deactivateRun('RUN-002');
        await confirm();
        await says(`dialog ${refusedIn}`, 'RUN-002 is not the active run');
        assert.equal(await typedIn('answer'), 'In April.');
        await press('Escape');
        await noDialog();
        await says('[data-notices]', 'No run is active.');
        await site.ready();
        assert.deepEqual([await has('[data-change]'), (await find('OQ-001')).answer], [false, 'In March.']);
        assert.equal((await rowOf('OQ-001')).length, 5);
      },
    ],
    [
      'BR-VIS-12, BR-VIS-10: who only reads sees the questions without a button, on the overview and at the end of the document, also in an inactive run',
      async (t) => {
        const site = await onOverview(t, { id: paul });
        const { has, texts, count, goOn, rowOf, changeQuestionAs, activateRun, read } = site;
        assert.deepEqual([await count(), await has('[data-change]')], ['2 open', false]);
        await changeQuestionAs(rajesh, 'OQ-001', { state: 'answered' });
        activateRun('RUN-001');
        await goOn(`${PROJECT}/runs/RUN-002/read/SDC-VISION-001`, 'Vision');
        assert.equal((await texts('.card h2')).at(-1), 'Open questions');
        // Under the last chunk, the open one first.
        assert.deepEqual(await texts('[data-question] td:first-child'), ['OQ-002', 'OQ-001']);
        assert.deepEqual((await rowOf('OQ-001')).slice(2), ['✓AnsweredIn March.', 'Plan', 'Anil Rao']);
        assert.equal(await read("document.querySelectorAll('#view button').length"), 0);
      },
    ],
    [
      'VIS-05, BR-VIS-11, RULE-VIS-26: the next stage gets the tables of the saved vision and the volumes, each with chunk and status, also after a change',
      async (t) => {
        const site = await onOverview(t);
        const { click, titled, ready, texts, text, goOn, saveChunkAs, saveAs, inPage, activateRun } = site;
        await click('[data-card=context] .btn');
        await titled(CONTEXT);
        await ready();
        assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, CANVAS, CONTEXT]);
        assert.equal(await text('.side [aria-current] .t'), CANVAS);
        assert.match(await text('.head p'), /^Read from the saved vision, SDC-VISION-001 r0\.1 · RUN-002\./);
        assert.deepEqual(await texts('.card h2'), [
          ...['Goals Chunk B, draft', 'Users Chunk C, draft', 'Features Chunk C, draft'],
          ...['Technical givens Chunk E, not started', 'Volumes Your answers, r0.1'],
        ]);
        assert.deepEqual(await texts('[data-part=goals] tbody tr:first-child td'), [
          ...['OBJ-01', 'Salaries are ready faster', 'Counted each month', '1 day instead of 4', 'Must'],
        ]);
        assert.equal(await text('[data-part=technical_givens] p'), 'Not there yet. Chunk E has no text.');
        assert.ok((await texts('.note')).some((one) => /validated/.test(one)));
        const volumes = () => texts('[data-part=volumes] tbody tr:first-child td');
        assert.deepEqual((await volumes()).slice(3), [...['330', 'Not stated', '', '330', '380', '436', '502', '577']]);
        assert.deepEqual(await inPage('.card h2 a', "one.getAttribute('href')"), [
          ...[`${VISION}/B`, `${VISION}/C`, `${VISION}/C`, `${VISION}/E`, `${VISION}/questions/volumes`],
        ]);
        await saveChunkAs(meera, 'B', { text: objectives(['OBJ-01', 'Another | goal'.replace('|', '\\|'), 'Open']) });
        await saveAs(meera, { figures: { 'VOL-01': [1200, 3000] } });
        await goOn(VISION, CANVAS);
        await goOn(`${VISION}/context`, CONTEXT);
        assert.deepEqual(await texts('[data-part=goals] tbody td:nth-child(2)'), ['Another | goal']);
        assert.equal((await texts('.card h2'))[1], 'Users Chunk C, needs regeneration');
        assert.deepEqual((await volumes()).slice(3, 5), ['1,200', '3,000']);
        // Nothing is there yet in another run.
        activateRun('RUN-001');
        await goOn(`${PROJECT}/runs/RUN-001/vision/context`, CONTEXT);
        assert.equal(await text('.state h2'), 'Nothing to pass on yet');
        await goOn(`${PROJECT}/runs/RUN-009/vision/context`, 'Run not found');
      },
    ],
    [
      'RUN-04, VIS-04: the chunk cards of the active run lead to their pages and back, and those of an inactive run do not',
      async (t) => {
        const site = await onOverview(t, { part: `${PROJECT}/runs/RUN-002`, title: 'RUN-002' });
        const { inPage, read, press, atChunk, activateRun, goOn, text, titled } = site;
        const links = () => inPage('.chunk', "one.getAttribute('href')");
        assert.deepEqual(
          await links(),
          ['A', 'B', 'C', 'D', 'E'].map((chunk) => `${VISION}/${chunk}`),
        );
        await read('document.querySelector(\'a.chunk[href$="/B"]\').focus()');
        await press('Enter');
        await atChunk('B');
        assert.equal((await read("document.querySelector('#text').value")).trim(), TEXTS.B.trim());
        assert.equal(await text('.side [aria-current] .t'), CANVAS);
        await read('history.back()');
        await titled('RUN-002');
        activateRun('RUN-001');
        await goOn(`${PROJECT}/runs`, 'Runs');
        await goOn(`${PROJECT}/runs/RUN-002`, 'RUN-002');
        assert.deepEqual(await links(), [null, null, null, null, null]);
      },
    ],
  ];
};
