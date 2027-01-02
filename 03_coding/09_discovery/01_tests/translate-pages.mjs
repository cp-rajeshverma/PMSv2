// The translation of expectations in a real browser: the prompt, the answer, its checks, and the questions that came back. pages.mjs
// runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { said as answered } from '../../08_configuration/01_tests/models-site.mjs';
import library from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { answerWith, business, EXPECTATIONS, item, MEERA, PROJECT, question, SDC, TITLE, TRANSLATE } from './site.mjs';

const { rajesh } = PEOPLE;
const PAGE = `${EXPECTATIONS}/translate`;
const PHONE = 'I want to approve on my phone.';
const SWAP = 'We often swap days.';
const two = (more = {}) => [
  item('EXP-001', 'You approve on your phone, and are reminded.', business('A manager approves on a phone.', more)),
  item('EXP-002', 'You swap days.', business('People swap days.', { belongs_to: 'new' })),
];
const HOW_LONG = question('EXP-001', 'After how long should you be reminded?');

export const translatePageTests = ({ siteOf }) => {
  const onPage = (t, { before = () => {}, wishes = [[PHONE], [SWAP, 'Elena Rossi']], ...more } = {}) =>
    siteOf(t, {
      ...{ part: PAGE, title: TRANSLATE },
      async before(place) {
        if (wishes.length > 0) await place.expectAs(rajesh, { added: wishes });
        await before(place);
      },
      ...more,
    });

  return [
    [
      'BR-DIS-03, RULE-DIS-07, RULE-DIS-10, RULE-DIS-12, RULE-DIS-13, RULE-DIS-40: the oldest ten go into the prompt, a wrong answer is refused in words, a question is answered, and the requirements wait for confirmation',
      async (t) => {
        const wishes = [[PHONE], [SWAP], ...Array.from({ length: 9 }, (_, index) => [`Wish ${index + 3}`])];
        const place = await onPage(t, { wishes });
        const { texts, text, read, type, readAnswer, isOff, press, says, until, entryNow, typedIn, stored } = place;
        const { titled, ready, expectationsNow, problems, said, cards, goOn, has } = place;
        assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, TITLE, 'Translate']);
        const names = await texts('[data-card=names] li');
        assert.deepEqual([names.length, names[0]], [10, `EXP-001 ${PHONE}`]);
        assert.equal(await text('[data-card=names] [data-waiting]'), '1 more waits for the next round.');
        const prompt = await read("document.querySelector('#prompt').value");
        assert.ok(prompt.includes(PHONE) && prompt.includes('=== SIA ITEMS ===') && !prompt.includes('Wish 11'));
        assert.match(await text('#leaves'), /^Run it in the assistant of your choice\. What you copy leaves SIA/);
        const rest = Array.from({ length: 8 }, (_, index) => {
          const id = `EXP-${String(index + 3).padStart(3, '0')}`;
          return item(id, `You want ${id}.`, business(`Something for ${id}.`));
        });

        await readAnswer('=== SIA ITEMS ===\n[');
        assert.match((await texts('[data-card=check] .checks li'))[0], /^✕Blocking/);
        assert.equal(await isOff('[data-show]'), true);
        assert.match(await text('#show-why'), /^Correct 1 blocking problem first\.$/);
        await readAnswer(answerWith([...two({ belongs_to: 'FEAT-09' }), ...rest]));
        assert.match((await texts('[data-card=check] .checks li')).join('\n'), /EXP-001 .*FEAT-09/);
        assert.equal(await isOff('[data-show]'), true);

        await readAnswer(answerWith([...two(), ...rest], [HOW_LONG]));
        assert.match((await texts('[data-card=check] .checks li')).join('\n'), /◆Warning.*new feature/);
        const shown = await text('[data-item="EXP-001"]');
        assert.match(shown, /You approve on your phone, and are reminded\. ?Business ?FEAT-01 Apply for leave/);
        assert.match(await text('[data-item="EXP-002"]'), /New feature/);
        assert.equal(await text('[data-card=questions] label'), HOW_LONG.question);
        assert.equal(await typedIn('answer-0'), 'Two days');
        assert.equal(await text('#answer-0-hint'), 'EXP-001. It is not said.');
        assert.equal(await text('#show-why'), 'The requirements assume the recommended answers.');
        await type('answer-0', 'One day');
        assert.match(await text('#show-why'), /^These requirements assume the recommended answers, and not yours\./);
        // Nothing is saved by reading.
        assert.ok((await expectationsNow()).data.expectations.every(({ requirements }) => requirements.length === 0));
        await press('[data-card=questions] form button');
        await said('1 answer added. The prompt is new.');
        await until("document.querySelector('#prompt')?.value.includes('One day') === true");
        assert.deepEqual((await entryNow('EXP-001')).answers, [{ question: HOW_LONG.question, answer: 'One day' }]);
        assert.deepEqual([await typedIn('pasted'), await has('[data-card=check]')], ['', false]);

        await readAnswer(answerWith([...two(), ...rest]));
        await press('[data-show]');
        await titled(TITLE);
        await ready();
        assert.equal((await cards()).length, 10);
        const { data } = await expectationsNow();
        assert.deepEqual([data.count.to_confirm, data.count.draft, data.count.confirmed], [10, 1, 0]);
        assert.deepEqual(await stored(), []);
        await goOn(PAGE, TRANSLATE);
        assert.deepEqual(await texts('[data-card=names] li'), ['EXP-011 Wish 11']);
        assert.deepEqual(problems, []);
        await says('[data-card=names]', 'Wish 11');
      },
    ],
    [
      'BR-DIS-02, S11-6, S03-5, RULE-DIS-05: a pasted answer comes back, taking it over twice adds nothing twice, and after a change it has to be read again',
      async (t) => {
        const place = await onPage(t);
        const { readAnswer, type, reload, text, typedIn, rule, press, says, sentTo, expectationsNow, titled } = place;
        const { explainAs, expectAs, goOn, click, has, until, stored, choose, noRules, isOff } = place;
        await readAnswer(answerWith(two(), [HOW_LONG]));
        await type('answer-0', 'Three days');
        await reload(TRANSLATE);
        assert.match(
          await text('[data-back]'),
          /^What you pasted (today|yesterday), \d\d:\d\d is back\. Nothing of it was taken over yet\./,
        );
        assert.equal(await typedIn('answer-0'), 'Three days');
        // Leaving asks nothing, because everything is kept.
        await goOn(EXPECTATIONS, TITLE);
        await goOn(PAGE, TRANSLATE);
        await click('[data-discard]');
        await until(
          "document.querySelector('[data-back]') === null && document.querySelector('#pasted')?.value === ''",
        );

        // Somebody changes an expectation that the answer is about: nothing is taken over, and the page says so.
        await readAnswer(answerWith(two()));
        await expectAs(rajesh, { changed: { 'EXP-002': ['We never swap days.'] } });
        await choose('Read the answer');
        await says('[data-card=check]', 'EXP-002 changed since this prompt was made. Make the prompt again.');
        assert.equal(await isOff('[data-show]'), true);
        /** A new prompt, whose answer fits what is saved now. */
        const withNewPrompt = async () => {
          await reload(TRANSLATE);
          await click('[data-discard]');
          await until(
            "document.querySelector('[data-back]') === null && document.querySelector('#pasted')?.value === ''",
          );
          await readAnswer(answerWith(two()));
          assert.equal(await isOff('[data-show]'), false);
        };
        await withNewPrompt();

        // Another text than the one that was read cannot be taken over (RULE-DIS-13).
        await type('pasted', answerWith([two()[0], item('EXP-002', 'x', business('Never shown.'))]));
        assert.equal(await isOff('[data-show]'), true);
        assert.equal(await text('#show-why'), 'You changed the answer. Read it again first.');
        await readAnswer(answerWith(two()));
        assert.equal(await isOff('[data-show]'), false);
        // Somebody changes one after it was read: the server refuses, the page says who, and the pasted text stays.
        await expectAs(rajesh, { changed: { 'EXP-001': ['Never on a phone.'] } });
        await press('[data-show]');
        await says('[data-problem]', 'Rajesh V changed EXP-001');
        assert.notEqual(await typedIn('pasted'), '');
        assert.ok((await expectationsNow()).data.expectations.every(({ requirements }) => requirements.length === 0));
        // Another vision is only a warning, and the person sees it before anything is taken over.
        await withNewPrompt();
        const vision = await place.textFor('C');
        await place.saveChunkAs(rajesh, 'C', { text: vision.replace('An employee asks', 'A person asks') });
        await press('[data-show]');
        await says('[data-refused]', 'Something changed since you read this answer.');
        assert.match(await text('[data-card=check]'), /The vision changed since/);
        assert.ok((await expectationsNow()).data.expectations.every(({ requirements }) => requirements.length === 0));

        await rule('lose', 'POST', '/translation$');
        await press('[data-show]');
        await says('[data-refused]', 'The server did not answer.');
        await press('[data-show]');
        await titled(TITLE);
        const sent = await sentTo('/translation', 'POST');
        assert.deepEqual([sent.length, new Set(sent.map(({ key }) => key)).size], [2, 1]);
        const { data } = await expectationsNow();
        assert.deepEqual(
          data.expectations.map(({ requirements }) => requirements.length),
          [1, 1],
        );
        await noRules();

        // An expectation that is no draft any more: the pasted text stays, and has to be read again.
        await explainAs(rajesh, 'EXP-001', 'Without a reminder');
        await goOn(PAGE, TRANSLATE);
        const again = answerWith([item('EXP-001', 'You approve on your phone.', business('Approve on a phone.'))]);
        await readAnswer(again);
        await place.translateAs(rajesh, [item('EXP-001', 'x', business('Of Rajesh.'))]);
        await press('[data-show]');
        await until("document.querySelector('[data-problem]') !== null");
        assert.equal(await text('.state h2'), 'Every expectation is translated');
        assert.equal(await has('[data-kept]'), true);
        assert.equal((await expectationsNow()).data.expectations[0].requirements.length, 1);
        assert.equal((await stored()).length, 1);
      },
    ],
    [
      'RULE-DIS-07, RULE-DIS-12, S11-5: without features in the vision, with an open question, when everything is translated and without the template the page says what is missing, with the way there',
      async (t) => {
        const empty = await onPage(t, { hasFeatures: false });
        assert.equal(await empty.text('.state h2'), 'The vision has no features yet');
        assert.match(await empty.text('.state p'), /They are in chunk C\.$/);
        assert.deepEqual(await empty.inPage('.state a', "one.getAttribute('href')"), [
          `${PROJECT}/runs/RUN-002/vision/C`,
          EXPECTATIONS,
        ]);

        const place = await onPage(t, {
          wishes: [[PHONE]],
          before: ({ translateAs }) => translateAs(rajesh, [item('EXP-001', 'x')], [HOW_LONG]),
        });
        const { text, texts, goOn, openIn, type, confirm, said, noDialog, has, translateAs } = place;
        assert.equal(await text('.state h2'), 'Nothing can be translated now');
        assert.match(await text('.state p'), /^EXP-001 waits .*Answer it in the list of the expectations\.$/);
        await goOn(EXPECTATIONS, TITLE);
        await openIn('[data-answer="EXP-001"]', 'A question about EXP-001');
        await type('reply', 'Two days');
        await confirm();
        await said('Your answer is saved.');
        await noDialog();
        await goOn(PAGE, TRANSLATE);
        assert.deepEqual(await texts('[data-card=names] li'), [`EXP-001 ${PHONE}`]);
        await translateAs(rajesh, [item('EXP-001', 'x', business('Approve on a phone.'))]);
        await goOn(EXPECTATIONS, TITLE);
        assert.equal(await has('[data-translate]'), false);
        await goOn(PAGE, TRANSLATE);
        assert.equal(await text('.state h2'), 'Every expectation is translated');
        assert.deepEqual(await texts('.state a'), ['Back to the expectations']);

        // An installation that has not imported version 3 of the library: expectations can be written, and nothing else.
        const templates = library.templates.filter(({ id }) => id !== 'expectations');
        const earlier = await onPage(t, { earlierLibrary: { ...library, version: 2, templates } });
        assert.equal(await earlier.text('.state h2'), 'Nothing can be translated now');
        assert.match(await earlier.text('#view'), /platform admin/);
        await earlier.goOn(EXPECTATIONS, TITLE);
        await earlier.add('Another wish', MEERA);
        await earlier.press('[data-save=update]');
        await earlier.said('Expectations saved in r0.1.');
      },
    ],
    [
      'GEN-03, RULE-DIS-40: SIA asks a model with the same prompt, the answer is read by itself, and a call that runs leads back to this page',
      async (t) => {
        const place = await onPage(t);
        const { sender, byModel, receivers, press, isRead, text, titled, calls, cards, until, goOn, isOff } = place;
        sender.plan(answered(answerWith(two())));
        await byModel();
        assert.match(await receivers(), /^Model ?Claude/);
        const prompt = await place.read("document.querySelector('#prompt').value");
        await press('[data-send]');
        await isRead();
        assert.equal(sender.sent[0].prompt.slice(0, 200), prompt.slice(0, 200));
        assert.match(await text('[data-answered]'), /^The last answer came from Claude.* It is checked below\./);
        assert.equal(await isOff('[data-show]'), false);
        assert.equal(calls()[0].prompt_name, 'expectations/next');
        // The address that the page of another prompt names for a call of this one.
        await goOn(`${EXPECTATIONS}/next`, TRANSLATE);
        await until("document.querySelector('[data-show]') !== null");
        await press('[data-show]');
        await titled(TITLE);
        await until("document.querySelector('.skel') === null"); // the title stands there before the list
        assert.deepEqual((await cards()).sort(), ['EXP-001', 'EXP-002']);
      },
    ],
  ];
};
