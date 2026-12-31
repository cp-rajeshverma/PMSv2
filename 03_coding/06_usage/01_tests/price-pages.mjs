// The price list in a real browser: reading, changing, adding, mistakes, and two people at once. pages.mjs runs these tests
// with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { OPUS, PRICES, USAGE } from './site.mjs';

const { meera, rajesh, tom } = PEOPLE;
const TITLE = 'Model prices';
const DOLLARS = 'Enter US dollars for a million tokens, for example 4 or 0.125.';
const SCRIPT = '<img src=x onerror=alert(1)>';

export const pricePageTests = ({ siteOf }) => {
  const onPrices = async (t, given = {}) => {
    const site = await siteOf(t, { id: meera, part: PRICES, title: TITLE, ...given });
    if (given.id === undefined) site.giveRole(rajesh, 'platform_admin'); // the colleague who changes something too
    const { read, usage, person, until, texts, database, type } = site;
    const change = (code) =>
      read(`{ const one = document.querySelector('[data-edit="${code}"]'); one.focus(); one.click(); }`);
    const model = (code) => usage.listModels(person(meera)).data.find((one) => one.model === code);
    /** Somebody else changes a model by the rules of the service. */
    const changeAs = (code, { offered, characters, input, output, long_prompt } = {}) => {
      const { version, offered: before, characters_per_token, price } = model(code);
      const rates = { ...price.rates, ...(input ? { input } : {}), ...(output ? { output } : {}) };
      usage.updateModel(person(rajesh, 'Platform admin'), code, {
        ...{ version, offered: offered ?? before, characters_per_token: characters ?? characters_per_token },
        price: { rates, long_prompt: long_prompt === undefined ? price.long_prompt : long_prompt },
      });
    };
    const rows = (code) => texts(`[data-price="${code}"]`);
    const typed = (name) => read(`document.querySelector('dialog [name="${name}"]').value`);
    const fill = async (values) => {
      for (const [name, text] of Object.entries(values)) await type(name, text);
    };
    const wrong = () =>
      read(
        "[...document.querySelectorAll('dialog [aria-invalid=true]')].map((one) => [one.name, document.getElementById(one.name + '-hint').textContent])",
      );
    const isWrong = () => until("document.querySelector('dialog [aria-invalid=true]') !== null");
    /** How many models and prices are stored. */
    const listed = () =>
      ['language_model', 'model_price'].map((table) => database.all(`SELECT id FROM ${table}`).length);
    return { ...site, change, model, changeAs, rows, typed, fill, wrong, isWrong, listed };
  };

  return [
    [
      'BR-USE-04, RULE-USE-12: everybody of the own company reads the price list, with the second price for long prompts and since when, and only a platform admin changes it',
      async (t) => {
        const site = await onPrices(t, { id: tom });
        const { texts, text, rows, has, problems } = site;
        assert.deepEqual(await texts('.crumb li'), ['Configuration', TITLE]);
        assert.deepEqual(await texts('.side [aria-current] .t'), [TITLE]);
        assert.match(
          await text('.head p'),
          /^What a million tokens cost, in US dollars\. A new price counts from the moment it is saved\./,
        );
        assert.equal(await text('.note.info'), 'Only a platform admin changes models and prices.');
        assert.equal(await has('#view button'), false);
        assert.deepEqual(await texts('th'), [
          ...['Model', 'Input', 'Output', 'Cache, read', 'Cache, 5 minutes', 'Cache, 1 hour'],
          ...['Characters for one token', 'Since'],
        ]);
        assert.match(
          (await rows(OPUS))[0],
          /^Claude Opus 5\.6 ?Anthropic claude-opus-5-6 ?\$4 ?\$20 ?\$0\.2 ?\$5 ?\$8 ?2\.7 ?.*came with SIA$/,
        );
        const haiku = await rows('claude-haiku-5-5');
        assert.equal(haiku.length, 2);
        assert.match(haiku[1], /^Prompt with more than 100,000 tokens ?\$0\.5 ?\$2\.5 ?\$0\.05 ?\$0\.625 ?\$1/);
        assert.deepEqual(problems, []);
      },
    ],
    [
      'BR-USE-05, RULE-USE-15: with the keyboard a new price is saved and counts from now on, the earlier one can be read, and what was counted before keeps its cost',
      async (t) => {
        const site = await onPrices(t, { before: ({ count }) => count('A', { model: OPUS }) });
        const {
          read,
          press,
          inDialog,
          noDialog,
          said,
          typed,
          fill,
          rows,
          model,
          goOn,
          tiles,
          count,
          texts,
          later,
          problems,
        } = site;
        await goOn(USAGE, 'Usage');
        const before = await tiles();
        await goOn(PRICES, TITLE);
        await site.size(1280);
        const hidden =
          "{ const { scrollWidth, clientWidth } = document.querySelector('.scroll'); scrollWidth - clientWidth; }";
        assert.equal(await read(hidden), 0); // on a usual screen the button to change is seen completely
        await read(`document.querySelector('[data-edit="${OPUS}"]').focus()`);
        await press('Enter');
        await inDialog('Change Claude Opus 5.6');
        assert.deepEqual([await typed('input'), await typed('output'), await typed('long_over')], ['4', '20', '']);
        assert.equal(await read('document.activeElement.name'), 'input');
        assert.equal(await read("document.querySelector('dialog [data-long]').open"), false);
        assert.match(await read("document.querySelector('dialog').textContent"), /They count from now on\./);
        later(2);
        await fill({ input: '5.5', characters_per_token: '2.9' });
        await press('Enter');
        await said('Claude Opus 5.6 saved.');
        await noDialog();
        assert.equal(await read('document.activeElement.dataset.edit'), OPUS); // where it was before
        const now = await rows(OPUS);
        assert.equal(now.length, 2);
        assert.match(now[0], /\$5\.5 ?\$20.*2\.9.*Meera Shah/);
        assert.match(now[1], /^Until (today|yesterday), \d\d:\d\d ?\$4 ?\$20.*came with SIA/);
        const { price, earlier } = model(OPUS);
        assert.deepEqual([price.number, price.rates.input, earlier.map(({ number }) => number)], [2, '5.5', [1]]);
        await goOn(USAGE, 'Usage');
        assert.deepEqual(await tiles(), before);
        // The next answer has the new price and the new figure.
        await count('B', { model: OPUS });
        await goOn(PRICES, TITLE);
        await goOn(USAGE, 'Usage');
        const how = await texts('[data-entries] details');
        assert.match(how[0], /÷ 2\.9 = .*\$5\.5 in/);
        assert.match(how[1], /÷ 2\.7 = .*\$4 in/);
        assert.deepEqual(problems, []);
      },
    ],
    [
      'BR-USE-04, RULE-USE-14, RULE-USE-11: a new model gets its price, also one for long prompts, and is offered at once',
      async (t) => {
        const site = await onPrices(t);
        const { click, inDialog, fill, read, press, said, noDialog, rows, listed, model, sentTo, usage, typed } = site;
        const [models] = listed();
        await click('[data-add]');
        await inDialog('Add a model');
        assert.equal(await typed('characters_per_token'), '3');
        await fill({
          model: 'model-a.1',
          provider: SCRIPT,
          name: 'Model A',
          input: '1',
          output: '2.000001',
          cache_read: '0',
        });
        await read("document.querySelector('dialog [data-long] summary').click()");
        await fill({ long_over: '200000', long_input: '3', long_output: '4' });
        await press('Enter');
        await said('Model added.');
        await noDialog();
        assert.equal(await read('document.activeElement.dataset.add'), '');
        assert.equal(listed()[0], models + 1);
        const [first, long] = await rows('model-a.1');
        assert.match(
          first,
          /^Model A ?<img src=x onerror=alert\(1\)> model-a\.1 ?\$1 ?\$2\.000001 ?\$0 ?None ?None ?3/,
        );
        assert.match(long, /^Prompt with more than 200,000 tokens ?\$3 ?\$4 ?None/);
        assert.equal(await read("document.querySelectorAll('img').length"), 0);
        assert.deepEqual(model('model-a.1').price.long_prompt.over, 200000);
        assert.ok(usage.modelChoices().some((one) => one.model === 'model-a.1'));
        assert.equal((await sentTo('/usage/models', 'POST')).length, 1);
      },
    ],
    [
      'BR-USE-04, S11-5: a wrong price is a mistake at its own field, also among those for long prompts, and nothing is saved',
      async (t) => {
        const site = await onPrices(t);
        const { change, inDialog, fill, confirm, isWrong, wrong, listed, typed, read, click, lookAt, until, said } =
          site;
        const before = listed();
        await change('claude-haiku-5-5');
        await inDialog('Change Claude Haiku 5.5');
        await fill({ input: 'four' });
        await confirm();
        await isWrong();
        assert.deepEqual(await wrong(), [['input', DOLLARS]]);
        assert.equal(await read('document.activeElement.name'), 'input');
        await fill({ input: '0.1', long_input: '1,5' });
        assert.deepEqual(await wrong(), []); // typing takes the mistake away
        // The part for long prompts is closed, and opens for its mistake.
        await read("document.querySelector('dialog [data-long]').open = false");
        await confirm();
        await isWrong();
        assert.deepEqual(await wrong(), [['long_input', DOLLARS]]);
        assert.equal(await read('document.activeElement.name'), 'long_input');
        await lookAt('mistake in the dialog');
        await fill({ long_input: '0.5', long_over: 'many', characters_per_token: '21' });
        await confirm();
        await until("document.querySelectorAll('dialog [aria-invalid=true]').length === 2");
        const [[first], [second, over]] = await wrong();
        assert.deepEqual([first, second], ['characters_per_token', 'long_over']);
        assert.match(over, /^Enter a whole number of tokens/);
        // A limit without its two prices.
        await fill({ characters_per_token: '2.7', long_over: '100000', long_input: '', long_output: '' });
        await confirm();
        await until("document.querySelectorAll('dialog [aria-invalid=true]').length === 2");
        assert.deepEqual(
          (await wrong()).map(([name]) => name),
          ['long_input', 'long_output'],
        );
        assert.deepEqual(listed(), before);
        // Without any of them there is no second price.
        await fill({ long_over: '', long_cache_read: '', long_cache_write_5m: '', long_cache_write_1h: '' });
        await confirm();
        await said('Claude Haiku 5.5 saved.');
        assert.equal(site.model('claude-haiku-5-5').price.long_prompt, null);

        await click('[data-add]');
        await inDialog('Add a model');
        await fill({ model: OPUS, provider: 'Anthropic', name: 'Again', input: '1', output: '2' });
        await confirm();
        await isWrong();
        assert.deepEqual(await wrong(), [['model', 'There is a model with this name already.']]);
        assert.equal(await typed('name'), 'Again');
      },
    ],
    [
      'AD-9, S11-5: when somebody else changed the model nothing is saved, the dialog says who and shows the values of now beside what was typed, and the next save counts',
      async (t) => {
        const site = await onPrices(t);
        const {
          change,
          inDialog,
          fill,
          confirm,
          noticed,
          texts,
          inPage,
          typed,
          model,
          changeAs,
          said,
          press,
          read,
          lookAt,
          rows,
        } = site;
        await change(OPUS);
        await inDialog('Change Claude Opus 5.6');
        await fill({ input: '6', characters_per_token: '2.8' });
        const LONG = {
          over: 5000,
          rates: { input: '9', output: '19', cache_read: null, cache_write_5m: null, cache_write_1h: null },
        };
        changeAs(OPUS, { input: '7', output: '21', offered: false, long_prompt: LONG });
        await confirm();
        await noticed('Rajesh V changed this model in the meantime, so nothing was saved.');
        assert.deepEqual(
          [await typed('input'), await typed('output'), await typed('characters_per_token')],
          ['6', '20', '2.8'],
        );
        assert.equal(model(OPUS).price.rates.input, '7');
        const beside = async () =>
          Object.fromEntries(
            (await inPage('dialog [data-now]', '[one.dataset.now, one.textContent]')).filter(([, text]) => text),
          );
        assert.deepEqual(await beside(), {
          ...{ input: 'Now $7', output: 'Now $21', characters_per_token: 'Now 2.7', offered: 'Now not offered' },
          ...{ long_over: 'Now 5000', long_input: 'Now $9', long_output: 'Now $19' },
        });
        assert.equal(await read("document.querySelector('dialog [data-long]').open"), true);
        assert.match(
          await read("document.querySelector('dialog #input').getAttribute('aria-describedby')"),
          /input-now/,
        );
        await lookAt('conflict');
        await fill({ output: '21' });
        await press('Enter');
        await said('Claude Opus 5.6 saved.');
        const { price, characters_per_token, offered } = model(OPUS);
        assert.deepEqual(
          [price.number, price.rates.input, price.rates.output, price.long_prompt],
          [3, '6', '21', null],
        );
        assert.deepEqual([characters_per_token, offered], ['2.8', true]);
        assert.equal((await rows(OPUS)).length, 4); // now, and two earlier ones, of which one had two lines
        assert.equal((await texts('dialog')).length, 0);
      },
    ],
    [
      'RULE-USE-11: a model that is switched off stays with its prices, says so, and can be offered again',
      async (t) => {
        const site = await onPrices(t);
        const { change, inDialog, click, confirm, said, noDialog, rows, usage, listed, forget } = site;
        const before = listed();
        const offered = () => usage.modelChoices().some(({ model }) => model === OPUS);
        for (const isOn of [false, true]) {
          await forget();
          await change(OPUS);
          await inDialog('Offered when an answer is pasted');
          await click('dialog [name=offered]');
          await confirm();
          await said('Claude Opus 5.6 saved.');
          await noDialog();
          assert.equal((await rows(OPUS))[0].includes('Not offered'), !isOn);
          assert.equal(offered(), isOn);
        }
        assert.deepEqual(listed(), before); // and no new price
      },
    ],
    [
      'S03-5: when only the answer is lost, the same can be sent again, and there is one model and one new price',
      async (t) => {
        const site = await onPrices(t);
        const { rule, click, inDialog, fill, confirm, noticed, said, listed, change, noDialog, forget, press } = site;
        const [models, prices] = listed();
        await click('[data-add]');
        await inDialog('Add a model');
        await fill({ model: 'model-b', provider: 'B', name: 'Model B', input: '1', output: '2' });
        await rule('lose', 'POST', '/usage/models$');
        await confirm();
        await noticed('The server did not answer.');
        await confirm();
        await said('Model added.');
        await noDialog();
        assert.deepEqual(listed(), [models + 1, prices + 1]);
        await forget();
        await change('model-b');
        await inDialog('Change Model B');
        await fill({ input: '3' });
        await rule('lose', 'PUT', '/usage/models/model-b$');
        await confirm();
        await noticed('The server did not answer.');
        await confirm();
        await said('Model B saved.');
        await noDialog();
        assert.deepEqual(listed(), [models + 1, prices + 2]);
        // Esc closes the dialog without a change.
        await change('model-b');
        await inDialog('Change Model B');
        await fill({ input: '4' });
        await press('Escape');
        await noDialog();
        assert.deepEqual(listed(), [models + 1, prices + 2]);
      },
    ],
    [
      'S09-6, S11-7: contrast, width and names of the fields of the price list and its dialogs, wide and on a phone, light and dark',
      async (t) => {
        const site = await onPrices(t, {
          before({ usage, person, later }) {
            const { data } = usage.listModels(person(meera));
            for (const { model, characters_per_token, price } of data) {
              later(1);
              const { rates, long_prompt } = price;
              const more = { rates: { ...rates, input: '1234.123456' }, long_prompt };
              usage.updateModel(person(meera, 'Platform admin'), model, {
                ...{ version: 1, offered: model !== OPUS, characters_per_token, price: more },
              });
            }
          },
        });
        const { lookAt, click, change, inDialog, press, noDialog, read, problems, size } = site;
        await lookAt('prices');
        await change('claude-haiku-5-5');
        await inDialog('Change Claude Haiku 5.5');
        await lookAt('change');
        await press('Escape');
        await noDialog();
        await click('[data-add]');
        await inDialog('Add a model');
        await lookAt('add');
        await size(390, 600);
        // Every part of it can be reached on a small screen.
        assert.equal(
          await read("document.querySelector('dialog').scrollHeight > document.querySelector('dialog').clientHeight"),
          true,
        );
        await read("document.querySelector('dialog .row button:not([data-cancel])').scrollIntoView()");
        assert.equal(
          await read(
            "document.querySelector('dialog .row button:not([data-cancel])').getBoundingClientRect().bottom <= innerHeight",
          ),
          true,
        );
        assert.deepEqual(problems, []);
      },
    ],
  ];
};
