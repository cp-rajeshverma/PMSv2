// "SIA asks a model" on the pages of the vision, in a real browser. models-pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { ANSWERED, CANVAS, TITLES } from '../../05_vision/01_tests/site.mjs';
import { failed, held, OPUS, PROJECT, SDC, SONNET, said, VISION } from './models-site.mjs';

const { rajesh, elena, paul, tom } = PEOPLE;
const PLACE = '[data-by=model]';
const WHEN = { section: '5', question: 'By when?', why: 'No date.', recommended: 'In March.' };

export const answerPageTests = ({ siteOf }) => {
  /** A page of a chunk whose answers are there. chunks: those that are saved already. */
  const onChunk = async (t, chunk = 'B', { before = () => {}, ...given } = {}) => {
    const site = await siteOf(t, {
      ...{ part: `${VISION}/${chunk}`, title: TITLES[chunk] },
      ...given,
      async before(place) {
        await place.saveAs(rajesh, ANSWERED);
        await before(place);
      },
    });
    const back = async (one = chunk) => {
      await site.goOn(VISION, CANVAS);
      await site.goTo(`${VISION}/${one}`);
      await site.atChunk(one);
    };
    const written = () => site.read("document.querySelector('#text').value");
    return { ...site, back, written };
  };

  return [
    [
      'BR-CFG-12, BR-CFG-17, GEN-03, GEN-08: with the keyboard: a prompt is sent without copying, the person leaves, and finds the answer checked',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, receivers, press, sender, answerFor, read, text, texts, until, goOn, isRead, back } = site;
        assert.equal(await text('[data-suggested]'), 'Suggested model: Claude Opus 5.6');
        assert.equal(await read("document.querySelector('[data-copy]').className"), 'primary');
        const writing = held();
        sender.plan(writing);
        await byModel();
        assert.equal(await read('document.activeElement.dataset.way'), 'model'); // the focus stays on the switch
        assert.equal(await read("document.querySelector('[data-copy]').className"), '');
        assert.match(
          await receivers(),
          /^Model ?Claude Opus 5\.6 ?Who receives the prompt ?Anthropic\. Keeps prompts and answers for 30 days\. ?If it does not answer ?Claude Sonnet 5\.6, Anthropic\. ?Costs at most ?\$0\.6\d at list price$/,
        );
        await press('[data-send]');
        await until("document.activeElement.hasAttribute('data-writing')");
        await writing.asked;
        await until(`document.querySelector('[data-writing]').textContent.startsWith('Claude Opus 5.6 is writing.')`);
        await goOn(VISION, CANVAS); // leaving asks nothing
        writing.give(said(await answerFor('B', [WHEN])));
        await until('true');
        await back();
        await isRead();
        assert.ok((await texts('.checks li')).some((one) => one.includes('Passed')));
        assert.match(await site.written(), /^## 5\. Objectives/);
        assert.deepEqual(await texts('[data-card=questions] label:first-child'), ['By when?']);
        assert.match(await text('[data-answered]'), /^The last answer came from Claude Opus 5\.6\./);
        await site.decide(0, 'out');
        await site.save('Chunk B saved in r0.1.');
        await until(`document.querySelector('h1').textContent.startsWith('Chunk C:')`);
        assert.equal(await read("document.querySelector('[data-way=model]').getAttribute('aria-pressed')"), 'true'); // remembered
        await goOn(`${PROJECT}/usage`, 'Usage');
        const [entry] = await site.entries();
        assert.match(entry.join(' '), /Vision chunk B drafted.*Rajesh V|Vision chunk B drafted.*Tom Berg/);
        assert.match(entry.join(' '), /9,730,Measured \$0\.14/);
        await read("document.querySelector('details').open = true");
        assert.match(await text('[data-entries] details div'), /^Reported by the provider\. Input 3,480,/);
        await goOn(`${PROJECT}/calls`, 'Calls by SIA');
        assert.match((await texts('.kpi'))[0], /^Used\$0\.140% of the limit$/);
        const [{ answer, is_active }] = site.calls();
        assert.deepEqual([answer, is_active], [null, 0]); // saved, so nobody needs it any more
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'BR-CFG-16, RULE-CFG-22, RULE-CFG-32: when no model answers the page says what each did, and both ways go on. When the second one answers, it is named',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, sender, until, texts, text, answerFor, isRead, read } = site;
        sender.plan(failed('no_answer', { status: 529 }), failed('broken', { why: 'time' }));
        await byModel();
        await press('[data-send]');
        await until("document.querySelector('[data-failed]') !== null");
        assert.match(await text('[data-failed]'), /^No model answered\. Copy and paste works\. ?Copy and paste$/);
        assert.deepEqual(await texts(`${PLACE} dl:first-of-type dd`), [
          'It was overloaded, also at two more attempts.',
          'It did not finish in 10 minutes.',
        ]);
        assert.equal(await text('[data-send]'), 'Try again');
        await read("document.querySelector('[data-failed] [data-by-hand]').click()");
        assert.equal(await read("document.querySelector('[data-by=manual]').hidden"), false);
        await byModel();
        sender.plan(failed('no_answer', { status: 529 }), said(await answerFor('B')));
        await press('[data-send]');
        await isRead();
        assert.match(await text('[data-answered]'), /^The last answer came from Claude Sonnet 5\.6\./);
        sender.plan(said('Half', { end: 'too_long' }));
        await press('[data-send]');
        await until("document.querySelector('[data-failed]') !== null");
        assert.match(await text('[data-failed]'), /^The answer is not complete\. Copy and paste works\./);
        assert.match(await text(PLACE), /A platform admin can allow a longer answer/);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-CFG-31, S08-1: a person stops a call, and can send the prompt again at once',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, sender, until, text, said: heard, calls } = site;
        const writing = held();
        sender.plan(writing);
        await byModel();
        await press('[data-send]');
        await writing.asked;
        await until("document.querySelector('[data-stop]') !== null"); // the model can be asked before the page has its answer
        assert.match(await text(PLACE), /What the model has written until then can cost something\./);
        await press('[data-stop]');
        await heard('Stopped. Nothing was saved.');
        await until("document.activeElement.hasAttribute('data-send')");
        assert.equal(await text('[data-send]'), 'Send the prompt');
        assert.deepEqual([calls().length, calls()[0].status, calls()[0].answer], [1, 'failed', null]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'S11-6, RULE-CFG-30: an answer that arrives never replaces what somebody typed meanwhile, before the person says so',
      async (t) => {
        const site = await onChunk(t, 'B', { before: ({ saveChunkAs }) => saveChunkAs(rajesh, 'B') });
        const { byModel, press, sender, until, answerFor, type, written, text, isRead, reload } = site;
        const writing = held();
        sender.plan(writing);
        await byModel();
        await press('[data-send]');
        await writing.asked;
        await type('text', 'What I write myself');
        writing.give(said(await answerFor('B')));
        await until("document.querySelector('[data-there]') !== null");
        assert.equal(await written(), 'What I write myself');
        assert.match(
          await text('[data-there]'),
          /^The answer is there\. Claude Opus 5\.6 answered\. Reading it replaces/,
        );
        await reload(TITLES.B);
        assert.equal(await written(), 'What I write myself');
        await press('[data-read]');
        await isRead();
        assert.match(await written(), /^## 5\. Objectives/);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-CFG-34: "Discard" removes an answer for good, also after a reload, and a pasted answer takes its place without the call',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, sender, answerFor, isRead, reload, until, has, calls, said: heard, readAnswer } = site;
        sender.plan(said(await answerFor('B')));
        await byModel();
        await press('[data-send]');
        await isRead();
        await reload(TITLES.B);
        assert.equal(await has('[data-answered]'), true); // the browser kept what was read
        await press('[data-discard-call]');
        await heard('The answer is discarded.');
        await until("document.querySelector('.checks') === null");
        assert.equal(calls()[0].answer, null);
        await reload(TITLES.B);
        assert.deepEqual(
          [await has('[data-answered]'), await has('[data-there]'), await has('.checks')],
          [false, false, false],
        );
        await press('[data-way=manual]');
        await readAnswer(await answerFor('B'));
        await site.save('Chunk B saved in r0.1.');
        await site.goOn(`${PROJECT}/usage`, 'Usage');
        assert.deepEqual((await site.entries()).map((one) => /Measured|Estimated/.exec(one.join(' '))[0]).sort(), [
          'Estimated',
          'Measured',
        ]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'S11-6, RULE-CFG-34: an answer that the person corrected is never replaced by the one of the model again, and saving ends the call',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, sender, answerFor, isRead, reload, until, written, readAnswer, calls, text } = site;
        const answer = await answerFor('B');
        sender.plan(said(answer));
        await byModel();
        await press('[data-send]');
        await isRead();
        await press('[data-way=manual]');
        await readAnswer(answer.replace('Salaries are ready faster', 'Corrected by hand'));
        await reload(TITLES.B);
        await byModel();
        assert.match(await text('[data-answered]'), /You changed it, or pasted another one\.$/);
        await new Promise((done) => setTimeout(done, 300));
        assert.match(await written(), /Corrected by hand/);
        await press('[data-discard-call]'); // nothing was typed since it was read, so nothing is asked
        await until("document.querySelector('.checks') === null");
        sender.plan(said(answer));
        await press('[data-send]');
        await isRead();
        await site.type('text', `${await written()} `);
        await press('[data-discard-call]');
        await site.inDialog('Discard the answer?');
        await site.key('Escape');
        await site.noDialog();
        await site.type('text', answer.slice(answer.indexOf('##'), answer.indexOf('=== SIA QUESTIONS')));
        await site.save('Chunk B saved in r0.1.');
        assert.deepEqual(
          calls().map((one) => one.answer),
          [null, null],
        );
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'BR-CFG-16: when the check of an answer that arrived gets lost, the page still offers to read it, and nothing is paid twice',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, sender, answerFor, isRead, rule, until, has } = site;
        sender.plan(said(await answerFor('B')));
        await byModel();
        await rule('fail', 'POST', '/check$');
        await press('[data-send]');
        await until("document.querySelector('[data-read]') !== null");
        assert.deepEqual([await has('[data-problem]'), await has('[data-answered]')], [true, false]);
        await press('[data-read]');
        await isRead();
        assert.equal(sender.sent.length, 1);
      },
    ],
    [
      'S11-7: the keyboard keeps its place while the words about a call change',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, sender, until, read } = site;
        const [first, second] = [held(), held()];
        sender.plan(first, second);
        await byModel();
        await press('[data-send]');
        await until("document.querySelector('[data-writing]')?.textContent.startsWith('Claude Opus 5.6 is writing.')");
        await read("document.querySelector('[data-stop]').focus()");
        first.give(failed('no_answer', { status: 529 }));
        await until(
          "document.querySelector('[data-writing]')?.textContent.startsWith('Claude Sonnet 5.6 is writing.')",
        );
        assert.equal(await read("document.activeElement.hasAttribute('data-stop')"), true);
      },
    ],
    [
      'BR-CFG-17: when another model would get the prompt since the page was opened, nothing is sent, and the page shows the new one',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, exclude, until, text, sender, receivers } = site;
        await byModel();
        exclude(OPUS);
        await press('[data-send]');
        await until("document.querySelector('[data-problem]') !== null");
        assert.equal(
          await text('[data-problem]'),
          'Claude Sonnet 5.6 would get the prompt now, and not Claude Opus 5.6. Nothing was sent.',
        );
        assert.match(await receivers(), /^Model ?Claude Sonnet 5\.6/);
        assert.deepEqual(sender.sent, []);
        await press('[data-send]');
        await until("document.querySelector('[data-problem]') === null");
        await until("document.querySelector('[data-failed], [data-problem], .checks') !== null");
        assert.equal(sender.sent[0].model, SONNET);
        assert.deepEqual(site.others(409), []);
      },
    ],
    [
      'S03-5: a request whose answer is lost sends the prompt only once',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, rule, until, sender, answerFor, isRead, text, calls } = site;
        sender.plan(said(await answerFor('B')));
        await byModel();
        await rule('lose', 'POST', '/calls$');
        await press('[data-send]');
        await until("document.querySelector('[data-problem]') !== null");
        assert.match(await text('[data-problem]'), /^The server did not answer\./);
        await press('[data-send]');
        await isRead();
        assert.deepEqual([calls().length, sender.sent.length], [1, 1]);
      },
    ],
    [
      'RULE-CFG-22, RULE-CFG-36, RULE-CFG-39: without a limit, without a key and when nothing fits any more, the page says why, and copy and paste works',
      async (t) => {
        const site = await onChunk(t, 'B', { limit: null });
        const { byModel, text, back, setLimit, sender, spend, has, press, read } = site;
        await byModel();
        const why = () => text('[data-cannot] div');
        assert.equal(
          await why(),
          'SIA cannot send this prompt now. Calls are switched off for this project. A platform admin can switch them on.',
        );
        setLimit(20);
        sender.keys.clear();
        await back();
        assert.match(await why(), /No key is set on the server\. Tell a platform admin\.$/);
        assert.equal(await text('[data-suggested]'), 'Suggested model: Claude Opus 5.6');
        sender.keys.add('SIA_KEY_ANTHROPIC');
        spend(19_990_000);
        await back();
        assert.match(await why(), /No more calls fit into the limit of this month\.$/);
        assert.equal(await has('[data-send]'), false);
        await press('[data-cannot] [data-by-hand]');
        assert.equal(await read("document.querySelector('#pasted').checkVisibility()"), true);
        assert.equal(await read('document.activeElement.dataset.way'), 'manual');
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-CFG-31: a second call waits, and the page leads to the one that is running',
      async (t) => {
        const site = await onChunk(t, 'B', { before: ({ saveChunkAs }) => saveChunkAs(rajesh, 'B') });
        const { byModel, press, sender, text, goTo, atChunk, read, until } = site;
        const writing = held();
        sender.plan(writing);
        await byModel();
        await press('[data-send]');
        await writing.asked;
        await goTo(`${VISION}/C`);
        await atChunk('C');
        assert.match(
          await text('[data-cannot] div'),
          /One of your calls is still running, for chunk B of the vision\.$/,
        );
        await read("document.querySelector('[data-cannot] a').click()");
        await until(`location.hash.endsWith('/B') && document.querySelector('[data-writing]') !== null`);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'GEN-03, RULE-VIS-12: SIA asks a model what is missing, and only the answers that the person keeps are added',
      async (t) => {
        const site = await siteOf(t, {
          ...{ part: `${VISION}/missing`, title: 'Ask me what is missing' },
          before: ({ saveAs }) => saveAs(rajesh, ANSWERED),
        });
        const { byModel, press, sender, isRead, texts, text, choose, said: heard, until, has, reload, calls } = site;
        assert.equal(await text('[data-suggested]'), 'Suggested model: Claude Sonnet 5.6');
        sender.plan(said(`=== SIA QUESTIONS ===\n${JSON.stringify([WHEN])}\n=== SIA END ===`));
        await byModel();
        await press('[data-send]');
        await isRead();
        assert.equal(sender.sent[0].model, SONNET);
        assert.deepEqual(await texts('[data-found] label'), ['By when?']);
        await choose('Use these answers');
        await heard('1 answer added.');
        await until(
          "document.querySelector('[data-found] label') === null && document.querySelector('.skel') === null",
        );
        assert.equal(calls()[0].answer, null);
        await reload('Ask me what is missing');
        assert.equal(await has('[data-found] label'), false);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-CFG-43: a person of a customer sends a prompt and reads who gets it, and nothing about cost or limit',
      async (t) => {
        const site = await onChunk(t, 'B', { id: elena });
        const { byModel, receivers, press, sender, answerFor, isRead, read } = site;
        await byModel();
        assert.doesNotMatch(await receivers(), /Costs|\$/);
        sender.plan(said(await answerFor('B')));
        await press('[data-send]');
        await isRead();
        assert.doesNotMatch(await read("document.querySelector('#view').innerText"), /\$\d|limit/i);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-CFG-29: who only reads gets no prompt and no way to send one, and a tab without calls works as before',
      async (t) => {
        const site = await onChunk(t, 'B', { id: paul });
        assert.deepEqual([await site.has('[data-way]'), await site.has('[data-copy]')], [false, false]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'S05-6: what a model answers is shown as text',
      async (t) => {
        const site = await onChunk(t);
        const { byModel, press, sender, isRead, answerFor, has, text } = site;
        const script = '<img src=x onerror=alert(1)>';
        sender.plan(said((await answerFor('B', [{ ...WHEN, question: script }])).replace('Not applicable', script)));
        await byModel();
        await press('[data-send]');
        await isRead();
        assert.equal(await has('#view img'), false);
        assert.equal(await text('[data-card=questions] label:first-child'), script);
      },
    ],
    [
      'S09-6: contrast, width and names of every state of the answer, wide and on a phone, in light and dark',
      async (t) => {
        const site = await onChunk(t, 'B', { id: tom });
        const { byModel, press, sender, lookAt, until, isRead, answerFor, setLimit, back } = site;
        await byModel();
        await lookAt('before');
        const writing = held();
        sender.plan(writing);
        await press('[data-send]');
        await writing.asked;
        await until("document.querySelector('[data-writing]')?.textContent.includes('is writing')");
        await lookAt('running');
        writing.give(said('Half', { end: 'too_long' }));
        await until("document.querySelector('[data-failed]') !== null");
        await lookAt('failed');
        sender.plan(said(await answerFor('B')));
        await press('[data-send]');
        await isRead();
        await lookAt('answered');
        setLimit(null);
        await site.save('Chunk B saved in r0.1.');
        await back();
        await lookAt('off');
        assert.equal(await site.text('.crumb li:nth-child(2)'), SDC);
        assert.deepEqual(site.problems, []);
      },
    ],
  ];
};
