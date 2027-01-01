// The pages of the expectations in a real browser, with the real modules of SIA. One file for each browser uses it. This file has
// the list, saving and its states. What waits for an answer is in card-pages.mjs, the translation in translate-pages.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { cardPageTests } from './card-pages.mjs';
import {
  answerWith,
  business,
  EXPECTATIONS,
  item,
  MEERA,
  PROJECT,
  question,
  SDC,
  siteOf,
  TITLE,
  TRANSLATE,
} from './site.mjs';
import { translatePageTests } from './translate-pages.mjs';

const { rajesh, paul, elena } = PEOPLE;
let browser;
let pages;
const site = (t, given) => siteOf(t, { browser, pages, ...given });
const PHONE = 'I want to approve on my phone.';
const WEEK = 'I want to see who is away.';

const tests = [
  [
    'DIS-01, BR-DIS-01, RULE-DIS-01, BR-DIS-17: with the keyboard from the menu to the first saved wishes, with the words and the names as they were typed',
    async (t) => {
      const place = await site(t, { part: '', title: 'Runs' });
      const { size, read, key, titled, ready, until, text, texts, type, press, said, rows, isFocused } = place;
      const { pair, entryNow, expectationsNow, add, typedIn, openIn, confirm, noDialog, stored, problems } = place;
      await size(1280);
      const ENTRY = `.side a[href="${PROJECT}/expectations"]`;
      assert.deepEqual(await texts('.side ul a .t').then((all) => all.slice(2, 4)), ['Vision canvas', TITLE]);
      await read(`document.querySelector('${ENTRY}').focus()`);
      await key('Enter');
      await titled(TITLE);
      await ready();
      await until(`location.hash === '${EXPECTATIONS}'`);
      assert.deepEqual(await texts('.side [aria-current] .t'), [TITLE]);
      assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, TITLE]);
      assert.equal(await text('.state h2'), 'No expectations yet');
      assert.deepEqual(await texts('.state button'), ['Add an expectation']);
      await press('[data-first]');
      await isFocused('[name=wish]');
      assert.equal(await typedIn('raised'), 'Tom Berg'); // the one who types
      assert.deepEqual(await pair(), ['Nothing has changed.', true]);
      await press('[data-add]');
      await until("document.querySelector('#wish-hint').className === 'fail'");
      await add(`  ${PHONE}\nAnd sign there, too.`, MEERA);
      await isFocused('[name=wish]');
      assert.deepEqual([await typedIn('wish'), await typedIn('raised')], ['', 'Tom Berg']);
      assert.deepEqual(await pair(), ['Saving starts r0.1.', false]);
      // What stands in the fields is saved too, without "Add".
      await type('wish', WEEK);
      await press('[data-save=update]');
      await said('Expectations saved in r0.1.');
      await isFocused('#list');
      const first = await entryNow('EXP-001');
      assert.equal(first.text.trim(), `${PHONE}\nAnd sign there, too.`);
      assert.deepEqual([first.raised_by, (await entryNow('EXP-002')).raised_by], [MEERA, 'Tom Berg']);
      assert.deepEqual(await rows(), [
        ['EXP-001', `${PHONE} And sign there, too.`, MEERA, 'Nothing yet', '✎Draft'],
        ['EXP-002', WEEK, 'Tom Berg', 'Nothing yet', '✎Draft'],
      ]);
      assert.deepEqual(await stored(), []);

      // Changing, removing and keeping are one save, here as a revision (RULE-DIS-03: only while it is a draft).
      await openIn('[data-change="EXP-001"]', 'Change EXP-001');
      await type('words', ' ');
      await confirm();
      await until("document.querySelector('#words-hint').className === 'fail'");
      await type('words', 'I want to approve on a phone.');
      await confirm();
      await noDialog();
      await isFocused('[data-change="EXP-001"]');
      await press('[data-remove="EXP-002"]');
      await isFocused('[data-keep="EXP-002"]');
      assert.match((await rows())[1][1], /Not saved yet$/);
      await press('[data-keep="EXP-002"]');
      await press('[data-remove="EXP-002"]');
      assert.equal((await pair())[0], 'Save updates r0.1. Save as revision keeps r0.1 and starts r0.2.');
      await press('[data-save=revision]');
      await said('Expectations saved in r0.2.');
      const { data } = await expectationsNow();
      assert.deepEqual(
        data.expectations.map(({ id, text: words }) => [id, words]),
        [['EXP-001', 'I want to approve on a phone.']],
      );
      assert.equal(data.revision, 'r0.2');
      assert.match(await text('[data-translate]'), /^1 expectation is not translated yet\./);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-DIS-02, S11-6, S03-5: what was typed comes back after a reload, a lost answer saves nothing twice, and a failed save loses nothing',
    async (t) => {
      const place = await site(t, { before: ({ expectAs }) => expectAs(rajesh, { added: [[PHONE]] }) });
      const { add, type, reload, text, rows, typedIn, rule, press, until, sentTo, expectationsNow, stored } = place;
      const { openIn, goTo, inDialog, key, noDialog, said, says, noRules, has } = place;
      await add('The second', MEERA);
      await type('wish', 'The third');
      await reload(TITLE);
      assert.match(await text('[data-back]'), /is back\. It is not saved yet: 2 new expectations\. ?Discard$/);
      assert.equal((await rows())[0][1], 'The second');
      assert.equal(await typedIn('wish'), 'The third');
      // Also what stands in the dialog of a saved one, before "Change" was pressed.
      await openIn('[data-change="EXP-001"]', 'Change EXP-001');
      await type('words', 'Half a change');
      await type('by', MEERA);
      await reload(TITLE);
      await openIn('[data-change="EXP-001"]', 'Change EXP-001');
      assert.deepEqual([await typedIn('words'), await typedIn('by')], ['Half a change', MEERA]);
      await key('Escape');
      await noDialog();
      assert.equal((await rows())[1][1], PHONE);
      // Leaving asks.
      await goTo(`${PROJECT}/runs`);
      await inDialog('Leave without saving?');
      await key('Escape');
      await noDialog();

      await rule('fail', 'POST', '/expectations$');
      await press('[data-save=update]');
      await says('[data-notice]', 'The server did not answer.');
      assert.match(await text('[data-notice]'), /What you typed is still on this page\.$/);
      assert.equal((await expectationsNow()).data.expectations.length, 1);
      await noRules();
      await rule('lose', 'POST', '/expectations$');
      await press('[data-save=update]');
      await until(
        "window.rules.every(({ left }) => left === 0) && document.querySelector('[data-notice] .note') !== null",
      );
      // The server has it. Something typed after that is not lost, and nothing is there twice.
      await type('wish', 'The fourth');
      await press('[data-save=update]');
      await until("document.querySelectorAll('[data-entry]').length >= 3");
      await says('[data-notice]', 'Your text was saved already, before your last changes.');
      await press('[data-save=update]');
      await said('Expectations saved in r0.1.');
      const { data } = await expectationsNow();
      assert.deepEqual(
        data.expectations.map((one) => one.text),
        [PHONE, 'The second', 'The third', 'The fourth'],
      );
      const keys = (await sentTo('/expectations', 'POST')).map((one) => one.key);
      assert.equal(new Set(keys).size, 2); // the same one until the server had answered
      assert.deepEqual(await stored(), []);

      // A text in a dialog comes back in the same one, and nobody is asked about it.
      await place.translateAs(rajesh, [
        item('EXP-001', 'You approve on a phone.', business('Approve on a phone.')),
        ...['EXP-002', 'EXP-003', 'EXP-004'].map((id) => item(id, 'x', business(`For ${id}`))),
      ]);
      await reload(TITLE);
      await openIn('[data-explain="EXP-001"]', 'What did you mean?');
      await type('explanation', 'Only on my own phone');
      await reload(TITLE);
      assert.match(await text('[data-back]'), /You typed it in a dialog/);
      await openIn('[data-explain="EXP-001"]', 'What did you mean?');
      assert.equal(await typedIn('explanation'), 'Only on my own phone');
      await key('Escape');
      await noDialog();
      assert.deepEqual(await stored(), []);
      await reload(TITLE);
      assert.equal(await has('[data-back]'), false);
    },
  ],
  [
    'RULE-DIS-05, RULE-DIS-03: a conflict names only the entries that differ, the person chooses, and a text whose place is gone becomes a new wish',
    async (t) => {
      const place = await site(t, {
        before: ({ expectAs }) => expectAs(rajesh, { added: [[PHONE], [WEEK], ['The third']] }),
      });
      const { openIn, type, confirm, noDialog, press, until, text, texts, expectAs, expectationsNow, said } = place;
      const { add, translateAs, has, inPage, pair } = place;
      const change = async (id, words) => {
        await openIn(`[data-change="${id}"]`, `Change ${id}`);
        await type('words', words);
        await confirm();
        await noDialog();
      };
      const isConflict = () => until("document.querySelector('[data-conflict]') !== null");
      await change('EXP-001', 'Mine');
      await change('EXP-002', 'Mine too');
      await add('A new one');
      await expectAs(rajesh, { changed: { 'EXP-001': ['Of Rajesh'] } });
      await press('[data-save=update]');
      await isConflict();
      assert.match(await text('[data-conflict] .note'), /^Rajesh V changed EXP-001.* Your text is still here\.$/);
      assert.deepEqual(await texts('[data-differs] td > div'), ['Of Rajesh', 'Mine']);
      assert.equal(await has('[data-save]'), false);
      assert.deepEqual(
        (await expectationsNow()).data.expectations.map((one) => one.text),
        ['Of Rajesh', WEEK, 'The third'],
      ); // all of it or nothing
      await press('[data-keep-mine]');
      assert.equal((await pair())[1], false);
      // Meanwhile both are translated, so their words cannot change any more.
      const all = ['EXP-001', 'EXP-002', 'EXP-003'];
      await translateAs(
        rajesh,
        all.map((id) => item(id, 'x', business(`For ${id}`))),
      );
      await press('[data-save=update]');
      await isConflict();
      assert.deepEqual(await inPage('[data-differs]', 'one.dataset.differs'), ['EXP-001', 'EXP-002']);
      assert.match(await text('[data-becomes-new]'), /it becomes a new expectation\.$/);
      await press('[data-keep-mine]');
      await press('[data-save=update]');
      await said('Expectations saved in r0.1.');
      const { data } = await expectationsNow();
      const saved = Object.fromEntries(data.expectations.map((one) => [one.id, one.text]));
      assert.deepEqual([saved['EXP-001'], saved['EXP-002']], ['Of Rajesh', WEEK]);
      assert.deepEqual(Object.values(saved).slice(-3).sort(), ['A new one', 'Mine', 'Mine too']);
      // RULE-DIS-03: nobody can change or remove them, and the page offers neither.
      assert.equal(await has('[data-change="EXP-001"], [data-remove="EXP-001"]'), false);

      // "Use the saved version" gives up only what differs.
      const [fourth] = data.expectations.filter(({ status }) => status === 'draft').map(({ id }) => id);
      await change(fourth, 'Mine again');
      await add('Another new one');
      await expectAs(rajesh, { removed: [fourth] });
      await press('[data-save=update]');
      await isConflict();
      await press('[data-use-saved]');
      assert.match(await text('[data-list]'), /Another new one/);
      await press('[data-save=update]');
      await said('Expectations saved in r0.1.');
    },
  ],
  [
    'BR-DIS-15, RULE-DIS-06: the newest earlier run is taken over after a question, once, and the offer ends with the first save',
    async (t) => {
      // Made in RUN-002, and the page is that of the run after it.
      const place = await site(t, {
        part: `${PROJECT}/runs/RUN-003/expectations`,
        async before({ confirmedOne, startRun }) {
          await confirmedOne();
          startRun('Attempt 3');
        },
      });
      const { texts, text, openIn, rule, confirm, noticed, said, rows, sentTo, expectationsNow, has, cards } = place;
      assert.deepEqual(await texts('.state button'), ['Add an expectation', 'Take over the expectations of RUN-002']);
      const before = (await expectationsNow('RUN-002')).data;
      await openIn('[data-take-over]', 'Take over the expectations of RUN-002?');
      assert.match(await text('dialog p'), /^1 expectation and 1 requirement are copied, with who confirmed them\./);
      await rule('lose', 'POST', 'take-over');
      await confirm();
      await noticed('The server did not answer.');
      await confirm();
      await said('Expectations of RUN-002 taken over.');
      const sent = await sentTo('take-over', 'POST');
      assert.deepEqual([sent.length, new Set(sent.map(({ key }) => key)).size], [2, 1]);
      assert.deepEqual(await rows(), [
        ['EXP-001', 'I want to ask for days off without paper.', 'Tom Berg', 'NT-0001 Confirmed', '✓Confirmed'],
      ]);
      assert.deepEqual([await cards(), await has('[data-take-over]')], [[], false]); // nobody confirms twice
      const { data } = await expectationsNow('RUN-003');
      assert.equal(data.expectations[0].requirements[0].requirement.confirmed.by, 'Rajesh V');
      assert.deepEqual((await expectationsNow('RUN-002')).data.expectations, before.expectations);
    },
  ],
  [
    'RULE-DIS-02, RULE-DIS-46, BR-DIS-16, S11-4: a role that only reads, an inactive run, no active run and an archived project show everything and change nothing',
    async (t) => {
      const place = await site(t, {
        id: paul,
        async before({ confirmedOne, expectAs, translateAs }) {
          await confirmedOne();
          await expectAs(rajesh, { added: [[PHONE], [WEEK]] });
          await translateAs(
            rajesh,
            [item('EXP-002', 'You approve on a phone.', business('Approve on a phone.')), item('EXP-003', 'x')],
            [question('EXP-003', 'Who may see it?')],
          );
        },
      });
      const { text, texts, has, cards, goOn, rows, read } = place;
      const ACTS =
        "[...document.querySelectorAll('#view button:not([data-card]):not([data-turn])')].filter((one) => !one.disabled).map((one) => one.textContent)";
      const isReadOnly = async (what) => {
        assert.deepEqual(await read(ACTS), [], what);
        assert.deepEqual([await cards(), (await rows()).length], [['EXP-002'], 3], what);
        assert.equal(await has('[data-translate], [name=wish]'), false, what);
      };
      await isReadOnly('a reader');
      const why = await text('#why');
      assert.match(why, /[Aa]sk|can write/);
      assert.deepEqual(await texts('[data-notices]'), []);
      await goOn(`${EXPECTATIONS}/translate`, TRANSLATE);
      assert.equal(await text('.state h2'), 'Nothing can be translated now');
      assert.equal(await has('#prompt'), false);

      const tom = await site(t, {
        async before({ confirmedOne, expectAs, translateAs }) {
          await confirmedOne();
          await expectAs(rajesh, { added: [[PHONE], [WEEK]] });
          await translateAs(
            rajesh,
            [item('EXP-002', 'x', business('Approve on a phone.')), item('EXP-003', 'x')],
            [question('EXP-003', 'Who may see it?')],
          );
        },
      });
      await tom.type('wish', 'Typed while it was active');
      tom.deactivateRun('RUN-002');
      await tom.look();
      await tom.until("document.querySelector('[data-notices]') !== null");
      assert.match(await tom.text('[data-notices]'), /^No run is active\./);
      const [words, isOff] = await tom.pair();
      assert.equal(isOff, true);
      assert.match(words, /can be saved once saving is possible again\.$/);
      await tom.goOn(`${PROJECT}/expectations`, TITLE); // nobody is asked, because the text is kept
      assert.equal(await tom.text('.state h2'), 'No run is active');
      await tom.goOn(EXPECTATIONS, TITLE);
      assert.equal(await tom.typedIn('wish'), 'Typed while it was active');
      assert.deepEqual(await tom.cards(), ['EXP-002']);
      assert.equal(await tom.has('[data-yes], [data-explain], [data-word]'), false);
      await tom.goOn(`${EXPECTATIONS}/translate`, TRANSLATE);
      assert.equal(await tom.text('.state h2'), 'Nothing can be translated now');
      tom.activateRun('RUN-001');
      await tom.goOn(EXPECTATIONS, TITLE);
      assert.match(await tom.text('[data-notices]'), /^This run is not active\./);
      tom.step('archive');
      await tom.goOn(`${PROJECT}/runs`, 'Runs');
      await tom.goOn(EXPECTATIONS, TITLE);
      assert.match(await tom.text('[data-notices]'), /^This project is archived\./);
    },
  ],
  [
    'BR-DIS-01, S03-7: a long list has 50 entries on a page and a filter for the status, and one save takes 40 new ones',
    async (t) => {
      const wishes = (from, count) => Array.from({ length: count }, (_, index) => [`Wish ${from + index}`]);
      const place = await site(t, {
        async before({ confirmedOne, expectAs }) {
          await confirmedOne();
          await expectAs(rajesh, { added: wishes(2, 40) });
          await expectAs(rajesh, { added: wishes(42, 19) });
        },
      });
      const { rows, text, press, select, isFocused, inPage, isOff, until, type, read, said, expectationsNow } = place;
      assert.deepEqual([(await rows()).length, await text('[data-range]')], [50, '1 to 50 of 60']);
      assert.equal(await isOff('[data-turn="-1"]'), true);
      await press('[data-turn="1"]');
      assert.deepEqual([(await rows()).length, await text('[data-range]')], [10, '51 to 60 of 60']);
      assert.deepEqual(await inPage('#filter option', 'one.textContent'), [
        'All, 60',
        'To confirm, 0',
        'Draft, 59',
        'Confirmed, 1',
        'Declined, 0',
      ]);
      await select('filter', 'confirmed');
      await isFocused('#filter');
      assert.deepEqual(
        (await rows()).map(([id]) => id),
        ['EXP-001'],
      );
      await select('filter', 'declined');
      assert.equal(await text('[data-none]'), 'None with this status.');
      await select('filter', '');
      for (let number = 1; number <= 40; number += 1) {
        await type('wish', `New ${number}`);
        await read("document.querySelector('[data-add]').click()");
      }
      await type('wish', 'One too many');
      await press('[data-add]');
      await said('Save first. One save takes up to 40.');
      await press('[data-save=update]');
      await said('Expectations saved in r0.1.');
      assert.equal(await place.typedIn('wish'), 'One too many'); // it waits for the next save
      await until("document.querySelector('[data-range]').textContent.endsWith('of 100')");
      assert.equal((await expectationsNow()).data.expectations.length, 100);
    },
  ],
  [
    'S11-5, S03-8, S05-6: loading, load error and trying again, a run that does not exist, and script text is shown as text',
    async (t) => {
      const SCRIPT = '<img src=x onerror=alert(1)> & "Co"';
      const place = await site(t, {
        async before({ expectAs, translateAs, confirmedOne }) {
          await confirmedOne();
          await expectAs(rajesh, { added: [[SCRIPT, SCRIPT], ['The next']] });
          await translateAs(
            rajesh,
            [item('EXP-002', SCRIPT, business(SCRIPT)), item('EXP-003', SCRIPT)],
            [question('EXP-003', SCRIPT)],
          );
          await expectAs(rajesh, { added: [[SCRIPT]] });
        },
      });
      const { goOn, rule, goTo, isHeld, titled, read, release, ready, until, click, text, has, noRules } = place;
      const { card, problems, openIn, key, noDialog } = place;
      assert.ok((await card('EXP-002')).includes(SCRIPT));
      assert.equal(await has('#view img'), false);
      await openIn('[data-yes="EXP-002"]', 'Confirm EXP-002?');
      assert.equal(await place.typedIn('behalf'), SCRIPT);
      await key('Escape');
      await noDialog();
      await goOn(`${EXPECTATIONS}/translate`, TRANSLATE);
      assert.ok((await text('[data-card=names]')).includes(SCRIPT));
      assert.equal(await has('img'), false);
      assert.deepEqual(problems, []);

      for (const [index, [hash, title]] of [
        [EXPECTATIONS, TITLE],
        [`${EXPECTATIONS}/translate`, TRANSLATE],
      ].entries()) {
        await goOn(`${PROJECT}/runs`, 'Runs');
        await rule('hold', 'GET', '/expectations\\?');
        await goTo(hash);
        await isHeld(index + 1);
        await titled(title);
        assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
        await release(index);
        await ready();
        await goOn(`${PROJECT}/runs`, 'Runs');
        await rule('fail', 'GET', '/expectations\\?');
        await goTo(hash);
        await until(
          "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
        );
        await click('[data-again]');
        await until("document.querySelector('.note.bad') === null");
        await ready();
        await noRules();
      }
      for (const hash of [
        `${PROJECT}/runs/RUN-009/expectations`,
        '#/projects/OCP/runs/RUN-001/expectations/translate',
      ]) {
        await goOn(hash, 'Run not found');
        assert.equal(await text('.state a'), 'Go to the runs');
      }
      await goOn('#/projects/NOPE/expectations', 'Project not found');
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields in every state, wide and on a phone, light and dark',
    async (t) => {
      const long = 'W'.repeat(190);
      const place = await site(t, {
        id: elena,
        async before({ confirmedOne, expectAs, translateAs, confirmAs }) {
          await confirmedOne();
          await expectAs(rajesh, { added: [['On a phone']] });
          await translateAs(rajesh, [item('EXP-002', 'x', business('Approve on a phone.'))]);
          await confirmAs(rajesh, 'EXP-002');
          const wishes = [[long, 'W'.repeat(80)], ['Without phone'], ['Swap days'], ['Who is away?'], ['Next']];
          await expectAs(rajesh, { added: wishes });
          await translateAs(
            rajesh,
            [
              item('EXP-003', long, business(long, { action: 'replace', of: 'NT-0001' })),
              item('EXP-004', 'Not any more.', { action: 'end', of: 'NT-0002' }),
              item('EXP-005', 'You swap days.', business('Swap days.', { belongs_to: 'new' })),
              item('EXP-006', 'x'),
              item('EXP-007', 'The same.', { action: 'same', of: 'NT-0001' }),
            ],
            [question('EXP-006', long)],
          );
          await expectAs(rajesh, { added: [[long]] });
        },
      });
      const { lookAt, openIn, key, noDialog, press, goOn, until, expectAs, add, readAnswer } = place;
      await lookAt('cards and list');
      for (const [selector, title] of [
        ['[data-yes="EXP-003"]', 'Confirm EXP-003?'],
        ['[data-explain="EXP-003"]', 'What did you mean?'],
        ['[data-word]', 'Wording of'],
        ['[data-decline]', 'Decline'],
        ['[data-confirm-feature]', 'Confirm the new feature'],
        ['[data-answer="EXP-006"]', 'A question about EXP-006'],
        ['[data-change="EXP-008"]', 'Change EXP-008'],
      ]) {
        await openIn(selector, title);
        await lookAt(title);
        await key('Escape');
        await noDialog();
      }
      await add(long, 'Somebody');
      await press('[data-remove="EXP-008"]');
      await lookAt('something typed');
      await expectAs(rajesh, { changed: { 'EXP-008': [`${long}2`] } });
      await press('[data-save=update]');
      await until("document.querySelector('[data-conflict]') !== null");
      await lookAt('a conflict');
      await press('[data-keep-mine]');
      await press('[data-keep="EXP-008"]');
      await press('[data-save=update]');
      await place.said('Expectations saved in r0.1.');
      await goOn(`${EXPECTATIONS}/translate`, TRANSLATE);
      await place.read("document.querySelector('[data-card=prompt] details').open = true");
      await lookAt('the prompt');
      await readAnswer(
        answerWith(
          [item('EXP-008', long, business(long)), item('EXP-009', 'x')],
          [question('EXP-009', long, long, long)],
        ),
      );
      await lookAt('what came back');
      await readAnswer('Half');
      await lookAt('a blocking problem');
    },
  ],
];

const run = { siteOf: site };
/** name: Edge or Chrome. */
export const runTests = (name) =>
  browserTests(name, [...tests, ...cardPageTests(run), ...translatePageTests(run)], (parts) => {
    ({ browser, pages } = parts);
  });
