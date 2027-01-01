// The requirement packs in a real browser, and what the cards of a change say about plan and journeys. journey-pages.mjs runs these
// tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { APPLY, firstText, JOURNEYS, KNOWN, PLAN_TITLE, planText, SWAP } from './journey-site.mjs';
import { business, EXPECTATIONS, item, MEERA, PROJECT, SDC, TITLE, technical } from './site.mjs';

const { rajesh, elena, paul } = PEOPLE;
const PACKS = `${EXPECTATIONS}/packs`;
const PACKS_TITLE = 'Requirement packs';
const TODAY = '(today|yesterday), \\d\\d:\\d\\d';
const HREF = "one.getAttribute('href')";
const HALF = 'An employee can apply for half a day.';

export const packPageTests = ({ siteOf }) => {
  const onPacks = (t, given) => siteOf(t, { part: PACKS, title: PACKS_TITLE, ...given });
  const rowsIn = (place, kind) =>
    place.read(
      `[...document.querySelectorAll('[data-pack=${kind}] tbody tr')].map((row) => [...row.cells].map((one) => one.textContent.replace(/\\s+/g, ' ').trim()))`,
    );
  const idsIn = async (place, kind = 'business') => (await rowsIn(place, kind)).map(([id]) => id);

  return [
    [
      'DIS-06, BR-DIS-07, RULE-DIS-08, RULE-DIS-15, RULE-DIS-22, RULE-DIS-23: both packs have what is confirmed now with who confirmed it for whom, and what was replaced, ended or declined is shown with its reason when somebody asks',
      async (t) => {
        const place = await onPacks(t, {
          id: paul, // who only reads can read this too
          async before({ agree, expectAs, translateAs, decideAs, expectationsNow }) {
            await agree(technical('Folders are on the server.'));
            await agree(business(HALF, { action: 'replace', of: 'NT-0001', user: 'PER-01' }));
            await agree({ action: 'end', of: 'NT-0002' });
            await expectAs(rajesh, { added: [['A game.'], ['A list.']] });
            const ids = (await expectationsNow()).data.expectations
              .filter(({ status }) => status === 'draft')
              .map(({ id }) => id);
            await translateAs(rajesh, [
              item(ids[0], 'You want to play.', business('There is a game.', { belongs_to: 'new' })),
              item(ids[1], 'You want a list.', business('There is a list.', { belongs_to: 'application' })),
            ]);
            await decideAs(elena, 'NT-0005', 'decline', 'Not in this year.');
          },
        });
        const { texts, text, press, isFocused, until, has, problems, packNow, inPage, goOn } = place;
        assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, TITLE, PACKS_TITLE]);
        assert.deepEqual(await texts('.side [aria-current] .t'), [TITLE]);
        assert.deepEqual(await texts('[data-pack=business] h2 .tag'), ['2 confirmed', '1 to confirm']);
        assert.deepEqual(await texts('[data-pack=technical] h2 .tag'), ['1 confirmed']);
        const rows = await rowsIn(place, 'business');
        assert.deepEqual(
          rows.map(([id, words]) => [id, words]),
          [
            ['NT-0003', KNOWN],
            ['NT-0004', HALF],
          ],
        );
        assert.deepEqual(rows[1].slice(2, 4), ['FEAT-01 Apply for leave', 'PER-01 Employee']);
        assert.match(rows[1][4], new RegExp(`^Rajesh V, project admin, ${TODAY}, on behalf of Tom Berg$`));
        assert.match(rows[1][5], /^EXP-003$/);
        assert.deepEqual(await texts('[data-pack=technical] th'), ['Id', 'Requirement', 'Confirmed by', 'From']);
        assert.deepEqual(await idsIn(place, 'technical'), ['T-0001']);

        const ALL = '[data-pack=business] [data-all]';
        assert.equal(await text(ALL), 'Show replaced and declined ones');
        await press(ALL);
        await until(`document.querySelector('${ALL}').getAttribute('aria-pressed') === 'true'`);
        await isFocused(ALL);
        assert.deepEqual(await idsIn(place), ['NT-0001', 'NT-0002', 'NT-0003', 'NT-0004', 'NT-0005']);
        const over = async (id) => text(`[data-requirement="${id}"] [data-over]`);
        assert.match(await over('NT-0001'), /Replaced ?Replaced by NT-0004$/);
        assert.match(await over('NT-0002'), /No longer wanted/);
        assert.match(
          await text('[data-requirement="NT-0002"] [data-ended]'),
          new RegExp(`^Ended by Rajesh V, project admin, ${TODAY}, on behalf of Tom Berg$`),
        );
        assert.match(await over('NT-0005'), /Declined ?Not in this year\.$/);
        assert.equal(await has('[data-requirement="NT-0003"] [data-over]'), false);
        assert.match(await text('[data-requirement="NT-0001"]'), new RegExp(APPLY)); // its text never changes
        assert.deepEqual(await idsIn(place, 'technical'), ['T-0001']); // the other pack stays as it is
        await press(ALL);
        await until(`document.querySelector('${ALL}').getAttribute('aria-pressed') === 'false'`);
        assert.deepEqual(await idsIn(place), ['NT-0003', 'NT-0004']);
        const { data } = await packNow();
        assert.deepEqual(
          data.requirements.map(({ requirement }) => requirement.id),
          await idsIn(place),
        );
        await press('[data-pack=technical] [data-all]');
        await until("document.querySelector('[data-no-others]') !== null");

        // From the expectations: each confirmed one leads here, and also the button.
        await goOn(EXPECTATIONS, TITLE);
        assert.deepEqual(await inPage('[data-entry="EXP-003"] a', `[one.textContent, ${HREF}].join()`), [
          `NT-0004 Confirmed,${PACKS}`,
        ]);
        assert.equal(await has('[data-entry="EXP-001"] a'), true); // NT-0003 still counts
        assert.deepEqual(await inPage('.head a', `[one.textContent, ${HREF}].join()`), [`${PACKS_TITLE},${PACKS}`]);
        await press('.head a');
        await place.titled(PACKS_TITLE);
        assert.deepEqual(problems, []);
      },
    ],
    [
      'S03-7, RULE-DIS-22: a long pack is read and shown in pages, with the keyboard, and when nothing comes the page stays as it is',
      async (t) => {
        const some = (from, count) =>
          Array.from({ length: count }, (_, index) => business(`Something ${from + index}.`, { user: 'PER-01' }));
        const place = await onPacks(t, {
          requirements: [],
          async before({ agree }) {
            for (const from of [1, 21, 41, 61, 81, 101]) await agree(...some(from, 20));
          },
        });
        const { text, press, until, isFocused, isOff, rule, says, sentTo } = place;
        const LATER = '[data-pack=business] [data-turn=later]';
        const EARLIER = '[data-pack=business] [data-turn=earlier]';
        const range = (words) =>
          until(`document.querySelector('[data-pack=business] [data-range]')?.textContent === '${words}'`);
        await range('1 to 50 of 120');
        assert.equal(await isOff(EARLIER), true);
        assert.equal((await idsIn(place)).length, 50);
        await press(LATER);
        await range('51 to 100 of 120');
        await isFocused(LATER);
        assert.equal((await idsIn(place))[0], 'NT-0051');
        await rule('fail', 'GET', '/requirements\\?');
        await press(LATER);
        await says('[data-pack=business] [role=alert]', 'The server did not answer.');
        assert.equal((await idsIn(place))[0], 'NT-0051');
        await press(LATER);
        await range('101 to 120 of 120');
        assert.equal(await isOff(LATER), true);
        await isFocused('#pack-business'); // the button is off now
        await press(EARLIER);
        await range('51 to 100 of 120');
        await press(EARLIER);
        await range('1 to 50 of 120');
        assert.ok((await sentTo('/requirements', 'GET')).every(({ address }) => address.includes('limit=50')));
        assert.equal(await text('[data-pack=technical] [data-none]'), 'None is confirmed.');
      },
    ],
    [
      'S11-5, RULE-DIS-09, RULE-DIS-43, S05-6: an empty pack, a feature without a requirement, one that is not in the vision any more, a load error, and script text is shown as text',
      async (t) => {
        const SCRIPT = '<img src=x onerror=alert(1)>';
        const empty = await onPacks(t, {
          requirements: [],
          before: async ({ expectAs, translateAs }) => {
            await expectAs(rajesh, { added: [['One']] });
            await translateAs(rajesh, [item('EXP-001', 'x', business('Something.'))]);
          },
        });
        assert.equal(await empty.text('.state h2'), 'Nothing is confirmed yet');
        assert.match(await empty.text('.state p'), /1 waits for an answer\.$/);
        assert.deepEqual(await empty.inPage('.state a', HREF), [EXPECTATIONS]);

        const place = await onPacks(t, {
          requirements: [business(SCRIPT, { belongs_to: 'application' })],
        });
        const { text, inPage, goOn, rule, goTo, until, click, has, titled, ready, agree, saveChunkAs, textFor } = place;
        assert.ok((await text('[data-pack=business] tbody')).includes(SCRIPT));
        assert.equal(await has('img'), false);
        assert.match(await text('[data-card=without]'), /FEAT-01 Apply for leave ?Write an expectation/);
        assert.deepEqual(await inPage('[data-card=without] a', HREF), [EXPECTATIONS]);
        await agree(APPLY);
        const vision = await textFor('C');
        await saveChunkAs(rajesh, 'C', { text: vision.replaceAll('Apply for leave', 'Ask for leave') });
        await goOn(`${PROJECT}/runs`, 'Runs');
        await rule('fail', 'GET', '/requirements\\?', { left: 2 });
        await goTo(PACKS);
        await until("document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not')");
        await place.noRules();
        await click('[data-again]');
        await titled(PACKS_TITLE);
        await ready();
        assert.equal(
          await text('[data-requirement="NT-0002"] [data-gone]'),
          'This feature is not in the vision any more.',
        );
        await goOn(`${PROJECT}/runs/RUN-009/expectations/packs`, 'Run not found');
      },
    ],
    [
      'BR-DIS-05, RULE-DIS-19, RULE-DIS-41: before a change is confirmed its card and its dialog name the journeys with the earlier requirement and the plan, each with a link',
      async (t) => {
        const place = await siteOf(t, {
          ...{ part: EXPECTATIONS, title: TITLE },
          drafted: ['PLAN', 'UJ-01'],
          async before({ expectAs, translateAs, expectationsNow }) {
            await expectAs(rajesh, { added: [['Half a day.', MEERA], ['Something new.'], ['No swapping.']] });
            const ids = (await expectationsNow()).data.expectations
              .filter(({ status }) => status === 'draft')
              .map(({ id }) => id);
            await translateAs(rajesh, [
              item(ids[0], 'x', business(HALF, { action: 'replace', of: 'NT-0001' })),
              item(ids[1], 'x', business('Something new.')),
              item(ids[2], 'x', { action: 'end', of: 'NT-0002' }),
            ]);
          },
        });
        const { text, inPage, openIn, confirm, said, noDialog, journeysNow, press, titled, ready } = place;
        const affects = (id) => text(`[data-link="${id}"] [data-affects]`);
        const CHANGE = 'Journey UJ-01 names NT-0001. The plan and UJ-01 will need regeneration.';
        assert.equal(await affects('NT-0004'), CHANGE);
        assert.deepEqual(await inPage('[data-link="NT-0004"] [data-affects] a', `[one.textContent, ${HREF}].join()`), [
          `UJ-01,${JOURNEYS}/UJ-01`,
          `The plan,${JOURNEYS}/PLAN`,
        ]);
        assert.equal(await affects('NT-0005'), 'The plan will need regeneration.');
        // UJ-02 has no text yet, so it names nothing.
        assert.equal(await affects('NT-0002'), 'The plan will need regeneration.');
        await openIn('[data-yes="EXP-002"]', 'Confirm EXP-002?');
        assert.ok((await text('dialog')).includes(`It replaces NT-0001, which stays readable. ${CHANGE}`));
        await confirm();
        await said('EXP-002 confirmed.');
        await noDialog();
        const { data } = await journeysNow();
        assert.deepEqual(
          [data.plan.status, ...data.journeys.map(({ status }) => status)],
          ['needs_regeneration', 'needs_regeneration', 'not_started'],
        );
        await press('[data-link="NT-0005"] [data-affects] a');
        await titled(PLAN_TITLE);
        await ready();
        assert.match(await text('[data-reason]'), /NT-0004 replaced NT-0001/);
      },
    ],
    [
      'S09-6, S11-7: contrast and width of the packs and of a card with its journeys, wide and on a phone, light and dark',
      async (t) => {
        const long = 'W'.repeat(190);
        const place = await onPacks(t, {
          requirements: [APPLY, SWAP, KNOWN, business(long, { belongs_to: 'application' }), technical(`${long}T`)],
          async before({ agree, expectAs, translateAs, draftAs }) {
            const four = ['NT-0004', 'Later'];
            await draftAs(rajesh, 'PLAN', { text: planText(undefined, [['NT-0003', 'Later'], four]) });
            await draftAs(rajesh, 'UJ-01', { text: firstText() });
            await agree(business(`${long}2`, { action: 'replace', of: 'NT-0004' }));
            await expectAs(rajesh, { added: [['Half a day.']] });
            await translateAs(rajesh, [item('EXP-003', 'x', business(HALF, { action: 'replace', of: 'NT-0001' }))]);
          },
        });
        const { lookAt, press, until, goOn } = place;
        await lookAt('the packs');
        await press('[data-pack=business] [data-all]');
        await until("document.querySelector('[data-over]') !== null");
        await lookAt('with the replaced ones');
        await goOn(EXPECTATIONS, TITLE);
        await lookAt('a card with its journeys');
      },
    ],
  ];
};
