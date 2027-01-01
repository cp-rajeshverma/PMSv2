// The text of a chunk that is not saved: after a reload, a save that failed or lost its answer, a conflict, a run that was
// deactivated, and somebody else in the same browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { ask, chunkPlace, SAVES_IN, TO_ADD, WHEN, WHO } from './chunk-pages.mjs';
import { TEXTS } from './drafts.mjs';
import { CANVAS, EMAILS, PASSWORD, PROJECT, TITLES, VISION } from './site.mjs';

const { meera, rajesh, elena, tom } = PEOPLE;
const TODAY = '(today|yesterday), \\d\\d:\\d\\d';
const OWN = `${TEXTS.B.trim()}\n\nBy hand.`;
const HERS = `${TEXTS.B.trim()}\n\nHers.`;
const LOST = 'The server did not answer.';

export const chunkUnsavedPageTests = ({ siteOf }) => {
  const onChunk = chunkPlace(siteOf);
  const notice = '[data-form=text] [data-notice]';

  return [
    [
      'BR-VIS-03, S11-6, AD-12: the pasted answer, the text and the decisions come back after a reload, leaving asks only about a text, and "Discard" takes all away',
      async (t) => {
        const site = await onChunk(t);
        const { type, goOn, goTo, openChunk, typedIn, readAnswer, answerFor, decide, reload, text, inPage } = site;
        const { inDialog, click, noDialog, stored, pair, written, until, titled, has, texts } = site;
        await type('pasted', 'Half an answer');
        await goOn(VISION, CANVAS); // somebody looks something up, and nobody is asked
        await openChunk('B');
        assert.equal(await typedIn('pasted'), 'Half an answer');
        assert.match(
          await text('[data-back]'),
          new RegExp(`^What you typed ${TODAY} is back\\. It is not saved yet\\.`),
        );
        await readAnswer(await answerFor('B', [WHEN, WHO]));
        await type('text', OWN);
        await decide(0, 'open'); // the last changes are decisions, so they are kept by themselves
        await type('answer-1', 'Two others.');
        assert.deepEqual(
          (await stored()).map(({ item, name }) => [item, name]),
          [['vision/SDC/RUN-002/B', 'SDC, chunk B of the vision in RUN-002']],
        );
        await reload(TITLES.B);
        assert.equal(await written(), OWN);
        assert.deepEqual(await inPage('[data-card=questions] textarea', 'one.value'), ['In March.', 'Two others.']);
        assert.deepEqual(await inPage('[data-card=questions] [type=radio]:checked', 'one.value'), ['open', 'use']);
        assert.ok((await texts('.checks li')).length > 0);
        assert.deepEqual(await pair(), [TO_ADD, true]);
        await goTo(VISION);
        await inDialog('Leave without saving?');
        await click('[data-cancel]');
        await noDialog();
        assert.equal(await written(), OWN);
        await click('[data-discard]');
        await until("document.querySelector('[data-back]') === null");
        assert.deepEqual([await has('#text'), await typedIn('pasted'), await stored()], [false, '', []]);
        await goOn(VISION, CANVAS);
        await openChunk('B');
        await readAnswer(await answerFor('B'));
        await goTo(VISION);
        await inDialog('Leave without saving?');
        await click('dialog .danger');
        await titled(CANVAS);
        assert.deepEqual(await stored(), []);
      },
    ],
    [
      'AD-9, BR-VIS-03: when somebody saved another text nothing is written, the page says who and when with both texts, and "Keep my text" saves on top',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { type, saveChunkAs, click, until, text, inPage, chunkNow, has, stored, pair, atChunk, written } = site;
        const both = () => inPage('[data-conflict] textarea', 'one.value');
        await type('text', OWN);
        await saveChunkAs(meera, 'B', { text: HERS });
        await click('[data-save=update]');
        await until("document.querySelector('[data-conflict]') !== null");
        assert.match(
          await text('[data-conflict] [role=alert]'),
          new RegExp(
            `^Meera Shah changed this chunk in the meantime, so nothing was done\\. That was ${TODAY}\\. Your text is still here\\.$`,
          ),
        );
        assert.deepEqual(
          (await both()).map((one) => one.trim()),
          [HERS, OWN],
        );
        assert.deepEqual([await has('.save'), await has('#text'), (await stored()).length], [false, false, 1]);
        assert.equal((await chunkNow('B')).data.text.trim(), HERS);
        await click('[data-keep-mine]');
        await until("document.querySelector('[data-conflict]') === null");
        assert.deepEqual([await written(), await pair()], [OWN, [SAVES_IN, false]]);
        assert.equal((await chunkNow('B')).data.text.trim(), HERS); // only the save writes
        await click('[data-save=update]');
        await atChunk('C');
        assert.equal((await chunkNow('B')).data.text.trim(), OWN);
      },
    ],
    [
      'AD-9: "Use the saved version" takes the own text away, also when it came back after a reload',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { type, saveChunkAs, reload, click, until, text, written, stored, pair, openTab } = site;
        await type('text', OWN);
        await saveChunkAs(meera, 'B', { text: HERS });
        await reload(TITLES.B);
        assert.match(await text('[data-conflict] [role=alert]'), /^This text was changed after you began/);
        await click('[data-use-saved]');
        await until("document.querySelector('[data-conflict]') === null");
        assert.equal((await written()).trim(), HERS);
        assert.deepEqual([await stored(), await pair()], [[], ['Nothing has changed.', true]]);
        // Two tabs of one person: the second save is asked too.
        const tab = await openTab(`${VISION}/B`, TITLES.B);
        await tab.type('text', HERS);
        await type('text', OWN);
        await click('[data-save=update]');
        await site.atChunk('C');
        await tab.click('[data-save=update]');
        await tab.until("document.querySelector('[data-conflict]') !== null");
        assert.match(await tab.text('[data-conflict] [role=alert]'), /^You changed this chunk in the meantime/);
      },
    ],
    [
      'AD-9: a mark and a revision that a colleague started with another chunk are no conflict: the text stays, and is saved with the next click',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'AB' });
        const { type, saveAs, saveChunkAs, click, says, text, has, written, atChunk, chunkNow, pair } = site;
        await type('text', OWN);
        await saveAs(meera, { answers: { Q09: 'Another goal' } });
        await saveChunkAs(meera, 'A', { as: 'revision' });
        await click('[data-save=update]');
        await says('[data-problem]', 'in the meantime, so nothing was done.');
        assert.match(await text('[data-problem]'), /Your text is still here\.$/);
        assert.deepEqual(
          [await has('[data-conflict]'), await has('[data-reason]'), await written()],
          [false, true, OWN],
        );
        assert.match((await pair())[0], /^Save updates r0\.2\./);
        await click('[data-save=update]');
        await atChunk('C');
        const { data } = await chunkNow('B');
        assert.deepEqual([data.text.trim(), data.status, data.seen.revision], [OWN, 'draft', 'r0.2']);
      },
    ],
    [
      'S03-4, BR-VIS-03: after a save that failed or lost its answer the text stays, and the same again is saved once, with its open question once',
      async (t) => {
        const site = await onChunk(t);
        const { readAnswer, answerFor, decide, rule, click, says, written, chunkNow, questionsNow, atChunk, sentTo } =
          site;
        await readAnswer(await answerFor('B', [WHEN]));
        await decide(0, 'open');
        await site.type('text', OWN);
        await rule('fail', 'PUT', '/chunks/B$');
        await click('[data-save=update]');
        await says(notice, LOST);
        await says(notice, 'Your text is still on this page.');
        assert.deepEqual([await written(), (await chunkNow('B')).data.text], [OWN, null]);
        await rule('lose', 'PUT', '/chunks/B$');
        await click('[data-save=update]');
        await site.until('window.rules.every((one) => one.left === 0)');
        await says(notice, LOST);
        const { seen } = (await chunkNow('B')).data;
        assert.equal((await questionsNow()).length, 1);
        await site.until("!document.querySelector('[data-form=text] form').hasAttribute('aria-busy')");
        await click('[data-save=update]');
        await atChunk('C');
        assert.deepEqual([(await chunkNow('B')).data.seen, (await questionsNow()).length], [seen, 1]);
        const bodies = (await sentTo('/chunks/B', 'PUT')).map(({ body }) => body);
        assert.equal(bodies.length, 3);
        assert.deepEqual(bodies[2], bodies[1]);
      },
    ],
    [
      'S03-4: a save whose answer was lost is found again after a reload, and a text that was changed since is saved without its question a second time',
      async (t) => {
        const site = await onChunk(t);
        const { readAnswer, answerFor, decide, rule, click, says, said, reload, stored, written, questionsNow } = site;
        const loseSave = async () => {
          await rule('lose', 'PUT', '/chunks/B$');
          await click('[data-save=update]');
          await says(notice, LOST);
          await site.until("!document.querySelector('[data-form=text] form').hasAttribute('aria-busy')");
        };
        await readAnswer(await answerFor('B', [WHEN]));
        await decide(0, 'open');
        await loseSave();
        await reload(TITLES.B);
        await said('Your text is saved already.');
        assert.deepEqual([await stored(), await site.has('[data-back]')], [[], false]);
        assert.equal((await written()).trim(), TEXTS.B.trim());

        await readAnswer(await answerFor('B', [WHO]));
        await decide(0, 'open');
        await site.type('text', OWN);
        await loseSave();
        await site.type('text', `${OWN} More.`);
        await click('[data-save=update]');
        await says('[data-problem]', 'Your text was saved already, before your last changes.');
        assert.deepEqual([await written(), await site.has('[data-card=questions]')], [`${OWN} More.`, false]);
        await click('[data-save=update]');
        await site.atChunk('C');
        assert.equal((await site.chunkNow('B')).data.text.trim(), `${OWN} More.`);
        assert.deepEqual((await questionsNow()).map(({ text }) => text).sort(), [WHEN.question, WHO.question].sort());
      },
    ],
    [
      'S03-5, RULE-VIS-04: answers whose sending lost its answer are added once, and when somebody saved meanwhile the page says who and they can be sent again',
      async (t) => {
        const site = await onChunk(t);
        const { readAnswer, answerFor, rule, choose, says, said, reload, visionNow, sentTo, saveAs, text } = site;
        const later = async () => (await visionNow()).data.later.map(({ answer }) => answer);
        const place = '[data-card=questions] [data-notice]';
        const ADD = 'Add my answers and ask again';
        await readAnswer(await answerFor('B', [WHEN]));
        await rule('lose', 'POST', 'later-answers');
        await choose(ADD);
        await says(place, LOST);
        const [{ key }] = await sentTo('later-answers', 'POST');
        await reload(TITLES.B);
        await choose(ADD);
        await said('1 answer added.');
        assert.deepEqual([await later(), (await sentTo('later-answers', 'POST'))[0].key], [['In March.'], key]);
        await site.until("document.querySelector('#pasted')?.value === '' && !document.querySelector('.skel')");
        await readAnswer(await answerFor('B', [WHO]));
        await saveAs(meera, { answers: { Q03: 'Growth' } });
        await choose(ADD);
        await says(place, 'Meera Shah');
        assert.match(await text(place), /Your answers are still here, and you can send them again\.$/);
        assert.equal((await later()).length, 1);
        await site.forget();
        await choose(ADD);
        await said('1 answer added.');
        assert.deepEqual(await later(), ['In March.', 'Nobody.']);
      },
    ],
    [
      'RULE-RUN-07, RULE-RUN-08, RULE-VIS-03: the run is deactivated while somebody types: the save says so, the text stays, leaving asks nothing, and it is saved once the run is active again',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { type, click, says, pair, written, deactivateRun, activateRun, goOn, openChunk, look, until, read } =
          site;
        await type('text', HERS);
        deactivateRun('RUN-002');
        await click('[data-save=update]');
        await says('[data-problem]', 'nothing');
        await says('[data-notices]', 'No run is active.');
        assert.deepEqual(
          [await written(), await pair()],
          [
            HERS,
            [
              'No run is active, so nothing can be saved. A project admin can activate one. What you typed stays in this browser for 7 days, and can be saved once saving is possible again.',
              true,
            ],
          ],
        );
        await type('text', OWN); // typing goes on
        await goOn(`${PROJECT}/runs`, 'Runs'); // without a question, because nobody could save it
        await openChunk('B');
        assert.equal(await written(), OWN);
        // Coming back to the tab asks again, and leaves the field and the keyboard alone.
        await read(
          "{ const one = document.querySelector('#text'); window.kept = one; one.focus(); one.setSelectionRange(2, 2); }",
        );
        activateRun('RUN-002');
        await look();
        await until("[...document.querySelectorAll('[data-save]')].every((one) => !one.disabled)");
        assert.equal(await read("document.querySelector('[data-notices]') === null"), true);
        assert.equal(await read('window.kept === document.activeElement && window.kept.selectionStart === 2'), true);
        await site.goTo(`${PROJECT}/runs`); // now it can be saved, so leaving asks again
        await site.inDialog('Leave without saving?');
        await click('[data-cancel]');
        await site.noDialog();
        // The page was opened without a run, so it had no prompt until now. Every step works all the same.
        await type('text', 'No section');
        await click('[data-save=update]');
        await until("document.activeElement.id === 'check'");
        await says('[data-problem]', 'Nothing was saved, because the text has a problem.');
        assert.deepEqual([await written(), await site.has('[data-card=prompt]')], ['No section', true]);
        await type('text', OWN);
        await click('[data-check-text]');
        await until("document.querySelector('[data-save=update]').disabled === false");
        await click('[data-save=update]');
        await site.atChunk('C');
        assert.equal((await site.chunkNow('B')).data.text.trim(), OWN);
      },
    ],
    [
      'RULE-RUN-08: the page finds a deactivated run and the text of a colleague when the tab is opened again, before anybody types or saves',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { deactivateRun, activateRun, look, until, saveChunkAs, type, sentTo, written, pair } = site;
        deactivateRun('RUN-002');
        await look();
        await until("document.querySelector('#text')?.readOnly === true && !document.querySelector('#prompt')");
        activateRun('RUN-002');
        await look();
        await until(
          "document.querySelector('#text')?.readOnly === false && document.querySelector('#prompt') !== null",
        );
        await saveChunkAs(meera, 'B', { text: HERS });
        await look();
        await until("document.querySelector('#text')?.value.includes('Hers.')");
        await type('text', OWN);
        activateRun('RUN-001');
        await look();
        await until("document.querySelector('[data-notices]')?.textContent.startsWith('This run is not active.')");
        assert.deepEqual([await written(), (await pair())[1], await sentTo('/chunks/', 'PUT')], [OWN, true, []]);
      },
    ],
    [
      'BR-VIS-12, RULE-VIS-03: a role that is taken away while somebody types stops the save, and the text stays',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B', id: elena });
        const { type, change, projectId, click, until, written, pair, chunkNow } = site;
        await type('text', OWN);
        change((transaction) =>
          transaction.run(
            "UPDATE user_role_map SET role_id = (SELECT id FROM role WHERE code = 'architect') WHERE user_id = ? AND project_id = ?",
            [elena, projectId('SDC')],
          ),
        );
        await click('[data-save=update]');
        await until("document.querySelector('[data-problem]') !== null");
        await until("document.querySelector('[data-save]')?.disabled === true");
        assert.match((await pair())[0], /can write here.*What you typed stays in this browser/);
        assert.equal(await written(), OWN);
        assert.equal((await chunkNow('B')).data.text.trim(), TEXTS.B.trim());
      },
    ],
    [
      'S11-6, AD-12: when the session ended the save goes on after signing in again, and somebody else in this browser does not get the text',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { type, click, until, press, says, written, signInElsewhere, stored, change, titled, chunkNow } = site;
        const endSession = () =>
          change((transaction) => transaction.run('UPDATE user_session SET is_active = 0 WHERE user_id = ?', [tom]));
        await type('text', OWN);
        endSession();
        await click('[data-save=update]');
        const asks = "document.querySelector('dialog [name=password]') !== null";
        await until(asks);
        await press('Escape');
        await says(notice, 'Your text is still on this page.');
        assert.equal(await written(), OWN);
        await click('[data-save=update]');
        await until(asks);
        await type('password', PASSWORD);
        await press('Enter');
        await site.atChunk('C');
        assert.equal((await chunkNow('B')).data.text.trim(), OWN);
        await site.openChunk('B');
        await type('text', 'Of Tom');
        await signInElsewhere(EMAILS.get(rajesh));
        await click('[data-save=update]');
        await titled('Somebody else is signed in');
        assert.equal((await stored()).length, 1); // for Tom, when he signs in again within 7 days
        await site.open(`${site.address}/${VISION}/B`);
        await titled(TITLES.B);
        assert.equal((await written()).trim(), OWN);
      },
    ],
    [
      'BR-VIS-03: while a save is on its way nothing can be typed and nothing is sent twice, and an answer that was pasted and not read stays after it',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { type, rule, click, isHeld, read, release, atChunk, sentTo, typedIn, openChunk, goTo, titled } = site;
        await type('pasted', 'Not read yet');
        await type('text', OWN);
        await rule('hold', 'PUT', '/chunks/B$', { left: 2 });
        await click('[data-save=update]');
        await isHeld(1);
        assert.equal(await read("document.querySelector('#text').readOnly"), true);
        await click('[data-save=update]');
        await release();
        await atChunk('C');
        assert.equal((await sentTo('/chunks/B', 'PUT')).length, 1);
        await openChunk('B');
        assert.equal(await typedIn('pasted'), 'Not read yet');
        // A save that ends after the person has left does not move the page.
        await type('text', `${OWN} Again.`);
        await click('[data-save=update]');
        await isHeld(2);
        await goTo(VISION);
        await site.inDialog('Leave without saving?');
        await click('dialog .danger');
        await titled(CANVAS);
        await site.ready();
        await release(1);
        await site.said('Chunk B saved in r0.1.');
        assert.equal(await read('location.hash'), VISION);
      },
    ],
    [
      'BR-VIS-05: when 40 answers are there already the page says so, keeps the new ones, and leads to where some can be removed',
      async (t) => {
        const site = await onChunk(t, 'B', {
          async before({ addLater }) {
            for (let turn = 0; turn < 10; turn += 1)
              await addLater(
                rajesh,
                [1, 2, 3, 4].map((one) => ['5', `Question ${turn * 4 + one}`, 'Yes']),
              );
          },
        });
        const { readAnswer, answerFor, choose, says, text, inPage, visionNow } = site;
        await readAnswer(await answerFor('B', [ask('5', 'One more?', 'Yes')]));
        await choose('Add my answers and ask again');
        await says('[data-card=questions] [data-notice]', '40');
        assert.equal(await text('[data-card=questions] [data-notice] a'), 'Open "Answered later"');
        assert.deepEqual(await inPage('[data-card=questions] textarea', 'one.value'), ['Yes']);
        assert.equal((await visionNow()).data.later.length, 40);
      },
    ],
  ];
};
