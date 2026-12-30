// The pages of the chunks in a real browser: prompt, answer, check, questions, text and save. Text that is not saved is in
// chunk-unsaved-pages.mjs. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { TEXTS } from './drafts.mjs';
import { ANSWERED, CANVAS, DESCRIPTION, PROJECT, SDC, TITLES, VISION } from './site.mjs';

const { meera, rajesh, paul } = PEOPLE;
export const ask = (section, question, recommended, why = '') => ({ section, question, why, recommended });
export const WHEN = ask('5', 'By when should there be no more paper registers?', 'In March.', 'The goal has no date.');
export const WHO = ask('7', 'Who else offers this?', 'Nobody.');
const COUNTRY = ask('7', 'In which countries?', 'India.');
export const TO_ADD = 'Add your answers and ask again, or keep the question open.';
export const SAVES_IN = 'Save updates r0.1. Save as revision keeps r0.1 and starts r0.2.';

/** A page of a chunk, with everything answered that the draft needs. chunks: those that are saved already. */
export const chunkPlace =
  (siteOf) =>
  async (t, chunk = 'B', { chunks = '', before = () => {}, ...more } = {}) => {
    const site = await siteOf(t, {
      ...{ part: `${VISION}/${chunk}`, title: TITLES[chunk] },
      async before(place) {
        await place.saveAs(rajesh, ANSWERED);
        for (const one of chunks) await place.saveChunkAs(rajesh, one);
        await before(place);
      },
      ...more,
    });
    const openChunk = async (one) => {
      await site.goTo(`${VISION}/${one}`);
      await site.atChunk(one);
    };
    /** From the beginning, after a colleague did something. */
    const again = async (one = chunk) => {
      await site.goOn(VISION, CANVAS);
      await openChunk(one);
    };
    const written = () => site.read("document.querySelector('#text').value");
    const statusOf = async (one) => (await site.chunkNow(one)).data.status;
    return { ...site, openChunk, again, written, statusOf };
  };

export const chunkPageTests = ({ siteOf }) => {
  const onChunk = chunkPlace(siteOf);
  const checksOf = (site, result) =>
    site.texts('.checks li').then((all) => all.filter((one) => one.includes(result)).map((one) => one.slice(1)));

  return [
    [
      'BR-VIS-06, VIS-04, GEN-02: with the keyboard: five answers become five chunks with 16 sections, each save opens the next one, and the last one the overview',
      async (t) => {
        const site = await onChunk(t, 'A', { part: VISION, title: CANVAS });
        const { read, press, atChunk, answerFor, readAnswer, said, text, texts, titled, ready, goOn, problems } = site;
        assert.deepEqual(await texts('[data-card=vision] [data-next]'), ['Draft chunk A']);
        await read("document.querySelector('[data-next]').focus()");
        await press('Enter');
        for (const chunk of ['A', 'B', 'C', 'D', 'E']) {
          await atChunk(chunk);
          assert.equal(await read('document.activeElement.tagName'), 'H1');
          assert.deepEqual(await texts('.crumb li'), ['Stages', SDC, CANVAS, `Chunk ${chunk}`]);
          assert.equal(await text('.side [aria-current] .t'), CANVAS);
          assert.match(await text('.head p'), /^○Not started SDC-VISION-001 .*· RUN-002$/);
          await readAnswer(await answerFor(chunk));
          assert.deepEqual(await checksOf(site, 'Blocking'), [], chunk);
          assert.ok((await checksOf(site, 'Passed')).length > 0);
          await read("document.querySelector('[data-save=update]').focus()");
          await press('Enter');
          await said(`Chunk ${chunk} saved in r0.1. Not published yet.`);
        }
        await titled(CANVAS);
        await ready();
        await goOn(`${PROJECT}/runs/RUN-002/read/SDC-VISION-001`, 'Vision');
        const all = (await texts('[data-text]')).join(' ');
        const sections = [...all.matchAll(/## (\d+)\. /g)].map(([, number]) => Number(number));
        assert.deepEqual(
          sections,
          Array.from({ length: 16 }, (_, index) => index + 1),
        );
        await goOn(VISION, CANVAS);
        assert.ok((await texts('[data-card=vision] .chunk')).every((one) => one.endsWith('✎Draft')));
        assert.equal(await site.has('[data-next]'), false);
        assert.deepEqual([await site.stored(), problems], [[], []]);
      },
    ],
    [
      'BR-VIS-08, RULE-VIS-27, GEN-08: the prompt can be read, shows its size and the packs with a rule, is copied as it is, and the page says that it leaves SIA',
      async (t) => {
        const site = await onChunk(t);
        const { text, read, click, said, says, sentTo, save: _save, again, promptNow } = site;
        const prompt = () => read("document.querySelector('#prompt').value");
        const shown = await prompt();
        assert.ok(shown.includes('Answer to Q09') && shown.includes('=== SIA TEXT ==='));
        assert.ok(!shown.includes('Answer to Q12')); // B does not use it
        const size = [...shown].length.toLocaleString('en-US');
        assert.equal(await text('[data-card=prompt] .tag'), `${size} characters`);
        assert.equal(await text('[data-packs]'), 'Compliance packs: no rule for the vision');
        assert.equal(
          await text('#leaves'),
          'Run it in the assistant of your choice. What you copy leaves SIA, so use only an assistant that your company allows.',
        );
        const clipboard = (work) =>
          read(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: ${work} } })`);
        await clipboard('async (one) => { window.copied = one; }');
        await click('[data-copy]');
        await said('Prompt copied.');
        assert.equal(await read('window.copied'), shown);
        await clipboard('undefined'); // without HTTPS there is none
        await click('[data-copy]');
        await says('[data-copied]', 'press Ctrl+C to copy it.');
        const selected =
          '(() => { const one = document.activeElement; return one.value.slice(one.selectionStart, one.selectionEnd); })()';
        assert.equal(await read(selected), shown);
        assert.deepEqual(await sentTo('/check', 'POST'), []);

        site.saveProject({ customer: 'AISMITH', description: DESCRIPTION, packs: ['togaf'] });
        assert.deepEqual((await promptNow('B')).packs, ['TOGAF']);
        await again();
        assert.equal(await text('[data-packs]'), 'Compliance packs: TOGAF');
        assert.ok((await prompt()).includes('TOGAF-01'));
      },
    ],
    [
      'BR-VIS-07, RULE-VIS-14, RULE-VIS-15: half an answer and a missing section are refused with what to do, blocking first, and the text can be corrected by hand and checked again',
      async (t) => {
        const site = await onChunk(t);
        const { choose, wrongAt, readAnswer, texts, text, pair, type, click, until, answerFor, has, sentTo } = site;
        await choose('Read the answer');
        assert.deepEqual(await wrongAt('pasted'), [true, 'Paste the answer first.', true]);
        assert.deepEqual([await site.focused(), await sentTo('/check', 'POST')], ['pasted', []]);
        const whole = await answerFor('B');
        await readAnswer(whole.slice(0, 300));
        assert.match(
          await text('.checks li'),
          /^✕Blocking\s?The answer is not complete\. Copy it again with the copy button of the code block, from the first line to the last\./,
        );
        assert.deepEqual([await has('#text'), await pair()], [false, ['Read a complete answer before saving.', true]]);

        await readAnswer(whole.replace(/## 7\. Market[^=]*/, ''));
        const checks = await texts('.checks li');
        assert.match(checks[0], /^✕Blocking.*7/);
        const results = checks.map((one) => /Blocking|Warning|Passed/.exec(one)[0]);
        const order = ['Blocking', 'Warning', 'Passed'];
        assert.deepEqual(
          results,
          results.toSorted((a, b) => order.indexOf(a) - order.indexOf(b)),
        );
        const BLOCKED = 'Correct the blocking problem in the text and select "Check the text", or read another answer.';
        assert.deepEqual(await pair(), [BLOCKED, true]);
        await type('text', TEXTS.B.trim());
        assert.deepEqual(await pair(), [BLOCKED, true]);
        await click('[data-check-text]');
        await until("document.activeElement.id === 'check' && !document.querySelector('.checks .bad')");
        assert.deepEqual([await site.written(), await pair()], [TEXTS.B.trim(), [SAVES_IN_FIRST, false]]);
        assert.equal((await sentTo('/check', 'POST')).at(-1).body.kind, 'text');
        assert.equal((await site.chunkNow('B')).data.text, null); // only the save writes
        await click('[data-save=update]');
        await site.atChunk('C');
        assert.equal((await site.chunkNow('B')).data.text.trim(), TEXTS.B.trim());
      },
    ],
    [
      'RULE-VIS-19, RULE-VIS-15: a text that became wrong after its check is not saved, and the page then shows what is wrong with it',
      async (t) => {
        const site = await onChunk(t);
        const { readAnswer, answerFor, type, click, until, texts, pair, written, statusOf } = site;
        await readAnswer(await answerFor('B'));
        const wrong = TEXTS.B.replace('## 6. Products', '## 60. Products');
        await type('text', wrong);
        assert.equal((await pair())[1], false);
        await click('[data-save=update]');
        await until("document.activeElement.id === 'check' && document.querySelector('.checks .bad') !== null");
        assert.match(await site.text('[data-problem]'), /^Nothing was saved, because the text has a problem\./);
        assert.match((await texts('.checks li'))[0], /^✕Blocking.*6/);
        assert.deepEqual([await written(), (await pair())[1], await statusOf('B')], [wrong, true, 'not_started']);
        await type('text', ' ');
        await click('[data-check-text]');
        await until("document.querySelector('#text').getAttribute('aria-invalid') === 'true'");
        assert.match(await site.hint('text'), /^Write the text first/);
      },
    ],
    [
      'BR-VIS-05, RULE-VIS-12, BR-VIS-10: each question that came back is used, kept open or left out before the text is saved, and used ones are in the next prompt',
      async (t) => {
        const site = await onChunk(t);
        const { readAnswer, answerFor, decide, pair, type, choose, said, until, read, texts, inPage, visionNow } = site;
        await readAnswer(await answerFor('B', [WHEN, WHO, COUNTRY]));
        const card = '[data-card=questions]';
        assert.deepEqual(await texts(`${card} .field label`), [WHEN.question, WHO.question, COUNTRY.question]);
        assert.deepEqual(await inPage(`${card} textarea`, 'one.value'), ['In March.', 'Nobody.', 'India.']);
        assert.deepEqual(await texts(`${card} .hint`), ['§5. The goal has no date.', '§7', '§7']);
        assert.deepEqual(await inPage(`${card} [type=radio]:checked`, 'one.value'), ['use', 'use', 'use']);
        assert.deepEqual(await texts(`${card} fieldset:first-of-type .pick`), [
          'Use this answer',
          'Keep it as an open question, with this answer for now',
          'Leave it out',
        ]);
        assert.deepEqual(await pair(), [TO_ADD, true]);
        await decide(1, 'open');
        await type('answer-1', 'Nobody yet.');
        await decide(2, 'out');
        assert.deepEqual(await pair(), [TO_ADD, true]);
        await type('answer-0', 'In April.');
        await type('text', `${TEXTS.B.trim()}\n\nMore`);
        await choose('Add my answers and ask again');
        await said('1 answer added. The prompt is new.');
        await until("document.querySelector('#prompt')?.value.includes('In April.') === true");
        // The typed text and the question that stays open are still here. The others are decided.
        assert.equal(await site.written(), `${TEXTS.B.trim()}\n\nMore`);
        assert.deepEqual(await texts(`${card} .field label`), [WHO.question]);
        assert.deepEqual(await inPage(`${card} textarea`, 'one.value'), ['Nobody yet.']);
        assert.deepEqual([await site.typedIn('pasted'), (await pair())[1]], ['', false]);
        const { later } = (await visionNow()).data;
        assert.deepEqual(
          later.map(({ section, question, answer }) => [section, question, answer]),
          [['5', WHEN.question, 'In April.']],
        );
        // The person changes their mind and uses the kept one after all.
        await decide(0, 'use');
        await type('answer-0', 'Nobody at all.');
        await site.forget();
        await choose('Add my answers and ask again');
        await said('1 answer added. The prompt is new.');
        await until("document.querySelector('#prompt')?.value.includes('Nobody at all.') === true");
        assert.equal((await visionNow()).data.later.length, 2);
        await readAnswer(await answerFor('B', [WHO]));
        await decide(0, 'open');
        await type('answer-0', 'Nobody yet.');
        // Asked again: a new question is there too, and the kept one only once.
        await readAnswer(await answerFor('B', [WHO, COUNTRY]));
        assert.deepEqual(await texts(`${card} .field label`), [WHO.question, COUNTRY.question]);
        assert.deepEqual(await inPage(`${card} [type=radio]:checked`, 'one.value'), ['open', 'use']);
        await decide(1, 'out');
        assert.equal((await pair())[1], false);
        await read("document.querySelector('[data-save=update]').click()");
        await site.atChunk('C');
        assert.deepEqual(
          (await site.questionsNow()).map((one) => [one.question, one.chunk, one.section, one.text, one.answer]),
          [['OQ-001', 'B', '7', WHO.question, 'Nobody yet.']],
        );
      },
    ],
    [
      'RULE-VIS-12: an empty or too long answer is said at its field, without a used one nothing is added, and five open questions are too many for one save',
      async (t) => {
        const site = await onChunk(t);
        const { readAnswer, answerFor, decide, choose, says, until, wrongAt, read, pair, sentTo, type } = site;
        const fill = (index, expression) =>
          read(
            `{ const one = document.querySelector('[name=answer-${index}]'); one.value = ${expression}; one.dispatchEvent(new Event('input', { bubbles: true })); one.dispatchEvent(new Event('change', { bubbles: true })); }`,
          );
        const four = [WHEN, WHO, COUNTRY, ask('6', 'Which services?', 'None.')];
        await readAnswer(await answerFor('B', four));
        await fill(0, "' '");
        await choose('Add my answers and ask again');
        await until("document.activeElement.name === 'answer-0'");
        assert.deepEqual(await wrongAt('answer-0'), [true, 'Write an answer, or choose something else.', true]);
        await fill(0, "'x'.repeat(2001)");
        assert.deepEqual(await wrongAt('answer-0'), [true, 'Write an answer of up to 2,000 characters.', true]);
        for (const index of [0, 1, 2, 3]) await decide(index, 'open');
        assert.deepEqual(await wrongAt('answer-0'), [true, 'Write an answer of up to 1,000 characters.', true]);
        assert.deepEqual(await pair(), [
          'The answer to an open question is too long. It can have up to 1,000 characters.',
          true,
        ]);
        await type('answer-0', 'In March.');
        assert.equal((await pair())[1], false);
        await choose('Add my answers and ask again');
        await says('[data-card=questions] [data-notice]', 'Choose "Use this answer" for a question first.');
        assert.deepEqual(await sentTo('later-answers', 'POST'), []);
        await readAnswer(await answerFor('B', [ask('5', 'A fifth one?', 'Yes.')]));
        await decide(4, 'open');
        assert.deepEqual(await pair(), [
          'One save can keep 4 questions open. Answer the others, or leave them out.',
          true,
        ]);
        await decide(4, 'out');
        assert.equal((await pair())[1], false);
      },
    ],
    [
      'RULE-VIS-20: a saved text is corrected and saved without a new prompt, and keeps what it was built with',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { pair, type, written, chunkNow, saveAs, again, click, atChunk, sentTo, stored, until } = site;
        assert.deepEqual(
          [await written(), await pair()],
          [(await chunkNow('B')).data.text, ['Nothing has changed.', true]],
        );
        const before = (await chunkNow('B')).data.made_from;
        // Q05 changed since. The corrected text was still built with the earlier one.
        await saveAs(rajesh, { answers: { Q05: 'India' } });
        await again();
        const own = `${TEXTS.B.trim()}\n\nBy hand.`;
        await type('text', own);
        assert.deepEqual(await pair(), [SAVES_IN, false]);
        await click('[data-check-text]');
        await until("document.activeElement.id === 'check'");
        assert.match((await site.texts('.checks li')).join(), /The answer to Q05|Q05 changed/);
        await click('[data-save=update]');
        await atChunk('C');
        const { body } = (await sentTo('/chunks/B', 'PUT'))[0];
        assert.deepEqual([body.made_from, body.text], [before, own]);
        const { data } = await chunkNow('B');
        assert.deepEqual([data.made_from, data.status, data.text.trim()], [before, 'draft', own]);
        assert.deepEqual(await stored(), []);
        // Typed back to what is saved: nothing is left to save.
        await site.openChunk('B');
        const saved = await written();
        await type('text', 'x');
        await type('text', saved);
        assert.deepEqual([await pair(), await stored()], [['Nothing has changed.', true], []]);
      },
    ],
    [
      'RULE-VIS-21, RULE-VIS-23, BR-VIS-09: before the save the questions name the chunks, then those give the reason, keep their text, and are drafted again or saved as they are',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'ABCDE', part: `${VISION}/questions/Q09`, title: 'Questions' });
        const { type, text, texts, save, goOn, click, pair, statusOf, written, atChunk, openChunk, said } = site;
        await type('answer', 'Another goal');
        assert.equal(await text('[data-marks]'), 'Chunks B and E will need regeneration.');
        await save('Answers saved in r0.1.');
        await goOn(VISION, CANVAS);
        const marked = (await texts('[data-card=vision] .chunk')).map((one) => one.endsWith('⟳Needs regeneration'));
        assert.deepEqual(marked, [false, true, false, false, true]);
        assert.equal(await text('[data-next]'), 'Draft chunk B again');
        await click('[data-next]');
        await atChunk('B');
        assert.match(await text('.head p'), /^⟳Needs regeneration/);
        assert.match(await text('[data-reason]'), /^This chunk needs regeneration\. .*Q09 changed.* Its text stays/);
        assert.equal((await written()).trim(), TEXTS.B.trim());
        assert.ok((await site.read("document.querySelector('#prompt').value")).includes('Another goal'));
        // It is still right, so it is saved as it is.
        assert.deepEqual(await pair(), [SAVES_IN, false]);
        await click('[data-save=update]');
        await said('Chunk B saved in r0.1. Not published yet.');
        await atChunk('C');
        assert.deepEqual([await statusOf('B'), await statusOf('E')], ['draft', 'needs_regeneration']);
        await openChunk('B');
        assert.equal(await site.has('[data-reason]'), false);
      },
    ],
    [
      'RULE-VIS-13, RULE-VIS-01: the page names the answers and the chunk that come first, each with a link, and a chunk that is only not validated lets a person continue',
      async (t) => {
        const { Q02: _open, ...others } = ANSWERED.answers;
        const site = await siteOf(t, {
          ...{ part: `${VISION}/C`, title: TITLES.C },
          before: ({ saveAs }) => saveAs(rajesh, { ...ANSWERED, answers: { ...others, Q12: '' } }),
        });
        const { text, inPage, goTo, atChunk, saveAs, saveChunkAs, has, read, pair, click, sentTo, goOn } = site;
        const openChunk = async (one) => {
          await goOn(VISION, CANVAS);
          await goTo(`${VISION}/${one}`);
          await atChunk(one);
        };
        assert.equal(await text('[data-instead] h2'), 'Some answers are still missing');
        assert.deepEqual(await inPage('[data-instead] p a', "[one.textContent, one.getAttribute('href')].join()"), [
          `Q02,${VISION}/questions/Q02`,
          `Q12,${VISION}/questions/Q12`,
        ]);
        assert.deepEqual(
          [await has('#prompt'), (await pair())[1], await sentTo('/prompts/', 'GET')],
          [false, true, []],
        );
        await goOn(VISION, CANVAS);
        assert.equal(await text('[data-card=vision] [data-why]'), 'Answer Q02 and Q12 first.');

        await saveAs(rajesh, ANSWERED);
        await openChunk('C');
        assert.equal(await text('[data-instead] h2'), 'Another chunk comes first');
        assert.deepEqual(await inPage('[data-instead] .btn', "[one.textContent, one.getAttribute('href')].join()"), [
          `Open chunk B,${VISION}/B`,
        ]);
        await click('[data-instead] .btn');
        await atChunk('B');
        assert.equal(await text('[data-before] b'), 'Chunk A has no text yet.'); // B does not need it
        assert.equal(await has('#prompt'), true);
        await saveChunkAs(rajesh, 'B');
        await openChunk('E');
        assert.deepEqual(await inPage('[data-instead] .btn', 'one.textContent'), ['Open chunk C']);
        await openChunk('C');
        assert.equal(
          await text('[data-before]'),
          'Chunk B is not validated yet. If it changes, this chunk may need regeneration. Continue anyway'.replace(
            '. Continue',
            '.Continue',
          ),
        );
        await click('[data-continue]');
        assert.deepEqual([await has('[data-before]'), await read('document.activeElement.tagName')], [false, 'H1']);
        await openChunk('C');
        assert.equal(await has('[data-before]'), false); // the person has decided
        site.validate('B');
        await openChunk('B');
        assert.equal(await has('[data-before]'), false); // it is validated itself
      },
    ],
    [
      'GEN-06, RULE-VIS-04: the save pair names the revision that each button writes, and a validated text is locked, so both start the next one',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { type, pair, click, said, atChunk, openChunk, again, chunkNow, texts, written, sentTo } = site;
        assert.deepEqual(await texts('[data-save]'), ['Save', 'Save as revision']);
        await type('text', `${await written()}\nOne`);
        assert.deepEqual(await pair(), [SAVES_IN, false]);
        await click('[data-save=revision]');
        await said('Chunk B saved as r0.2. Not published yet.');
        await atChunk('C');
        assert.equal((await sentTo('/chunks/B', 'PUT'))[0].body.as, 'revision');
        site.validate('B');
        await openChunk('B');
        assert.match(await site.text('.head p'), /^✓Validated/);
        await type('text', `${await written()}\nTwo`);
        assert.deepEqual(await pair(), [
          'The text of r0.2 is validated and locked, so both buttons start r0.3.',
          false,
        ]);
        await click('[data-save=update]');
        await said('Chunk B saved as r0.3. Not published yet.');
        await again();
        assert.deepEqual(
          [(await chunkNow('B')).data.seen.revision, (await chunkNow('B')).data.status],
          ['r0.3', 'draft'],
        );
      },
    ],
    [
      'RULE-VIS-27, BR-VIS-07: a pasted answer belongs to the prompt that was copied last, also when SIA made another one meanwhile',
      async (t) => {
        const site = await onChunk(t);
        const { read, click, until, saveAs, again, readAnswer, answerFor, texts, sentTo, stored, promptNow } = site;
        await read(
          "Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { window.copies = (window.copies ?? 0) + 1; } } })",
        );
        const { made_from } = await promptNow('B');
        await click('[data-copy]');
        await until('window.copies === 1');
        await saveAs(meera, { answers: { Q09: 'Another goal' } });
        await again();
        assert.equal(await site.has('[data-back]'), false); // nothing was pasted, so nothing is back
        await readAnswer(await answerFor('B'));
        const warnings = async () => (await texts('.checks li')).filter((one) => one.includes('Q09'));
        assert.equal((await warnings()).length, 1);
        assert.deepEqual((await sentTo('/check', 'POST'))[0].body.made_from, made_from);
        await click('[data-save=update]');
        await site.atChunk('C');
        assert.deepEqual((await sentTo('/chunks/B', 'PUT'))[0].body.made_from, made_from);
        // Only the marks of the copied prompt are left. They have no name, because nobody typed them.
        assert.deepEqual(
          (await stored()).map(({ name }) => name),
          [''],
        );
        // Copied again, so the next answer belongs to the prompt of now.
        await site.openChunk('B');
        await click('[data-copy]');
        await until('window.copies === 2');
        await readAnswer(await answerFor('B'));
        assert.deepEqual(await warnings(), []);
      },
    ],
    [
      'BR-VIS-08: with answers that are not saved the page asks to save first, and what was pasted before stays',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        await site.type('pasted', 'Half');
        const tab = await site.openTab(`${VISION}/questions/Q03`, 'Questions');
        await tab.type('answer', 'Not saved');
        await site.reload(TITLES.B);
        assert.equal(await site.text('.state h2'), 'Save your answers first');
        assert.equal(await site.text('.state p'), 'The prompt is made from your saved answers. Not saved yet: Q03.');
        assert.deepEqual([await site.has('#prompt'), await site.has('[data-kept]')], [false, true]);
        assert.equal((await site.written()).trim(), TEXTS.B.trim()); // it can still be read
        await tab.save('Answers saved in r0.1.');
        await site.reload(TITLES.B);
        assert.equal(await site.typedIn('pasted'), 'Half');
      },
    ],
    [
      'BR-VIS-12, RULE-VIS-03: a role that only reads, an inactive run and an archived project show the text, and nothing can be typed or sent',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B', id: paul });
        const { read, pair, written, again, text, openChunk, has, sentTo } = site;
        const isReadOnly = async (why) => {
          const open =
            "[...document.querySelectorAll('#view input, #view textarea')].filter((one) => !one.readOnly).length + document.querySelectorAll('#view button:not([disabled])').length";
          assert.equal(await read(open), 0);
          const [said, isOff] = await pair();
          assert.match(said, why);
          assert.equal(isOff, true);
        };
        await isReadOnly(/can write here/);
        assert.equal((await written()).trim(), TEXTS.B.trim());
        await openChunk('A');
        assert.equal(await text('[data-instead] h2'), 'This chunk has no text yet');
        site.deactivateRun('RUN-002');
        await again();
        assert.match(await text('[data-notices]'), /^No run is active\./);
        await isReadOnly(/can write here/); // the role comes first
        site.activateRun('RUN-002');
        site.step('archive');
        await again();
        assert.match(await text('[data-notices]'), /^This project is archived\./);
        assert.deepEqual([await has('#prompt'), await sentTo('/prompts/', 'GET')], [false, []]);
        assert.equal((await written()).trim(), TEXTS.B.trim());
      },
    ],
    [
      'S05-6: script text in an answer, a question, a check and a saved text is shown as text',
      async (t) => {
        const SCRIPT = '<img src=x onerror=alert(1)>';
        const site = await onChunk(t);
        const { readAnswer, answerFor, read, decide, click, atChunk, openChunk, problems, texts, goOn } = site;
        const isText = async () => assert.equal(await read("document.querySelector('img') === null"), true);
        const answer = await answerFor('B', [ask('5', SCRIPT, SCRIPT, SCRIPT)]);
        await readAnswer(answer.replace('Salaries are ready faster', SCRIPT));
        await isText();
        assert.equal((await texts('[data-card=questions] .field label'))[0], SCRIPT);
        await decide(0, 'open');
        await click('[data-save=update]');
        await atChunk('C');
        await isText();
        await openChunk('B');
        assert.ok((await site.written()).includes(SCRIPT));
        await isText();
        await goOn(VISION, CANVAS);
        assert.match(await site.text('[data-question=OQ-001]'), /<img/);
        await isText();
        await goOn(`${VISION}/context`, 'For the next stage');
        assert.match(await site.text('[data-part=goals]'), /<img/);
        await isText();
        await goOn(`${PROJECT}/runs/RUN-002/read/SDC-VISION-001`, 'Vision');
        await isText();
        assert.deepEqual(problems, []);
      },
    ],
    [
      'S11-5, S03-8: loading, load error and trying again, a chunk of a run that is not there, and no chunk F',
      async (t) => {
        const site = await onChunk(t, 'B', { chunks: 'B' });
        const { rule, goTo, goOn, titled, read, isHeld, release, until, click, atChunk, openChunk, noRules, type } =
          site;
        await goOn(VISION, CANVAS);
        await rule('hold', 'GET', '/chunks/B$');
        await goTo(`${VISION}/B`);
        await isHeld(1);
        await titled('Chunk B');
        assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
        await release();
        await atChunk('B');
        for (const part of ['/chunks/B$', '/prompts/B$', '/vision$']) {
          await goOn(VISION, CANVAS);
          await rule('fail', 'GET', part);
          await goTo(`${VISION}/B`);
          await until(
            "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
          );
          await click('[data-again]');
          await atChunk('B');
          await noRules();
        }
        // A check that gets no answer says so, and nothing is lost.
        await type('text', 'Mine');
        await rule('fail', 'POST', '/check$');
        await click('[data-check-text]');
        await until(
          "document.querySelector('[data-form=text] [data-notice]').textContent.includes('The server did not answer.')",
        );
        assert.equal(await site.written(), 'Mine');
        await site.reload(TITLES.B);
        await click('[data-discard]');
        await goOn(`${PROJECT}/runs/RUN-009/vision/B`, 'Run not found');
        await goOn(`${VISION}/F`, 'Page not found');
        await openChunk('B');
      },
    ],
  ];
};
/** The first save, whose document is not there yet. */
const SAVES_IN_FIRST = 'Saving starts r0.1.';
