// The review of a chunk while something else happens: a colleague is faster, an answer gets lost, the page is loaded again. pages.mjs runs these
// tests with its own.
import assert from 'node:assert/strict';
import {
  CHUNK_C,
  elena,
  MOCKUPS,
  PO,
  PROJECT,
  paul,
  REVIEW_C,
  RUN,
  rajesh,
  reviewOf,
  SECTION,
  TITLE,
  tom,
  VISION,
} from './site.mjs';

const sendC = ({ sendForReviewAs }) => sendForReviewAs(rajesh, VISION, 'C');
const ON_C = { part: reviewOf(VISION, 'C'), title: REVIEW_C };
const MISSING = 'A feature is missing.';

export const meanwhilePageTests = (site) => [
  [
    'BR-REV-06, RULE-REV-11, RULE-REV-17, S11-6: a colleague saved the text, so nothing is decided, and the comment stays, also after a reload',
    async (t) => {
      const place = await site(t, { ...ON_C, before: sendC });
      const { size, type, decide, problem, text, has, reload, click, stored, saveOtherAs, typedIn, status } = place;
      const { decidedNow, goOn, openReview, sendForReviewAs, waits } = place;
      await size(1280);
      await type('comment', MISSING);
      await reload(REVIEW_C);
      assert.match(await text('[data-back]'), /^Your comment from .* is back\. Nothing was decided with it yet\.$/);
      assert.equal(await typedIn('comment'), MISSING);
      // Nobody has to save a comment, so leaving asks nothing.
      await goOn(SECTION, TITLE);
      await openReview(VISION, 'C', REVIEW_C);
      assert.equal(await typedIn('comment'), MISSING);

      await saveOtherAs(rajesh);
      await decide('sent_back');
      assert.match(
        await problem(),
        /^Rajesh V changed this chunk in the meantime, so nothing was done\. That was .*\. Your comment is still here\.$/,
      );
      assert.match(await status(), /Draft$/);
      assert.deepEqual(await decidedNow(), []);
      await waits('');
      assert.equal(await has('[data-decide]'), false);
      assert.match(await text('[data-kept]'), /^Your comment ?A feature is missing\./);
      await reload(REVIEW_C);
      assert.match(await text('[data-kept]'), /A feature is missing\./);
      // It is sent again, and the comment is in the form again.
      await sendForReviewAs(rajesh, VISION, 'C');
      await reload(REVIEW_C);
      assert.equal(await typedIn('comment'), MISSING);
      await saveOtherAs(rajesh);
      await reload(REVIEW_C);
      await click('[data-discard]');
      assert.deepEqual([await has('[data-kept]'), await stored()], [false, []]);
    },
  ],
  [
    'RULE-REV-11, RULE-REV-14: somebody decided for the same role meanwhile, and the page shows who and when',
    async (t) => {
      const place = await site(t, { ...ON_C, before: sendC });
      const { decide, problem, role, reviewAs, decidedNow, has } = place;
      await reviewAs(paul, VISION, 'C', { decided_by: 'Elena R' });
      await decide('validated');
      assert.match(await problem(), /in the meantime, so nothing was done\. That was /);
      assert.match(await role(PO), /Validated Elena R, product owner, .*, entered by Paul Weber\.$/);
      assert.equal((await decidedNow()).length, 1);
      assert.equal(await has('[data-decision=validated]'), false);
    },
  ],
  [
    'S03-4: a decision and a sending whose answers are lost can be repeated, and count once',
    async (t) => {
      const place = await site(t, { ...ON_C, before: sendC });
      const { rule, decide, until, text, type, said, decidedNow, becomes, press, goOn, reviewNow, forget } = place;
      await type('comment', 'Too short.');
      await rule('lose', 'POST', '/review$');
      await decide('sent_back');
      await until("document.querySelector('[data-decide] [data-notice]')?.textContent.includes('did not answer')");
      assert.match(await text('[data-decide] [data-notice]'), /Your comment is still on this page\.$/);
      assert.equal(await place.typedIn('comment'), 'Too short.');
      await decide('sent_back');
      await said('Sent back.');
      await becomes('Rework');
      assert.equal((await decidedNow()).length, 1);

      await place.saveChunkAs(rajesh, 'C');
      await goOn(`${RUN}/vision/C`, CHUNK_C);
      await rule('lose', 'POST', '/send-for-review$');
      await press('[data-send-review]');
      await until("document.querySelector('[data-not-sent]')?.textContent.includes('did not answer')");
      await forget();
      await press('[data-send-review]');
      await said('Sent for review.');
      await becomes('In review');
      assert.equal((await reviewNow(VISION, 'C')).status, 'in_review');
    },
  ],
  [
    'RULE-REV-06, RULE-REV-09, RULE-ACC-10: who wrote the text reads that everybody can see it, and a role that was taken away counts at once',
    async (t) => {
      const place = await site(t, {
        ...ON_C,
        async before(tools) {
          tools.giveRole(elena, 'qa', tools.projectId('SDC')); // she stays a reviewer
          await tools.saveOtherAs(elena);
          await tools.sendForReviewAs(elena, VISION, 'C');
        },
      });
      const { text, decide, change, has, type, reviewAs, decidedNow, goOn, problem, typedIn } = place;
      const setOwner = (isActive) =>
        change((transaction) =>
          transaction.run(
            'UPDATE user_role_map SET is_active = ? WHERE user_id = ? AND role_id = (SELECT id FROM role WHERE code = ?)',
            [isActive, elena, PO],
          ),
        );
      assert.equal(await text('[data-own]'), 'You also wrote this text. You can decide, and everybody can see it.');
      await type('comment', 'Mine.');
      setOwner(0);
      await decide('validated');
      // The form had no field for a name, so the page is another one now.
      assert.equal(await problem(), 'Name the person who decided. Your comment is still here.');
      assert.deepEqual([await has('[name=decided_by]'), await typedIn('comment')], [true, 'Mine.']);
      assert.deepEqual(await decidedNow(), []);
      setOwner(1);
      await reviewAs(elena, VISION, 'C');
      await goOn(SECTION, TITLE);
      assert.match(await text('[data-card=decided] li'), /Elena Rossi also wrote this text\.$/);
    },
  ],
  [
    'BR-REV-08, S11-5: coming back to the tab shows what changed, loading and a load error are said, and what the page asks by itself does not keep the session alive',
    async (t) => {
      const place = await site(t, { id: tom });
      const { size, look, until, waits, rule, goTo, titled, isHeld, release, ready, click, text, sentTo } = place;
      const { sendForReviewAs, reviewAs, goOn, read, noRules, has, type } = place;
      await size(1280);
      await waits('');
      await sendForReviewAs(rajesh, VISION, 'C');
      await look();
      await waits('0 of 1');
      await until("document.querySelector('[data-card=others]') !== null");
      // What the page asks by itself is not in this list.
      assert.deepEqual(await sentTo('waiting-reviews', 'GET'), []);
      await rule('hold', 'GET', '/chunks/C/review$');
      await goTo(reviewOf(VISION, 'C'));
      await isHeld(1);
      await titled('Review');
      assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
      await release();
      await titled(REVIEW_C);
      await ready();
      for (const [hash, title, part] of [
        [SECTION, TITLE, '/RUN-002/review$'],
        [reviewOf(VISION, 'C'), REVIEW_C, '/chunks/C/review$'],
      ]) {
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
      // The page of the chunk works without its card, and asks for it again.
      await rule('fail', 'GET', '/chunks/C/review$');
      await goOn(`${RUN}/vision/C`, CHUNK_C);
      assert.match(await text('[data-card=review]'), /could not be loaded\. The server did not answer\./);
      assert.equal(await has('#text'), true);
      await look();
      await until("document.querySelector('[data-card=review]')?.textContent.includes('It waits for')");
      // Typed text stays when somebody decides, and the card says how it is now.
      await type('text', 'Mine');
      await reviewAs(elena, VISION, 'C', { decision: 'sent_back', comment: 'No.' });
      await look();
      await until("document.querySelector('[data-card=review]')?.textContent.includes('It was sent back')");
      assert.equal(await read("document.querySelector('#text').value"), 'Mine');
    },
  ],
  [
    'BR-REV-06, RULE-REV-11: a colleague saved another text while something was pasted, and nobody sends a text that the page does not show',
    async (t) => {
      const place = await site(t, { id: tom, part: `${RUN}/vision/C`, title: CHUNK_C });
      const { type, saveOtherAs, look, until, isOff, text, typedIn, reviewNow, reload, press, said, titled, problems } =
        place;
      await type('pasted', 'An answer that is not read yet');
      await saveOtherAs(rajesh);
      await look();
      await until(
        "document.querySelector('#send-why')?.textContent.startsWith('Somebody saved another text meanwhile.')",
      );
      assert.equal(await isOff('[data-send-review]'), true);
      assert.equal(await typedIn('pasted'), 'An answer that is not read yet');
      assert.equal((await reviewNow(VISION, 'C')).status, 'draft');
      await reload(CHUNK_C);
      await titled(CHUNK_C);
      assert.equal(await isOff('[data-send-review]'), false);
      assert.match(await text('[data-form=text]'), /In short\./);
      await press('[data-send-review]');
      await said('Sent for review.');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-REV-08, RULE-REV-11: coming back to the review of a mockup asks by itself, and shows that somebody decided',
    async (t) => {
      const place = await site(t, {
        ...{ hasMockup: true, part: reviewOf(MOCKUPS, 'SCR-01'), title: 'Mockups chunk SCR-01: My requests' },
        before: (tools) => tools.sendForReviewAs(rajesh, MOCKUPS, 'SCR-01'),
      });
      const { reviewAs, look, until, sentTo, role } = place;
      const before = await sentTo('', 'GET');
      await reviewAs(paul, MOCKUPS, 'SCR-01', { decided_by: 'Ravi Menon' });
      await look();
      await until("document.querySelector('[data-other]') !== null");
      assert.match(await role(PO), /Ravi Menon, product owner, .*, entered by Paul Weber\.$/);
      assert.deepEqual(await sentTo('', 'GET'), before); // so it does not keep the session alive, also not with the mockup
    },
  ],
];
