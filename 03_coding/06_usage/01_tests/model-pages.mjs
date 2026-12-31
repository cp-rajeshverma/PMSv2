// Naming the model beside a pasted answer, on both pages of the vision, in a real browser. pages.mjs runs these tests with
// its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { ANSWERED, TITLES } from '../../05_vision/01_tests/site.mjs';
import { OPUS, USAGE, VISION } from './site.mjs';

const { meera, rajesh, elena } = PEOPLE;
const MISSING = 'Ask me what is missing';
const NAMES = ['Not stated', 'Claude Fable 5.2', 'Claude Haiku 5.5', 'Claude Opus 5.6', 'Claude Sonnet 5.6'];
const LABEL = 'Which model gave the answer? (optional)';
const NOTHING_MISSING = '=== SIA QUESTIONS ===\n[]\n=== SIA END ===\n';

export const modelPageTests = ({ siteOf }) => {
  const onChunk = async (t, { before = () => {}, ...more } = {}) => {
    const site = await siteOf(t, {
      ...{ id: rajesh, part: `${VISION}/A`, title: TITLES.A, ...more },
      async before(place) {
        await place.saveAs(rajesh, ANSWERED);
        await before(place);
      },
    });
    const { read, type, choose, until, usage, person } = site;
    const pick = (value) =>
      read(
        `{ const one = document.querySelector('#model'); one.focus(); one.value = '${value}'; for (const kind of ['input', 'change']) one.dispatchEvent(new Event(kind, { bubbles: true })); }`,
      );
    const chosen = () => read("document.querySelector('#model').selectedOptions[0].text");
    const paste = async (content) => {
      await until("document.querySelector('#pasted') !== null");
      await type('pasted', content);
    };
    const isRead = () => until("document.activeElement.id === 'check'");
    /** So that the next "isRead" waits for its own answer. */
    const forgetFocus = () => read('document.activeElement.blur()');
    /** What was counted, the newest first: [text, model]. */
    const counted = () =>
      usage.listUsage(person(meera), 'SDC', { page: 1 }).data.map(({ text, model }) => [text, model]);
    /** A platform admin offers a model, or does not any more. */
    const offer = (model, offered) => {
      const { version, characters_per_token, price } = usage
        .listModels(person(meera))
        .data.find((one) => one.model === model);
      const { rates, long_prompt } = price;
      const body = { version, offered, characters_per_token, price: { rates, long_prompt } };
      usage.updateModel(person(meera, 'Platform admin'), model, body);
    };
    return { ...site, pick, chosen, paste, isRead, forgetFocus, counted, offer, read, choose };
  };

  return [
    [
      'BR-USE-01, RULE-USE-11, RULE-USE-20: the model is an optional choice between the answer and its button, is remembered for both pages with a pasted answer, and the answer counts without a word about it',
      async (t) => {
        const site = await onChunk(t);
        const {
          texts,
          pick,
          chosen,
          paste,
          choose,
          isRead,
          counted,
          answerFor,
          reload,
          goOn,
          forgetFocus,
          sentTo,
          inPage,
          text,
          problems,
          atChunk,
          goTo,
        } = site;
        assert.deepEqual(await texts('#model option'), NAMES);
        assert.deepEqual([await text('label[for=model]'), await chosen()], [LABEL, 'Not stated']);
        assert.deepEqual(await inPage('[data-card=answer] form :is(textarea, select, button)', 'one.tagName'), [
          ...['TEXTAREA', 'SELECT', 'BUTTON'],
        ]);
        await pick(OPUS);
        await goOn(`${VISION}/missing`, MISSING);
        assert.deepEqual([await texts('#model option'), await chosen()], [NAMES, 'Claude Opus 5.6']);
        await pick('');
        await paste(NOTHING_MISSING);
        await choose('Read the answer');
        await isRead();
        assert.deepEqual(counted(), [['Asked what is missing in the vision', null]]);
        assert.equal(await chosen(), 'Not stated'); // the page made its card again
        await goTo(`${VISION}/A`);
        await atChunk('A');
        assert.equal(await chosen(), 'Not stated');
        await pick(OPUS);
        await paste(await answerFor('A'));
        await choose('Read the answer');
        await isRead();
        assert.deepEqual(counted()[0], ['Vision chunk A drafted', 'Claude Opus 5.6']);
        assert.equal(await text('#message'), ''); // nobody has to decide anything about it
        assert.doesNotMatch(await text('[data-card=check]'), /count|token|cost/i);
        const [{ body }] = await sentTo('/prompts/A/check', 'POST');
        assert.equal(body.model, OPUS);
        assert.match(body.made_from.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/); // where the entry begins (RULE-USE-06)
        assert.equal(await chosen(), 'Claude Opus 5.6');
        await forgetFocus();
        await choose('Read the answer'); // the same answer again counts once
        await isRead();
        assert.equal(counted().length, 2);
        await reload(TITLES.A);
        assert.equal(await chosen(), 'Claude Opus 5.6');
        assert.deepEqual(problems, []);
      },
    ],
    [
      'RULE-USE-11, S11-6: a model that is not offered any more is a mistake at the list, on both pages, and the pasted answer stays',
      async (t) => {
        const site = await onChunk(t);
        const {
          pick,
          paste,
          choose,
          isRead,
          counted,
          answerFor,
          offer,
          until,
          wrongAt,
          read,
          goOn,
          goTo,
          atChunk,
          chosen,
          texts,
          focused,
          reload,
        } = site;
        const answer = await answerFor('A');
        const isRefused = async (content) => {
          await until("document.querySelector('#model')?.getAttribute('aria-invalid') === 'true'");
          const [isWrong, message, isNamed] = await wrongAt('model');
          assert.deepEqual([isWrong, isNamed], [true, true]);
          assert.match(message, /offered/);
          assert.equal(await read("document.querySelector('#pasted').value"), content);
          assert.equal(await focused(), 'model');
          assert.equal(await read("document.querySelector('[data-problem]') === null"), true); // the page was not loaded again
        };
        await goOn(`${VISION}/missing`, MISSING);
        await pick(OPUS);
        await paste(NOTHING_MISSING);
        offer(OPUS, false);
        await choose('Read the answer');
        await isRefused(NOTHING_MISSING);
        assert.deepEqual(counted(), []);
        await pick('claude-haiku-5-5');
        assert.deepEqual((await wrongAt('model'))[0], false);
        await choose('Read the answer');
        await isRead();
        assert.deepEqual(counted(), [['Asked what is missing in the vision', 'Claude Haiku 5.5']]);

        await goTo(`${VISION}/A`);
        await atChunk('A');
        assert.equal(await chosen(), 'Claude Haiku 5.5');
        await paste(answer);
        offer('claude-haiku-5-5', false);
        await choose('Read the answer');
        await isRefused(answer);
        await pick('');
        await choose('Read the answer');
        await isRead();
        assert.equal(counted().length, 2);

        // One that was chosen before and is not offered now is "Not stated", and nothing stops because of it.
        await pick('claude-sonnet-5-6');
        offer('claude-sonnet-5-6', false);
        await reload(TITLES.A);
        assert.deepEqual(
          [await texts('#model option'), await chosen()],
          [['Not stated', 'Claude Fable 5.2'], 'Not stated'],
        );
      },
    ],
    [
      'BR-USE-03: a person of a customer names the model too, and an answer that cannot be read counts only once it is complete',
      async (t) => {
        const site = await onChunk(t, { id: elena });
        const { pick, paste, choose, isRead, counted, answerFor, texts, has } = site;
        await pick(OPUS);
        const answer = await answerFor('A');
        await paste(answer.slice(0, answer.length / 2));
        await choose('Read the answer');
        await isRead();
        assert.match((await texts('.checks li'))[0], /Blocking/);
        assert.deepEqual(counted(), []);
        await paste(answer);
        await choose('Read the answer');
        await isRead();
        assert.deepEqual(counted(), [['Vision chunk A drafted', 'Claude Opus 5.6']]);
        assert.equal(await has(`.side a[href="${USAGE}"]`), false);
      },
    ],
    [
      'S09-6: contrast, width and names of the fields beside a pasted answer, also with a mistake at the list',
      async (t) => {
        const { lookAt, goOn, pick, paste, choose, offer, until } = await onChunk(t);
        await lookAt('chunk');
        await goOn(`${VISION}/missing`, MISSING);
        await pick(OPUS);
        await paste(NOTHING_MISSING);
        offer(OPUS, false);
        await choose('Read the answer');
        await until("document.querySelector('#model')?.getAttribute('aria-invalid') === 'true'");
        await lookAt('what is missing');
      },
    ],
  ];
};
