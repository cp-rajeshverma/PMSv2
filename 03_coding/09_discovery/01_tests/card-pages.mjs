// "Is this what you meant?" in a real browser: confirming, correcting, changes side by side, and new features. pages.mjs runs these
// tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { business, item, MEERA, PROJECT, question, TITLE, technical } from './site.mjs';

const { rajesh, elena } = PEOPLE;
const LEAVE = 'An employee can apply for leave.';
const HALF = 'An employee can apply for leave, also for half a day.';

export const cardPageTests = ({ siteOf }) => [
  [
    'BR-DIS-04, RULE-DIS-08, RULE-DIS-11, RULE-DIS-15: everything of a card is confirmed on behalf of who asked, with the keyboard, and the next card follows',
    async (t) => {
      const place = await siteOf(t, {
        async before({ confirmedOne, expectAs, translateAs }) {
          await confirmedOne();
          await expectAs(rajesh, {
            added: [['Papers on the server, please.\nAnd on the phone.'], ['No paper!', 'Paul Weber']],
          });
          await translateAs(rajesh, [
            item(
              'EXP-002',
              'You read everything on the phone, and the files are on the server.',
              business('People read papers on a phone.', { belongs_to: 'application' }),
              technical('Folders are on the server.'),
            ),
            item('EXP-003', 'You want leave without paper.', { action: 'same', of: 'NT-0001' }),
          ]);
        },
      });
      const { cards, card, text, texts, buttonsIn, openIn, typedIn, confirm, said, isFocused, entryNow, until } = place;
      const { read, problems, rows, press, key, noDialog, type, requirementNow } = place;
      assert.deepEqual(await cards(), ['EXP-002', 'EXP-003']);
      assert.equal(await text('#waiting'), 'Answers needed: 2');
      // Above the list, because somebody is waiting for an answer.
      assert.equal(
        await read(
          "document.querySelector('[data-waiting]').compareDocumentPosition(document.querySelector('#list')) === Node.DOCUMENT_POSITION_FOLLOWING",
        ),
        true,
      );
      const first = await card('EXP-002');
      assert.ok(first.includes(`${MEERA} said:`) && first.includes('Papers on the server, please. And on the phone.'));
      assert.match(await text('[data-waiting="EXP-002"] [data-understood]'), /^You read everything on the phone/);
      assert.deepEqual(await texts('[data-waiting="EXP-002"] .tag'), ['Business', 'Whole application', 'Technical']);
      assert.match(
        await card('EXP-003'),
        /Already covered by NT-0001\. An employee can apply for leave\. ?Confirming only connects the two\./,
      );
      assert.deepEqual(await buttonsIn('[data-waiting="EXP-003"]'), [
        'Yes, confirm EXP-003',
        'No, explain it again: EXP-003',
      ]);

      // From the list to the card.
      await press('[data-list] [data-card="EXP-003"]');
      await isFocused('#card-EXP-003');

      await openIn('[data-yes="EXP-002"]', 'Confirm EXP-002?');
      assert.deepEqual(await texts('dialog .mono'), ['NT-0002', 'T-0001']);
      assert.equal(await typedIn('behalf'), MEERA);
      await key('Enter');
      await said('EXP-002 confirmed.');
      await noDialog();
      await isFocused('#card-EXP-003');
      const { confirmed } = (await requirementNow('T-0001')).requirement;
      assert.deepEqual([confirmed.by, confirmed.role, confirmed.on_behalf_of], ['Tom Berg', 'Team member', MEERA]);
      // For oneself: the field is emptied.
      await openIn('[data-yes="EXP-003"]', 'Confirm EXP-003?');
      assert.match(await text('dialog'), /NT-0001 is only connected with this expectation\./);
      await type('behalf', ' ');
      await confirm();
      await said('EXP-003 confirmed.');
      await noDialog();
      await isFocused('#list');
      await until("document.querySelector('#waiting') === null");
      const { requirements } = await entryNow('EXP-003');
      assert.deepEqual([requirements[0].relation, requirements[0].waits], ['covers', false]);
      assert.deepEqual(
        (await rows()).map(([id, , , became, status]) => [id, became, status]),
        [
          ['EXP-001', 'NT-0001 Confirmed', '✓Confirmed'],
          ['EXP-002', 'NT-0002 ConfirmedT-0001 Confirmed', '✓Confirmed'],
          ['EXP-003', 'Covered by NT-0001', '✓Confirmed'],
        ],
      );
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-DIS-04, RULE-DIS-17, RULE-DIS-05: another wording by hand, an explanation in own words, and a colleague who was faster',
    async (t) => {
      const place = await siteOf(t, {
        async before({ expectAs, translateAs }) {
          await expectAs(rajesh, { added: [['On my phone.'], ['Who is away?'], ['Swap days.']] });
          await translateAs(
            rajesh,
            [
              item('EXP-001', 'You approve on a phone.', business('Approve on a phone.')),
              item('EXP-002', 'You see who is away.', business('Show who is away.')),
              item('EXP-003', 'x'),
            ],
            [question('EXP-003', 'With whom?')],
          );
        },
      });
      const { openIn, type, typedIn, confirm, said, noDialog, isFocused, card, cards, rows, until, text, wordAs } =
        place;
      const { confirmAs, says, entryNow, key, requirementNow, has } = place;
      await openIn('[data-word="NT-0001"]', 'Wording of NT-0001');
      assert.equal(await typedIn('wording'), 'Approve on a phone.');
      await type('wording', 'x'.repeat(501));
      await confirm();
      await until("document.querySelector('#wording-hint').className === 'fail'");
      await type('wording', 'A manager approves on a phone.');
      // Somebody else corrects it in the same moment. The own text stays, and can be sent once more.
      await wordAs(rajesh, 'NT-0001', 'Approve on every phone.');
      await confirm();
      await says('dialog [data-notice]', 'Your text is still here. Send it again if it still fits.');
      assert.match(await text('dialog [data-notice]'), /Rajesh V/);
      assert.equal(await text('dialog [data-now]'), 'Saved now: Approve on every phone.'); // what the own text replaces
      await confirm();
      await said('NT-0001 changed. It still has to be confirmed.');
      await noDialog();
      await isFocused('[data-word="NT-0001"]');
      assert.match(await card('EXP-001'), /A manager approves on a phone\./);

      await openIn('[data-explain="EXP-001"]', 'What did you mean?');
      assert.match(await text('#explanation-hint'), /^What waits to be confirmed is dropped: NT-0001\./);
      await confirm();
      await until("document.querySelector('#explanation-hint').className === 'fail'");
      await type('explanation', 'No reminders, please.');
      await confirm();
      await said('EXP-001 is a draft again.');
      await noDialog();
      await isFocused('#card-EXP-002');
      assert.deepEqual(await cards(), ['EXP-002']);
      const row = (await rows()).find(([id]) => id === 'EXP-001');
      assert.deepEqual(row.slice(3), ['Nothing yet', '✎Draft']);
      assert.match(row[1], /Explained again: "No reminders, please\."/);

      // A question without a requirement (RULE-DIS-12).
      assert.match((await rows()).find(([id]) => id === 'EXP-003')[1], /Question: With whom\?$/);
      await openIn('[data-answer="EXP-003"]', 'A question about EXP-003');
      await type('reply', 'With a colleague');
      await confirm();
      await said('Your answer is saved.');
      await noDialog();
      assert.deepEqual((await entryNow('EXP-003')).answers, [{ question: 'With whom?', answer: 'With a colleague' }]);
      assert.equal(await has('[data-answer]'), false);

      // Nobody confirms something that they did not see: the page shows who was faster, and what is there now.
      await openIn('[data-yes="EXP-002"]', 'Confirm EXP-002?');
      await wordAs(rajesh, 'NT-0002', 'Show who is away next week.');
      await confirm();
      await says('[data-problem]', 'Rajesh V');
      await noDialog();
      assert.match(await card('EXP-002'), /Show who is away next week\./);
      assert.equal((await requirementNow('NT-0002')).waits, true);
      // A dialog with a text stays, also when the same is not possible any more.
      await openIn('[data-explain="EXP-002"]', 'What did you mean?');
      await type('explanation', 'Only my team');
      await confirmAs(rajesh, 'EXP-002');
      await confirm();
      await says('dialog [data-notice]', 'Copy your text if you still need it.');
      assert.equal(await typedIn('explanation'), 'Only my team');
      await key('Escape');
      await noDialog();
      await until("document.querySelector('[data-waiting]') === null");
    },
  ],
  [
    'BR-DIS-05, RULE-DIS-18, RULE-DIS-19, RULE-DIS-20, RULE-DIS-21: today and proposed stand side by side, what was replaced meanwhile is blocked, and "no longer wanted" is a change too',
    async (t) => {
      const place = await siteOf(t, {
        async before({ confirmedOne, expectAs, translateAs }) {
          await confirmedOne();
          // Two answers want to change the same requirement.
          for (const [id, wish, text] of [
            ['EXP-002', 'Half a day too.', HALF],
            ['EXP-003', 'Only whole days.', 'An employee can apply for leave in whole days.'],
          ]) {
            await expectAs(rajesh, { added: [[wish]] });
            await translateAs(rajesh, [item(id, 'x', business(text, { action: 'replace', of: 'NT-0001' }))]);
          }
        },
      });
      const { text, read, size, has, openIn, confirm, said, noDialog, card, requirementNow, isFocused } = place;
      const { goOn, type, translateAs } = place;
      const LINK = '[data-waiting="EXP-002"]';
      assert.match(
        await text(`${LINK} [data-today]`),
        /^Today, NT-0001 ?An employee can apply for leave\. ?Confirmed (today|yesterday), \d\d:\d\d by Rajesh V, project admin on behalf of Tom Berg$/,
      );
      assert.ok((await text(`${LINK} [data-proposed]`)).includes(HALF));
      // What differs is not marked by its colour alone.
      const added = await read(
        `[...document.querySelectorAll('${LINK} ins')].map((one) => [one.textContent, getComputedStyle(one).textDecorationLine, getComputedStyle(one.firstElementChild).fontWeight >= 600])`,
      );
      assert.ok(added.length > 0);
      assert.ok(added.every(([words, line, isBold]) => HALF.includes(words) && line === 'underline' && isBold));
      // One above the other on a phone, today first.
      const places = () =>
        read(
          `['today', 'proposed'].map((name) => document.querySelector('${LINK} [data-' + name + ']').getBoundingClientRect()).map(({ x, y }) => [Math.round(x), Math.round(y)])`,
        );
      await size(1280);
      const [today, proposed] = await places();
      assert.ok(today[1] === proposed[1] && today[0] < proposed[0]);
      await size(390);
      const [above, below] = await places();
      assert.ok(above[0] === below[0] && above[1] < below[1]);
      await size(1280);

      // EXP-003 wants to replace the same one. Confirmed first, the other cannot be confirmed any more.
      await openIn('[data-yes="EXP-002"]', 'Confirm EXP-002?');
      assert.match(await text('dialog'), /It replaces NT-0001, which stays readable\./);
      await confirm();
      await said('EXP-002 confirmed.');
      await noDialog();
      await isFocused('[data-waiting] h2');
      const earlier = await requirementNow('NT-0001');
      assert.deepEqual([earlier.requirement.state, earlier.requirement.text], ['replaced', LEAVE]); // never changed
      assert.match(await text('[data-waiting="EXP-003"] [data-blocked]'), /NT-0001.*NT-0002/);
      assert.equal(await has('[data-yes="EXP-003"]'), false);
      await openIn('[data-blocked] [data-explain="EXP-003"]', 'What did you mean?');
      await type('explanation', 'Whole weeks too');
      await confirm();
      await said('EXP-003 is a draft again.');
      await noDialog();

      // No longer wanted.
      await translateAs(rajesh, [item('EXP-003', 'Nobody needs it any more.', { action: 'end', of: 'NT-0002' })]);
      await goOn(`${PROJECT}/runs`, 'Runs');
      await goOn(`${PROJECT}/runs/RUN-002/expectations`, TITLE);
      assert.match(await card('EXP-003'), /Today, NT-0002.*No longer wanted\. ?NT-0002 stays readable/);
      await openIn('[data-yes="EXP-003"]', 'Confirm EXP-003?');
      assert.match(await text('dialog'), /NT-0002 does not count any more\./);
      await confirm();
      await said('EXP-003 confirmed.');
      assert.equal((await requirementNow('NT-0002')).requirement.state, 'ended');
    },
  ],
  [
    'BR-DIS-06, RULE-DIS-09, RULE-DIS-16: a new feature waits for the product owner, alone and for nobody else, and a declined one says why',
    async (t) => {
      const before = async ({ expectAs, translateAs }) => {
        await expectAs(rajesh, { added: [['Swap days, and see them.', 'Paul Weber'], ['A game.']] });
        await translateAs(rajesh, [
          item(
            'EXP-001',
            'Two people swap a day.',
            business('People swap a day.', { belongs_to: 'new' }),
            business('Everybody sees swapped days.'),
          ),
          item('EXP-002', 'You want to play.', business('There is a game.', { belongs_to: 'new' })),
        ]);
      };
      // An admin of the project is not enough.
      const admin = await siteOf(t, { id: rajesh, before });
      const WHY = /This is a new feature\. It is not in the vision\. .*product owner/;
      assert.match(await admin.text('[data-feature="NT-0001"]'), WHY);
      assert.equal(await admin.has('[data-confirm-feature], [data-decline]'), false);
      assert.equal(await admin.has('[data-yes="EXP-002"]'), false);
      // The other requirements of the card do not wait for it.
      await admin.openIn('[data-yes="EXP-001"]', 'Confirm EXP-001?');
      assert.deepEqual(await admin.texts('dialog .mono'), ['NT-0002']);
      await admin.confirm();
      await admin.said('EXP-001 confirmed.');
      await admin.noDialog();
      assert.deepEqual(await admin.cards(), ['EXP-001', 'EXP-002']);
      assert.match(await admin.text('[data-decided="NT-0002"]'), /^NT-0002 Confirmed/);

      const owner = await siteOf(t, { id: elena, before });
      const { text, has, openIn, confirm, said, noDialog, until, type, rows, requirementNow, inPage, cards } = owner;
      assert.match(await text('[data-feature="NT-0001"]'), /You are the product owner, so you decide\./);
      await openIn('[data-confirm-feature="NT-0001"]', 'Confirm the new feature NT-0001?');
      assert.equal(await has('dialog input'), false); // nobody is asked on whose behalf
      await confirm();
      await said('NT-0001 confirmed.');
      await noDialog();
      assert.match(await text('[data-offer]'), /^NT-0001 is confirmed as a new feature\./);
      assert.deepEqual(await inPage('[data-offer] a', "one.getAttribute('href')"), [`${PROJECT}/runs/RUN-002/vision`]);
      const { confirmed } = (await requirementNow('NT-0001')).requirement;
      assert.deepEqual([confirmed.by, confirmed.role, confirmed.on_behalf_of], ['Elena Rossi', 'Product owner', '']);
      await openIn('[data-decline="NT-0003"]', 'Decline NT-0003?');
      await confirm();
      await until("document.querySelector('#why-hint').className === 'fail'");
      await type('why', 'Not in this year.');
      await confirm();
      await said('NT-0003 declined.');
      await noDialog();
      assert.deepEqual(await cards(), ['EXP-001']);
      const row = (await rows()).find(([id]) => id === 'EXP-002');
      assert.match(row[1], /NT-0003 was declined: Not in this year\.$/);
      assert.deepEqual(row.slice(3), ['NT-0003 Declined', '▣Declined']);
      // RULE-DIS-03: also after that it can be explained again.
      await openIn('[data-again="EXP-002"]', 'What did you mean?');
      await type('explanation', 'A quiz for new employees');
      await confirm();
      await said('EXP-002 is a draft again.');

      const without = await siteOf(t, { before, hasOwner: false });
      assert.match(await without.text('[data-feature="NT-0001"]'), /project admin/); // who can name one
    },
  ],
];
