// Section review, the review of a chunk and its card in a real browser, with the real modules of SIA. One file for each browser uses it. What
// happens while a colleague is faster or an answer gets lost is in meanwhile-pages.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { EXPECTATIONS } from '../../09_discovery/01_tests/site.mjs';
import { meanwhilePageTests } from './meanwhile-pages.mjs';
import {
  CHUNK_B,
  CHUNK_C,
  elena,
  JOURNEYS,
  MOCKUPS,
  PROJECT,
  paul,
  REVIEW_C,
  RUN,
  rajesh,
  reviewOf,
  reviewSiteOf,
  SDC,
  SECTION,
  TITLE,
  tom,
  VISION,
} from './site.mjs';

let browser;
let pages;
const site = (t, given) => reviewSiteOf(t, { browser, pages, ...given });
const HREF = "one.getAttribute('href')";
const REVIEW_SCR = 'Mockups chunk SCR-01: My requests';
const sendC = ({ sendForReviewAs }) => sendForReviewAs(rajesh, VISION, 'C');

const tests = [
  [
    'REV-01, BR-REV-01, BR-REV-05, RULE-REV-03, RULE-REV-18: a writer sends a chunk from its page, follows the review, and saves the text as it is after it came back',
    async (t) => {
      const place = await site(t, { id: tom, part: `${RUN}/vision/C`, title: CHUNK_C });
      const { size, press, said, titled, ready, card, waits, read, type, text, texts, has, isOff, becomes } = place;
      const { reviewAs, look, until, pair, forget, atChunk, inPage, click, openReview, goOn, problems } = place;
      await size(1280);
      assert.match(await card(), /^Review ?Product owner has to validate it\. It counts only then\. ?Send for review$/);
      await waits('');
      // What is typed is not what would be sent.
      const saved = await read("document.querySelector('#text').value");
      await type('text', `${saved}x`);
      assert.deepEqual([await isOff('[data-send-review]'), await text('#send-why')], [true, 'Save the text first.']);
      await type('text', saved);
      assert.equal(await isOff('[data-send-review]'), false);
      await press('[data-send-review]');
      await said('Sent for review. Product owner has to decide.');
      await becomes('In review');
      await ready();
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      assert.match(await card(), /It waits for: Product owner \(Elena Rossi\)\. A new save makes it a draft again/);
      await waits('0 of 1'); // not for a team member
      assert.deepEqual(await inPage('[data-card=review] a', HREF), [reviewOf(VISION, 'C')]);
      await press('[data-card=review] a');
      await titled(REVIEW_C);
      await ready();
      assert.deepEqual(await texts('.side [aria-current] .t'), [TITLE]);
      assert.equal(await has('[data-decide]'), false);
      assert.equal(
        await text('[data-why]'),
        'You need a reviewer role in this project. A project admin can give it to you.',
      );

      await reviewAs(elena, VISION, 'C', { decision: 'sent_back', comment: 'Say who\nswaps.' });
      await look();
      await until("document.querySelector('[data-other]') !== null");
      await waits('');
      await becomes('Rework');
      assert.match(await text('[data-not-in-review]'), /^This chunk is not in review\. It was sent back,/);
      assert.match(
        await text('[data-card=earlier] li'),
        /Sent back Elena Rossi, product owner, .*\. ?"Say who swaps\."$/,
      );
      await press('[data-not-in-review] a');
      await titled(CHUNK_C);
      await ready();
      assert.match(await text('[data-reason]'), /^This chunk was sent back\. Say who swaps\. /);
      assert.match(await card(), /It was sent back\..*save it as it is\. ?See what was said$/);
      const [why, isPairOff] = await pair();
      assert.deepEqual([why.startsWith('Save updates r0.1.'), isPairOff], [true, false]);
      await forget();
      await click('[data-save=update]');
      await said('Chunk C saved in r0.1.');
      await atChunk('D');
      assert.match(await card(), /^Review ?It can be sent for review once it has a text\.$/);
      assert.equal(await has('[data-send-review]'), false);
      await openReview(VISION, 'C', REVIEW_C);
      assert.match(await text('[data-not-in-review]'), /It comes here once somebody sends it for review\./);
      await goOn(SECTION, TITLE);
      assert.match(
        (await texts('[data-card=not-ready] li')).join('|'),
        /Draft Vision chunk C\. It was not sent for review yet\./,
      );
      assert.deepEqual(problems, []);
    },
  ],
  [
    'REV-04, REV-05, BR-REV-02, BR-REV-07, RULE-REV-10, RULE-REV-12, RULE-REV-16, RULE-REV-22: the product owner goes with the keyboard from the number in the menu to the text, validates it, and can still send it back',
    async (t) => {
      const place = await site(t, { part: `${PROJECT}/runs`, title: 'Runs', before: sendC });
      const { size, waits, press, titled, ready, until, text, texts, figures, inPage, read, has, problems } = place;
      const { decide, said, becomes, role, wrongAt, type, goOn, decidedNow, isFocused, card, openReview } = place;
      await size(1280);
      await waits('1 of 1');
      const ENTRY = `.side a[href="${PROJECT}/review"]`;
      assert.equal(await text(`${ENTRY} .count`), '1 of 1 decisions wait for you');
      await press(ENTRY);
      await titled(TITLE);
      await ready();
      await until(`location.hash === '${SECTION}'`);
      assert.deepEqual(await texts('.crumb li'), ['Work', SDC, TITLE]);
      assert.deepEqual(await texts('.side [aria-current] .t'), [TITLE]);
      assert.deepEqual(await figures(), ['1', '1', '0 of 5']);
      assert.deepEqual(await texts('#view .card h2'), ['Waiting for you', 'Not ready for a review', 'Documents']);
      const cells = await texts('[data-card=mine] td');
      assert.match(cells[0], /^Vision chunk C ?SDC-VISION-001 r0\.1$/);
      assert.equal(cells[2], 'Product owner (Elena Rossi)');
      assert.match(cells[3], /Rajesh V$/);
      assert.match((await texts('[data-document]')).join(), /In review Vision/);
      await press('[data-card=mine] td.act a');
      await titled(REVIEW_C);
      await ready();
      assert.equal(await read('document.activeElement.tagName'), 'H1');

      // 1. Read it: a table is a table, and the saved characters are there too.
      assert.match(await text('[data-who]'), /^Written by Rajesh V, .*\. Sent for review by Rajesh V, .*\.$/);
      assert.deepEqual(await texts('[data-as-document] h3'), ['8. Users', '9. Key features']);
      assert.ok((await texts('[data-as-document] tbody td')).includes('PER-01'));
      assert.equal((await text('[data-as-document]')).includes('|'), false);
      await press('[data-as-saved] summary');
      assert.ok((await text('[data-as-saved]')).includes('| --- |'));
      // 2. What SIA checked
      assert.match(await text('[data-card=check] .checks'), /Passed/);
      // 3. Decide
      assert.match(await role('product_owner'), /Waits Product owner \(Elena Rossi\)$/);
      assert.equal(await text('#role-hint'), 'This is your own role.');
      assert.equal(await has('[name=decided_by]'), false);
      await decide('sent_back');
      assert.deepEqual(await wrongAt('comment'), [true, 'Say what has to change.', true]);
      await isFocused('[name=comment]');
      await type('comment', 'x'.repeat(1001));
      await decide('validated');
      assert.equal((await wrongAt('comment'))[1], 'Write a comment of up to 1,000 characters.');
      await type('comment', '');
      await decide('validated');
      await said('Vision chunk C is validated.');
      await becomes('Validated');
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      await waits('');
      assert.match(await role('product_owner'), /^✓Validated Elena Rossi, product owner, /);
      assert.deepEqual([await has('[data-decision=validated]'), await has('[data-decision=sent_back]')], [false, true]);
      assert.match(await text('#role-hint'), /It has validated this chunk, so it can only be sent back\.$/);
      await goOn(`${RUN}/vision/C`, CHUNK_C);
      assert.match(await card(), /Validated by Elena Rossi, product owner\. ?See who decided$/);
      const validated = await read("document.querySelector('#text').value");
      await type('text', `${validated}x`);
      assert.match(await text('#why'), /validated and locked/);
      await type('text', validated);
      assert.equal(await text('#why'), 'Nothing has changed.');
      await openReview(VISION, 'C', REVIEW_C);
      await type('comment', 'A feature is missing.');
      await decide('sent_back');
      await said('Sent back. Everybody who can write reads your comment');
      await becomes('Rework');
      assert.deepEqual(await texts('[data-card=earlier] .badge'), ['↺Sent back', '✓Validated']);
      await goOn(SECTION, TITLE);
      assert.match(
        (await texts('[data-card=not-ready] li')).join('|'),
        /Rework Vision chunk C\. It was sent back: "A feature is missing\."/,
      );
      assert.deepEqual(await inPage('[data-card=decided] li a', HREF), [reviewOf(VISION, 'C'), reviewOf(VISION, 'C')]);
      assert.deepEqual(
        (await decidedNow()).map(({ decision }) => decision),
        ['sent_back', 'validated'],
      );
      assert.deepEqual(problems, []);
    },
  ],
  [
    'REV-02, BR-REV-02, BR-REV-03, RULE-REV-04, RULE-REV-05, RULE-REV-07: a mockup in its frame needs two roles, and the product owner enters the decision of somebody without an account',
    async (t) => {
      const place = await site(t, {
        ...{ hasMockup: true, part: reviewOf(MOCKUPS, 'SCR-01'), title: REVIEW_SCR },
        before: ({ sendForReviewAs }) => sendForReviewAs(rajesh, MOCKUPS, 'SCR-01'),
      });
      const { size, waits, read, until, text, texts, inPage, has, type, key, select, decide, said, role } = place;
      const { wrongAt, goOn, insideFrames, becomes, status, problems, reviewNow, typedIn, card } = place;
      await size(1280);
      await waits('1 of 2'); // two roles wait, and one of them is mine
      assert.equal(await read("document.querySelector('iframe').getAttribute('sandbox')"), '');
      const end = Date.now() + 20_000;
      while (!(await insideFrames()).some((html) => html.includes('<h1>My requests</h1>'))) {
        assert.ok(Date.now() < end, 'the frame does not show the mockup');
        await new Promise((done) => setTimeout(done, 50));
      }
      assert.deepEqual(await inPage('[data-leads-to] a', HREF), [`${JOURNEYS}/SCR-02`]);
      assert.match(await role('experience_designer'), /Waits Experience designer Nobody has this role$/);
      await decide('validated');
      await said('Validated. Experience designer still has to decide.');
      await until("document.querySelector('#role')?.value === 'experience_designer'");
      assert.match(await status(), /In review$/);
      await waits('0 of 1');

      assert.equal(await text('#role-hint'), 'This is not your role. SIA records that you entered it.');
      assert.match(await text('#decided_by-hint'), /^Nobody in this project has this role\./);
      await decide('validated');
      assert.deepEqual(await wrongAt('decided_by'), [true, 'Name the person who decided.', true]);
      // The server refuses the own name, without regard to spaces and capital letters.
      await type('decided_by', ' elena  ROSSI');
      await decide('validated');
      await until("document.querySelector('#decided_by-hint').className === 'fail'");
      assert.equal((await wrongAt('decided_by'))[1], 'You do not have this role. Name the person who decided.');
      await type('decided_by', 'Nina Park');
      await key('Enter'); // nobody wanted to validate with it
      assert.equal((await reviewNow(MOCKUPS, 'SCR-01')).status, 'in_review');
      // Another role is of somebody else, so its name does not stay.
      await select('role', 'product_owner');
      assert.deepEqual([await has('[name=decided_by]'), await has('[data-decision=validated]')], [false, false]);
      assert.equal(await read('document.activeElement.id'), 'role');
      await select('role', 'experience_designer');
      assert.equal(await typedIn('decided_by'), '');
      await type('decided_by', 'Nina Park');
      await type('comment', 'Seen together.');
      await decide('validated');
      await said('Mockups chunk SCR-01 is validated.');
      await becomes('Validated');
      assert.match(
        await role('experience_designer'),
        /Validated Nina Park, experience designer, .*, entered by Elena Rossi\. ?"Seen together\."$/,
      );
      await goOn(`${JOURNEYS}/SCR-01`, 'Mockup SCR-01: My requests');
      assert.match(
        await card(),
        /Validated by Elena Rossi, product owner; Nina Park, experience designer, entered by Elena Rossi\./,
      );
      await goOn(SECTION, TITLE);
      assert.match((await texts('[data-document]')).join('|'), /Draft Mockups/); // the other screens have none yet
      assert.deepEqual(
        problems.filter((one) => !one.includes('status of 400')),
        [],
      );
    },
  ],
  [
    'REV-03, BR-REV-04, RULE-REV-02, RULE-REV-13: a check that fails now stops validating and sending, and so do checks that cannot be made, but never sending back',
    async (t) => {
      const place = await site(t, {
        ...{ part: reviewOf(VISION, 'C'), title: REVIEW_C },
        async before(tools) {
          await sendC(tools);
          tools.breakText();
        },
      });
      const { size, text, texts, isOff, decide, said, goOn, openReview, rule, has, goTo, until, type } = place;
      const { card, sendForReviewAs, breakText, saveChunkAs, becomes } = place;
      await size(1280);
      assert.match(await text('[data-fails]'), /^This chunk cannot be validated now\. Section 9 is missing\./);
      assert.match((await texts('.checks li'))[0], /Blocking ?Section 9 is missing\./);
      assert.deepEqual(
        [await isOff('[data-decision=validated]'), await isOff('[data-decision=sent_back]')],
        [true, false],
      );
      assert.match(await text('#validate-why'), /while a check fails\. Section 9 is missing\./);
      await type('comment', 'Section 9 is gone.');
      await decide('sent_back');
      await said('Sent back.');
      await becomes('Rework');

      // The card of a draft says the same.
      await saveChunkAs(rajesh, 'C');
      breakText();
      await goOn(`${RUN}/vision/C`, CHUNK_C);
      assert.match(await card(), /Nobody can send it while a check fails\. Section 9 is missing\./);
      assert.equal(await isOff('[data-send-review]'), true);

      // The library is not loaded: the same page with the answer that the contract has for it.
      await saveChunkAs(rajesh, 'C');
      await sendForReviewAs(rajesh, VISION, 'C');
      const why = 'The checks cannot be made, because the questions and prompts are not loaded.';
      await rule('change', 'GET', '/chunks/C/review$', {
        work: `answer.data.checks = []; answer.can.validate = { ok: false, why: '${why}' }; answer.data.notices = [{ kind: 'warn', text: '${why}' }]`,
      });
      await goTo(reviewOf(VISION, 'C'));
      await until("document.querySelector('#validate-why') !== null");
      assert.match(await text('[data-card=check]'), /The checks cannot be made now\.$/);
      assert.deepEqual([await isOff('[data-decision=validated]'), await text('#validate-why')], [true, why]);
      assert.deepEqual([await isOff('[data-decision=sent_back]'), await has('[data-notices] a')], [false, false]);
      await goOn(SECTION, TITLE);
      await openReview(VISION, 'C', REVIEW_C);
      assert.equal(await isOff('[data-decision=validated]'), false);
    },
  ],
  [
    'S11-5, RULE-REV-15: nothing waits, a chunk without a text, one that does not exist, no active run, and an archived project',
    async (t) => {
      const place = await site(t);
      const { size, text, texts, goOn, has, openReview, inPage, figures, deactivateRun, step, waits, titled } = place;
      const { sendForReviewAs, reviewAs, goTo, until, look } = place;
      await size(1280);
      // Two drafts are there: nothing waits, but something could be sent.
      assert.equal(await text('[data-card=nothing] p'), 'No chunk waits for a review.');
      assert.deepEqual(await figures(), ['0', '0', '0 of 5']);
      await openReview(VISION, 'E', 'Vision chunk E: §11–§16');
      assert.match(await text('[data-not-in-review]'), /It has no text yet\. ?Open the chunk$/);
      assert.match(await text('[data-card=read]'), /No text yet$/);
      assert.equal(await text('[data-card=check] p'), 'There is nothing to check yet.');
      for (const wrong of ['SDC-VISION-001/Z', 'SDC-NOTHING-001/A']) {
        await goOn(`${SECTION}/${wrong}`, 'Chunk not found');
        assert.equal(await text('.state h2'), 'This chunk does not exist, or you cannot open it');
        assert.deepEqual(await inPage('.state a', HREF), [SECTION]);
      }
      await goOn(`${PROJECT}/runs/RUN-009/review`, 'Run not found');
      await goOn(`${PROJECT}/runs/RUN-001/review`, TITLE); // a run without a document
      assert.equal(await text('.state h2'), 'Nothing waits for a review');
      assert.deepEqual(await inPage('.state a', HREF), [`${PROJECT}/vision`]);
      assert.deepEqual([await has('.kpis'), await has('[data-card=decided]')], [false, false]);

      for (const chunk of ['B', 'C']) await sendForReviewAs(rajesh, VISION, chunk);
      await reviewAs(elena, VISION, 'B');
      await look();
      await waits('1 of 1');
      deactivateRun('RUN-002');
      await look();
      await waits('');
      await goTo(`${PROJECT}/review`);
      await until("document.querySelector('.state h2')?.textContent === 'No run is active'");
      await titled(TITLE);
      await goOn(SECTION, TITLE);
      assert.match(await text('[data-notices]'), /^No run is active\..*Go to the runs$/);
      assert.match(await text('[data-card=decided] li'), /^Vision chunk B/);
      await openReview(VISION, 'C', REVIEW_C);
      assert.equal(await has('[data-decide]'), false);
      assert.match(await text('[data-why]'), /so nothing can be decided/);
      assert.match(await text('[data-notices]'), /Go to the runs$/);
      assert.equal(await has('[data-card=read] table'), true); // everything can be read
      await goOn(`${RUN}/vision/B`, CHUNK_B);
      assert.match(await text('[data-card=review]'), /Validated by Elena Rossi, product owner\./);
      step('archive');
      await goOn(SECTION, TITLE);
      assert.match((await texts('[data-notices]')).join(), /archived/);
    },
  ],
  [
    'REV-02, RULE-REV-06, RULE-REV-08, BR-REV-10: a reviewer whom the chunk does not ask enters a decision, and sends nothing for review',
    async (t) => {
      const place = await site(t, { id: paul, before: sendC });
      const { size, waits, texts, text, press, titled, ready, has, typedIn, decide, said, role, goOn, card } = place;
      await size(1280);
      await waits('0 of 1');
      assert.equal((await texts('#view .card h2'))[0], 'Waiting for others');
      assert.match(await text('[data-card=others] p'), /can enter what somebody else decided\. Both names are kept\./);
      await press('[data-card=others] td.act a');
      await titled(REVIEW_C);
      await ready();
      assert.match(await text('#role-hint'), /^This is not your role\./);
      assert.deepEqual([await typedIn('decided_by'), await has('[data-own]')], ['Elena Rossi', false]);
      assert.match(await text('#decided_by-hint'), /^Elena Rossi has this role\./);
      await decide('validated');
      await said('Vision chunk C is validated.');
      await place.becomes('Validated');
      assert.match(await role('product_owner'), /Validated Elena Rossi, product owner, .*, entered by Paul Weber\.$/);
      await goOn(`${RUN}/vision/B`, CHUNK_B);
      assert.equal(await place.isOff('[data-send-review]'), true); // an architect writes no draft
      assert.match(await card(), /Your role cannot send a chunk for review\. Ask a project admin\.$/);
    },
  ],
  [
    'BR-REV-08, BR-REV-09, RULE-REV-19, RULE-REV-22, S03-7: requirements to confirm count too, a decision about one changes the number at once, and 50 decisions are shown at a time',
    async (t) => {
      const place = await site(t, {
        async before(tools) {
          await sendC(tools);
          await tools.reviewAs(elena, VISION, 'C', { decision: 'sent_back', comment: 'First' });
          tools.addEarlier(55);
          const { expectations } = await tools.expectAs(rajesh, { added: [['A wish', 'Tom Berg']] });
          const swap = { action: 'new', kind: 'business', text: 'An employee can swap a day.', belongs_to: 'new' };
          await tools.translateAs(rajesh, [
            { expectation: expectations[0].id, understood: 'Understood.', requirements: [swap] },
          ]);
        },
      });
      const { size, waits, text, texts, press, inPage, figures, until, read, titled, ready, problems } = place;
      await size(1280);
      await waits('1 of 1');
      assert.deepEqual((await figures()).slice(0, 2), ['1', '1']);
      assert.equal(await text('.kpi .d'), '0 reviews, 1 requirement to confirm');
      const cells = await texts('[data-card=requirements] td');
      assert.deepEqual([cells[0], cells[2]], ['NT-0001', 'The product owner, because it is a new feature']);
      assert.match(cells[1], /^An employee can swap a day\. ?You can confirm it$/);
      const LINES = "document.querySelectorAll('li[data-decision]').length";
      assert.equal(await read(LINES), 50);
      assert.match((await texts('li[data-decision]'))[0], /"Comment 55"$/);
      await press('[data-earlier]');
      await until(`${LINES} === 56`);
      await until("document.querySelector('[data-earlier]') === null");
      assert.match((await texts('li[data-decision]')).at(-1), /^Vision chunk C.*"First"$/);
      assert.match(await read("document.activeElement.closest('li').textContent"), /"Comment 5"/);

      assert.deepEqual(await inPage('[data-card=requirements] td a', HREF), [EXPECTATIONS]);
      await press('[data-card=requirements] td a');
      await titled('Expectations');
      await ready();
      await place.openIn('[data-confirm-feature="NT-0001"]', 'Confirm the new feature NT-0001?');
      await place.confirm();
      await place.noDialog();
      await waits('');
      assert.deepEqual(problems, []);
    },
  ],
  ...meanwhilePageTests(site),
  [
    'S09-6, S11-7: contrast, width and names of the fields of every page and state, wide and on a phone, light and dark',
    async (t) => {
      const long = 'W'.repeat(190);
      const place = await site(t, {
        hasMockup: true,
        async before(tools) {
          for (const chunk of ['B', 'C']) await tools.sendForReviewAs(rajesh, VISION, chunk);
          await tools.sendForReviewAs(rajesh, MOCKUPS, 'SCR-01');
          await tools.reviewAs(elena, VISION, 'B', { decision: 'sent_back', comment: long });
          await tools.reviewAs(elena, MOCKUPS, 'SCR-01', { comment: long });
        },
      });
      const { lookAt, openReview, decide, type, read, goOn, until, breakText } = place;
      await lookAt('Section review');
      await openReview(VISION, 'C', REVIEW_C);
      await read("document.querySelector('[data-as-saved]').open = true");
      await type('comment', long);
      await lookAt('a chunk to decide about');
      await openReview(MOCKUPS, 'SCR-01', REVIEW_SCR);
      await read("document.querySelector('[data-as-saved]').open = true");
      await decide('sent_back');
      await until("document.querySelector('#decided_by-hint').className === 'fail'");
      await lookAt('a mockup, with two fields that are wrong');
      await openReview(VISION, 'B', 'Vision chunk B: §5–§7');
      await lookAt('a chunk that was sent back');
      breakText();
      await openReview(VISION, 'C', REVIEW_C);
      await lookAt('a chunk whose check fails');
      for (const [address, title] of [
        [`${RUN}/vision/B`, CHUNK_B],
        [`${RUN}/vision/C`, CHUNK_C],
        [`${SECTION}/SDC-VISION-001/Z`, 'Chunk not found'],
        [`${PROJECT}/runs/RUN-001/review`, TITLE],
      ]) {
        await goOn(address, title);
        await lookAt(address);
      }
    },
  ],
];

/** name: Edge or Chrome. */
export const runTests = (name) =>
  browserTests(name, tests, (parts) => {
    ({ browser, pages } = parts);
  });
