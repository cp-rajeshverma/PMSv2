// "Ask me what is missing" in a real browser: the prompt, the pasted answer, and the questions that came back. pages.mjs
// runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { CANVAS, PROJECT, TITLES, VISION } from './site.mjs';

const { meera, rajesh, tom } = PEOPLE;
const TITLE = 'Ask me what is missing';
const ask = (section, question, why, recommended) => ({ section, question, why, recommended });
const TWO = [
  ask(
    '5',
    'By when should there be no more paper registers?',
    'The goal has no date.',
    'With the first version, in March.',
  ),
  ask('8', 'Who may see the salaries?', 'Two kinds of users read them.', 'Not known yet'),
];
const pasted = (questions) => `Here you are:\n=== SIA QUESTIONS ===\n${JSON.stringify(questions)}\n=== SIA END ===\n`;

export const missingPageTests = ({ siteOf }) => {
  const onPage = async (t, { before = () => {}, ...more } = {}) => {
    const site = await siteOf(t, {
      ...{ part: `${VISION}/missing`, title: TITLE },
      async before(place) {
        await place.saveAs(rajesh, { answers: { Q01: 'An app for leave' } });
        await before(place);
      },
      ...more,
    });
    const { type, choose, until, visionNow } = site;
    const read = async (content) => {
      await until("document.querySelector('#pasted') !== null"); // after a message the page can still be loading
      await type('pasted', content);
      await choose('Read the answer');
      await until("document.activeElement.id === 'check'");
    };
    const later = async () =>
      (await visionNow()).data.later.map(({ section, question, answer }) => [section, question, answer]);
    const use = () => choose('Use these answers');
    return { ...site, readAnswer: read, later, use };
  };

  return [
    [
      'BR-VIS-05, RULE-VIS-11, RULE-VIS-12: with the keyboard: at most four questions with their recommended answers, kept, changed or skipped, and used ones are in the next prompt',
      async (t) => {
        const site = await onPage(t);
        const {
          texts,
          text,
          inPage,
          readAnswer,
          type,
          read,
          press,
          said,
          until,
          later,
          visionNow,
          goOn,
          stored,
          problems,
        } = site;
        assert.deepEqual(await texts('.crumb li'), [
          'Stages',
          'Software Development Center',
          CANVAS,
          'What is missing',
        ]);
        const five = [
          ...TWO,
          ask('2', 'Who decides?', '', 'The owner'),
          ask('9', 'Fourth?', '', 'Yes'),
          ask('9', 'Fifth?', '', 'No'),
        ];
        await readAnswer(pasted(five));
        assert.equal(await text('#check'), '3. Questions that came back');
        assert.match(await text('.checks'), /^◆Warning/);
        assert.deepEqual(
          await texts('[data-found] label'),
          five.slice(0, 4).map(({ question }) => question),
        );
        assert.deepEqual(
          await inPage('[data-found] textarea', 'one.value'),
          five.slice(0, 4).map(({ recommended }) => recommended),
        );
        assert.deepEqual(await texts('[data-found] .hint'), [
          '§5. The goal has no date.',
          '§8. Two kinds of users read them.',
          '',
          '§9',
        ]);
        await type('answer-1', 'Only HR');
        await type('answer-2', 'x');
        await read(
          "{ const one = document.querySelector('[name=answer-2]'); one.value = ' '; one.dispatchEvent(new Event('input', { bubbles: true })); }",
        );
        assert.deepEqual(await later(), []); // nothing is added without the person
        await read("document.querySelector('[data-found] .primary').focus()");
        await press('Enter');
        await said('3 answers added.');
        assert.deepEqual(await later(), [
          ['5', TWO[0].question, TWO[0].recommended],
          ['8', TWO[1].question, 'Only HR'],
          ['9', 'Fourth?', 'Yes'],
        ]);
        await until("document.querySelector('#prompt')?.value.includes('Only HR') === true"); // the page can ask again
        assert.deepEqual([await site.typedIn('pasted'), await stored()], ['', []]);
        assert.equal((await visionNow()).data.revision, 'r0.1'); // always in the current revision
        await goOn(VISION, CANVAS);
        assert.match(await text('[data-card=answers]'), /3 questions answered later/);
        assert.deepEqual(problems, []);
      },
    ],
    [
      'RULE-VIS-27, BR-VIS-08: the prompt can be read, shows its size, is copied as it is, and the page says that it leaves SIA',
      async (t) => {
        const site = await onPage(t);
        const { text, read, click, said, says, until, sentTo, has } = site;
        const prompt = await read("document.querySelector('#prompt').value");
        assert.ok(prompt.includes('An app for leave') && prompt.includes('=== SIA QUESTIONS ==='));
        const size = [...prompt].length.toLocaleString('en-US');
        assert.equal(await text('[data-card=prompt] .tag'), `${size} characters`);
        assert.equal(
          await text('#leaves'),
          'Run it in the assistant of your choice. What you copy leaves SIA, so use only an assistant that your company allows.',
        );
        assert.equal(await read("document.querySelector('[data-copy]').getAttribute('aria-describedby')"), 'leaves');
        assert.equal(
          await read(
            "document.querySelector('#prompt').readOnly && !document.querySelector('[data-card=prompt] details').open",
          ),
          true,
        );

        const clipboard = (work) =>
          read(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: ${work} } })`);
        await clipboard('async (text) => { window.copied = text; }');
        await click('[data-copy]');
        await said('Prompt copied.');
        assert.equal(await read('window.copied'), prompt);
        // A browser can refuse it, or not have it at all without HTTPS.
        for (const refuse of ["async () => { throw new DOMException('no', 'NotAllowedError'); }", 'undefined']) {
          await read("document.querySelector('[data-card=prompt] details').open = false");
          await clipboard(refuse);
          await click('[data-copy]');
          await says(
            '[data-copied]',
            'The browser did not allow copying. The prompt is selected: press Ctrl+C to copy it.',
          );
          const selected =
            '(() => { const one = document.activeElement; return one.value.slice(one.selectionStart, one.selectionEnd); })()';
          assert.equal(await read(selected), prompt);
          assert.equal(await read("document.querySelector('#prompt').checkVisibility()"), true);
        }
        await until("document.querySelector('#prompt') !== null");
        assert.equal(await has('[data-found] section'), false);
        assert.deepEqual(await sentTo('/check', 'POST'), []); // SIA sends nothing by itself
      },
    ],
    [
      'BR-VIS-05: with answers that are not saved the page asks to save first, and without the first answer there is nothing to ask',
      async (t) => {
        const site = await onPage(t);
        const { goOn, atQuestion, type, text, reload, click, ready, sentTo, read, typedIn, until } = site;
        await goOn(`${VISION}/questions/Q03`, 'Questions');
        await atQuestion('Q03');
        await type('answer', 'Not saved');
        await reload('Questions');
        const tab = await site.openTab(`${VISION}/missing`, TITLE);
        assert.equal(await tab.text('.state h2'), 'Save your answers first');
        assert.equal(await tab.text('.state p'), 'The prompt is made from your saved answers. Not saved yet: Q03.');
        assert.deepEqual([await tab.has('#prompt'), await tab.sentTo('prompts', 'GET')], [false, []]);
        await tab.click('.state a');
        await tab.atQuestion('Q03');
        assert.equal(await tab.typedIn('answer'), 'Not saved');
        await tab.save('Answers saved in r0.1.');
        await tab.goOn(`${VISION}/missing`, TITLE);
        // Waits, because this says what the page shows when there is no prompt, for example after an answer that came too late.
        await tab.until("document.querySelector('#prompt').value.includes('Not saved')");

        site.startRun('Third');
        await click('[data-discard]');
        await goOn(`${PROJECT}/runs/RUN-003/vision/missing`, TITLE);
        assert.equal(await text('.state h2'), 'Nothing to ask about yet');
        assert.match(await text('.state p'), /Q01|first question/);
        await click('.state a');
        await until("location.hash.endsWith('/RUN-003/vision/questions/Q01')");
        await ready();
        assert.deepEqual([await sentTo('RUN-003/vision/prompts', 'GET'), await typedIn('answer')], [[], '']);
        assert.equal(await read('document.activeElement.tagName'), 'H1');
      },
    ],
    [
      'BR-VIS-05: when only a later answer is not saved, "Open the questions" leads to it',
      async (t) => {
        const site = await onPage(t, {
          part: `${VISION}/questions/later`,
          title: 'Questions',
          before: ({ addLater }) => addLater(rajesh, [['5', 'By when?', 'In March']]),
        });
        await site.type('LA-01', 'In April');
        const tab = await site.openTab(`${VISION}/missing`, TITLE);
        assert.equal(await tab.text('.state p'), 'The prompt is made from your saved answers. Not saved yet: LA-01.');
        await tab.click('.state a');
        await tab.atQuestion('later');
        assert.equal(await tab.typedIn('LA-01'), 'In April');
      },
    ],
    [
      'RULE-VIS-27, BR-VIS-05: a pasted answer belongs to the prompt that was copied last, also when the page was left or discarded meanwhile',
      async (t) => {
        const site = await onPage(t);
        const { read, click, goOn, saveAs, readAnswer, texts, has, stored, until } = site;
        const CHANGED = (id) => `◆WarningThe answers to ${id} changed since this prompt was made.`;
        const back = async () => {
          await goOn(VISION, CANVAS);
          await goOn(`${VISION}/missing`, TITLE);
        };
        const warnings = async () => (await texts('.checks li')).filter((one) => one.includes('changed since'));
        const byButton = async () => {
          await read(
            "Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { window.copies = (window.copies ?? 0) + 1; } } })",
          );
          const before = await read('window.copies ?? 0');
          await click('[data-copy]');
          await until(`window.copies === ${before + 1}`);
        };
        await byButton();
        await saveAs(rajesh, { answers: { Q02: 'By hand' } });
        await back();
        assert.equal(await has('[data-back]'), false); // nothing was pasted, so nothing is back
        await readAnswer(pasted(TWO));
        assert.deepEqual(await warnings(), [CHANGED('Q02')]);
        // What is pasted keeps its marks, and "Discard" takes only that away: the copied prompt is still on its way.
        await back();
        await click('[data-discard]');
        await until(
          "document.querySelector('[data-back]') === null && document.querySelector('#pasted')?.value === ''",
        );
        await readAnswer(pasted(TWO));
        assert.deepEqual(await warnings(), [CHANGED('Q02')]);
        // Copied again, this time by selecting it, so the answer belongs to the prompt of now.
        await read(
          "{ const one = document.querySelector('#prompt'); one.select(); one.dispatchEvent(new ClipboardEvent('copy', { bubbles: true })); }",
        );
        await read(
          `{ const one = document.querySelector('#pasted'); one.value = ${JSON.stringify(pasted(TWO))}; one.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' })); }`,
        );
        await site.choose('Read the answer');
        await until("document.activeElement.id === 'check'");
        assert.deepEqual(await warnings(), []);
        await site.use();
        await site.said('2 answers added.');
        await until("document.querySelector('#pasted')?.value === ''");
        assert.deepEqual(await stored(), []);
        // Only marks are kept, so signing out has nothing to ask about.
        await byButton();
        assert.deepEqual(
          (await stored()).map(({ name }) => name),
          [''],
        );
        await click('[data-sign-out]');
        await site.titled('Sign in to SIA');
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'BR-VIS-05, RULE-VIS-12: half an answer is refused with what to do, "Nothing important is missing" leads to chunk A, and nothing pasted is said at its field',
      async (t) => {
        const site = await onPage(t);
        const { choose, wrongAt, readAnswer, text, texts, typedIn, has, stored, titled, focused, sentTo, inPage } =
          site;
        await choose('Read the answer');
        assert.deepEqual(await wrongAt('pasted'), [true, 'Paste the answer first.', true]);
        assert.deepEqual([await focused(), await sentTo('/check', 'POST')], ['pasted', []]);
        const half = '=== SIA QUESTIONS ===\n[{"section": "5"';
        await readAnswer(half);
        assert.equal(await text('#check'), '3. Check');
        assert.match(
          await text('.checks li'),
          /^✕Blocking\s?The answer is not complete\. Copy it again with the copy button of the code block, from the first line to the last\./,
        );
        assert.deepEqual([await typedIn('pasted'), await has('[data-found] form')], [half, false]);
        assert.ok(!(await text('[data-found]')).includes('Nothing important'));
        await readAnswer(pasted([]));
        assert.match(await text('[data-found] .note'), /^Nothing important is missing\./);
        assert.deepEqual(await inPage('[data-found] a', "one.getAttribute('href')"), [`${VISION}/A`]);
        assert.deepEqual(await stored(), []); // there is nothing to keep
        await site.click('[data-found] a');
        await titled(TITLES.A);
        assert.deepEqual(await texts('dialog'), []);
      },
    ],
    [
      'BR-VIS-05, S11-6: the pasted answer and the typed ones survive a failed request, a reload and leaving, without a question',
      async (t) => {
        const site = await onPage(t);
        const {
          type,
          rule,
          choose,
          says,
          typedIn,
          readAnswer,
          noticed,
          reload,
          goOn,
          text,
          click,
          until,
          stored,
          use,
          said,
          later,
          inPage,
        } = site;
        const content = pasted(TWO);
        await type('pasted', content);
        await rule('fail', 'POST', '/check$');
        await choose('Read the answer');
        await noticed('The server did not answer.');
        assert.equal(await typedIn('pasted'), content);
        await goOn(VISION, CANVAS); // nobody is asked: the text is here again afterwards
        await goOn(`${VISION}/missing`, TITLE);
        assert.equal(await typedIn('pasted'), content);
        assert.match(
          await text('[data-back]'),
          /^What you pasted (today|yesterday), \d\d:\d\d is back\. Nothing of it was added to your answers yet\./,
        );
        await readAnswer(content);
        await type('answer-0', 'In April');
        await rule('fail', 'POST', 'later-answers');
        await use();
        await says('[data-found] [data-notice]', 'The server did not answer.');
        await reload(TITLE);
        assert.deepEqual(await inPage('[data-found] textarea', 'one.value'), ['In April', 'Not known yet']);
        await use();
        await said('2 answers added.');
        assert.equal((await later())[0][2], 'In April');
        await readAnswer(content);
        await goOn(VISION, CANVAS);
        await goOn(`${VISION}/missing`, TITLE);
        await click('[data-discard]');
        await until(
          "document.querySelector('[data-back]') === null && document.querySelector('#pasted')?.value === ''",
        );
        assert.deepEqual([await stored(), await site.has('[data-found] section')], [[], false]);
      },
    ],
    [
      'S03-5, BR-VIS-05: a repeat after a lost answer adds nothing twice, also after a reload, and a changed one is told that the first was added',
      async (t) => {
        const site = await onPage(t);
        const { readAnswer, rule, use, says, said, later, sentTo, reload, type } = site;
        const LOST = 'The server did not answer.';
        const keys = async () => (await sentTo('later-answers', 'POST')).map(({ key }) => key);
        await readAnswer(pasted(TWO));
        await rule('lose', 'POST', 'later-answers');
        await use();
        await says('[data-found] [data-notice]', LOST);
        assert.equal((await later()).length, 2);
        const [first] = await keys();
        await reload(TITLE);
        await use();
        await said('2 answers added.');
        assert.deepEqual([(await later()).length, await keys()], [2, [first]]);

        await readAnswer(pasted(TWO.slice(0, 1)));
        await rule('lose', 'POST', 'later-answers');
        await use();
        await says('[data-found] [data-notice]', LOST);
        await type('answer-0', 'In May');
        await use();
        await says('[data-found] [data-notice]', 'Your answers were added already, before your last changes.');
        assert.equal(await site.typedIn('answer-0'), 'In May');
        assert.equal((await later()).length, 3);
        await use();
        await said('1 answer added.');
        const [, second, repeated, other] = await keys();
        assert.equal(second, repeated);
        assert.notEqual(second, first); // a new form has a key of its own
        assert.notEqual(other, second);
        assert.deepEqual((await later()).map(([, , answer]) => answer).slice(2), [TWO[0].recommended, 'In May']);
      },
    ],
    [
      'RULE-VIS-04, BR-VIS-05: when somebody saved meanwhile nothing is added, the page says who, and the same answers can be sent again',
      async (t) => {
        const site = await onPage(t);
        const { readAnswer, saveAs, use, says, text, type, said, later, answersNow } = site;
        await readAnswer(pasted(TWO));
        await type('answer-0', 'In April');
        await saveAs(meera, { answers: { Q02: 'By hand' } });
        await use();
        await says('[data-found] [data-notice]', 'Meera Shah');
        assert.match(
          await text('[data-found] [data-notice]'),
          /That was (today|yesterday), \d\d:\d\d\. Your answers are still here, and you can send them again\.$/,
        );
        assert.deepEqual([await later(), await site.typedIn('answer-0')], [[], 'In April']);
        await use();
        await said('2 answers added.');
        assert.equal((await answersNow()).Q02, 'By hand');
      },
    ],
    [
      'BR-VIS-05: when 40 answers are there already the page says so, keeps the new ones, and leads to where some can be removed',
      async (t) => {
        const site = await onPage(t, {
          async before({ addLater }) {
            for (let turn = 0; turn < 10; turn += 1)
              await addLater(
                rajesh,
                [1, 2, 3, 4].map((one) => ['5', `Question ${turn * 4 + one}`, 'Yes']),
              );
          },
        });
        const { readAnswer, use, says, click, atQuestion, save, goOn, said, later, type, wrongAt, until, read } = site;
        await readAnswer(pasted(TWO));
        await type('answer-1', 'Only HR');
        await use();
        await says('[data-found] [data-notice]', '40');
        assert.equal((await later()).length, 40);
        await click('[data-found] [data-notice] a');
        await atQuestion('later'); // without a question about leaving
        await click('[data-remove-later=LA-01]');
        await click('[data-remove-later=LA-02]');
        await save('Answers saved in r0.1.');
        await goOn(`${VISION}/missing`, TITLE);
        assert.equal(await site.typedIn('answer-1'), 'Only HR');
        // What is too long is said at its field.
        await read(
          "{ const one = document.querySelector('[name=answer-0]'); one.value = 'x'.repeat(2001); one.dispatchEvent(new Event('input', { bubbles: true })); }",
        );
        await use();
        await until("document.activeElement.name === 'answer-0'");
        assert.deepEqual(await wrongAt('answer-0'), [true, 'Write an answer of up to 2,000 characters.', true]);
        await type('answer-0', 'Short');
        await use();
        await said('2 answers added.');
        assert.equal((await later()).length, 40);
      },
    ],
    [
      'BR-VIS-05, RULE-VIS-12: with all fields empty nothing is sent',
      async (t) => {
        const site = await onPage(t);
        const { readAnswer, read, use, says, sentTo } = site;
        await readAnswer(pasted(TWO));
        await read(
          "for (const one of document.querySelectorAll('[data-found] textarea')) { one.value = ''; one.dispatchEvent(new Event('input', { bubbles: true })); }",
        );
        await use();
        await says('[data-found] [data-notice]', 'All fields are empty, so there is nothing to add.');
        assert.deepEqual(await sentTo('later-answers', 'POST'), []);
      },
    ],
    [
      'RULE-RUN-07, RULE-RUN-08: a run that is deactivated between the prompt and the answer adds nothing, and what was pasted comes back with the run',
      async (t) => {
        const site = await onPage(t);
        const {
          readAnswer,
          deactivateRun,
          activateRun,
          use,
          says,
          text,
          goOn,
          inPage,
          type,
          later,
          said,
          choose,
          change,
          projectId,
        } = site;
        await readAnswer(pasted(TWO));
        await type('answer-0', 'In April');
        deactivateRun('RUN-002');
        await use();
        await says('.state h2', 'Nothing can be asked now');
        assert.match(await text('[data-notices]'), /^No run is active\./);
        assert.match(
          await text('#view'),
          /What you pasted and typed on this page is kept in this browser for 7 days\./,
        );
        assert.deepEqual(await later(), []);
        activateRun('RUN-002');
        await goOn(VISION, CANVAS);
        await goOn(`${VISION}/missing`, TITLE);
        assert.deepEqual(await inPage('[data-found] textarea', 'one.value'), ['In April', 'Not known yet']);
        // The same when a role is gone before the answer is read. Whoever gets it back finds everything again.
        const setRole = (role) =>
          change((transaction) =>
            transaction.run(
              'UPDATE user_role_map SET role_id = (SELECT id FROM role WHERE code = ?) WHERE user_id = ? AND project_id = ?',
              [role, tom, projectId('SDC')],
            ),
          );
        setRole('architect');
        await choose('Read the answer');
        await says('.state h2', 'Nothing can be asked now');
        await says('[data-problem]', '.');
        setRole('team_member');
        await goOn(VISION, CANVAS);
        await goOn(`${VISION}/missing`, TITLE);
        await use();
        await said('2 answers added.');
      },
    ],
  ];
};
