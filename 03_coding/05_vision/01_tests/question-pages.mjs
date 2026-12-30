// The questions of the vision canvas, one at a time, in a real browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { DESCRIPTION, NEEDED, PROJECT, VISION } from './site.mjs';

const { rajesh } = PEOPLE;
const QUESTIONS = Array.from({ length: 20 }, (_, index) => `Q${String(index + 1).padStart(2, '0')}`);
/** The table stands behind the last question about size. */
const PLACES = [...QUESTIONS.slice(0, 17), 'volumes', ...QUESTIONS.slice(17)];

export const questionPageTests = ({ siteOf }) => {
  /** Somebody at one question. */
  const at = (t, one = 'Q01', more = {}) =>
    siteOf(t, { part: `${VISION}/questions/${one}`, title: 'Questions', ...more });

  return [
    [
      'BR-VIS-01: all 20 questions and the table are reached in order with "Next", answered and saved, and the progress equals a count by hand',
      async (t) => {
        const site = await at(t);
        const { read, type, press, atQuestion, text, texts, save, visionNow, answersNow, inPage, problems } = site;
        const steps = () => read('history.length');
        const before = await steps();
        for (const [index, one] of PLACES.entries()) {
          await atQuestion(one);
          if (index > 0) assert.equal(await read('document.activeElement.tagName'), 'H1', one); // the title, then the question
          assert.match(
            await text('[data-count]'),
            new RegExp(`· ${QUESTIONS.filter((id) => PLACES.indexOf(id) < index).length} of 20 answered`),
          );
          assert.deepEqual(await inPage('.card > progress', '[one.value, one.max].join()'), [`${index + 1},21`]);
          if (one === 'volumes') assert.equal(await text('form h2'), 'Put your figures into the table');
          else {
            assert.match(await text('form h2'), new RegExp(`^${one} .+\\?|^${one} `));
            const isNeeded = (await texts('form h2 .tag')).includes('Needed');
            assert.equal(isNeeded, NEEDED.includes(one), one); // RULE-VIS-01
            assert.match(await text('#example'), /^For example: ./);
            assert.equal(await read("document.querySelector('#answer').getAttribute('aria-labelledby')"), 'question');
            await type('answer', `Answer to ${one}`);
          }
          if (one === PLACES.at(-1)) break;
          await read(
            "[...document.querySelectorAll('[data-go]')].find((button) => button.textContent === 'Next').focus()",
          );
          await press('Enter');
        }
        assert.equal(await steps(), before); // "Back" of the browser leads out of the questions
        assert.deepEqual(await answersNow(), {}); // moving saves nothing
        await save('Answers saved in r0.1.');
        const { data } = await visionNow();
        assert.deepEqual([data.progress.answered, data.progress.missing], [20, []]);
        assert.deepEqual(await answersNow(), Object.fromEntries(QUESTIONS.map((id) => [id, `Answer to ${id}`])));
        assert.deepEqual(await texts('nav .chunk .badge'), [
          ...['✓3 of 3', '✓5 of 5', '✓1 of 1', '✓2 of 2', '✓1 of 1', '✓5 of 5', '✓3 of 3'],
        ]);
        assert.equal(await text('form .row a'), 'See all answers');
        assert.deepEqual(await site.stored(), []);
        assert.deepEqual(problems, []);
      },
    ],
    [
      'BR-VIS-01: /questions opens the first one, a step opens its first question, "Back" goes back, and the last one leads to all answers',
      async (t) => {
        const site = await at(t, '', { part: `${VISION}/questions` });
        const { read, atQuestion, text, choose, inPage, click, titled, type, until } = site;
        await atQuestion('Q01');
        assert.equal(
          await read(
            "document.querySelector('[data-go]').closest('form') !== null || document.querySelector('form [data-go]').disabled",
          ),
          true,
        );
        assert.equal(await text('summary'), 'Step 1 of 7: Your idea · 0 of 20 answered');
        assert.equal(await read("document.querySelector('details').open"), false); // the question comes first
        await type('answer', 'Typed');
        await click('nav .chunk:nth-child(6)');
        await atQuestion('Q13');
        assert.deepEqual(await inPage('nav .chunk[aria-current=step]', 'one.textContent'), ['6 How big○0 of 5']);
        assert.match(await text('form .muted'), /^Think of the first year\./);
        await choose('Back');
        await atQuestion('Q12');
        await click('nav .chunk:nth-child(1)');
        await atQuestion('Q01');
        assert.equal(await site.typedIn('answer'), 'Typed'); // and nobody was asked about leaving
        await type('answer', '');
        await click('nav .chunk:nth-child(7)');
        await atQuestion('Q18');
        await choose('Next');
        await atQuestion('Q19');
        await choose('Next');
        await atQuestion('Q20');
        await click('form .row a');
        await titled('Vision canvas');
        await until(`location.hash === '${VISION}'`);
      },
    ],
    [
      'RULE-VIS-02: "Does not apply" is offered for Q07, Q08 and Q15 only, counts as an answer, and gives the text back',
      async (t) => {
        const site = await at(t);
        const { goOn, texts, type, choose, atQuestion, text, typedIn, save, answersNow, focused, has, visionNow } =
          site;
        const offered = [];
        for (const one of QUESTIONS) {
          await goOn(`${VISION}/questions/${one}`, 'Questions');
          await atQuestion(one);
          if ((await texts('form button')).includes('Does not apply')) offered.push(one);
        }
        assert.deepEqual(offered, ['Q07', 'Q08', 'Q15']);
        await goOn(`${VISION}/questions/Q07`, 'Questions');
        await atQuestion('Q07');
        await type('answer', 'Only for us');
        await choose('Does not apply');
        await atQuestion('Q08');
        assert.match(await text('[data-count]'), /1 of 20/);
        await choose('Back');
        await atQuestion('Q07');
        assert.equal(await text('[data-none]'), 'This does not apply. It counts as an answer.');
        assert.equal(await has('#answer'), false);
        await choose('Answer it after all');
        await site.until("document.querySelector('#answer') !== null");
        assert.deepEqual([await typedIn('answer'), await focused()], ['Only for us', 'answer']);
        // What is not sent cannot be too long.
        await site.read(
          "{ const one = document.querySelector('#answer'); one.value = 'x'.repeat(4001); one.dispatchEvent(new Event('input', { bubbles: true })); }",
        );
        await choose('Does not apply');
        await atQuestion('Q08');
        await save('Answers saved in r0.1.');
        assert.deepEqual(await answersNow(), { Q07: 'none' });
        assert.equal((await visionNow()).data.progress.answered, 1);
      },
    ],
    [
      'BR-VIS-04, RULE-VIS-05: what the project says stands under an empty field, and only the person puts it in',
      async (t) => {
        const site = await at(t);
        const { text, read, typedIn, click, type, focused, save, answersNow, until } = site;
        const isOffered = () => read("document.querySelector('[data-suggested]')?.checkVisibility() === true");
        assert.match(await text('[data-suggested]'), new RegExp(`^Your project says: ${DESCRIPTION}`));
        assert.equal(await typedIn('answer'), '');
        await type('answer', 'Mine');
        assert.equal(await isOffered(), false);
        await type('answer', 'x');
        await read(
          "{ const one = document.querySelector('#answer'); one.value = ''; one.dispatchEvent(new Event('input', { bubbles: true })); }",
        );
        assert.equal(await isOffered(), true);
        await click('[data-use]');
        assert.deepEqual([await typedIn('answer'), await focused(), await isOffered()], [DESCRIPTION, 'answer', false]);
        assert.deepEqual(await answersNow(), {});
        await save('Answers saved in r0.1.');
        assert.deepEqual(await answersNow(), { Q01: DESCRIPTION });
        await site.next('Q02');
        await until("document.querySelector('[data-suggested]') === null");
      },
    ],
    [
      'GEN-06, RULE-VIS-04: the save pair names the revision that each button writes, and keeps the focus',
      async (t) => {
        const site = await at(t);
        const { text, texts, type, click, said, save, visionNow, focused, noticed, until, press, read } = site;
        assert.deepEqual(
          [await text('#why'), await texts('.save button')],
          ['Nothing is needed for saving. Saving starts r0.1.', ['Save']],
        );
        await click('[data-save=update]');
        await noticed('There is nothing to save yet.');
        assert.equal((await visionNow()).data.revision, null);
        await type('answer', 'One');
        await save('Answers saved in r0.1.');
        const PAIR = 'Save updates r0.1. Save as revision keeps r0.1 and starts r0.2.';
        await until(`document.querySelector('#why')?.textContent.trim() === '${PAIR}'`);
        assert.deepEqual(await texts('.save button'), ['Save', 'Save as revision']);
        assert.equal(await focused(), 'update');
        await type('answer', 'Two');
        await read("document.querySelector('[data-save=revision]').focus()");
        await press('Enter');
        await said('Answers saved as r0.2.');
        await until("document.querySelector('#why')?.textContent.includes('Save updates r0.2.')");
        assert.equal(await focused(), 'revision');
        const { data } = await visionNow();
        assert.deepEqual([data.revision, data.saved.by], ['r0.2', 'Tom Berg']);
      },
    ],
    [
      'BR-VIS-03: an answer with more than 4,000 characters is said at its field, from any place, and stays whole',
      async (t) => {
        const site = await at(t);
        const { read, wrongAt, atQuestion, next, focused, click, until, answersNow, save, sentTo } = site;
        const set = (length) =>
          read(
            `{ const one = document.querySelector('#answer'); one.value = 'x'.repeat(${length}); one.dispatchEvent(new Event('input', { bubbles: true })); one.dispatchEvent(new Event('change', { bubbles: true })); }`,
          );
        await set(4001);
        const WRONG = [true, 'This has more than 4,000 characters.', true];
        assert.deepEqual(await wrongAt('answer'), WRONG);
        await next('Q02');
        await click('[data-save=update]');
        await atQuestion('Q01');
        await until("document.activeElement.name === 'answer'");
        assert.deepEqual([await wrongAt('answer'), await focused()], [WRONG, 'answer']);
        assert.equal(await read("document.querySelector('#answer').value.length"), 4001);
        assert.deepEqual(await sentTo('/answers', 'PUT'), []);
        await set(4000);
        assert.deepEqual(await wrongAt('answer'), [false, '', true]);
        await save('Answers saved in r0.1.');
        assert.equal((await answersNow()).Q01.length, 4000);
      },
    ],
    [
      'BR-VIS-03: a mistake that only the server finds is said at its field, also at another place',
      async (t) => {
        const site = await at(t, 'Q02');
        const { type, read, next, click, atQuestion, until, wrongAt } = site;
        await type('answer', 'Fine');
        await next('Q03');
        await type('answer', 'Not fine');
        // The answer of a server that knows a rule that this page does not have.
        await read(
          `{ const real = window.fetch; window.fetch = async (address, given) => { if (given?.method !== 'PUT') return real(address, given); window.fetch = real; return new Response(JSON.stringify({ code: 'wrong_input', message: 'Look at your answers.', fields: { 'answers.0.text': 'This says nothing.' }, request: 'r' }), { status: 422 }); }; }`,
        );
        await click('[data-save=update]');
        await atQuestion('Q02');
        await until("document.activeElement.name === 'answer'");
        assert.deepEqual(await wrongAt('answer'), [true, 'This says nothing.', true]);
        assert.equal(await site.typedIn('answer'), 'Fine');
      },
    ],
    [
      'BR-VIS-05, RULE-VIS-12: what was answered later can be corrected, removed and kept at the end of the questions',
      async (t) => {
        const site = await at(t, 'Q20', {
          async before({ saveAs, addLater }) {
            await saveAs(rajesh, { answers: { Q01: 'An app' } });
            await addLater(rajesh, [
              ['5', 'By when?', 'In March'],
              ['2', 'Who pays?', 'The company'],
              ['8', 'Who else?', 'Nobody'],
            ]);
          },
        });
        const {
          next,
          atQuestion,
          text,
          texts,
          inPage,
          type,
          click,
          focused,
          wrongAt,
          save,
          visionNow,
          goOn,
          until,
          choose,
          read,
        } = site;
        await next('later');
        assert.equal(await text('summary'), 'After the questions: Answered later · 1 of 20 answered');
        assert.deepEqual(await texts('[data-later] label'), ['By when?', 'Who pays?', 'Who else?']);
        // §2 also stands for "no section", so it is not shown.
        assert.deepEqual(await texts('[data-later] .hint'), ['LA-01, §5', 'LA-02', 'LA-03, §8']);
        await type('LA-01', 'In April');
        await click('[data-remove-later=LA-02]');
        assert.match(
          await text('[data-later=LA-02]'),
          /^Who pays\?\s*Your answer is removed with the next save\. Keep it LA-02$/,
        );
        assert.equal(await read('document.activeElement.dataset.bringBack'), 'LA-02');
        await click('[data-bring-back=LA-02]');
        assert.equal(await site.typedIn('LA-02'), 'The company');
        await click('[data-remove-later=LA-02]');
        await type('LA-03', ' ');
        await choose('Back');
        await atQuestion('Q20');
        await click('[data-save=update]');
        await atQuestion('later');
        await until("document.activeElement.name === 'LA-03'");
        assert.deepEqual(await wrongAt('LA-03'), [true, 'Write an answer, or remove it.', true]);
        await type('LA-03', 'Two others');
        await save('Answers saved in r0.1.');
        const { later } = (await visionNow()).data;
        assert.deepEqual(
          later.map(({ id, answer }) => [id, answer]),
          [
            ['LA-01', 'In April'],
            ['LA-03', 'Two others'],
          ],
        );
        assert.deepEqual(await texts('[data-later] label'), ['By when?', 'Who else?']);
        await goOn(VISION, 'Vision canvas');
        assert.deepEqual(await inPage('[data-card=answers] a[href$=later]', 'one.textContent'), [
          '2 questions answered later',
        ]);
        // Without the last one the place is gone.
        await goOn(`${VISION}/questions/later`, 'Questions');
        await atQuestion('later');
        await click('[data-remove-later=LA-01]');
        await click('[data-remove-later=LA-03]');
        await save('Answers saved in r0.1.');
        await atQuestion('Q01');
        assert.equal(await focused(), 'update');
      },
    ],
    [
      'RULE-VIS-01: when the draft needs the figure of the table, "Registered users" answers Q13, and the page follows with the save',
      async (t) => {
        const site = await at(t, 'volumes');
        const { type, save, texts, visionNow, goOn } = site;
        assert.equal((await texts('nav .chunk .badge'))[5], '○0 of 5');
        await type('normal-0', '330');
        await save('Answers saved in r0.1.');
        assert.equal((await visionNow()).data.progress.missing.includes('Q13'), false);
        assert.equal((await texts('nav .chunk .badge'))[5], '◐1 of 5');
        await goOn(`${PROJECT}/runs`, 'Runs');
      },
    ],
  ];
};
