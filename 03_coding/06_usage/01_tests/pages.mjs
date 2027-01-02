// The pages about usage in a real browser, with the real modules of SIA. One file for each browser uses it. This file has the
// usage of a project and of all projects. Prices are in price-pages.mjs, the choice of a model beside a pasted answer in
// model-pages.mjs, and who sees what in reader-pages.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { modelPageTests } from './model-pages.mjs';
import { pricePageTests } from './price-pages.mjs';
import { readerPageTests } from './reader-pages.mjs';
import { costOf, numberOf, OPUS, PROJECT, SDC, siteOf, tokensOf, USAGE, VISION } from './site.mjs';

const { meera, rajesh, tom } = PEOPLE;
let browser;
let pages;
const site = (t, given) => siteOf(t, { browser, pages, ...given });
const SCRIPT = '<img src=x onerror=alert(1)> & "Co"';
const ENTRY = `.side a[href="${USAGE}"]`;
/** Many entries of the token log, one minute apart. */
const many = (count) =>
  Array.from({ length: count }, (_one, index) => {
    const at = `2026-12-01T${String(10 + Math.floor(index / 60)).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}:00Z`;
    return { started_at: at, ended_at: at, activity_text: `Step ${index + 1}` };
  });

const tests = [
  [
    'BR-USE-01, BR-USE-06, RULE-USE-20: with the keyboard: the menu opens "Usage", where every entry says when, what, by whom, in which run and with which model',
    async (t) => {
      let [first, second] = [];
      const place = await site(t, {
        ...{ id: tom, part: '', title: 'Runs' },
        async before({ count }) {
          first = await count('A', { model: OPUS });
          second = await count('B', { by: tom });
        },
      });
      const { read, press, titled, ready, texts, entries, tiles, byRun, text, inPage, problems, size } = place;
      await size(1280);
      assert.deepEqual(await texts('.side a .t'), [
        'Runs',
        'Section review',
        'Usage',
        'Vision canvas',
        'Expectations',
        'Journeys and screens',
        'Calls by SIA',
        'Model prices',
        'Compliance packs',
        'Your account',
      ]);
      await read(`document.querySelector('${ENTRY}').focus()`);
      await press('Enter');
      await titled('Usage');
      await ready();
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      assert.deepEqual(await texts('.crumb li'), ['Work', SDC, 'Usage']);
      assert.deepEqual(await texts('.side [aria-current] .t'), ['Usage']);
      const [known, unknown] = [tokensOf(first, 2.7), tokensOf(second, 3)];
      const total = ([input, output]) => input + output;
      const when = ['(Today|Yesterday)', '\\d\\d:\\d\\d to .*\\d\\d:\\d\\d'];
      const rows = await entries();
      assert.equal(rows.length, 2);
      for (const [index, wanted] of [
        [
          ['Vision chunk B drafted', '0 Initiation & Governance · Vision · Tom Berg'],
          ['Not stated'],
          unknown,
          'No price',
        ],
        [
          ['Vision chunk A drafted', '0 Initiation & Governance · Vision · Rajesh V'],
          ['Claude Opus 5.6'],
          known,
          costOf(known),
        ],
      ].entries()) {
        const [[day, time], what, run, model, tokens, cost] = rows[index];
        const [wantedWhat, wantedModel, sum, wantedCost] = wanted;
        assert.match(day, new RegExp(`^${when[0]}$`));
        assert.match(time, new RegExp(`^${when[1]}$`));
        assert.deepEqual([what, run, model], [wantedWhat, ['RUN-002'], wantedModel]);
        assert.deepEqual([tokens, cost], [[numberOf(total(sum)), 'Estimated'], [wantedCost]]);
      }
      assert.deepEqual(await tiles(), [
        `Tokens${numberOf(total(known) + total(unknown))}All estimated`,
        `Cost at list price${costOf(known)}${costOf(known)} of it estimated. 1 entry has no price`,
        'Entries2Of the whole project',
      ]);
      assert.equal((await byRun()).length, 1);
      assert.match((await byRun())[0], /^RUN-002 2 .*1 entry has no price$/);
      assert.deepEqual(await inPage('[data-runs] a', "one.getAttribute('href')"), [`${PROJECT}/runs/RUN-002`]);
      // RULE-USE-20: who caused an entry is there, and nothing is added up for a person.
      assert.doesNotMatch(await text('[data-runs]'), /Tom|Rajesh/);
      assert.doesNotMatch((await tiles()).join(), /Tom|Rajesh/);
      assert.equal(await text('[data-scope]'), undefined); // only platform admins see all projects
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-USE-03, RULE-USE-10, BR-USE-02: "How it was counted" opens with the keyboard and has everything to calculate an estimate again, and the four kinds of a measured entry',
    async (t) => {
      let characters;
      const place = await site(t, {
        id: rajesh,
        async before({ count, logged }) {
          logged(
            'SDC',
            { note: 'Logged afterwards' },
            { cost: null, model: 'Other', ended_at: '2026-12-01T10:31:00Z' },
            { source: 'estimated', ended_at: '2026-12-01T10:29:00Z' },
          );
          characters = await count('A', { model: OPUS });
          await count('B');
        },
      });
      const { read, press, texts, tiles, problems } = place;
      const estimated =
        'Estimated from the length of prompt and answer. What the assistant thought, and what else was in its chat, is not included.';
      await read("document.querySelectorAll('[data-entries] summary')[1].focus()");
      await press('Enter');
      assert.equal(await read("document.querySelectorAll('[data-entries] details')[1].open"), true);
      const [input, output] = tokensOf(characters, 2.7);
      const { prompt, answer } = characters;
      const how = await texts('[data-entries] details > div');
      assert.equal(
        how[1],
        `${estimated} Prompt: ${numberOf(prompt)} characters ÷ 2.7 = ${numberOf(input)} tokens. Answer: ${numberOf(answer)} characters ÷ 2.7 = ${numberOf(output)} tokens.Price then: $4 in and $20 out for a million tokens.`,
      );
      assert.match(how[0], /characters ÷ 3 = .*The model was not stated, so there is no price\.$/);
      const kinds = 'Measured. Input 12, written to the cache 1,000, read from the cache 20,000, output 300.';
      assert.equal(how[2], `${kinds}No price was known.`);
      assert.equal(how[3], `${kinds}The cost came with the token log.Note: Logged afterwards`);
      const logged = kinds.replace('Measured.', 'Estimated in the token log.');
      assert.equal(how[4], `${logged}The cost came with the token log.`);
      assert.match((await tiles())[0], / of them estimated$/);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-USE-06, RULE-USE-10: filters work at once, stay in the address and in the keyboard, and the sums follow, but not "By run"',
    async (t) => {
      const place = await site(t, {
        id: rajesh,
        async before({ count, logged, activateRun }) {
          logged('SDC', {}, { stage: 3, use_case: '' });
          activateRun('RUN-001');
          await count('A', { model: OPUS, run: 'RUN-001' });
          activateRun('RUN-002');
          await count('A', { model: OPUS });
        },
      });
      const {
        filter,
        filters,
        entries,
        tiles,
        byRun,
        focus,
        read,
        texts,
        text,
        choose,
        settled,
        reload,
        click,
        titled,
        ready,
        goOn,
      } = place;
      const all = await byRun();
      assert.deepEqual(
        all.map((one) => one.split(' ')[0]),
        ['RUN-002', 'RUN-001', 'Not'],
      );
      const runsOf = async () => (await entries()).map(([, , [run]]) => run);
      assert.deepEqual(await texts('#u-run option'), ['All', 'RUN-002', 'RUN-001', 'Not from a run']);
      assert.deepEqual(await texts('#u-stage option'), [
        'All',
        '0 Initiation & Governance',
        '3 Solution Design',
        '5 Build',
      ]);
      await filter('run', 'RUN-001');
      assert.deepEqual([await runsOf(), await focus()], [['RUN-001'], 'u-run']);
      assert.equal(await read('location.hash'), `${USAGE}/run=RUN-001`);
      assert.match((await tiles())[2], /^Entries1With these filters$/);
      assert.equal(await text('[data-said]'), '1 entry'); // for a screen reader
      assert.deepEqual(await byRun(), all);
      assert.deepEqual(await texts('.side [aria-current] .t'), ['Usage']);
      await filter('run', 'none');
      assert.deepEqual(await runsOf(), ['None', 'None']);
      await filter('stage', '3');
      assert.equal(await read('location.hash'), `${USAGE}/run=none&stage=3`);
      assert.deepEqual((await entries())[0][1], ['Built a story', '3 Solution Design · Outcome not stated']);
      // Nothing fits any more: the number that is hidden, and the way back.
      await filter('source', 'estimated');
      assert.equal(await text('[data-part=entries] h2'), 'No entry matches these filters');
      assert.equal(await text('[data-part=entries] p'), '4 entries are hidden.');
      assert.equal(await focus(), 'u-source');
      assert.deepEqual(await tiles(), ['Tokens0', 'Cost at list priceNone', 'Entries0With these filters']);
      await choose('Show all entries');
      await settled();
      assert.deepEqual([await filters(), await focus(), await read('location.hash')], [['', '', ''], 'count', USAGE]);
      assert.equal((await entries()).length, 4);
      // A link with filters opens the filtered list. What has no entries, or is no filter, is ignored.
      await filter('source', 'measured');
      await reload('Usage');
      assert.deepEqual(
        [await filters(), await runsOf()],
        [
          ['', '', 'measured'],
          ['None', 'None'],
        ],
      );
      await goOn(`${USAGE}/run=RUN-009&stage=7&source=guessed`, 'Usage');
      assert.deepEqual([await filters(), await read('location.hash')], [['', '', ''], USAGE]);
      await click('[data-runs] a');
      await titled('RUN-002');
      await ready();
    },
  ],
  [
    'BR-USE-06: 50 entries on a page, with buttons above and below, and after a button the focus is on the number of entries',
    async (t) => {
      const place = await site(t, { id: rajesh, before: ({ logged }) => logged('SDC', ...many(120)) });
      const { entries, page, focus, text, texts, read, filter, reload, goOn, problems } = place;
      const what = async () => (await entries()).map(([, [first]]) => first);
      const isAt = async (number, first, last) => {
        const now = await what();
        assert.deepEqual([now[0], now.at(-1)], [`Step ${first}`, `Step ${last}`]);
        assert.deepEqual(await texts('.pager span'), [`Page ${number} of 3`, `Page ${number} of 3`]);
      };
      await isAt(1, 120, 71);
      assert.equal(await text('#count'), '120 entries');
      const off = () => read("[...document.querySelectorAll('.pager button')].map((one) => one.disabled)");
      assert.deepEqual(await off(), [true, false, true, false]);
      await page('Older');
      await isAt(2, 70, 21);
      assert.deepEqual([await focus(), await read('location.hash')], ['count', `${USAGE}/page=2`]);
      await page('Older', 1);
      await isAt(3, 20, 1);
      assert.deepEqual(await off(), [false, true, false, true]);
      await page('Newer', 1);
      await isAt(2, 70, 21);
      await reload('Usage');
      await isAt(2, 70, 21);
      await goOn(`${USAGE}/page=99`, 'Usage'); // the last one instead
      await isAt(3, 20, 1);
      assert.equal(await read('location.hash'), `${USAGE}/page=3`);
      await filter('source', 'measured'); // begins at the first page
      await isAt(1, 120, 71);
      assert.equal(await focus(), 'u-source');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-USE-16, RULE-USE-17: no price is never $0.00, less than a cent says so, and a sum names what is missing in it',
    async (t) => {
      const place = await site(t, {
        id: rajesh,
        before: ({ logged }) =>
          logged(
            'SDC',
            { cost: null, ended_at: '2026-12-01T10:33:00Z' },
            { cost: 1, ended_at: '2026-12-01T10:32:00Z' },
            { cost: 0, ended_at: '2026-12-01T10:31:00Z' },
            { cost: 1_234_567_890 },
            { cost: null, stage: 3 },
          ),
      });
      const { entries, tiles, filter, texts } = place;
      const costs = async () => (await entries()).map((row) => row.at(-1)[0]);
      assert.deepEqual((await costs()).slice(0, 3), ['No price', 'less than $0.01', '$0.00']);
      assert.ok((await costs()).includes('$1,234.57'));
      assert.equal((await tiles())[1], 'Cost at list price$1,234.572 entries have no price');
      await filter('stage', '3');
      assert.equal((await tiles())[1], 'Cost at list priceNo price1 entry has no price');
      assert.match((await texts('[data-runs] td'))[3], /2 entries have no price$/);
    },
  ],
  [
    'BR-USE-08, BR-USE-06: the usage of a deleted run stays in the list and in every sum, with its tag and without a link',
    async (t) => {
      const place = await site(t, {
        id: rajesh,
        async before({ count, runs, person, activateRun, activeOf }) {
          activateRun('RUN-001');
          await count('A', { model: OPUS, run: 'RUN-001' });
          activateRun('RUN-002');
          await count('A', { model: OPUS });
          assert.equal(activeOf(), 'RUN-002');
          const { version } = runs.getRun(person(meera), 'SDC', 'RUN-001').data;
          runs.deleteRun(person(meera, 'Platform admin'), 'SDC', 'RUN-001', { version });
        },
      });
      const { byRun, tiles, inPage, entries, filter, texts } = place;
      assert.match((await byRun())[1], /^RUN-001 Deleted 1 /);
      assert.match((await tiles())[2], /^Entries2/);
      const links = await inPage('#view td a', "one.getAttribute('href')");
      assert.deepEqual([...new Set(links)], [`${PROJECT}/runs/RUN-002`]);
      assert.deepEqual((await texts('#u-run option')).slice(1), ['RUN-002', 'RUN-001']);
      await filter('run', 'RUN-001');
      assert.deepEqual(
        (await entries()).map((row) => row[2]),
        [['RUN-001 Deleted']],
      );
    },
  ],
  [
    'S11-5: without any entry the page says when the first one comes and leads to the vision, and the first one appears there',
    async (t) => {
      const place = await site(t, { id: rajesh });
      const { text, inPage, has, count, goOn, entries, tiles, goTo, titled } = place;
      assert.equal(await text('.state h2'), 'No usage yet');
      assert.deepEqual(await inPage('.state a', "one.getAttribute('href')"), [`${PROJECT}/vision`]);
      assert.equal(await has('.kpi, .filters, table'), false);
      await count('A', { model: OPUS });
      await goOn(VISION, 'Vision canvas');
      await goOn(USAGE, 'Usage');
      assert.equal((await entries()).length, 1);
      assert.match((await tiles())[2], /^Entries1/);
      await goTo('#/projects/NOPE/usage');
      await titled('Project not found');
    },
  ],
  [
    'S11-5: while the entries are on their way the page shows bars, and after an error it can be asked again, also after a filter or a page button',
    async (t) => {
      const place = await site(t, {
        ...{ id: rajesh, part: '', title: 'Runs' },
        before: ({ logged }) => logged('SDC', ...many(60)),
      });
      const {
        rule,
        isHeld,
        release,
        has,
        goTo,
        titled,
        until,
        text,
        choose,
        ready,
        entries,
        filter,
        page,
        focus,
        settled,
        read,
      } = place;
      const ASKS = '/projects/SDC/usage';
      const again = "document.querySelector('[data-again]')";
      await rule('hold', 'GET', ASKS);
      await goTo(USAGE);
      await isHeld(1);
      await titled('Usage');
      assert.equal(await has('.skel'), true);
      await release();
      await ready();
      assert.equal((await entries()).length, 50);
      await goTo(`${PROJECT}/runs`);
      await titled('Runs');
      await ready();
      await rule('fail', 'GET', ASKS);
      await goTo(USAGE);
      await until(`${again} !== null`);
      assert.match(await text('.note.bad'), /^The server did not answer\. Try again in a moment\./);
      await choose('Try again');
      await until("document.querySelector('[data-entries]') !== null");
      // Only the list is gone after a filter, and the filter keeps the focus.
      await rule('fail', 'GET', ASKS);
      await filter('stage', '5');
      assert.match(await text('[data-part=entries] .note.bad'), /^The server did not answer\./);
      assert.equal(await focus(), 'u-stage');
      await choose('Try again');
      await settled();
      assert.deepEqual([await focus(), (await entries()).length], ['count', 50]);
      assert.equal(await read('location.hash'), `${USAGE}/stage=5`);
      await rule('fail', 'GET', ASKS);
      await page('Older');
      assert.equal(await read(`document.activeElement === ${again}`), true);
      await choose('Try again');
      await settled();
      assert.equal((await entries()).length, 10);
    },
  ],
  [
    'BR-USE-06: when two filters are chosen quickly the last one counts, whatever answer comes first',
    async (t) => {
      const place = await site(t, {
        id: rajesh,
        before: ({ logged }) => logged('SDC', {}, { stage: 3, activity_text: 'Designed' }),
      });
      const { rule, read, isHeld, release, until, entries, filters } = place;
      const set = (value) =>
        read(
          `{ const one = document.querySelector('#u-stage'); one.focus(); one.value = '${value}'; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
        );
      await rule('hold', 'GET', 'usage\\?stage=5');
      await set('5');
      await isHeld(1);
      await set('3');
      const designed = "document.querySelector('[data-entries] .what')?.textContent.startsWith('Designed')";
      await until(`${designed} && document.querySelectorAll('[data-entries] tbody tr').length === 1`);
      await release();
      // The late answer has arrived once this one, which was asked later, has.
      await read("fetch('/api/v1/account').then((answer) => answer.text())");
      assert.deepEqual([(await entries())[0][1][0], (await filters())[1]], ['Designed', '3']);
    },
  ],
  [
    'BR-USE-10, RULE-USE-19: a platform admin sees the sum of every project with its customer, and the sums add up to the total',
    async (t) => {
      const place = await site(t, {
        id: meera,
        async before({ count, logged, step }) {
          await count('A', { model: OPUS });
          logged('OCP', {}, { cost: null });
          await step('archive');
        },
        ...{ part: '', title: 'Runs' },
      });
      const { goOn, texts, tiles, read, press, titled, ready, text, click, inPage, problems, setProject } = place;
      await goOn(USAGE, 'Usage'); // of an archived project everything can be read
      assert.equal((await tiles())[2], 'Entries1Of the whole project');
      await read("document.querySelector('[data-scope=all]').focus()");
      await press('Enter');
      await titled('Usage of all projects');
      await ready();
      assert.equal(await read('location.hash'), '#/usage');
      assert.deepEqual(await texts('.crumb li'), ['Work', 'Usage', 'All projects']);
      assert.deepEqual(await texts('.side [aria-current] .t'), ['Usage']);
      assert.deepEqual(await inPage('[data-scope]', "one.getAttribute('aria-pressed')"), ['false', 'true']);
      const rows = await texts('tbody tr');
      assert.equal(rows.length, 2);
      assert.match(rows[0], /^AISMITH Software Development Center SDC Archived 1 .*All estimated less than \$0\.01$/);
      assert.match(rows[1], /Open Capability Platform OCP 2 42,624All measured \$0\.021 entry has no price$/);
      const figure = (line) => Number(/([\d,]+)(?:All|[\d,]+ of)/.exec(line)[1].replaceAll(',', ''));
      const total = rows.map((row) => figure(row.replace(/^.*?(SDC Archived 1|OCP 2) /, ''))).reduce((a, b) => a + b);
      assert.match((await tiles())[0], new RegExp(`^Tokens${numberOf(total)}[\\d,]+ of them estimated$`));
      assert.match((await tiles())[2], /^Entries32 projects$/);
      await click('[data-scope=one]'); // SDC is archived, so it is the other one
      await titled('Usage');
      await ready();
      assert.equal(await read('location.hash'), '#/projects/OCP/usage');
      // Without any approved project there is no "this project", and no entry in the menu.
      setProject('is_active = 0', 'OCP');
      await read("document.dispatchEvent(new Event('visibilitychange'))");
      await place.until("!document.querySelector('.side').textContent.includes('Runs')");
      await goOn('#/usage', 'Usage of all projects');
      assert.deepEqual(await texts('[data-scope]'), ['All projects']);
      assert.equal((await texts('tbody tr')).length, 2);
      assert.equal(await text('.crumb a'), undefined);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-USE-10: all projects without any usage, and with an error',
    async (t) => {
      const place = await site(t, { id: meera, part: '#/usage', title: 'Usage of all projects' });
      const { text, has, rule, goOn, goTo, titled, until, choose } = place;
      assert.equal(await text('.state h2'), 'No usage yet');
      assert.equal(await has('table, .kpi'), false);
      await goOn(`${PROJECT}/runs`, 'Runs');
      await rule('fail', 'GET', '/usage/projects');
      await goTo('#/usage');
      await titled('Usage of all projects');
      await until("document.querySelector('[data-again]') !== null");
      await choose('Try again');
      await until("document.querySelector('.state') !== null");
    },
  ],
  [
    'S05-6: script text in names, texts and notes of an entry is only text',
    async (t) => {
      const place = await site(t, {
        id: meera,
        before: ({ logged, change }) => {
          const texts = { activity_text: SCRIPT, use_case: SCRIPT, note: SCRIPT, model: SCRIPT, model_version: '' };
          logged('SDC', texts);
          change((transaction) => transaction.run('UPDATE project_revision SET title = ?', [SCRIPT]));
        },
      });
      const { read, inPage, texts, goOn, problems } = place;
      const images = () => read("document.querySelectorAll('img').length");
      assert.deepEqual(await inPage('[data-entries] .what', 'one.firstChild.textContent'), [SCRIPT]);
      assert.equal((await texts('[data-entries] td'))[3], SCRIPT);
      assert.ok((await texts('[data-entries] details'))[0].endsWith(`Note: ${SCRIPT}`));
      assert.equal(await images(), 0);
      await goOn('#/usage', 'Usage of all projects');
      assert.ok((await texts('tbody tr'))[0].includes(SCRIPT));
      assert.equal(await images(), 0);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields of the pages about usage, wide and on a phone, light and dark',
    async (t) => {
      const place = await site(t, {
        id: meera,
        async before({ count, logged }) {
          await count('A', { model: OPUS });
          await count('B');
          logged('SDC', ...many(55), {
            activity_text: 'W'.repeat(200),
            use_case: 'V'.repeat(80),
            note: 'N'.repeat(300),
          });
          logged('OCP', { input: 999_999_999_999, cost: 999_999_999_999 });
        },
      });
      const { read, lookAt, filter, goOn, size, problems } = place;
      await read("for (const one of document.querySelectorAll('details')) one.open = true");
      await lookAt('Usage');
      await filter('run', 'RUN-002');
      await filter('source', 'measured');
      await lookAt('No match');
      await size(390);
      assert.equal(await read("document.querySelector('#u-run').offsetHeight >= 44"), true);
      await goOn('#/usage', 'Usage of all projects');
      await lookAt('All projects');
      await goOn('#/projects/OCP/usage', 'Usage');
      await lookAt('Large figures');
      assert.deepEqual(problems, []);
    },
  ],
];

export function runTests(name) {
  const more = [readerPageTests, pricePageTests, modelPageTests].flatMap((make) => make({ siteOf: site }));
  return browserTests(name, [...tests, ...more], (tools) => {
    ({ browser, pages } = tools);
  });
}
