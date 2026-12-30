// The table of volumes and its five years in a real browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { VISION } from './site.mjs';

const { rajesh } = PEOPLE;
const NAMES = ['What', 'Who or which', 'Normal in the first year', 'Busiest', 'When is it busiest'];
const WRONG = 'Enter a whole number, for example 1200.';

export const volumePageTests = ({ siteOf }) => {
  const atTable = async (t, more = {}) => {
    const site = await siteOf(t, { part: `${VISION}/questions/volumes`, title: 'Questions', ...more });
    const { inPage, until } = site;
    /** The five years as they are shown: [[name, ...figures]]. */
    const years = () => inPage('[data-five] tbody tr', '[...one.cells].map((cell) => cell.textContent)');
    const showsYears = (...wanted) =>
      until(
        `JSON.stringify([...document.querySelectorAll('[data-five] tbody tr')].map((row) => [...row.cells].map((cell) => cell.textContent))) === ${JSON.stringify(JSON.stringify(wanted))} && !document.querySelector('[data-five]').hasAttribute('aria-busy')`,
      );
    const line = () => site.text('[data-five-line]');
    const ids = () => site.texts('[data-rows] tbody td:first-child');
    const volumes = async () => (await site.visionNow()).data.volumes;
    return { ...site, years, showsYears, line, ids, volumes };
  };
  const USERS = ['Registered users', '330', '380', '436', '502', '577'];

  return [
    [
      'BR-VIS-02, RULE-VIS-09: the five years appear while somebody types, for each row with a normal figure, as calculated by hand',
      async (t) => {
        const site = await atTable(t);
        const { type, showsYears, line, text, ids, save, volumes, texts, read, years, reload, problems } = site;
        assert.deepEqual(await ids(), ['VOL-01', 'VOL-02', 'VOL-03', 'VOL-04', 'VOL-05', 'VOL-06', 'VOL-07']);
        assert.equal(await read("document.querySelector('#growth').value"), '15'); // RULE-VIS-08
        assert.equal(await line(), 'The five years appear once a row has a normal figure.');
        await type('normal-0', '330');
        await showsYears(USERS);
        assert.equal(await line(), '');
        assert.equal(await text('[data-five] h2'), 'Five years at 15% a year');
        assert.deepEqual(await texts('[data-five] th[scope=col]'), [
          'What',
          'Year 1',
          'Year 2',
          'Year 3',
          'Year 4',
          'Year 5',
        ]);
        await type('busiest-1', '200'); // no normal figure, so no five years
        await type('normal-4', '0');
        await showsYears(USERS, ['Actions in a day', '0', '0', '0', '0', '0']);
        await type('growth', '0');
        await showsYears(
          ['Registered users', '330', '330', '330', '330', '330'],
          ['Actions in a day', '0', '0', '0', '0', '0'],
        );
        await type('growth', '500');
        await showsYears(
          ['Registered users', '330', '1,980', '11,880', '71,280', '427,680'],
          ['Actions in a day', '0', '0', '0', '0', '0'],
        );
        await type('normal-4', '');
        await type('what-0', 'People');
        await showsYears(['People', '330', '1,980', '11,880', '71,280', '427,680']);
        await save('Answers saved in r0.1.');
        const [first, second, , , fifth] = await volumes();
        assert.deepEqual(
          [first.normal, first.busiest, second.normal, second.busiest, fifth.normal],
          [330, null, null, 200, null],
        );
        await reload('Questions');
        assert.deepEqual(await years(), [['People', '330', '1,980', '11,880', '71,280', '427,680']]);
        assert.equal((await site.sentTo('five-years', 'POST')).length, 0); // the saved ones came with the page
        assert.deepEqual(problems, []);
      },
    ],
    [
      'BR-VIS-02: the server is asked 300 ms after the last key, and a late answer to earlier figures is thrown away',
      async (t) => {
        const site = await atTable(t);
        const { read, rule, isHeld, release, showsYears, sentTo, type, years } = site;
        // All keys in one go, so the time between them is certain.
        await read(
          "{ const one = document.querySelector('[name=normal-0]'); for (const text of ['3', '33', '330']) { one.value = text; one.dispatchEvent(new Event('input', { bubbles: true })); } window.lastKey = performance.now(); }",
        );
        await showsYears(USERS);
        const asked = await sentTo('five-years', 'POST');
        assert.deepEqual(
          asked.map(({ body }) => body),
          [{ growth: 15, figures: [330] }],
        );
        const waited = asked[0].at - (await read('window.lastKey'));
        assert.ok(waited >= 295, `asked after ${waited} ms`); // a clock of a browser can be a little early

        await rule('hold', 'POST', 'five-years', { left: 2 });
        await type('normal-0', '100');
        await isHeld(1);
        assert.equal(await read("document.querySelector('[data-five]').getAttribute('aria-busy')"), 'true');
        await type('normal-0', '200');
        await isHeld(2);
        await release(1);
        const NOW = ['Registered users', '200', '230', '265', '304', '350'];
        await showsYears(NOW);
        await release(0); // the answer about 100
        await sleep(300);
        assert.deepEqual(await years(), [NOW]);

        // Emptied while its answer is on the way.
        await rule('hold', 'POST', 'five-years');
        await type('normal-0', '900');
        await isHeld(3);
        await type('normal-0', '');
        await release(2);
        await sleep(300);
        assert.deepEqual(
          [await years(), await site.line()],
          [[], 'The five years appear once a row has a normal figure.'],
        );
      },
    ],
    [
      'BR-VIS-02: when the server cannot be reached the five years are hidden with a line, typing goes on, and nobody is asked to sign in',
      async (t) => {
        const site = await atTable(t);
        const { type, rule, until, years, showsYears, typedIn, change, has, says } = site;
        const HIDDEN = 'The five years cannot be calculated at the moment. You can go on typing, and save.';
        await type('normal-0', '330');
        await showsYears(USERS);
        await rule('fail', 'POST', 'five-years');
        await type('normal-0', '331');
        await says('[data-five-line]', HIDDEN);
        assert.deepEqual([await years(), await typedIn('normal-0')], [[], '331']);
        await type('normal-0', '330');
        await showsYears(USERS);
        change((transaction) => transaction.run('UPDATE user_session SET is_active = 0'));
        await type('normal-0', '332');
        await until(`document.querySelector('[data-five-line]').textContent === ${JSON.stringify(HIDDEN)}`);
        assert.equal(await has('dialog'), false);
      },
    ],
    [
      'RULE-VIS-07, RULE-VIS-08: figures are sent as typed, also with separators, and anything else is an error at its field and never sent',
      async (t) => {
        const site = await atTable(t);
        const {
          type,
          wrongAt,
          click,
          sentTo,
          until,
          focused,
          volumes,
          save,
          read,
          showsYears,
          typedIn,
          next,
          atQuestion,
        } = site;
        const leave = (name) =>
          read(`document.querySelector('[name="${name}"]').dispatchEvent(new Event('change', { bubbles: true }))`);
        const wrongFigures = [
          '1.5',
          '1,5',
          '12,34',
          '-3',
          'about 40',
          '1e5',
          '1,000 200',
          '٣٣',
          '0x10',
          '1.000',
          '5-10',
        ];
        for (const text of wrongFigures) {
          await type('normal-0', text);
          await leave('normal-0');
          assert.deepEqual(await wrongAt('normal-0'), [true, WRONG, true], text);
        }
        for (const text of ['1000000000001', '99 999 999 999 999']) {
          await type('normal-0', text);
          await leave('normal-0');
          assert.deepEqual(
            await wrongAt('normal-0'),
            [true, 'Enter a whole number up to 1,000,000,000,000.', true],
            text,
          );
        }
        // The other rows still have their five years, and the wrong one is not sent as none.
        await type('normal-1', '60');
        await showsYears(['Users at the same time', '60', '69', '79', '91', '105']);
        assert.deepEqual((await sentTo('five-years', 'POST')).at(-1).body.figures, [60]);
        await type('busiest-2', '7,5');
        await next('Q18');
        await click('[data-save=update]');
        await atQuestion('volumes');
        await until("document.activeElement.name === 'normal-0'");
        assert.deepEqual(
          [await wrongAt('normal-0'), await wrongAt('busiest-2')],
          [
            [true, 'Enter a whole number up to 1,000,000,000,000.', true],
            [true, WRONG, true],
          ],
        );
        assert.deepEqual(await sentTo('/answers', 'PUT'), []);

        await type('normal-0', '1,200');
        assert.deepEqual(await wrongAt('normal-0'), [false, '', true]);
        for (const [name, text] of [
          ['normal-1', '1 000 000'],
          ['busiest-2', '12,34,567'],
          ['normal-3', ' 1\u00a0000 '],
          ['normal-4', '0'],
          ['normal-5', '1000000000000'],
          ['busiest-5', ''],
        ])
          await type(name, text);
        for (const wrong of ['', '501', '1.5', '-1', 'x']) {
          await type('growth', wrong);
          await click('[data-save=update]');
          await until("document.activeElement.name === 'growth'");
          assert.deepEqual(await wrongAt('growth'), [true, 'Enter a whole number from 0 to 500.', true], wrong);
        }
        assert.equal(await site.line(), 'The five years appear once the growth is a whole number from 0 to 500.');
        assert.deepEqual(await sentTo('/answers', 'PUT'), []);
        await type('growth', '20%');
        await save('Answers saved in r0.1.');
        assert.deepEqual(
          (await volumes()).map(({ normal, busiest }) => [normal, busiest]),
          [
            [1200, null],
            [1_000_000, null],
            [null, 1_234_567],
            [1000, null],
            [0, null],
            [1_000_000_000_000, null],
            [null, null],
          ],
        );
        assert.equal((await site.visionNow()).data.growth, 20);
        // Nothing typed stays empty, and 0 stays 0.
        assert.deepEqual(
          [await typedIn('normal-4'), await typedIn('normal-6'), await typedIn('normal-0')],
          ['0', '', '1200'],
        );
        assert.equal(await focused(), 'update');
      },
    ],
    [
      'RULE-VIS-10: rows can be removed and added up to 30, with the keyboard, and the number of a removed row is not used again',
      async (t) => {
        const site = await atTable(t);
        const { ids, read, press, click, type, save, volumes, text, texts, until, focused, choose, inPage } = site;
        await read('document.querySelector(\'[data-remove="6"]\').focus()');
        await press('Enter');
        await until("document.querySelectorAll('[data-rows] tbody tr').length === 6");
        assert.equal(await read('document.activeElement.dataset.remove'), '5'); // the keyboard stays in the table
        await choose('Add a row');
        assert.equal(await focused(), 'what-6');
        assert.deepEqual((await ids()).at(-1), 'New');
        assert.deepEqual(
          await inPage('[data-rows] tbody tr:last-child input', "one.getAttribute('aria-label')"),
          NAMES.map((name) => `${name}, new row 1`),
        );
        assert.deepEqual(
          await inPage('[data-rows] tbody tr:first-child input', "one.getAttribute('aria-label')"),
          NAMES.map((name) => `${name}, VOL-01`),
        );
        await type('what-6', 'Invoices');
        await save('Answers saved in r0.1.');
        assert.deepEqual((await ids()).at(-1), 'VOL-08');
        await click('[data-remove="6"]');
        await choose('Add a row');
        await type('what-6', 'Orders');
        await save('Answers saved in r0.1.');
        assert.deepEqual(
          (await volumes()).slice(-2).map(({ id, what }) => [id, what]),
          [
            ['VOL-06', 'Actions in a week'],
            ['VOL-09', 'Orders'],
          ],
        );

        await read(
          "while (!document.querySelector('[data-add]').disabled) document.querySelector('[data-add]').click()",
        );
        assert.equal((await ids()).length, 30);
        assert.match(await text('[data-rows]'), /The table has 30 rows, which is the most\.$/);
        await click('[data-remove="29"]');
        assert.equal(await read("document.querySelector('[data-add]').disabled"), false);
        await read("while (document.querySelector('[data-remove]')) document.querySelector('[data-remove]').click()");
        assert.match(await text('[data-rows]'), /^The table has no rows\./);
        assert.equal(await read("document.activeElement.hasAttribute('data-add')"), true);
        await save('Answers saved in r0.1.');
        assert.deepEqual([await volumes(), await texts('[data-five] tr')], [[], []]);
      },
    ],
    [
      'RULE-VIS-07: a busiest figure below the normal one is said under the table, and can be saved',
      async (t) => {
        const site = await atTable(t);
        const { type, text, save, volumes, choose } = site;
        const line = () => text('[data-below]');
        await type('normal-0', '330');
        await type('busiest-0', '1,000');
        assert.equal(await line(), '');
        await type('busiest-0', '300');
        assert.equal(await line(), 'The busiest figure of VOL-01 is below the normal one. You can save it like this.');
        await choose('Add a row');
        await type('normal-7', '2');
        await type('busiest-7', '1');
        assert.equal(
          await line(),
          'The busiest figure of VOL-01 and new row 1 is below the normal one. You can save it like this.',
        );
        await type('busiest-7', '2');
        await type('busiest-0', '330');
        assert.equal(await line(), '');
        await type('busiest-0', '5');
        await save('Answers saved in r0.1.');
        assert.deepEqual(
          [(await volumes())[0].busiest, await line()],
          [5, 'The busiest figure of VOL-01 is below the normal one. You can save it like this.'],
        );
      },
    ],
    [
      'BR-VIS-02: on a phone the table scrolls inside its card, and typed figures come back with their five years',
      async (t) => {
        const site = await atTable(t, { before: ({ saveAs }) => saveAs(rajesh, { answers: { Q01: 'An app' } }) });
        const { size, read, type, reload, showsYears, typedIn, wrongAt } = site;
        await size(390);
        const [table, page] = await read(
          "(() => { const one = document.querySelector('[data-rows] .scroll'); return [one.scrollWidth > one.clientWidth, document.documentElement.scrollWidth <= innerWidth]; })()",
        );
        assert.deepEqual([table, page], [true, true]);
        await type('normal-0', '330');
        await type('normal-1', 'many');
        await reload('Questions');
        await showsYears(USERS);
        assert.equal(await typedIn('normal-1'), 'many'); // also what is wrong
        assert.deepEqual(await wrongAt('normal-1'), [true, WRONG, true]);
      },
    ],
  ];
};
