// Comparing two runs in a real browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { DOCUMENT, definitionOf, stageOf } from './stage.mjs';

const RUNS = '#/projects/SDC/runs';
const BOTH = `${RUNS}/compare/RUN-001/RUN-002`;
const TITLE = 'Compare RUN-001 and RUN-002';
const SDC = 'Software Development Center';
const BRD = {
  document: 'SDC-BRD-PROJECT',
  definition: definitionOf({
    ...{ type: 'brd', title: 'BRD', stage: 2 },
    chunks: ['A', 'B'].map((code) => ({ code, title: `Part ${code}` })),
  }),
};
const TIME = '(today|yesterday), \\d\\d:\\d\\d';

/** people, siteOf: as for runPageTests. */
export const comparePageTests = ({ siteOf, people: { meera, rajesh, tom } }) => {
  /**
   * RUN-001 with a vision and a BRD, and RUN-002, which is active, with a vision that differs in chunk B. more: what is
   * saved besides that. part: the page on which somebody starts.
   */
  const onRuns = async (t, { id = rajesh, runs, part = '', title = 'Runs', more = () => {} } = {}) => {
    const site = await siteOf(t, { runs });
    const place = { ...site, ...stageOf(site), openAddress: site.open };
    const { save, set, activateRun, activeOf } = place;
    const last = activeOf();
    activateRun('RUN-001');
    save('A', 'The same text');
    save('B', '  Earlier\n\n\ttext');
    save('A', 'Only in the first', BRD);
    set('A', 'validated');
    activateRun('RUN-002');
    save('A', 'The  same\ntext', { run: 'RUN-002' });
    save('B', 'Later <b>text</b>', { run: 'RUN-002' });
    if (last !== 'RUN-002') activateRun(last);
    await more(place);
    await place.signedIn(id, { title, part });
    const { read, texts, text, until } = place;
    const chunkAt = (document, chunk) => `[data-in="${document}"][data-chunk="${chunk}"]`;
    /** Opens or closes a chunk, as a click on its line does. */
    const press = (document, chunk) => read(`document.querySelector('${chunkAt(document, chunk)} summary').click()`);
    const textsOf = (document, chunk) =>
      read(
        `[...document.querySelectorAll('${chunkAt(document, chunk)} [data-place]')].map((one) => one.innerText.replace(/\\n+$/, ''))`,
      );
    const areThere = (document, chunk) =>
      until(`document.querySelectorAll('${chunkAt(document, chunk)} [data-place] > *').length === 2`);
    const shownChunks = () =>
      read(
        "[...document.querySelectorAll('[data-result]')].filter((one) => one.checkVisibility()).map((one) => one.querySelector('summary').textContent.replace(/\\s+/g, ' ').trim())",
      );
    const asked = () =>
      read("performance.getEntriesByType('resource').filter(({ name }) => name.includes('/chunks/')).length");
    /** Ticks the box of a run, or takes the tick away. */
    const pick = (run) => read(`document.querySelector('[data-pick="${run}"]').click()`);
    /** [which boxes are ticked, which are off, whether "Compare" is off] */
    const boxes = () =>
      read(
        "{ const all = [...document.querySelectorAll('[data-pick]')]; const of = (list) => list.map((one) => one.dataset.pick); [of(all.filter((one) => one.checked)), of(all.filter((one) => one.disabled)), document.querySelector('[data-compare]').disabled]; }",
      );
    return { ...place, press, pressKey: site.press, textsOf, areThere, shownChunks, asked, pick, boxes, texts, text };
  };

  return [
    [
      'RUN-07, RULE-RUN-20: two runs are ticked with the keyboard, the other boxes are then off, and "Compare" opens them with the lower number on the left',
      async (t) => {
        const site = await onRuns(t, { runs: 3 });
        const { pick, boxes, read, text, pressKey, titled, ready, texts } = site;
        assert.deepEqual(await boxes(), [[], [], true]);
        assert.equal(await text('#compare-hint'), 'Select two runs to compare them.');
        assert.deepEqual(await texts('label:has([data-pick])'), [
          ...['Select RUN-003 to compare', 'Select RUN-002 to compare', 'Select RUN-001 to compare'],
        ]);
        await pick('RUN-003');
        assert.deepEqual(await boxes(), [['RUN-003'], [], true]);
        await pick('RUN-001');
        assert.deepEqual(await boxes(), [['RUN-003', 'RUN-001'], ['RUN-002'], false]);
        await pick('RUN-003'); // another choice is possible again
        assert.deepEqual(await boxes(), [['RUN-001'], [], true]);
        await read(`document.querySelector('[data-pick="RUN-002"]').focus()`);
        await pressKey(' ');
        assert.deepEqual(await boxes(), [['RUN-002', 'RUN-001'], ['RUN-003'], false]);
        await read("document.querySelector('[data-compare]').focus()");
        await pressKey('Enter');
        await titled(TITLE);
        await ready();
        assert.equal(await read('location.hash'), BOTH);
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        assert.deepEqual(await texts('.crumb li'), ['Work', SDC, 'Runs', 'Compare']);
        assert.equal(await text('.side [aria-current] .t'), 'Runs');
        assert.deepEqual(await texts('[data-glance] thead th'), ['At a glance', 'RUN-001', 'RUN-002']);
        const links = "[...document.querySelectorAll('[data-glance] a')].map((one) => one.getAttribute('href'))";
        assert.deepEqual(await read(links), [`${RUNS}/RUN-001`, `${RUNS}/RUN-002`]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RUN-07, BR-RUN-08, RULE-RUN-21: the comparison shows both runs at a glance and each chunk with its result, without scores, and what each used',
      async (t) => {
        const site = await onRuns(t, { part: BOTH, title: TITLE });
        const { texts, text, read, shownChunks, click } = site;
        const rows = await texts('[data-glance] tbody tr');
        const DAY = '\\d{1,2} \\w{3} \\d{4}';
        for (const [index, wanted] of [
          'PurposeAttempt 1Attempt 2',
          'Status○Inactive●Active',
          `Started${TIME}${TIME}`,
          'Documents21',
          'Chunks validated1 of 50 of 3',
          'UsageNot measured yetNot measured yet',
          `Project profiler0\\.1, saved ${DAY}r0\\.1, saved ${DAY}`,
          'Compliance packsNoneNone',
          'Models and routingr0\\.1r0\\.1',
        ].entries())
          assert.match(rows[index], new RegExp(`^${wanted}$`));
        assert.equal(rows.length, 9);
        assert.doesNotMatch(await text('#view'), /score/i);
        assert.equal(await text('[data-count]'), 'Chunks: 1 different, 1 the same, 1 only in one run.');
        assert.deepEqual(await texts('[data-document] > h2, [data-document] > p:not([hidden])'), [
          ...['Vision SDC-VISION-001', 'RUN-001: r0.1 · RUN-002: r0.1'],
          ...['BRD SDC-BRD-PROJECT', 'RUN-001: r0.1 · RUN-002: not in this run'],
        ]);
        const ALL = [
          ...['A §1–§4 Same text', 'B §5–§7 Different text', 'C §8–§9 No text to compare'],
          ...['A Part A Text only in RUN-001', 'B Part B No text to compare'],
        ];
        assert.deepEqual(await shownChunks(), ALL);
        // Nothing can be changed here.
        assert.equal(await read("document.querySelectorAll('#view button, #view textarea').length"), 0);
        await click('[data-only-different]');
        assert.deepEqual(await shownChunks(), ALL.slice(1));
        await click('[data-only-different]');
        assert.deepEqual(await shownChunks(), ALL);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RUN-07: opening a chunk asks once for its two texts, and shows them as they were saved, each with its status',
      async (t) => {
        const site = await onRuns(t, { part: BOTH, title: TITLE });
        const { press, textsOf, areThere, asked, texts, read, pressKey } = site;
        assert.equal(await asked(), 0);
        await read(`document.querySelector('[data-in="${DOCUMENT}"][data-chunk="B"] summary').focus()`);
        await pressKey('Enter');
        await areThere(DOCUMENT, 'B');
        assert.deepEqual(await textsOf(DOCUMENT, 'B'), ['  Earlier\n\n\ttext', 'Later <b>text</b>']);
        assert.equal(await asked(), 1);
        await press(DOCUMENT, 'B');
        await press(DOCUMENT, 'B');
        await press(BRD.document, 'A');
        await areThere(BRD.document, 'A');
        assert.deepEqual(await textsOf(BRD.document, 'A'), ['Only in the first', 'No text']);
        assert.equal(await asked(), 2);
        assert.deepEqual(await texts(`[data-in="${DOCUMENT}"][data-chunk="A"] .row`), [
          ...['RUN-001✓Validated', 'RUN-002✎Draft'],
        ]);
        assert.deepEqual(await texts(`[data-in="${BRD.document}"][data-chunk="A"] .row`), [
          ...['RUN-001✎Draft', 'RUN-002Not in this run'],
        ]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'S11-5: texts that could not be loaded can be asked for again',
      async (t) => {
        const site = await onRuns(t, { part: BOTH, title: TITLE });
        const { press, until, areThere, textsOf, read, text } = site;
        await read(
          '{ window.real = window.fetch; window.fetch = async () => { window.fetch = window.real; throw new TypeError("gone"); }; }',
        );
        await press(DOCUMENT, 'A');
        await until(
          "document.querySelector('details .note.bad')?.textContent.includes('The server did not answer. Try again in a moment.')",
        );
        await read("document.querySelector('details [data-again]').click()");
        await areThere(DOCUMENT, 'A');
        assert.deepEqual(await textsOf(DOCUMENT, 'A'), ['The same text', 'The  same\ntext']);
        assert.equal(await read('document.activeElement.tagName'), 'SUMMARY');
        assert.equal(await text('details .note'), undefined);
      },
    ],
    [
      'RUN-07, RULE-RUN-20: a team member compares too, also in an archived project, and one run alone cannot be compared',
      async (t) => {
        const site = await onRuns(t, { id: tom, part: RUNS, more: ({ step }) => step('archive') });
        const { pick, texts, click, titled, ready, shownChunks, press, areThere, textsOf, boxes, goTo } = site;
        assert.deepEqual(await texts('#view button'), ['Compare']);
        await pick('RUN-001');
        await pick('RUN-002');
        assert.deepEqual(await boxes(), [['RUN-002', 'RUN-001'], [], false]);
        await click('[data-compare]');
        await titled(TITLE);
        await ready();
        assert.equal((await shownChunks()).length, 5);
        await press(DOCUMENT, 'B');
        await areThere(DOCUMENT, 'B');
        assert.equal((await textsOf(DOCUMENT, 'B'))[1], 'Later <b>text</b>');
        site.change((transaction) =>
          transaction.run("UPDATE run SET deleted_at = 'x' WHERE number = 2 AND project_id = ?", [
            site.projectId('SDC'),
          ]),
        );
        await goTo(RUNS);
        await titled('Runs');
        await ready();
        assert.equal(await site.has('[data-pick], [data-compare], #compare-hint'), false);
      },
    ],
    [
      'RUN-07: addresses the wrong way round, with one run twice, with a run that is not there, and runs without a document',
      async (t) => {
        const site = await onRuns(t, {
          runs: 4,
          part: `${RUNS}/compare/RUN-002/RUN-001`,
          title: TITLE,
          more: ({ change }) =>
            change((transaction) =>
              transaction.run(
                "DELETE FROM run_configuration WHERE part = 'packs' AND run_id = (SELECT id FROM run WHERE number = 1 ORDER BY id LIMIT 1)",
              ),
            ),
        });
        const { goTo, titled, ready, text, texts, read, click } = site;
        await ready();
        assert.deepEqual(await texts('[data-glance] thead th'), ['At a glance', 'RUN-001', 'RUN-002']);
        // A part that came after a run had started.
        assert.equal(await text('[data-glance] tbody tr:last-child'), 'Compliance packsNot recordedNone');
        await goTo(`${RUNS}/compare/RUN-001/RUN-001`);
        await titled('Nothing to compare');
        assert.equal(await text('.state p'), 'Choose two different runs to compare.');
        await goTo(`${RUNS}/compare/RUN-001/RUN-009`);
        await titled('Run not found');
        await goTo(`${RUNS}/compare/RUN-003/RUN-004`);
        await titled('Compare RUN-003 and RUN-004');
        await ready();
        assert.equal(await text('.state h2'), 'Nothing to compare yet');
        assert.equal(await read("document.querySelector('[data-only-different]') === null"), true);
        await click('.state a');
        await titled('Runs');
        assert.equal(await read('location.hash'), RUNS);
      },
    ],
    [
      'S09-6, S11-7: contrast, width and labels of the comparison, wide and on a phone, light and dark',
      async (t) => {
        const LONG = 'W'.repeat(200);
        const site = await onRuns(t, {
          id: meera,
          part: BOTH,
          title: TITLE,
          more({ change, save }) {
            const SAME = {
              document: 'SDC-SAME',
              definition: definitionOf({ title: LONG, stage: 3, chunks: [{ code: 'A', title: LONG }] }),
            };
            save('A', LONG, { run: 'RUN-002', ...SAME });
            change((transaction) => {
              transaction.run('UPDATE run SET purpose = ? WHERE number = 1', [LONG]);
              transaction.run("UPDATE document_chunk SET status = 'needs_regeneration' WHERE code = 'B'");
            });
          },
        });
        const { read, size, press, areThere, click } = site;
        for (const document of [DOCUMENT, 'SDC-SAME']) {
          await press(document, 'A');
          await areThere(document, 'A');
        }
        await press(DOCUMENT, 'B');
        await areThere(DOCUMENT, 'B');
        const look = async (what) => {
          for (const mode of ['light', 'dark']) {
            await read(`document.documentElement.dataset.theme = '${mode}'`);
            const contrast = await read(CONTRAST);
            assert.ok(contrast >= 4.5, `${what} ${mode}: ${contrast}`);
          }
          assert.equal(await read(FITS), true, what);
          assert.equal(
            await read("[...document.querySelectorAll('input')].filter((one) => !one.labels.length).length"),
            0,
          );
        };
        for (const width of [1280, 390]) {
          await size(width);
          await look(`all ${width}`);
          await click('[data-only-different]');
          await look(`different ${width}`);
          await click('[data-only-different]');
        }
        // Side by side on a wide screen, below each other on a phone.
        const tops =
          "[...document.querySelectorAll('details[open] [data-place]')].slice(0, 2).map((one) => one.getBoundingClientRect().top)";
        const [left, right] = await read(tops);
        assert.ok(right > left);
        await size(1280);
        const [first, second] = await read(tops);
        assert.equal(first, second);
      },
    ],
    [
      'RUN-07: a document whose chunks all have the same text says so while these are hidden',
      async (t) => {
        const site = await onRuns(t, {
          part: BOTH,
          title: TITLE,
          more({ save, activateRun }) {
            const one = {
              document: 'SDC-SAME',
              definition: definitionOf({ title: 'Same', stage: 3, chunks: [{ code: 'A', title: 'All' }] }),
            };
            save('A', 'x', { run: 'RUN-002', ...one });
            activateRun('RUN-001');
            save('A', 'x', one);
          },
        });
        const { click, read, text } = site;
        const isShown = () => read("document.querySelector('[data-all-same]').checkVisibility()");
        assert.equal(await isShown(), false);
        await click('[data-only-different]');
        assert.equal(await isShown(), true);
        assert.equal(await text('[data-document=SDC-SAME] [data-all-same]'), 'Every chunk has the same text.');
        assert.equal(await read("document.querySelectorAll('[data-all-same]').length"), 1);
      },
    ],
    [
      'RUN-07, RUN-11, RULE-RUN-14: after a publish on the page of a run, the comparison has "In RAM" at that run, and at the earlier one until then',
      async (t) => {
        const site = await onRuns(t, {
          part: `${RUNS}/RUN-002`,
          title: 'RUN-002',
          async more({ activateRun, runs: service, person, runJobs }) {
            activateRun('RUN-001');
            const { version, changes } = service.getRun(person(meera), 'SDC', 'RUN-001').data;
            await service.publishRun(person(meera), 'SDC', 'RUN-001', { version, changes, replaces: null });
            await runJobs();
            activateRun('RUN-002');
          },
        });
        const { click, inDialog, confirm, said, goTo, titled, ready, pick, texts, text, runJobs } = site;
        const status = () => texts('[data-glance] tbody tr:nth-child(2) td');
        const compareBoth = async () => {
          await goTo(RUNS);
          await titled('Runs');
          await ready();
          await pick('RUN-001');
          await pick('RUN-002');
          await click('[data-compare]');
          await titled(TITLE);
          await ready();
        };
        await click('[data-publish]');
        await inDialog('Publish RUN-002?');
        assert.match(await text('dialog p'), /It replaces RUN-001 there\.$/);
        await confirm();
        await said('RUN-002 is being published.');
        await compareBoth(); // while the file is not written yet
        assert.deepEqual(await status(), ['○Inactive In RAM', '●Active']);
        await runJobs();
        await compareBoth();
        assert.deepEqual(await status(), ['○Inactive', '●Active In RAM']);
        await click('[data-glance] thead th:last-child a');
        await titled('RUN-002');
        await ready();
        assert.match(await text('#published'), /no changes since/);
        assert.deepEqual(site.problems, []);
      },
    ],
  ];
};
