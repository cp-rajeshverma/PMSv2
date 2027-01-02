// Who sees tokens and cost, and who sees no trace of them, in a real browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { NOT_SHOWN, OPUS, PROJECT, SDC, TRACE, USAGE, VISION } from './site.mjs';

const { rajesh, elena, tom } = PEOPLE;
const RUN = `${PROJECT}/runs/RUN-002`;
const BOTH = `${PROJECT}/runs/compare/RUN-001/RUN-002`;
const COMPARE = 'Compare RUN-001 and RUN-002';
/** Whoever writes in the vision can name the model, also a person of a customer. These words have no figure. */
const HINT = 'It is used to estimate what the work costs.';

export const readerPageTests = ({ siteOf }) => {
  const counted = {
    async before({ count, saveChunkAs }) {
      await count('A', { model: OPUS });
      await count('B');
      await saveChunkAs(rajesh, 'A');
    },
  };
  return [
    [
      'BR-USE-09, RULE-USE-19: a person of a customer has no usage and no prices in the menu, reads why with the address, and finds no trace of tokens or cost on any page',
      async (t) => {
        const site = await siteOf(t, { ...counted, id: elena, part: '', title: 'Runs' });
        const { texts, text, read, goOn, has, inPage, size, atChunk, goTo, problems } = site;
        await size(1280);
        assert.deepEqual(await texts('.side a .t'), [
          'Runs',
          'Section review',
          'Vision canvas',
          'Expectations',
          'Journeys and screens',
          'Calls by SIA',
          'Compliance packs',
          'Your account',
        ]);
        for (const [address, title] of [
          [USAGE, 'Usage'],
          ['#/usage', 'Usage of all projects'],
          ['#/prices', 'Model prices'],
          ['#/projects/OCP/usage', 'Project not found'], // not in this project, like one that does not exist
        ]) {
          await goOn(address, title);
          if (title === 'Project not found') continue;
          assert.deepEqual([await text('.state h2'), await text('.state p')], ['Usage is not shown to you', NOT_SHOWN]);
          assert.equal(await has('table, .kpi, .filters, #view button'), false, address);
        }
        const isClean = async (what) => {
          const whole = (await read('document.body.innerText')).replace(HINT, '');
          assert.equal(TRACE.exec(whole)?.[0], undefined, what);
        };
        for (const [address, title] of [
          [`${PROJECT}/runs`, 'Runs'],
          [RUN, 'RUN-002'],
          [BOTH, COMPARE],
          [VISION, 'Vision canvas'],
          [`${VISION}/missing`, 'Ask me what is missing'],
          [`${RUN}/read/SDC-VISION-001`, 'Vision'],
          ['#/account', 'Your account'],
        ]) {
          await goOn(address, title);
          await isClean(address);
        }
        await goTo(`${VISION}/A`);
        await atChunk('A');
        await isClean('chunk A');
        // Nothing says that something is missing either.
        await goOn(RUN, 'RUN-002');
        assert.deepEqual(await inPage('.kv dt', 'one.textContent'), [
          ...['Status', 'Started', 'Chunks validated', 'Last published'],
        ]);
        assert.deepEqual(
          problems.filter((one) => !/403|404/.test(one)),
          [],
        ); // the browser names the refused requests
      },
    ],
    [
      'BR-USE-07, RULE-USE-16: the page of a run and the comparison have one line with the sum of its entries, the same as on the page Usage',
      async (t) => {
        const site = await siteOf(t, { ...counted, id: tom });
        const { tiles, text, inPage, texts, goOn, lookAt, problems } = site;
        const [[, tokens], [, cost]] = (await tiles()).map((one) =>
          /^(?:Tokens|Cost at list price|Entries)([\d,]+|(?:less than )?\$\d+\.\d\d)/.exec(one),
        );
        const LINE = `${tokens} tokens, ${cost}, estimated. 1 entry has no price`;
        await goOn(RUN, 'RUN-002');
        assert.deepEqual(await inPage('.kv dt', 'one.textContent'), [
          ...['Status', 'Started', 'Chunks validated', 'Usage', 'Last published'],
        ]);
        assert.equal((await texts('.kv dd'))[3], LINE);
        await lookAt('Page of a run');
        await goOn(BOTH, COMPARE);
        const rows = await texts('[data-glance] tbody tr');
        const at = rows.findIndex((row) => row.startsWith('Usage'));
        assert.equal(rows[at], `UsageNot measured yet${LINE}`);
        assert.match(rows[at - 1], /^Chunks validated/);
        await goOn(`${PROJECT}/runs/RUN-001`, 'RUN-001');
        assert.equal((await texts('.kv dd'))[3], 'Not measured yet');
        assert.equal(await text('.crumb li'), 'Work');
        assert.deepEqual(problems, []);
      },
    ],
    [
      'RULE-USE-19: somebody of the own company who is no platform admin sees one project, and reads at the address of all projects who sees them',
      async (t) => {
        const site = await siteOf(t, { ...counted, id: rajesh });
        const { has, goOn, text, inPage, giveRole, reload, texts } = site;
        assert.equal(await has('[data-scope]'), false);
        await goOn('#/usage', 'Usage of all projects');
        assert.equal(await text('.state h2'), 'This area is for platform admins');
        assert.match(await text('.state p'), /platform admin/);
        assert.deepEqual(await inPage('.state a', "one.getAttribute('href')"), [USAGE]);
        assert.equal(await has('table, .kpi'), false);
        giveRole(rajesh, 'platform_admin');
        await reload('Usage of all projects');
        assert.equal((await texts('tbody tr')).length, 1);
        assert.match((await texts('tbody tr'))[0], new RegExp(SDC));
      },
    ],
    [
      'BR-USE-09: whoever loses the last role while a list is open reads why with the next filter',
      async (t) => {
        const site = await siteOf(t, { ...counted, id: rajesh });
        const { change, read, until, text, has } = site;
        change((transaction) =>
          transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id = ?', [
            rajesh,
            site.projectId('SDC'),
          ]),
        );
        await read(
          "{ const one = document.querySelector('#u-run'); one.value = 'RUN-002'; one.dispatchEvent(new Event('change', { bubbles: true })); }",
        );
        await until("document.querySelector('h1').textContent === 'Project not found'");
        assert.equal(await has('table, .kpi'), false);
        assert.doesNotMatch(await text('#view'), /\$/);
      },
    ],
  ];
};
