// Journeys and screens, the plan and one journey in a real browser, with the real modules of SIA. One file for each browser uses it.
// Text that is not saved is in journey-unsaved-pages.mjs, the requirement packs are in pack-pages.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { said as answered } from '../../08_configuration/01_tests/models-site.mjs';
import library from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import {
  APPLY,
  answerTo,
  DOCUMENT,
  firstText,
  JOURNEYS,
  journeySiteOf,
  KNOWN,
  OVERVIEW,
  PLAN_TITLE,
  planText,
  question,
  SWAP,
  UJ1,
  UJ2,
} from './journey-site.mjs';
import { journeyUnsavedPageTests } from './journey-unsaved-pages.mjs';
import { packPageTests } from './pack-pages.mjs';
import { business, EXPECTATIONS, PROJECT, SDC } from './site.mjs';

const { rajesh, paul } = PEOPLE;
let browser;
let pages;
const site = (t, given) => journeySiteOf(t, { browser, pages, ...given });
const SAVES_IN = 'Save updates r0.1. Save as revision keeps r0.1 and starts r0.2.';
const BOTH = 'When the check says that a new revision starts, both buttons start it.'; // only for the plan
const CHANGES = 'Saving changes the journeys. ';
const UJ3 = ['UJ-03', 'See who swaps', 'NT-0002', 'SCR-04'];
const HREF = "one.getAttribute('href')";

const tests = [
  [
    'BR-DIS-08, RULE-DIS-14, RULE-DIS-25, RULE-DIS-26, BR-DIS-10: with the keyboard from the menu to the plan and both journeys, each save opens the next one, and the overview shows all of it',
    async (t) => {
      const place = await site(t, { requirements: [], part: '', title: 'Runs' });
      const { size, read, press, titled, ready, until, texts, text, inPage, has, agree, goOn, problems } = place;
      const { atJourney, readAnswer, checksOf, changes, pair, said, journeysNow, stored } = place;
      await size(1280);
      const ENTRY = `.side a[href="${PROJECT}/journeys"]`;
      assert.deepEqual((await texts('.side ul a .t')).slice(2, 5), ['Vision canvas', 'Expectations', OVERVIEW]);
      await press(ENTRY);
      await titled(OVERVIEW);
      await ready();
      await until(`location.hash === '${JOURNEYS}'`);
      assert.deepEqual(await texts('.side [aria-current] .t'), [OVERVIEW]);
      assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, OVERVIEW]);
      assert.equal(await text('.state h2'), 'Nothing to plan yet');
      assert.deepEqual(await inPage('.state a', HREF), [EXPECTATIONS]);
      await goOn(`${JOURNEYS}/PLAN`, PLAN_TITLE);
      assert.equal(await text('.state h2'), 'Nothing to plan yet');
      assert.equal(await has('#prompt'), false);

      await agree(APPLY, SWAP, KNOWN);
      await goOn(JOURNEYS, OVERVIEW);
      assert.deepEqual(await texts('#view .card h2'), ['1. The plan']);
      assert.match(await text('[data-card=plan]'), /made from 3 confirmed business requirements\./);
      assert.deepEqual(await texts('[data-next]'), ['Draft the plan']);
      await press('[data-next]');
      await atJourney('PLAN');
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, OVERVIEW, 'Plan']);
      assert.deepEqual(await texts('.side [aria-current] .t'), [OVERVIEW]);
      const prompt = await read("document.querySelector('#prompt').value");
      for (const one of [APPLY, SWAP, KNOWN]) assert.ok(prompt.includes(one));
      assert.deepEqual(await pair(), ['Read the answer before saving.', true]);
      await readAnswer(answerTo('PLAN'));
      assert.deepEqual(await checksOf('Blocking'), []);
      assert.match(await changes(), /^Saving changes the journeys\. UJ-01 and UJ-02.* are new\./);
      assert.deepEqual(await pair(), ['Saving starts r0.1.', false]);
      await press('[data-save=update]');
      await said('Plan saved in r0.1. Not published yet.');
      for (const chunk of ['UJ-01', 'UJ-02']) {
        await atJourney(chunk);
        assert.equal(await text('[data-before] b'), 'The plan is not validated yet.');
        await readAnswer(answerTo(chunk));
        assert.deepEqual(await checksOf('Blocking'), [], chunk);
        await press('[data-save=update]');
        await said(`${chunk} saved in r0.1. Not published yet.`);
      }
      await titled(OVERVIEW);
      await ready();
      assert.deepEqual(await texts('#view .card h2'), [
        '1. The plan Read the plan with all journeys',
        '2. Journeys',
        '3. Screens and mockups',
        '4. Requirements without a journey',
        '5. Open questions 0 open',
      ]);
      assert.match(await text('.head p'), new RegExp(`^${DOCUMENT} r0\\.1 · RUN-002$`));
      assert.match(await text('[data-card=plan] .chunk'), /2 journeys, 3 screens ?✎Draft$/);
      assert.deepEqual(await texts('[data-journey="UJ-01"] td'), [
        ...['UJ-01', 'Apply for leave', 'PER-01 Employee', 'NT-0001', '2', 'SCR-01SCR-02', '✎Draft'],
      ]);
      assert.deepEqual(await inPage('[data-screen] a', HREF), [
        `${JOURNEYS}/UJ-01`,
        `${JOURNEYS}/UJ-01`,
        `${JOURNEYS}/UJ-02`,
      ]);
      // The mockups come later: their status is said, and nothing leads to a page that is not there.
      assert.match((await texts('[data-screen="SCR-01"] td')).at(-1), /^○Not started/);
      assert.deepEqual(await inPage('[data-card=screens] a', 'one.textContent'), ['UJ-01', 'UJ-01', 'UJ-02']);
      await press('[data-summary="SCR-01"] summary');
      assert.match(
        await text('[data-summary="SCR-01"]'),
        /See what was asked for\..*Year.*List.*Go on.*PER-01.*SCR-02.*States: Loading, load error/,
      );
      assert.match(
        await text('[data-card=without] tbody tr'),
        new RegExp(`^NT-0003 ?${KNOWN} ?Happens in the background`),
      );
      assert.equal(await has('[data-next]'), false);
      const { data } = await journeysNow();
      assert.deepEqual([data.plan.status, ...data.journeys.map(({ status }) => status)], ['draft', 'draft', 'draft']);
      assert.deepEqual([await stored(), problems], [[], []]);
    },
  ],
  [
    'BR-DIS-09, BR-DIS-13, RULE-DIS-13, RULE-DIS-29, RULE-DIS-38, RULE-DIS-39: half an answer and a requirement that is in no journey are refused, the text is corrected by hand, and only a pasted answer that was read can be saved',
    async (t) => {
      const place = await site(t, { at: 'PLAN' });
      const { choose, wrongAt, readAnswer, text, texts, pair, type, click, until, checksOf, has, journeyNow } = place;
      const { changes, sentTo, atJourney, written, isOff } = place;
      await choose('Read the answer');
      assert.deepEqual(await wrongAt('pasted'), [true, 'Paste the answer first.', true]);
      await readAnswer(answerTo('PLAN').slice(0, 300));
      assert.match((await texts('.checks li'))[0], /^✕Blocking/);
      assert.deepEqual([await has('#text'), await pair()], [false, ['Read a complete answer before saving.', true]]);

      const without = planText([UJ1, UJ2], []);
      await readAnswer(answerTo('PLAN', [], without));
      assert.match((await checksOf('Blocking')).join(), /NT-0003/);
      assert.equal((await pair())[1], true);
      assert.equal(await has('[data-changes]'), false);
      assert.equal(await text('[data-card=check] [data-new-prompt]'), 'Make the prompt again');
      await type('text', planText());
      assert.equal((await pair())[1], true); // until it is checked
      await click('[data-check-text]');
      await until("document.activeElement.id === 'check' && !document.querySelector('.checks .bad')");
      assert.match(await changes(), /are new\./);
      assert.equal((await pair())[1], false);

      // Another pasted answer: nobody knows yet what would be saved.
      await type(
        'pasted',
        answerTo(
          'PLAN',
          [],
          planText(
            [UJ1],
            [
              ['NT-0002', 'Later'],
              ['NT-0003', 'Later'],
            ],
          ),
        ),
      );
      assert.deepEqual(await pair(), ['The pasted answer was not read yet. Read it first, or empty its field.', true]);
      await choose('Read the answer');
      await until("document.activeElement.id === 'check'");
      assert.match(await changes(), /UJ-01/);
      assert.doesNotMatch(await changes(), /UJ-02/);
      assert.equal(await isOff('[data-save=update]'), false);
      // After the last check the text became wrong. The server finds it, and the page says what is wrong.
      await type('text', without);
      await click('[data-save=update]');
      await until("document.activeElement.id === 'check' && document.querySelector('.checks .bad') !== null");
      assert.match(await text('[data-problem]'), /^Nothing was saved, because the text has a problem\./);
      assert.deepEqual([(await written()).trim(), (await journeyNow('PLAN')).data.text], [without.trim(), null]);
      await type('text', planText());
      await click('[data-check-text]');
      await until("document.activeElement.id === 'check' && !document.querySelector('.checks .bad')");
      await click('[data-save=update]');
      await atJourney('UJ-01');
      const [{ body }] = (await sentTo('/journeys/PLAN', 'PUT')).slice(-1);
      assert.deepEqual([body.as, body.seen, body.text.trim()], ['update', null, planText().trim()]);

      // RULE-DIS-30: a step has to name what the plan gives to the journey.
      await readAnswer(answerTo('UJ-01', [], firstText().replaceAll('NT-0001', '')));
      assert.match((await checksOf('Blocking')).join(), /NT-0001/);
    },
  ],
  [
    'RULE-DIS-26, RULE-DIS-42, RULE-DIS-45: what saving the plan changes is said before it, a journey with a text leaves only after a question, and its text comes back with the same id',
    async (t) => {
      const place = await site(t, { at: 'PLAN', drafted: ['PLAN', 'UJ-01', 'UJ-02'] });
      const { readAnswer, changes, press, inDialog, text, click, noDialog, journeysNow, isFocused, sentTo } = place;
      const { atJourney, again, type, until, pair, said, journeyNow, goOn, texts, confirm } = place;
      const two = (await journeyNow('UJ-02')).data.text;
      await readAnswer(answerTo('PLAN', [], planText([UJ1, UJ3])));
      assert.match(
        await changes(),
        /^Saving changes the journeys\. .*UJ-03.* new\..*UJ-02.* (?:leaves|leave) the plan\./,
      );
      await press('[data-save=update]');
      await inDialog('Save the plan without them?');
      assert.match(await text('dialog p'), /^UJ-02 Swap a day has a text and leaves the plan\./);
      assert.match(await text('dialog p'), /The text comes back when the plan has the same id again/);
      await click('[data-cancel]');
      await noDialog();
      await isFocused('[data-save=update]');
      assert.deepEqual(await sentTo('/journeys/PLAN', 'PUT'), []);
      assert.match(await changes(), /UJ-02/);
      await press('[data-save=update]');
      await inDialog('Save the plan without them?');
      await confirm();
      await said('Plan saved in r0.1.');
      await atJourney('UJ-01');
      assert.deepEqual(
        (await journeysNow()).data.journeys.map(({ id, status }) => [id, status]),
        [
          ['UJ-01', 'draft'],
          ['UJ-03', 'not_started'],
        ],
      );
      await goOn(JOURNEYS, OVERVIEW);
      assert.deepEqual(await texts('[data-next]'), ['Draft UJ-03']);

      // By hand, and saved without a check: the page shows first what would change.
      await again('PLAN');
      await type('text', planText());
      assert.equal(await changes(), 'Saving the plan can change the journeys. Check the text to see what it changes.');
      assert.deepEqual(await pair(), [`${SAVES_IN} ${BOTH}`, false]);
      await press('[data-save=update]');
      await isFocused('[data-changes]');
      assert.match(
        await text('[data-problem]'),
        /^Nothing was saved yet\. Look at what saving changes, and save again\.$/,
      );
      assert.ok((await changes()).startsWith(CHANGES));
      assert.match(await changes(), /UJ-02.* (?:comes|come) back/);
      await press('[data-save=update]'); // UJ-03 leaves, but has no text: nobody is asked
      await atJourney('UJ-01');
      const back = (await journeyNow('UJ-02')).data;
      assert.deepEqual([back.text, back.status], [two, 'needs_regeneration']);

      // Another title: only this journey needs regeneration, and its page says why.
      await again('PLAN');
      await readAnswer(answerTo('PLAN', [], planText([['UJ-01', 'Ask for leave', ...UJ1.slice(2)], UJ2])));
      assert.match(await changes(), /UJ-01 will need regeneration\./);
      await press('[data-save=update]');
      await until("location.hash.endsWith('/journeys/UJ-01') && document.querySelector('[data-reason]') !== null");
      assert.match(await text('[data-reason]'), /^This chunk needs regeneration\. .*UJ-01.* Its text stays/);
      assert.deepEqual(await pair(), [SAVES_IN, false]); // it is still right, so it can be saved as it is
      await press('[data-save=update]');
      await atJourney('UJ-02');
      assert.equal((await journeyNow('UJ-01')).data.status, 'draft');
    },
  ],
  [
    'RULE-DIS-12, S03-4: each question is used, kept open or left out, used answers are in the next prompt and can be changed and removed, and an open one stands on the overview',
    async (t) => {
      const [LATE, WHO] = [
        question('2', 'May a request be changed later?', 'No.', 'It would be a step.'),
        question('3', 'Who is told?', 'The manager.'),
      ];
      const place = await site(t, { at: 'UJ-01', drafted: ['PLAN'] });
      const { readAnswer, pair, texts, decide, type, choose, said, until, read, journeyNow, openIn, confirm } = place;
      const { noDialog, answersAs, says, text, goOn, typedIn, wrongAt, rule, sentTo, has, atJourney } = place;
      const ADD = 'Add my answers and ask again';
      const notice = '[data-card=questions] [data-notice]';
      await readAnswer(answerTo('UJ-01', [LATE, WHO]));
      assert.deepEqual(await texts('[data-card=questions] .field label'), [LATE.question, WHO.question]);
      assert.equal(await typedIn('answer-0'), 'No.');
      assert.deepEqual(await pair(), ['Add your answers and ask again, or keep the question open.', true]);
      await decide(1, 'open');
      await type('answer-0', 'Yes, until it is approved.');
      // The answer gets lost, and the same again is saved once.
      await rule('lose', 'PUT', '/answers$');
      await choose(ADD);
      await says(notice, 'The server did not answer.');
      await until("!document.querySelector('[data-card=questions] form').hasAttribute('aria-busy')");
      await choose(ADD);
      await said('1 answer added. The prompt is new.');
      await until("document.querySelector('#prompt')?.value.includes('Yes, until it is approved.') === true");
      const sent = (await sentTo('/answers', 'PUT')).map(({ body }) => body);
      assert.deepEqual([sent.length, sent[1]], [2, sent[0]]);
      assert.deepEqual((await journeyNow('UJ-01')).data.answers, [
        { question: LATE.question, answer: 'Yes, until it is approved.' },
      ]);
      assert.deepEqual(await texts('[data-card=questions] .field label'), [WHO.question]); // it stays open

      // A colleague answers something else in the same moment.
      await readAnswer(answerTo('UJ-01', [question('1', 'And on a phone?', 'Yes.')]));
      await answersAs(rajesh, 'UJ-01', [[LATE.question, 'No.']]);
      await decide(1, 'use');
      await choose(ADD);
      await says(notice, 'Your answers are still here, and you can send them again.');
      await choose(ADD);
      await until("document.querySelector('#prompt')?.value.includes('And on a phone?') === true");
      assert.deepEqual(
        (await journeyNow('UJ-01')).data.answers.map(({ answer }) => answer),
        ['No.', 'Yes.'],
      );

      // What is answered already can be changed and removed.
      await read("document.querySelector('[data-card=answered]').open = true");
      assert.equal(await text('[data-card=answered] summary'), 'Answered already: 2');
      await openIn('[data-change-answer="0"]', 'Change the answer');
      await type('reply', ' ');
      await confirm();
      await until("document.querySelector('#reply-hint').className === 'fail'");
      assert.equal((await wrongAt('reply'))[1], 'Write an answer, or remove it.');
      await type('reply', 'Only on the same day.');
      await confirm();
      await said('Answer saved. The prompt is new.');
      await noDialog();
      await until("document.querySelector('#prompt')?.value.includes('Only on the same day.') === true");
      await read("document.querySelector('[data-card=answered]').open = true");
      await openIn('[data-remove-answer="1"]', 'Remove this answer?');
      await confirm();
      await said('Answer removed. The prompt is new.');
      await noDialog();
      await until("document.querySelector('[data-card=answered] summary')?.textContent === 'Answered already: 1'");

      await readAnswer(answerTo('UJ-01', [WHO]));
      await type('answer-0', 'The manager, for now.');
      assert.equal((await pair())[1], false); // it was kept open before, and still is
      await read("document.querySelector('[data-save=update]').click()");
      await atJourney('UJ-02');
      await goOn(JOURNEYS, OVERVIEW);
      assert.match(
        await text('[data-question=OQ-001]'),
        /^OQ-001 ?Who is told\? ?Chunk UJ-01, §3 ?The manager, for now\./,
      );
      assert.equal(await has('[data-card=questions] [data-change="OQ-001"]'), true);
    },
  ],
  [
    'BR-DIS-14, RULE-DIS-41, RULE-DIS-28, RULE-DIS-05: a replaced requirement marks the plan and its journey, which waits for the plan, and an answer to what is outdated by now is not saved',
    async (t) => {
      const place = await site(t, { drafted: ['PLAN', 'UJ-01'] });
      const { agree, goOn, text, texts, inPage, openJourney, has, pair, again, readAnswer, draftAs, press } = place;
      const { says, written, until, typedIn, read, journeyNow, atJourney, answersAs, said } = place;
      await agree(
        business('An employee can apply for half a day.', { action: 'replace', of: 'NT-0001', user: 'PER-01' }),
      );
      await goOn(`${PROJECT}/runs`, 'Runs');
      await goOn(JOURNEYS, OVERVIEW);
      assert.match(await text('[data-card=plan] [data-reason]'), /NT-0004/);
      assert.match(await text('[data-journey="UJ-01"]'), /NT-0001.*⟳Needs regeneration$/);
      assert.match(await text('[data-not-planned]'), /^Not in the plan yet: NT-0004\./);
      assert.deepEqual(await texts('[data-next]'), ['Draft the plan again']);
      await openJourney('UJ-01');
      assert.equal(await text('[data-instead] h2'), 'Draft the plan first');
      assert.deepEqual(await inPage('[data-instead] a', HREF), [`${JOURNEYS}/PLAN`]);
      assert.deepEqual([await has('#prompt'), (await pair())[1]], [false, true]);
      assert.equal((await written()).trim(), firstText().trim()); // the text stays

      const NEXT = ['UJ-01', 'Apply for leave', 'NT-0004', 'SCR-01, SCR-02'];
      await draftAs(rajesh, 'PLAN', { text: planText([NEXT, UJ2]) });
      await again('UJ-01');
      const next = firstText().replaceAll('NT-0001', 'NT-0004');
      await readAnswer(answerTo('UJ-01', [], next));
      assert.equal((await pair())[1], false);
      // Meanwhile somebody answers a question about it, so this answer was made from something else.
      await answersAs(rajesh, 'UJ-01', [['On a phone too?', 'Yes, on a phone too.']]);
      await press('[data-save=update]');
      await says('[data-problem]', 'Rajesh V');
      assert.match(await text('[data-problem]'), /Your text is still here\./);
      assert.equal((await written()).trim(), next.trim());
      assert.notEqual((await journeyNow('UJ-01')).data.text.trim(), next.trim());
      await press('[data-problem] [data-new-prompt]');
      await said('The prompt is new.');
      await until("document.querySelector('#prompt')?.value.includes('Yes, on a phone too.') === true");
      assert.deepEqual([await typedIn('pasted'), (await written()).trim()], ['', next.trim()]);
      assert.equal(await read("document.querySelector('[data-problem]') === null"), true);
      await readAnswer(answerTo('UJ-01', [], next));
      await press('[data-save=update]');
      await atJourney('UJ-02');
      assert.equal((await journeyNow('UJ-01')).data.text.trim(), next.trim());
    },
  ],
  [
    'GEN-06, RULE-DIS-26: a validated text is locked, the save pair names the revision, and a plan that changes the list starts the next one whichever button is used',
    async (t) => {
      const place = await site(t, { at: 'UJ-01', drafted: ['PLAN', 'UJ-01'] });
      const { validateChunk, again, text, type, written, pair, press, said, atJourney, readAnswer, checksOf } = place;
      const { openJourney, journeysNow, has } = place;
      validateChunk('UJ-01');
      await again('UJ-01');
      assert.match(await text('.head p'), /^✓Validated/);
      assert.equal(await has('[data-before]'), false);
      await type('text', (await written()).replace('Get days off', 'Get some days off'));
      assert.deepEqual(await pair(), ['The text of r0.1 is validated and locked, so both buttons start r0.2.', false]);
      await press('[data-save=update]');
      await said('UJ-01 saved as r0.2. Not published yet.');
      await atJourney('UJ-02');
      validateChunk('UJ-01');
      await openJourney('PLAN');
      await readAnswer(answerTo('PLAN', [], planText([UJ1, UJ2, UJ3])));
      assert.match([...(await checksOf('Warning')), ...(await checksOf('Passed'))].join('\n'), /r0\.3|new revision/);
      await press('[data-save=update]');
      await said('Plan saved as r0.3. Not published yet.');
      assert.equal((await journeysNow()).data.documents.journeys.revision, 'r0.3');
    },
  ],
  [
    'GEN-03, RULE-DIS-40: the prompt says its size and who gets it, and SIA asks a model with the names of the plan and of the journey',
    async (t) => {
      const place = await site(t, { at: 'PLAN' });
      const { read, text, sender, byModel, receivers, press, isRead, calls, atJourney, pair } = place;
      const shown = await read("document.querySelector('#prompt').value");
      const size = [...shown].length.toLocaleString('en-US');
      assert.equal(await text('[data-card=prompt] .tag'), `${size} characters`);
      assert.equal(await text('[data-packs]'), 'Compliance packs: no rule for journeys');
      assert.match(await text('#leaves'), /What you copy leaves SIA/);
      sender.plan(answered(answerTo('PLAN')), answered(answerTo('UJ-01')));
      await byModel();
      assert.match(await receivers(), /^Model ?Claude/);
      await press('[data-send]');
      await isRead();
      assert.equal((await pair())[1], false);
      await press('[data-save=update]');
      await atJourney('UJ-01');
      await press('[data-send]');
      await isRead();
      assert.deepEqual(
        calls().map(({ prompt_name: name }) => name),
        ['journeys/PLAN', 'journeys/UJ-01'],
      );
    },
  ],
  [
    'RULE-DIS-02, RULE-DIS-46, BR-DIS-16, S11-4, S11-5: a role that only reads, no active run, an inactive run, an archived project and an installation without the template show everything and change nothing',
    async (t) => {
      const place = await site(t, { id: paul, drafted: ['PLAN', 'UJ-01'] });
      const { read, text, texts, has, goOn, openJourney, again, pair, written, sentTo } = place;
      const { deactivateRun, activateRun, step } = place;
      const open =
        "[...document.querySelectorAll('#view input, #view textarea')].filter((one) => !one.readOnly).length + document.querySelectorAll('#view button:not([disabled])').length";
      const isReadOnly = async () => {
        assert.equal(await read(open), 0);
        assert.equal((await pair())[1], true);
        assert.equal(await has('#prompt'), false);
      };
      assert.equal(await has('[data-next]'), false);
      assert.notEqual(await text('[data-why]'), undefined);
      assert.deepEqual(await texts('[data-journey] td:first-child'), ['UJ-01', 'UJ-02']);
      await openJourney('UJ-01');
      await isReadOnly();
      assert.equal((await written()).trim(), firstText().trim());
      await openJourney('UJ-02');
      assert.equal(await text('[data-instead] h2'), 'This chunk has no text yet');
      deactivateRun('RUN-002');
      await goOn(`${PROJECT}/journeys`, OVERVIEW);
      assert.equal(await text('.state h2'), 'No run is active');
      await goOn(JOURNEYS, OVERVIEW);
      assert.match(await text('[data-notices]'), /^No run is active\..*Go to the runs$/);
      await openJourney('PLAN');
      assert.match(await text('[data-notices]'), /^No run is active\./);
      await isReadOnly();
      activateRun('RUN-001');
      await again('PLAN');
      assert.match(await text('[data-notices]'), /^This run is not active\./);
      step('archive');
      await again('PLAN');
      assert.match(await text('[data-notices]'), /^This project is archived\./);
      await isReadOnly();
      assert.deepEqual(await sentTo('/prompt', 'GET'), []);

      const templates = library.templates.filter(({ id }) => id !== 'journeys');
      const earlier = await site(t, { at: 'PLAN', earlierLibrary: { ...library, version: 3, templates } });
      assert.match(await earlier.text('#view'), /platform admin/);
      assert.deepEqual([await earlier.has('#prompt'), (await earlier.pair())[1]], [false, true]);
      await earlier.goOn(JOURNEYS, OVERVIEW);
      assert.equal(await earlier.has('[data-next]'), false);
    },
  ],
  [
    'S11-5, S03-8, S05-6: loading, load error and trying again, a run, a journey and an address that are not there, and script text is shown as text',
    async (t) => {
      const SCRIPT = '<img src=x onerror=alert(1)>';
      const place = await site(t, {
        drafted: ['PLAN'],
        async before({ draftAs, answersAs }) {
          await draftAs(rajesh, 'UJ-01', {
            text: firstText({ goal: SCRIPT, fields: [[SCRIPT, 'Text', 'No', 'The person']] }),
            open: [['2', SCRIPT, SCRIPT]],
          });
          await answersAs(rajesh, 'UJ-01', [[SCRIPT, SCRIPT]]);
        },
      });
      const { goOn, rule, goTo, isHeld, titled, read, release, ready, until, click, text, has, noRules } = place;
      const { openJourney, written, readAnswer, problems } = place;
      assert.ok((await text('[data-summary="SCR-01"]')).includes(SCRIPT));
      assert.ok((await text('[data-question=OQ-001]')).includes(SCRIPT));
      assert.equal(await has('img'), false);
      await openJourney('UJ-01');
      assert.ok((await written()).includes(SCRIPT));
      assert.ok((await text('[data-card=answered]')).includes(SCRIPT));
      await readAnswer(answerTo('UJ-01', [question('1', SCRIPT, SCRIPT, SCRIPT)], firstText({ goal: SCRIPT })));
      assert.equal(await has('img'), false);
      await place.reload('UJ-01: Apply for leave');
      await click('[data-discard]');
      assert.deepEqual(problems, []);

      for (const [index, [hash, title, part]] of [
        [JOURNEYS, OVERVIEW, '/journeys$'],
        [`${JOURNEYS}/PLAN`, PLAN_TITLE, '/journeys/PLAN$'],
      ].entries()) {
        await goOn(`${PROJECT}/runs`, 'Runs');
        await rule('hold', 'GET', part);
        await goTo(hash);
        await isHeld(index + 1);
        await titled(title === PLAN_TITLE ? 'Plan' : title);
        assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
        await release(index);
        await titled(title);
        await ready();
        await goOn(`${PROJECT}/runs`, 'Runs');
        await rule('fail', 'GET', part);
        await goTo(hash);
        await until(
          "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
        );
        await click('[data-again]');
        await titled(title);
        await ready();
        await noRules();
      }
      await goOn(`${PROJECT}/runs/RUN-009/journeys`, 'Run not found');
      await goOn(`${PROJECT}/runs/RUN-009/journeys/PLAN`, 'Run not found');
      await goOn('#/projects/OCP/runs/RUN-001/journeys/UJ-01', 'Run not found');
      await goOn(`${JOURNEYS}/UJ-09`, 'UJ-09 is not in the plan');
      assert.match(await text('.state a'), /^Back to journeys and screens$/);
      await goOn(`${JOURNEYS}/UJ-1`, 'Page not found');
      await goOn('#/projects/NOPE/journeys', 'Project not found');
    },
  ],
  [
    'RUN-04, DIS-07: on the page of the run each chunk leads to its page, and the document can be read as a whole',
    async (t) => {
      const place = await site(t, { drafted: ['PLAN', 'UJ-01'] });
      const { goOn, inPage, press, text } = place;
      await goOn(`${PROJECT}/runs/RUN-002`, 'RUN-002');
      assert.deepEqual(await inPage(`[data-document="${DOCUMENT}"] .chunk`, HREF), [
        `${JOURNEYS}/PLAN`,
        `${JOURNEYS}/UJ-01`,
        `${JOURNEYS}/UJ-02`,
      ]);
      await goOn(JOURNEYS, OVERVIEW);
      await press('[data-card=plan] h2 a');
      await place.titled('Journeys and screens');
      await place.ready();
      assert.match(await text('#view'), /UJ-01.*NT-0001/);
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields in every state, wide and on a phone, light and dark',
    async (t) => {
      const long = 'W'.repeat(190);
      const place = await site(t, {
        drafted: ['PLAN'],
        async before({ draftAs, answersAs }) {
          await draftAs(rajesh, 'UJ-01', {
            text: firstText({ goal: long, fields: [[long, long, 'No', long]] }),
            open: [['2', long, long]],
          });
          await answersAs(rajesh, 'UJ-01', [[long, long]]);
        },
      });
      const { lookAt, read, openJourney, readAnswer, openIn, key, noDialog, press, agree, goOn, type, until } = place;
      const { draftAs, reload, deactivateRun, inDialog, click } = place;
      await read("for (const one of document.querySelectorAll('details')) one.open = true");
      await lookAt('the overview');
      await openJourney('UJ-01');
      await read("for (const one of document.querySelectorAll('details')) one.open = true");
      await lookAt('a journey with answers');
      await openIn('[data-change-answer="0"]', 'Change the answer');
      await lookAt('changing an answer');
      await key('Escape');
      await noDialog();
      await readAnswer(answerTo('UJ-01', [question('1', long, long, long)]));
      await lookAt('checks and questions');
      await readAnswer('Half');
      await lookAt('a blocking problem');
      await type('text', long);
      await draftAs(rajesh, 'UJ-01', { text: firstText({ goal: 'Of Rajesh' }) });
      await reload('UJ-01: Apply for leave');
      await until("document.querySelector('[data-conflict]') !== null");
      await lookAt('a conflict');
      await click('[data-use-saved]');
      await openJourney('PLAN');
      await readAnswer(
        answerTo(
          'PLAN',
          [],
          planText(
            [UJ2],
            [
              ['NT-0001', long],
              ['NT-0003', 'Later'],
            ],
          ),
        ),
      );
      await lookAt('what saving the plan changes');
      await press('[data-save=update]');
      await inDialog('Save the plan without them?');
      await lookAt('a journey leaves');
      await key('Escape');
      await noDialog();
      await reload(PLAN_TITLE);
      await click('[data-discard]');
      await agree(business(long, { action: 'replace', of: 'NT-0001' }));
      await openJourney('UJ-01');
      await lookAt('the plan comes first');
      deactivateRun('RUN-002');
      await goOn(JOURNEYS, OVERVIEW);
      await lookAt('no active run');
      await openJourney('UJ-02');
      await lookAt('no text and no prompt');
      await goOn(`${JOURNEYS}/UJ-09`, 'UJ-09 is not in the plan');
      await lookAt('a journey that is not in the plan');
    },
  ],
];

const run = { siteOf: site };
/** name: Edge or Chrome. */
export const runTests = (name) =>
  browserTests(name, [...tests, ...journeyUnsavedPageTests(run), ...packPageTests(run)], (parts) => {
    ({ browser, pages } = parts);
  });
