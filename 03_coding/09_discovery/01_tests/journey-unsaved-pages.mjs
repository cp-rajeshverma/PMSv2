// The text of the plan or a journey that is not saved: after a reload, a save that failed or lost its answer, a conflict, a run that
// was deactivated, and a journey that left the plan. journey-pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { answerTo, firstText, JOURNEYS, OVERVIEW, PLAN_TITLE, planText, question, UJ1, UJ2 } from './journey-site.mjs';
import { PROJECT } from './site.mjs';

const { rajesh } = PEOPLE;
const TITLE = 'UJ-01: Apply for leave';
const TODAY = '(today|yesterday), \\d\\d:\\d\\d';
const LOST = 'The server did not answer.';
const MINE = firstText({ goal: 'Mine' });
const HIS = firstText({ goal: 'Of Rajesh' });
const notice = '[data-form=text] [data-notice]';

export const journeyUnsavedPageTests = ({ siteOf }) => [
  [
    'BR-DIS-02, S11-6, AD-12: a pasted answer, the text, the decisions and what a save changes come back after a reload, leaving asks only about a text, and "Discard" takes all away',
    async (t) => {
      const place = await siteOf(t, { at: 'PLAN' });
      const { type, goOn, openJourney, typedIn, readAnswer, decide, reload, text, goTo, inDialog, click } = place;
      const { noDialog, stored, written, until, has, changes, texts } = place;
      await type('pasted', 'Half an answer');
      await goOn(JOURNEYS, OVERVIEW); // somebody looks something up, and nobody is asked
      await openJourney('PLAN');
      assert.equal(await typedIn('pasted'), 'Half an answer');
      assert.match(await text('[data-back]'), new RegExp(`^What you typed ${TODAY} is back\\. It is not saved yet\\.`));
      await readAnswer(answerTo('PLAN', [question('1', 'May it be changed?', 'No.')]));
      await decide(0, 'open');
      const shown = await changes();
      assert.deepEqual(
        (await stored()).map(({ item, name }) => [item, name]),
        [['discovery/SDC/RUN-002/journeys/PLAN', 'SDC, plan of the journeys in RUN-002']],
      );
      await reload(PLAN_TITLE);
      assert.equal((await written()).trim(), planText().trim());
      assert.equal(await changes(), shown);
      assert.ok((await texts('.checks li')).length > 0);
      assert.equal(await typedIn('answer-0'), 'No.');
      await goTo(JOURNEYS);
      await inDialog('Leave without saving?');
      await click('[data-cancel]');
      await noDialog();
      await click('[data-discard]');
      await until("document.querySelector('[data-back]') === null");
      assert.deepEqual([await has('#text'), await typedIn('pasted'), await stored()], [false, '', []]);
    },
  ],
  [
    'RULE-DIS-05, AD-9: when somebody saved another text nothing is written, the page says who and when with both texts, and the person chooses',
    async (t) => {
      const place = await siteOf(t, { at: 'UJ-01', drafted: ['PLAN', 'UJ-01'] });
      const { type, draftAs, press, until, text, inPage, journeyNow, has, click, written, atJourney, reload } = place;
      const { stored, pair } = place;
      const isConflict = () => until("document.querySelector('[data-conflict]') !== null");
      await type('text', MINE);
      await draftAs(rajesh, 'UJ-01', { text: HIS });
      await press('[data-save=update]');
      await isConflict();
      assert.match(
        await text('[data-conflict] [role=alert]'),
        new RegExp(`^Rajesh V .*That was ${TODAY}\\. Your text is still here\\.$`),
      );
      assert.deepEqual(
        (await inPage('[data-conflict] textarea', 'one.value')).map((one) => one.trim()),
        [HIS.trim(), MINE.trim()],
      );
      assert.equal(await has('.save'), false);
      assert.equal((await journeyNow('UJ-01')).data.text.trim(), HIS.trim());
      await click('[data-keep-mine]');
      await until("document.querySelector('[data-conflict]') === null");
      assert.equal((await written()).trim(), MINE.trim());
      await press('[data-save=update]');
      await atJourney('UJ-02');
      assert.equal((await journeyNow('UJ-01')).data.text.trim(), MINE.trim());

      await place.openJourney('UJ-01');
      await type('text', `${MINE}\nMore`);
      await draftAs(rajesh, 'UJ-01', { text: HIS });
      await reload(TITLE);
      await isConflict();
      assert.match(await text('[data-conflict] [role=alert]'), /^This text was changed after you began/);
      await click('[data-use-saved]');
      await until("document.querySelector('[data-conflict]') === null");
      assert.equal((await written()).trim(), HIS.trim());
      assert.deepEqual([await stored(), await pair()], [[], ['Nothing has changed.', true]]);
    },
  ],
  [
    'S03-4, BR-DIS-02: a save that failed or lost its answer loses nothing, and the same again is saved once, with its open question once',
    async (t) => {
      const place = await siteOf(t, { at: 'PLAN' });
      const { readAnswer, decide, rule, press, says, journeyNow, until, atJourney, sentTo, questionsNow, noRules } =
        place;
      await readAnswer(answerTo('PLAN', [question('1', 'May it be changed?', 'No.')]));
      await decide(0, 'open');
      const isFree = () => until("!document.querySelector('[data-form=text] form').hasAttribute('aria-busy')");
      await rule('fail', 'POST', '/check$'); // what it changes is asked for right before
      await press('[data-save=update]');
      await says(notice, LOST);
      await isFree();
      await rule('fail', 'PUT', '/journeys/PLAN$');
      await press('[data-save=update]');
      await until('window.rules.every(({ left }) => left === 0)');
      await says(notice, 'Your text is still on this page.');
      await isFree();
      assert.equal((await journeyNow('PLAN')).data.text, null);
      await noRules();
      await rule('lose', 'PUT', '/journeys/PLAN$');
      await press('[data-save=update]');
      await until('window.rules.every(({ left }) => left === 0)');
      await isFree();
      const { seen } = (await journeyNow('PLAN')).data;
      await press('[data-save=update]');
      await atJourney('UJ-01');
      assert.deepEqual([(await journeyNow('PLAN')).data.seen, (await questionsNow()).length], [seen, 1]);
      const bodies = (await sentTo('/journeys/PLAN', 'PUT')).map(({ body }) => body);
      assert.deepEqual(bodies[2], bodies[1]);
    },
  ],
  [
    'RULE-DIS-02, RULE-RUN-08: the run is deactivated while somebody types: the text stays, leaving asks nothing, and it is saved once the run is active again',
    async (t) => {
      const place = await siteOf(t, { at: 'UJ-01', drafted: ['PLAN', 'UJ-01'] });
      const { type, deactivateRun, activateRun, press, says, pair, written, goOn, openJourney, look, until } = place;
      const { atJourney, journeyNow, read, draftAs } = place;
      await type('text', MINE);
      deactivateRun('RUN-002');
      await press('[data-save=update]');
      await says('[data-notices]', 'No run is active.');
      const [why, isOff] = await pair();
      assert.equal(isOff, true);
      assert.match(why, /can be saved once saving is possible again\.$/);
      await goOn(`${PROJECT}/runs`, 'Runs');
      await openJourney('UJ-01');
      assert.equal((await written()).trim(), MINE.trim());
      // Coming back to the tab asks again, and leaves the field and the keyboard alone.
      await read("{ const one = document.querySelector('#text'); window.kept = one; one.focus(); }");
      activateRun('RUN-002');
      await look();
      await until("[...document.querySelectorAll('[data-save]')].every((one) => !one.disabled)");
      assert.equal(await read('window.kept === document.activeElement'), true);
      await press('[data-save=update]');
      await atJourney('UJ-02');
      assert.equal((await journeyNow('UJ-01')).data.text.trim(), MINE.trim());
      // Without a typed text the page follows what colleagues do.
      await openJourney('UJ-01');
      await draftAs(rajesh, 'UJ-01', { text: HIS });
      await look();
      await until("document.querySelector('#text')?.value.includes('Of Rajesh') === true");
    },
  ],
  [
    'RULE-DIS-26, BR-DIS-02: a journey leaves the plan while somebody types in it: the page says so, and the text can still be copied',
    async (t) => {
      const place = await siteOf(t, { at: 'UJ-01', drafted: ['PLAN', 'UJ-01'] });
      const { type, draftAs, press, titled, ready, typedIn, text, goOn, openJourney, written, until } = place;
      await type('text', MINE);
      await draftAs(rajesh, 'PLAN', {
        text: planText(
          [UJ2],
          [
            ['NT-0001', 'Later'],
            ['NT-0003', 'Later'],
          ],
        ),
      });
      await press('[data-save=update]');
      await titled('UJ-01 is not in the plan');
      await ready();
      assert.match(await text('[data-problem]'), /\S/);
      assert.equal((await typedIn('typed')).trim(), MINE.trim());
      await goOn(JOURNEYS, OVERVIEW); // nobody is asked, because the text is kept
      await draftAs(rajesh, 'PLAN', { text: planText([UJ1, UJ2]) });
      await openJourney('UJ-01');
      assert.equal((await written()).trim(), MINE.trim());
      await until("document.querySelector('[data-back]') !== null");
    },
  ],
];
