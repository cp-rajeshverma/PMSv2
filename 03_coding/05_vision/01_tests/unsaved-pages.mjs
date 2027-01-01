// Text of the vision canvas that is not saved: after a reload, a failed save, a conflict and a run that was deactivated.
// pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { ANSWERED, CANVAS, EMAILS, PASSWORD, PROJECT, VISION } from './site.mjs';

const { meera, rajesh, elena, tom } = PEOPLE;
const TODAY = '(today|yesterday), \\d\\d:\\d\\d';
const KEPT = 'What you typed is still on this page.';

export const unsavedPageTests = ({ siteOf }) => {
  const at = (t, one = 'Q01', more = {}) =>
    siteOf(t, { part: `${VISION}/questions/${one}`, title: 'Questions', ...more });
  /** Q01 to Q03 are saved, and two figures. */
  const saved = ({ saveAs }) =>
    saveAs(rajesh, {
      answers: { Q01: 'One', Q02: 'Two', Q03: 'Three' },
      figures: { 'VOL-01': [330, null], 'VOL-02': [60, 200] },
    });
  const withLater = async ({ saveAs, addLater }) => {
    await saveAs(rajesh, { answers: { Q01: 'One' } });
    await addLater(rajesh, [['5', 'By when?', 'In March']]);
  };
  /** [what differs, the saved one, the own one] of each row. */
  const rowsOf = async ({ inPage }) => {
    const cells = await inPage('[data-differs] tbody tr', '[...one.cells].map((cell) => cell.textContent)');
    return cells;
  };

  return [
    [
      'BR-VIS-03, S11-6: typed answers come back after a reload with their time, on every page, and "Discard" takes them away',
      async (t) => {
        const site = await at(t, 'Q01', { before: saved });
        const { type, next, reload, text, typedIn, click, until, goOn, stored, answersNow, atQuestion, inPage, has } =
          site;
        await type('answer', 'One more');
        await next('Q02');
        await next('Q03');
        await type('answer', 'Three more');
        await goOnTo(site, 'volumes');
        await type('normal-0', '340');
        assert.deepEqual(
          (await stored()).map(({ item, name }) => [item, name]),
          [
            ['vision/SDC/RUN-002/answers', 'SDC, answers of the vision in RUN-002'], // one text for the run
          ],
        );
        await reload('Questions');
        assert.equal(await typedIn('normal-0'), '340');
        const back = new RegExp(
          `^Your text from ${TODAY} is back\\. It is not saved yet: Q01, Q03 and the volumes\\.\\s*Discard$`,
        );
        assert.match(await text('[data-back]'), back);
        // The overview says it too, and leads there.
        await reload('Questions');
        await site.openTab(VISION, CANVAS).then(async (tab) => {
          assert.match(
            await tab.text('[data-back]'),
            new RegExp(`^Some of your text is not saved yet\\. It is from ${TODAY}: Q01, Q03 and the volumes\\.`),
          );
          await tab.click('[data-back] a');
          await tab.atQuestion('Q01');
          assert.equal(await tab.typedIn('answer'), 'One more');
        });
        await click('[data-discard]');
        await until("document.querySelector('[data-back]') === null");
        assert.equal(await typedIn('normal-0'), '330');
        assert.deepEqual(await stored(), []);
        assert.equal((await answersNow()).Q01, 'One');
        await goOn(VISION, CANVAS); // nobody is asked about leaving
        assert.equal(await has('[data-back]'), false);

        await goOn(`${VISION}/questions/Q02`, 'Questions');
        await atQuestion('Q02');
        await type('answer', 'Changed');
        await type('answer', 'Two'); // as saved again
        assert.deepEqual(await stored(), []);
        assert.deepEqual(await inPage('[data-back]', '1'), []);
      },
    ],
    [
      'BR-VIS-03: leaving with typed answers asks first, and "Cancel" stays at the same question',
      async (t) => {
        const site = await at(t);
        const { type, next, goTo, inDialog, click, noDialog, read, typedIn, titled, stored, ready, goOn } = site;
        await type('answer', 'Typed');
        await next('Q02');
        await goTo(`${PROJECT}/runs`);
        await inDialog('Leave without saving?');
        await click('[data-cancel]');
        await noDialog();
        assert.equal(await read('location.hash'), `${VISION}/questions/Q02`);
        await site.choose('Back');
        await site.atQuestion('Q01');
        assert.equal(await typedIn('answer'), 'Typed');
        await goTo(VISION);
        await inDialog('Leave without saving?');
        await click('dialog .danger');
        await titled(CANVAS);
        await ready();
        assert.deepEqual(await stored(), []);
        // On the overview a discarded text asks nothing either.
        await goOn(`${VISION}/questions/Q01`, 'Questions');
        await type('answer', 'Again');
        await site.reload('Questions');
        const tab = await site.openTab(VISION, CANVAS);
        await tab.click('[data-discard]');
        await tab.until("document.querySelector('[data-back]') === null");
        await tab.goOn(`${PROJECT}/runs`, 'Runs');
      },
    ],
    [
      'RULE-VIS-04, BR-VIS-03: after a conflict nothing is saved, and the page says who, when, and which answers differ. "Keep my text" keeps the others of the colleague',
      async (t) => {
        const site = await at(t, 'Q01', { before: saved });
        const { type, next, click, until, text, answersNow, saveAs, has, save, visionNow, typedIn, atQuestion, read } =
          site;
        await type('answer', 'Mine');
        await next('Q02');
        await next('Q03');
        await type('answer', 'My three');
        await saveAs(meera, { answers: { Q02: 'Hers', Q03: 'Her three' }, figures: { 'VOL-01': [400, null] } });
        await click('[data-save=update]');
        await until("document.querySelector('[data-differs]') !== null");
        assert.match(
          await text('[aria-labelledby=differs] [role=alert]'),
          new RegExp(
            `^Meera Shah saved the answers in the meantime, so nothing was .*That was ${TODAY}\\. Q01 and Q03 differ\\. Your text is still here\\.$`,
          ),
        );
        assert.deepEqual(await rowsOf(site), [
          ['Q01 In one or two sentences, what do you want to build?', 'One', 'Mine'],
          ['Q03 Why do you want it now?', 'Her three', 'My three'],
        ]);
        assert.equal((await answersNow()).Q03, 'Her three');
        // Until the person has chosen nothing can be typed or saved.
        assert.deepEqual([await read("document.querySelector('#answer').readOnly"), await has('.save')], [true, false]);
        await click('[data-keep-mine]');
        await until("document.querySelector('[data-differs]') === null");
        assert.equal(await typedIn('answer'), 'My three');
        assert.equal((await answersNow()).Q03, 'Her three'); // only the save writes
        await save('Answers saved in r0.1.');
        assert.deepEqual(await answersNow(), { Q01: 'Mine', Q02: 'Hers', Q03: 'My three' });
        assert.equal((await visionNow()).data.volumes[0].normal, 400);
        await site.choose('Back');
        await atQuestion('Q02');
        assert.equal(await typedIn('answer'), 'Hers');
      },
    ],
    [
      'RULE-VIS-04: "Use the saved version" takes the text away, also when it came back after a reload',
      async (t) => {
        const site = await at(t, 'Q03', { before: saved });
        const { type, reload, text, saveAs, click, until, typedIn, stored, answersNow, texts } = site;
        await type('answer', 'Mine');
        await saveAs(meera, { answers: { Q03: 'Hers' }, as: 'revision' });
        await reload('Questions');
        assert.match(
          await text('[aria-labelledby=differs] [role=alert]'),
          new RegExp(
            `^Meera Shah saved the answers in r0\\.2, ${TODAY}, after you began\\. Q03 differs\\. Your text is still here\\.$`,
          ),
        );
        assert.deepEqual(await texts('[data-differs] td'), ['Hers', 'Mine']);
        await click('[data-use-saved]');
        await until("document.querySelector('[data-differs]') === null");
        assert.equal(await typedIn('answer'), 'Hers');
        assert.deepEqual(await stored(), []);
        assert.equal((await answersNow()).Q03, 'Hers');
      },
    ],
    [
      'RULE-VIS-04, RULE-VIS-10: a conflict only in the volumes or the growth names them, row by row, and other rows follow the colleague',
      async (t) => {
        const site = await at(t, 'volumes', { before: saved });
        const { type, click, until, text, saveAs, save, visionNow, choose } = site;
        await type('normal-1', '70');
        await click('[data-remove="2"]'); // VOL-03
        await choose('Add a row');
        await type('what-6', 'Invoices');
        await type('normal-6', '5');
        await saveAs(meera, { figures: { 'VOL-01': [400, null], 'VOL-02': [60, 300] }, drop: ['VOL-04'] });
        await click('[data-save=update]');
        await until("document.querySelector('[data-differs]') !== null");
        assert.match(
          await text('[aria-labelledby=differs] [role=alert]'),
          /The volumes differ\. Your text is still here\.$/,
        );
        assert.deepEqual(await rowsOf(site), [
          ['VOL-02 Users at the same time', 'Normal: 60', 'Normal: 70'],
          ['VOL-03 Customers served', 'What: Customers served', 'Removed'],
          ['New row Invoices', 'Not there', 'What: Invoices\nNormal: 5'],
        ]);
        await click('[data-keep-mine]');
        await until("document.querySelector('[data-differs]') === null");
        await save('Answers saved in r0.1.');
        const { volumes } = (await visionNow()).data;
        assert.equal(volumes[1].busiest, 300); // of the colleague: only "Normal" was typed here
        assert.deepEqual(
          volumes.map(({ id, normal }) => [id, normal]),
          [
            ['VOL-01', 400],
            ['VOL-02', 70],
            ['VOL-05', null],
            ['VOL-06', null],
            ['VOL-07', null],
            ['VOL-08', 5],
          ],
        );

        await type('growth', '20');
        await saveAs(meera, { growth: 30 });
        await click('[data-save=update]');
        await until("document.querySelector('[data-differs]') !== null");
        assert.match(
          await text('[aria-labelledby=differs] [role=alert]'),
          /The growth differs\. Your text is still here\.$/,
        );
        assert.deepEqual(await rowsOf(site), [['Growth in a year, in %', '30', '20']]);
        await click('[data-use-saved]');
        await until("document.querySelector('#growth')?.value === '30'");
      },
    ],
    [
      'RULE-VIS-04, BR-VIS-03: a typed answer to a later question that a colleague removed is shown to copy, never sent, and stays until the person dismisses it',
      async (t) => {
        const site = await at(t, 'later', { before: withLater });
        const { type, click, until, text, saveAs, has, save, visionNow, typedIn, stored, reload, goOn, atQuestion } =
          site;
        const LOST = 'In April, agreed with the board';
        const keptGone = async () => (await stored())[0]?.value.gone?.['LA-01'].text;
        await type('LA-01', LOST);
        await click('nav [data-go=Q01]');
        await atQuestion('Q01');
        await type('answer', 'Mine');
        await saveAs(meera, { drop: ['LA-01'] });
        await click('[data-save=update]');
        await until("document.querySelector('[data-differs]') !== null");
        assert.match(
          await text('[aria-labelledby=differs] [role=alert]'),
          /Q01 and LA-01 differ\. Your text is still here\.$/,
        );
        assert.deepEqual((await rowsOf(site)).at(-1), ['LA-01 By when?', 'Removed', LOST]);
        assert.match(
          await text('[data-no-place]'),
          /^LA-01 .*cannot be saved there any more\. Copy your text to another place/,
        );
        await click('[data-keep-mine]');
        await until("document.querySelector('[data-differs]') === null");
        assert.equal(await typedIn('gone-LA-01'), LOST);
        await save('Answers saved in r0.1.');
        const { data } = await visionNow();
        assert.deepEqual([data.later, data.steps[0].questions[0].answer], [[], 'Mine']);
        assert.deepEqual([await typedIn('gone-LA-01'), await keptGone()], [LOST, LOST]); // the save did not take it away
        await goOn(`${PROJECT}/runs`, 'Runs'); // and nobody is asked, because it comes back
        await goOn(`${VISION}/questions/Q02`, 'Questions');
        await atQuestion('Q02');
        await reload('Questions');
        assert.equal(await typedIn('gone-LA-01'), LOST);
        // Something new is typed, so leaving asks again. Discarding that leaves the other text alone.
        await type('answer', 'New');
        await site.goTo(`${PROJECT}/runs`);
        await site.inDialog('Leave without saving?');
        await click('[data-cancel]');
        await site.noDialog();
        await reload('Questions');
        await click('[data-discard]');
        await until("document.querySelector('[data-back]') === null");
        assert.deepEqual([await typedIn('answer'), await typedIn('gone-LA-01')], ['', LOST]);
        await click('[data-dismiss=LA-01]');
        await until("document.querySelector('[data-dismiss]') === null");
        assert.deepEqual([await stored(), await has('[data-gone]')], [[], false]);
      },
    ],
    [
      'RULE-VIS-04, BR-VIS-03: a typed later answer whose question is gone comes back after a reload, on the overview and where SIA asks what is missing',
      async (t) => {
        const site = await at(t, 'later', { before: withLater });
        const { type, saveAs, reload, texts, stored, click, until, read, atQuestion } = site;
        await type('LA-01', 'In April');
        await saveAs(meera, { drop: ['LA-01'] });
        const overview = await site.openTab(VISION, CANVAS);
        assert.match(await overview.text('[data-back]'), /: LA-01\./);
        assert.equal(await overview.has('[data-discard]'), false); // the text is not on this page
        await overview.click('[data-back] a');
        await overview.atQuestion('Q01');
        assert.deepEqual(await overview.texts('[data-differs] td'), ['Removed', 'In April']);
        const missing = await site.openTab(`${VISION}/missing`, 'Ask me what is missing');
        assert.match(await missing.text('[data-back]'), /LA-01/);
        assert.equal(await missing.has('#prompt'), true); // it can never be saved, so it stops nobody
        assert.equal((await stored()).length, 1);
        await reload('Questions');
        await atQuestion('Q01'); // "Answered later" is empty, so its address is gone
        assert.deepEqual(await texts('[data-differs] td'), ['Removed', 'In April']);
        assert.equal(await read("document.querySelector('#message').textContent"), '');
        await click('[data-use-saved]');
        await until("document.querySelector('[data-differs]') === null");
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'RULE-VIS-04: what the person removed too is no conflict',
      async (t) => {
        const site = await at(t, 'later', { before: withLater });
        await site.click('[data-remove-later=LA-01]');
        await site.saveAs(meera, { drop: ['LA-01'] });
        await site.click('[data-save=update]');
        await site.said('Your text is saved already.');
        assert.deepEqual([await site.has('[data-differs]'), await site.stored()], [false, []]);
      },
    ],
    [
      'BR-VIS-03: a save that ends after the person has left changes neither the address nor the store',
      async (t) => {
        const site = await at(t, 'later', { before: withLater });
        const {
          type,
          rule,
          click,
          isHeld,
          release,
          goTo,
          inDialog,
          titled,
          ready,
          read,
          stored,
          said,
          visionNow,
          until,
          goOn,
        } = site;
        const leave = async (index) => {
          await click('[data-save=update]');
          await isHeld(index + 1);
          await goTo(`${VISION}/missing`);
          await inDialog('Leave without saving?');
          await click('dialog .danger');
          await titled('Ask me what is missing');
          await ready();
        };
        await click('[data-remove-later=LA-01]'); // with the last one its place goes too
        await rule('hold', 'PUT', '/answers$');
        await leave(0);
        await release();
        await said('Answers saved in r0.1.');
        assert.equal(await read('location.hash'), `${VISION}/missing`);
        assert.equal((await visionNow()).data.version, 3);
        await goOn(`${VISION}/questions/Q01`, 'Questions');
        await type('answer', 'Given up again');
        await read("window.rules.push({ how: 'hold-and-fail', method: 'PUT', left: 1, pattern: /answers$/ })");
        await leave(1);
        await release(1);
        await until('window.lost === 1');
        assert.deepEqual([await stored(), await read('location.hash')], [[], `${VISION}/missing`]);
      },
    ],
    [
      'RULE-VIS-04: two first saves at once: the second one is asked, and the same text on both sides is saved already',
      async (t) => {
        const site = await at(t);
        const { type, click, until, saveAs, said, text, answersNow } = site;
        await type('answer', 'Mine');
        await saveAs(meera, { answers: { Q01: 'Faster' } });
        await click('[data-save=update]');
        await until("document.querySelector('[data-differs]') !== null");
        assert.match(await text('[aria-labelledby=differs] [role=alert]'), /^Meera Shah saved .* Q01 differs\./);
        await click('[data-keep-mine]');
        await until("document.querySelector('[data-differs]') === null");
        await saveAs(meera, { answers: { Q01: 'Mine' } });
        await click('[data-save=update]');
        await said('Your text is saved already.');
        assert.deepEqual(await site.stored(), []);
        assert.deepEqual(await answersNow(), { Q01: 'Mine' });
      },
    ],
    [
      'BR-VIS-03, S11-6: after a save that failed or lost its answer the text stays, and the same again is saved once',
      async (t) => {
        const site = await at(t);
        const { type, rule, click, noticed, typedIn, said, visionNow, stored, until, answersNow, save, reload } = site;
        await type('answer', 'Kept');
        await rule('fail', 'PUT', '/answers$');
        await click('[data-save=update]');
        await noticed(`The server did not answer. Try again in a moment. ${KEPT}`);
        assert.deepEqual([await typedIn('answer'), (await stored()).length], ['Kept', 1]);
        await rule('lose', 'PUT', '/answers$');
        await click('[data-save=update]');
        await until(
          "document.querySelector('form').hasAttribute('aria-busy') === false && document.querySelector('[data-notice] .note') !== null",
        );
        assert.equal((await visionNow()).data.version, 1); // the server has it, and the page does not know
        await click('[data-save=update]');
        await said('Answers saved in r0.1.');
        const { data } = await visionNow();
        assert.deepEqual([data.version, data.revision, await stored()], [1, 'r0.1', []]);

        // A new row whose save had no answer is not there twice, also when it was changed since, and going back to the first text is a change too.
        await type('answer', 'Second');
        await goOnTo(site, 'volumes');
        await site.choose('Add a row');
        await type('what-7', 'Invoices');
        await rule('lose', 'PUT', '/answers$');
        await click('[data-save=update]');
        await noticed('The server did not answer.');
        await type('normal-7', '5');
        await goOnTo(site, 'Q01');
        await type('answer', 'Kept');
        await reload('Questions');
        await until("document.querySelector('[data-differs]') !== null");
        assert.deepEqual(await rowsOf(site), [
          ['Q01 In one or two sentences, what do you want to build?', 'Second', 'Kept'],
          ['VOL-08 Invoices', 'Normal: empty', 'Normal: 5'],
        ]);
        await click('[data-keep-mine]');
        await until("document.querySelector('[data-differs]') === null");
        await save('Answers saved in r0.1.');
        assert.deepEqual(await answersNow(), { Q01: 'Kept' });
        const { volumes } = (await visionNow()).data;
        assert.deepEqual([volumes.length, volumes.at(-1).what, volumes.at(-1).normal], [8, 'Invoices', 5]);
      },
    ],
    [
      'BR-VIS-03: while a save is on its way nothing can be typed, and the page does not move',
      async (t) => {
        const site = await at(t, 'Q07');
        const { type, rule, click, isHeld, release, read, said, answersNow } = site;
        await type('answer', 'On its way');
        await rule('hold', 'PUT', '/answers$');
        await click('[data-save=update]');
        await isHeld(1);
        assert.equal(await read("document.querySelector('#answer').readOnly"), true);
        for (const button of ['[data-go=Q08]', '[data-does-not-apply]', '[data-save=update]']) await click(button);
        assert.equal(await read('location.hash'), `${VISION}/questions/Q07`);
        await release();
        await said('Answers saved in r0.1.');
        assert.deepEqual(await answersNow(), { Q07: 'On its way' });
        assert.equal((await site.sentTo('/answers', 'PUT')).length, 1);
      },
    ],
    [
      'RULE-RUN-07, RULE-RUN-08, RULE-VIS-03: the run is deactivated while somebody types: the save says so, the text stays, leaving asks nothing, and it is saved once the run is active again',
      async (t) => {
        const site = await at(t, 'Q01', { before: saved });
        const {
          type,
          click,
          says,
          text,
          typedIn,
          read,
          deactivateRun,
          activateRun,
          goOn,
          atQuestion,
          stored,
          look,
          until,
          save,
          answersNow,
        } = site;
        await type('answer', 'Typed');
        deactivateRun('RUN-002');
        await click('[data-save=update]');
        await says('[data-problem]', 'nothing');
        await says('[data-notices]', 'No run is active.');
        const isOff = () => read("[...document.querySelectorAll('[data-save]')].every((one) => one.disabled)");
        assert.deepEqual([await typedIn('answer'), await isOff()], ['Typed', true]);
        assert.match(
          await text('#why'),
          /^No run is active, so nothing can be saved\. A project admin can activate one\. What you typed stays in this browser for 7 days, and can be saved once saving is possible again\.$/,
        );
        await type('answer', 'Typed on');
        await goOn(`${PROJECT}/runs`, 'Runs'); // without a question, because nobody could save it
        assert.equal((await stored()).length, 1);
        await goOn(`${VISION}/questions/Q01`, 'Questions');
        await atQuestion('Q01');
        assert.equal(await typedIn('answer'), 'Typed on');
        assert.match(await text('[data-back]'), /is back\. It is not saved yet: Q01\./);

        // Coming back to the tab asks again, and leaves the field and the keyboard alone.
        await read(
          "{ const one = document.querySelector('#answer'); window.kept = one; one.focus(); one.setSelectionRange(2, 2); }",
        );
        activateRun('RUN-002');
        await look();
        await until("[...document.querySelectorAll('[data-save]')].every((one) => !one.disabled)");
        assert.equal(await read("document.querySelector('[data-notices]') === null"), true);
        assert.equal(await read('window.kept === document.activeElement && window.kept.selectionStart === 2'), true);
        // Now the text can be saved, so leaving asks again.
        await site.goTo(`${PROJECT}/runs`);
        await site.inDialog('Leave without saving?');
        await click('[data-cancel]');
        await site.noDialog();
        await save('Answers saved in r0.1.');
        assert.equal((await answersNow()).Q01, 'Typed on');
      },
    ],
    [
      'RULE-RUN-08: the page also finds a deactivated run when the tab is opened again, before anybody saves',
      async (t) => {
        const site = await at(t, 'Q01', { before: saved });
        const { type, deactivateRun, activateRun, look, until, typedIn, goOn, read, saveAs, sentTo } = site;
        // Nothing is typed: the page becomes one to read, and back.
        deactivateRun('RUN-002');
        await look();
        await until(
          "document.querySelector('#answer')?.readOnly === true && document.querySelector('[data-notices]') !== null",
        );
        activateRun('RUN-002');
        await look();
        await until(
          "document.querySelector('#answer')?.readOnly === false && document.querySelector('[data-notices]') === null",
        );
        // What a colleague saved meanwhile is there too.
        await saveAs(meera, { answers: { Q01: 'Hers' } });
        await look();
        await until("document.querySelector('#answer')?.value === 'Hers'");
        await type('answer', 'Typed');
        activateRun('RUN-001');
        await look();
        await until("document.querySelector('[data-notices]')?.textContent.startsWith('This run is not active.')");
        assert.deepEqual(
          [await typedIn('answer'), await read("document.querySelector('[data-save]').disabled")],
          ['Typed', true],
        );
        assert.deepEqual(await sentTo('/answers', 'PUT'), []);
        await goOn(`${PROJECT}/runs`, 'Runs');
      },
    ],
    [
      'RULE-RUN-08, RULE-VIS-04: a colleague saved before the run was deactivated: both texts are shown, and mine stays in the browser',
      async (t) => {
        const site = await at(t, 'Q01', { before: saved });
        const {
          type,
          saveAs,
          deactivateRun,
          activateRun,
          reload,
          text,
          has,
          texts,
          goOn,
          until,
          click,
          save,
          answersNow,
        } = site;
        await type('answer', 'Mine');
        await saveAs(meera, { answers: { Q01: 'Hers' } });
        deactivateRun('RUN-002');
        await reload('Questions');
        assert.deepEqual(await texts('[data-differs] td'), ['Hers', 'Mine']);
        assert.equal(await has('[data-keep-mine]'), false);
        assert.match(await text('[aria-labelledby=differs] > p'), /Your text stays in this browser for 7 days\.$/);
        await goOn(`${PROJECT}/runs`, 'Runs');
        activateRun('RUN-002');
        await goOn(`${VISION}/questions/Q01`, 'Questions');
        await until("document.querySelector('[data-keep-mine]') !== null");
        await click('[data-keep-mine]');
        await until("document.querySelector('[data-differs]') === null");
        await save('Answers saved in r0.1.');
        assert.equal((await answersNow()).Q01, 'Mine');
      },
    ],
    [
      'BR-VIS-12, RULE-VIS-03: a role that is taken away while somebody types stops the save, and the text stays',
      async (t) => {
        const site = await at(t, 'Q01', { id: elena, before: saved });
        const { type, change, projectId, click, until, typedIn, text, answersNow, read } = site;
        await type('answer', 'Typed');
        change((transaction) =>
          transaction.run(
            "UPDATE user_role_map SET role_id = (SELECT id FROM role WHERE code = 'architect') WHERE user_id = ? AND project_id = ?",
            [elena, projectId('SDC')],
          ),
        );
        await click('[data-save=update]');
        await until(
          "document.querySelector('[data-problem]') !== null || document.querySelector('[data-notice] .note') !== null",
        );
        await until("document.querySelector('[data-save]')?.disabled === true");
        assert.equal(await typedIn('answer'), 'Typed');
        assert.match(await text('#why'), /What you typed stays in this browser/);
        assert.equal((await answersNow()).Q01, 'One');
        assert.equal(await read("document.querySelector('[data-notices]') === null"), true);
      },
    ],
    [
      'S11-6, AD-12: when the session ended the save goes on after signing in again, and another person covers the page',
      async (t) => {
        const site = await at(t);
        const {
          type,
          click,
          until,
          press,
          said,
          answersNow,
          titled,
          noticed,
          typedIn,
          signInElsewhere,
          stored,
          change,
        } = site;
        const endSession = () =>
          change((transaction) => transaction.run('UPDATE user_session SET is_active = 0 WHERE user_id = ?', [tom]));
        await type('answer', 'After the break');
        endSession();
        await click('[data-save=update]');
        const asks = "document.querySelector('dialog [name=password]') !== null";
        await until(asks);
        await press('Escape');
        await noticed(KEPT);
        assert.equal(await typedIn('answer'), 'After the break');
        await click('[data-save=update]');
        await until(asks);
        await type('password', PASSWORD);
        await press('Enter');
        await said('Answers saved in r0.1.');
        assert.deepEqual(await answersNow(), { Q01: 'After the break' });
        await type('answer', 'Of Tom');
        await signInElsewhere(EMAILS.get(rajesh));
        await click('[data-save=update]');
        await titled('Somebody else is signed in');
        assert.deepEqual(await answersNow(), { Q01: 'After the break' });
        assert.equal((await stored()).length, 1); // for Tom, when he signs in again within 7 days
        await site.open(`${site.address}/${VISION}/questions/Q01`);
        await titled('Questions');
        await site.ready();
        assert.equal(await typedIn('answer'), 'After the break'); // Rajesh does not get it
      },
    ],
    [
      'BR-VIS-03, RULE-VIS-04: two tabs of one person: the second save is asked, and nothing is lost',
      async (t) => {
        const site = await at(t, 'Q01', { before: saved });
        const { type, save, answersNow } = site;
        const tab = await site.openTab(`${VISION}/questions/Q02`, 'Questions');
        await tab.type('answer', 'Of the second tab');
        await type('answer', 'Of the first tab');
        await save('Answers saved in r0.1.');
        await tab.click('[data-save=update]');
        await tab.until("document.querySelector('[data-differs]') !== null");
        assert.deepEqual(await tab.texts('[data-differs] td'), ['Two', 'Of the second tab']);
        await tab.click('[data-keep-mine]');
        await tab.until("document.querySelector('[data-differs]') === null");
        await tab.save('Answers saved in r0.1.');
        assert.deepEqual(await answersNow(), { Q01: 'Of the first tab', Q02: 'Of the second tab', Q03: 'Three' });
      },
    ],
    [
      'RULE-VIS-21: before the save the page names the chunks that will need regeneration, only for what really differs',
      async (t) => {
        const site = await at(t, 'Q01', {
          async before({ saveAs, saveChunkAs }) {
            await saveAs(rajesh, ANSWERED);
            for (const chunk of ['A', 'B', 'C', 'D']) await saveChunkAs(rajesh, chunk);
          },
        });
        const { type, text, next, click, until, save, chunkNow } = site;
        const marks = () => text('[data-marks]');
        assert.equal(await marks(), '');
        await type('answer', 'Answer to Q01  '); // looks the same
        assert.equal(await marks(), '');
        await type('answer', 'Other');
        assert.equal(await marks(), 'Chunk A will need regeneration.');
        await next('Q02');
        assert.equal(await marks(), 'Chunk A will need regeneration.');
        await type('answer', 'Other');
        assert.equal(await marks(), 'Chunks A and C will need regeneration.');
        await goOnTo(site, 'volumes');
        await type('growth', '16');
        assert.equal(await marks(), 'Chunks A, C and D will need regeneration.');
        await type('growth', '15');
        assert.equal(await marks(), 'Chunks A and C will need regeneration.');
        await click('[data-remove="0"]');
        await until(
          "document.querySelector('[data-marks]').textContent === 'Chunks A, C and D will need regeneration.'",
        );
        // Exactly these are marked by the save, and B stays.
        await click('[data-remove="0"]');
        await save('Answers saved in r0.1.');
        const statuses = [];
        for (const chunk of ['A', 'B', 'C', 'D']) statuses.push((await chunkNow(chunk)).data.status);
        assert.deepEqual(statuses, ['needs_regeneration', 'draft', 'needs_regeneration', 'needs_regeneration']);
      },
    ],
  ];
};

/** By the steps of the page, so typed text stays. */
async function goOnTo(site, place) {
  const step = { volumes: 'Q13', Q01: 'Q01' }[place];
  await site.click(`nav [data-go=${step}]`);
  await site.atQuestion(step);
  if (step === place) return;
  for (const one of ['Q14', 'Q15', 'Q16', 'Q17', 'volumes']) await site.next(one);
}
