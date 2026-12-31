// The usage page of RAM in a real browser. One file for each browser uses it. What SIA published is given, as the contract
// says it, see 07_dashboard/01_tests/ram-site.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { timeOf } from '../../00_foundation/02_code/packages/browser/time.mjs';
import { example as exampleOf, PEOPLE, PIPE, SCRIPT, siteOf, TRACE } from '../../07_dashboard/01_tests/ram-site.mjs';
import { periodOf } from '../02_code/packages/browser/words.mjs';

const { meera, rajesh, elena } = PEOPLE;
const USAGE = '#/projects/SIARAM/usage';
const example = (name) => exampleOf('06_usage', name);
const ESTIMATE = 'What the assistant thought, and what else was in its chat, is not included.';
const NOT_SHOWN = 'Tokens and cost are shown only to people of the company that runs this platform.';
const TILE = '.kpi';
let tools;

/** The usage page of SIARAM. shown: as for siteOf. */
async function usageOf(t, { id = rajesh, title = 'Usage', part = USAGE, ...shown } = {}) {
  const site = await siteOf(t, tools, { shown: { projects: ['SIARAM'], ...shown } });
  await site.signedIn(id, title, part);
  return site;
}
/** An answer with parts of its data changed. */
const usage = (more = {}, notices = []) => {
  const { data } = example('readPublishedUsage');
  return { SIARAM: { data: { ...data, ...more }, notices } };
};
/** As many sessions as wanted, 20 on a page. Each says its number. */
const many = (total, more = {}) => {
  const [, second] = example('listUsageSessions').data;
  const pages = Math.max(1, Math.ceil(total / 20));
  return (_code, wanted) => {
    const page = Math.min(wanted, pages);
    const count = Math.min(20, total - (page - 1) * 20);
    const data = Array.from({ length: count }, (_, index) => ({
      ...{ ...second, activities: [`Session ${total - (page - 1) * 20 - index}`] },
      ...more,
    }));
    return { data, page, pages, total };
  };
};
const cells = (selector) =>
  `[...document.querySelectorAll('${selector} tbody tr')].map((row) => [...row.cells].map((one) => one.innerHTML.split('<br>').map((line) => line.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&').trim()).join(' | ')))`;
const settled = "document.querySelector('[data-sessions]')?.getAttribute('aria-busy') === null";

const tests = [
  [
    'BR-USE-11, BR-USE-03, BR-DSH-03, RULE-USE-10, RULE-USE-16: sums by stage and outcome, what is estimated, and which run they are of',
    async (t) => {
      const { text, texts, read, problems } = await usageOf(t);
      const { published } = example('readPublishedUsage').data;
      assert.ok(
        (await text('.head p')).startsWith(
          `What the work on this project used, as SIA published it with RUN-003 on ${timeOf(published.at)}. Cost is calculated with the list prices`,
        ),
      );
      assert.deepEqual(await texts(TILE), [
        'Tokens769,11811,841 of them estimated',
        'Cost at list price$1.39$0.11 of it estimated. 1 entry has no price',
        'Sessions47 entries',
      ]);
      assert.deepEqual(await read(cells('[data-stages]')), [
        ['0 Initiation & Governance', '6', '766,849 | 9,572 of them estimated', '$1.37 | 1 entry has no price'],
        ['Platform roadmap', '2', '757,277 | All measured', '$1.29'],
        ['Vision', '4', '9,572 | All estimated', '$0.08 | 1 entry has no price'],
        ['1 run that was not published', '1', '2,269 | All estimated', '$0.03'],
      ]);
      // Stages and the runs that were never published are the lines that add up.
      assert.deepEqual(await texts('[data-stages] th.group'), [
        '0 Initiation & Governance',
        '1 run that was not published',
      ]);
      assert.ok((await text('#view > p.small')).endsWith(ESTIMATE));
      assert.deepEqual(await texts('.crumb li'), [PIPE, 'Usage']);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-USE-12, RULE-USE-20: sessions with what was done, the newest first, each marked, and without a name of a person',
    async (t) => {
      const { read, text } = await usageOf(t);
      const lines = ({ from, to }) => periodOf(from, to).join(' | ');
      const [first, second, third] = await read(cells('[data-sessions]'));
      const [one, two, three] = example('listUsageSessions').data;
      assert.deepEqual(first, [
        lines(one),
        'Platform roadmap | Survey of reference repo, BMad fit check and first step-by-step plan',
        ...['None', 'Claude Opus 5.6, Claude Haiku 5.5', '757,277 | Measured', '$1.29'],
      ]);
      assert.deepEqual(second, [
        lines(two),
        'Vision | Vision chunk B drafted',
        ...['RUN-003', 'Claude Opus 5.6', '3,269 | Estimated', '$0.05'],
      ]);
      assert.equal(third[0], lines(three));
      assert.equal(third[1], 'Vision | Asked what is missing in the vision · Vision chunk A drafted');
      assert.equal(third[5], '$0.01 | 1 entry has no price');
      assert.equal(await text('#count'), '4 sessions');
      assert.match(await text('[data-sessions] > p'), /without a break of more than 60 minutes/);
      assert.equal(await read("document.querySelector('main').textContent.includes('Rajesh')"), false);
    },
  ],
  [
    'RULE-USE-10, RULE-USE-16, RULE-USE-17: what is not stated and what has no price is said, and never shown as 0',
    async (t) => {
      const { sum } = example('readPublishedUsage').data.other_runs;
      const none = { ...sum, entries: 2, cost: null, cost_estimated: null, without_price: 2 };
      const small = {
        ...sum,
        cost: { amount: 900, text: 'less than $0.01' },
        cost_estimated: null,
        tokens_estimated: 9,
      };
      const [, session] = example('listUsageSessions').data;
      const bare = { ...session, run: null, outcomes: [], models: [] };
      const site = await usageOf(t, {
        usage: usage({
          ...{ sum: none, sessions: 2 },
          stages: [
            {
              stage: 5,
              name: 'Build',
              sum: none,
              outcomes: [
                { name: null, sum: none },
                { name: 'Runs', sum: small },
              ],
            },
          ],
          other_runs: { runs: 1200, sum: small },
        }),
        sessions: () => ({
          data: [
            { ...bare, sum: none },
            { ...bare, sum: small },
          ],
          page: 1,
          pages: 1,
          total: 2,
        }),
      });
      const { texts, read } = site;
      assert.deepEqual((await texts(TILE)).slice(1), [
        'Cost at list priceNo price2 entries have no price',
        'Sessions22 entries',
      ]);
      assert.deepEqual(await read(cells('[data-stages]')), [
        ['5 Build', '2', '2,269 | All estimated', 'No price'],
        ['Outcome not stated', '2', '2,269 | All estimated', 'No price'],
        ['Runs', '1', '2,269 | 9 of them estimated', 'less than $0.01'],
        ['1,200 runs that were not published', '1', '2,269 | 9 of them estimated', 'less than $0.01'],
      ]);
      const rows = await read(cells('[data-sessions]'));
      assert.deepEqual(
        rows.map((row) => row.slice(1)),
        [
          ['Outcome not stated | Vision chunk B drafted', 'None', 'Not stated', '2,269 | Estimated', 'No price'],
          [
            'Outcome not stated | Vision chunk B drafted',
            'None',
            'Not stated',
            '2,269 | Partly estimated',
            'less than $0.01',
          ],
        ],
      );
      assert.doesNotMatch(await read("document.querySelector('main').innerText"), /\$0(?:\.00)?(?!\.)\b/);
    },
  ],
  [
    'RULE-USE-10: with measured entries only, nothing is said about estimates, and without other runs their line is missing',
    async (t) => {
      const { stages } = example('readPublishedUsage').data;
      const { sum } = stages[0].outcomes[0];
      const only = [{ ...stages[0], sum, outcomes: [stages[0].outcomes[0]] }];
      const site = await usageOf(t, {
        usage: usage({ sum, sessions: 1, stages: only, other_runs: null }),
        sessions: many(1),
      });
      assert.deepEqual(await site.texts(TILE), [
        ...['Tokens757,277All measured', 'Cost at list price$1.29In US dollars', 'Sessions12 entries'],
      ]);
      assert.deepEqual(
        [await site.has('#view > p.small'), (await site.texts('[data-stages] tbody tr')).length],
        [false, 2],
      );
      assert.deepEqual([await site.text('#count'), await site.has('.pager')], ['1 session', false]);
    },
  ],
  [
    'BR-USE-12, S11-7: 20 sessions on a page, and after a page button the focus is on the line with the count',
    async (t) => {
      const site = await usageOf(t, { usage: usage({ sessions: 45 }), sessions: many(45) });
      const { texts, text, read, press, until, focus, problems } = site;
      const rows = () => texts('[data-sessions] .what .muted');
      const go = async (name, index = 0) => {
        await read(
          `[...document.querySelectorAll('.pager button')].filter((one) => one.textContent === '${name}')[${index}].focus()`,
        );
        await press('Enter');
      };
      assert.deepEqual([(await rows()).length, (await rows())[0]], [20, 'Session 45']);
      assert.deepEqual(await texts('.pager span'), ['Page 1 of 3', 'Page 1 of 3']);
      assert.deepEqual(await read("[...document.querySelectorAll('.pager button')].map((one) => one.disabled)"), [
        ...[true, false, true, false],
      ]);
      await go('Older');
      await until("document.querySelector('.pager span').textContent === 'Page 2 of 3'");
      await until(settled);
      assert.deepEqual(
        [await focus(), (await rows())[0], await text('#count')],
        ['count', 'Session 25', '45 sessions'],
      );
      await go('Older', 1); // the one below the list
      await until("document.querySelector('.pager span').textContent === 'Page 3 of 3'");
      await until(settled);
      assert.deepEqual([await focus(), (await rows()).length], ['count', 5]);
      await go('Newer');
      await until("document.querySelector('.pager span').textContent === 'Page 2 of 3'");
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S11-5: an error of a page of sessions keeps the rest of the page, and trying again brings that page',
    async (t) => {
      const site = await usageOf(t, { usage: usage({ sessions: 45 }), sessions: many(45) });
      const { read, click, until, text, texts, focus, offline } = site;
      await offline(true);
      await click('.pager button:not(:disabled)');
      await until(
        "document.querySelector('[data-sessions] .note.bad')?.textContent.includes('The server did not answer.')",
      );
      await until(settled);
      assert.equal(await read("document.activeElement.matches('[data-again]')"), true);
      assert.deepEqual([(await texts(TILE)).length, (await texts('[data-stages] tbody tr')).length], [3, 4]);
      await offline(false);
      await click('[data-again]');
      await until("document.querySelector('.pager span')?.textContent === 'Page 2 of 3'");
      assert.deepEqual([await focus(), await text('.note')], ['count', undefined]);
    },
  ],
  [
    'BR-DSH-02: sums and sessions are always of the same publish, also when a newer one comes while somebody looks',
    async (t) => {
      const site = await usageOf(t, { usage: usage({ sessions: 45 }), sessions: many(45) });
      const { show, click, until, text, texts, open, address, titled, ready, read } = site;
      const newer = usage({ sessions: 21, published: { run: 'RUN-004', at: '2026-12-26T08:00:00Z' } });
      // The next publish is taken over just when the sessions are read.
      const during = (_code, page) => {
        show({ usage: newer, sessions: many(21) });
        return many(45)(_code, page);
      };
      show({ sessions: during });
      await click('.pager button:not(:disabled)');
      await until("document.querySelector('.head p').textContent.includes('RUN-004')");
      assert.deepEqual([(await texts(TILE))[2], await text('#count')], ['Sessions217 entries', '21 sessions']);
      assert.equal(await text('.pager span'), 'Page 2 of 2');
      show({ usage: usage({ sessions: 45 }), sessions: during });
      await open(`${address}/${USAGE}`);
      await titled('Usage');
      await ready();
      assert.deepEqual(
        [await text('#count'), await read("document.querySelector('.head p').textContent.includes('RUN-004')")],
        ['21 sessions', true],
      );
    },
  ],
  [
    'BR-USE-11, BR-DSH-04: a publish without usage, nothing published, and newer records that cannot be read',
    async (t) => {
      const none = { SIARAM: example('readPublishedUsage-no-usage') };
      const { notices } = exampleOf('07_dashboard', 'readOverview-unreadable');
      const site = await usageOf(t, { usage: none });
      const { texts, text, has, show, goOn } = site;
      const again = async (more) => {
        show({ usage: more });
        await goOn('#/account', 'Your account');
        await goOn(USAGE, 'Usage');
      };
      assert.deepEqual(await texts('.state > *'), [
        'No usage published yet',
        'The last publish has no usage in it. It appears with the next publish in SIA.',
      ]);
      assert.match(await text('.head p'), /RUN-003/);
      assert.equal(await has('.kpi, table'), false);
      await again({ SIARAM: example('readPublishedUsage-nothing') });
      assert.deepEqual(
        [await text('.state h2'), await text('.head p'), await has('.kpi')],
        ['Nothing published yet', undefined, false],
      );
      await again(usage({}, notices));
      assert.deepEqual([await texts('[data-notices]'), (await texts(TILE)).length], [[notices[0].text], 3]);
      await again({
        SIARAM: { ...example('readPublishedUsage-nothing'), notices: [{ kind: 'warn', text: 'RAM cannot look.' }] },
      });
      assert.deepEqual(
        [await texts('[data-notices]'), await text('.state h2')],
        [['RAM cannot look.'], 'There is nothing to show yet'],
      );
    },
  ],
  [
    'BR-USE-09, RULE-USE-19: a person of a customer with the address reads why, and gets no figure',
    async (t) => {
      const site = await usageOf(t, { id: elena, part: '#/projects/SDC/usage', projects: ['SIARAM', 'SDC'] });
      const { texts, read, has } = site;
      assert.deepEqual(await texts('.state > *'), ['Usage is not shown to you', NOT_SHOWN]);
      assert.equal(await has('.kpi, table'), false);
      assert.doesNotMatch(await read("document.querySelector('.side').innerText"), TRACE);
      const found = await read(
        "Promise.all(['', '/sessions'].map((part) => fetch(`/api/v1/projects/SDC/usage${part}`).then(async (one) => [one.status, Object.keys(await one.json()).sort()])))",
      );
      assert.deepEqual(found, Array(2).fill([403, ['code', 'message', 'request']]));
    },
  ],
  [
    'S05-6: script text in outcomes, texts and models is only text',
    async (t) => {
      const { stages } = example('readPublishedUsage').data;
      const [{ outcomes }] = stages;
      const site = await usageOf(t, {
        id: meera,
        usage: usage({ stages: [{ ...stages[0], outcomes: [{ ...outcomes[0], name: SCRIPT }] }] }),
        sessions: many(4, { outcomes: [SCRIPT], activities: [SCRIPT], models: [SCRIPT] }),
      });
      assert.equal(await site.text('[data-stages] tbody tr:nth-child(2) td'), SCRIPT);
      assert.equal(await site.text('[data-sessions] .what b'), SCRIPT);
      assert.equal(await site.has('img'), false);
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields of the usage page of RAM, wide and on a phone, light and dark',
    async (t) => {
      const long = { outcomes: ['V'.repeat(80)], activities: ['W'.repeat(200), 'Second'], models: ['M'.repeat(80)] };
      const site = await usageOf(t, { usage: usage({ sessions: 45 }), sessions: many(45, long) });
      const { lookAt, show, goOn, size, read } = site;
      await lookAt('Usage');
      await size(390);
      assert.equal(await read("document.querySelector('.pager button').offsetHeight >= 44"), true);
      show({ usage: { SIARAM: example('readPublishedUsage-no-usage') } });
      await goOn('#/account', 'Your account');
      await goOn(USAGE, 'Usage');
      await lookAt('No usage');
    },
  ],
];

/** name: Edge or Chrome. */
export const runTests = (name) =>
  browserTests(
    name,
    tests,
    (parts) => {
      tools = parts;
    },
    { app: 'ram' },
  );
