// The page of one run, and reading a document, in a real browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { mkdirSync, renameSync } from 'node:fs';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { SCHEMAS } from './publishing.mjs';
import { DOCUMENT, definitionOf, stageOf } from './stage.mjs';

const RUNS = '#/projects/SDC/runs';
const SDC = 'Software Development Center';
const BRD = {
  document: 'SDC-BRD-PROJECT',
  definition: definitionOf({
    ...{ type: 'brd', title: 'BRD', stage: 2 },
    chunks: ['A', 'B', 'C'].map((code) => ({ code, title: `Part ${code}` })),
  }),
};
/** What RAM reads. site: of siteOf. */
const newestOf = async ({ exchangeOf }) => {
  const ram = exchangeOf('ram');
  const [file] = await ram.newest('run');
  return ram.read(file, SCHEMAS);
};
const TIME = '(today|yesterday), \\d\\d:\\d\\d';

/** people: { meera: platform admin, rajesh: project admin, tom: team member }. siteOf: of pages.mjs. */
export const runPageTests = ({ siteOf, people: { meera, rajesh, tom } }) => {
  /** Somebody on the page of a run. before(site): what is there already. */
  const onRun = async (t, { id = rajesh, run = 'RUN-002', runs, before = () => {} } = {}) => {
    const site = await siteOf(t, { runs });
    // The stage has a "save" and an "open" of its own.
    const place = { ...site, ...stageOf(site), saveProject: site.save, openAddress: site.open };
    await before(place);
    await place.signedIn(id, { title: run, part: `${RUNS}/${run}` });
    const { goTo, titled, ready, until, texts, text } = place;
    /** Another page of the same project. part: after the address of the runs. */
    const goOn = async (part, title) => {
      await goTo(`${RUNS}${part}`);
      await titled(title);
      await ready();
    };
    const hasStatus = (status) => until(`document.querySelector('.kv .badge')?.textContent.endsWith('${status}')`);
    const buttons = () => texts('#view button');
    const notices = () => texts('[data-notices] b');
    /** The page asks the server again. */
    const again = async () => {
      await goOn('', 'Runs');
      await goOn(`/${run}`, run);
    };
    const row = (part) => texts(`[data-part=${part}] td`);
    const summary = () => text('.kv');
    return { ...place, goOn, hasStatus, buttons, notices, again, row, summary };
  };

  return [
    [
      'RUN-04, BR-RUN-06: a run opens from the list, with its progress and every chunk with status, and leads to the text',
      async (t) => {
        const site = await onRun(t, {
          run: 'RUN-001',
          runs: 1,
          before({ save, set }) {
            for (const chunk of ['A', 'B', 'C']) save(chunk, `Text ${chunk}`, BRD);
            set('A', 'in_review', BRD);
            set('B', 'validated', BRD);
            set('B', 'rework', { ...BRD, reason: 'Too short.' });
            set('C', 'needs_regeneration', { ...BRD, by: null, reason: 'Vision changed.' });
            save('A', 'Text of the vision');
            set('A', 'validated');
            save('B', 'Second', { as: 'revision' });
          },
        });
        const { goOn, click, titled, ready, texts, text, summary, read, press, buttons } = site;
        await goOn('', 'Runs');
        await click('tbody a');
        await titled('RUN-001');
        await ready();
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        assert.deepEqual(await texts('.crumb li'), ['Work', SDC, 'Runs', 'RUN-001']);
        assert.equal(await text('.side [aria-current] .t'), 'Runs');
        assert.equal(await text('.head p'), 'Attempt 1');
        assert.match(
          await summary(),
          new RegExp(`^Status\\s?●Active\\s?Started\\s?${TIME}, by Rajesh V Chunks validated\\s?1 of 6$`),
        );
        assert.deepEqual(await texts('[data-document] h2'), [
          'Vision SDC-VISION-001 r0.2 Read Vision of RUN-001',
          'BRD SDC-BRD-PROJECT r0.1 Read BRD of RUN-001',
        ]);
        assert.deepEqual(await texts('.chunk'), [
          ...['A§1–§4✓Validated', 'B§5–§7✎Draft', 'C§8–§9○Not started'],
          ...['APart A◔In review', 'BPart B↺Rework', 'CPart C⟳Needs regeneration'],
        ]);
        // Colour, symbol and word say the same.
        const colours = "[...document.querySelectorAll('.chunk .badge')].map((one) => one.className.slice(6))";
        assert.deepEqual(await read(colours), ['ok', 'warn', '', 'info', 'bad', 'bad']);
        // What has no page yet is no link, and what SIA cannot do yet is no button.
        const links = "[...document.querySelectorAll('#view a')].map((one) => one.getAttribute('href'))";
        const address = (document) => `${RUNS}/RUN-001/read/${document}`;
        assert.deepEqual(await read(links), [address(DOCUMENT), address('SDC-BRD-PROJECT')]);
        assert.deepEqual(await buttons(), ['Deactivate RUN-001']);

        await read("document.querySelector('[data-document] a').focus()");
        await press('Enter');
        await titled('Vision');
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        assert.deepEqual(await texts('.crumb li'), ['Work', SDC, 'Runs', 'RUN-001', 'Vision']);
        assert.equal(await text('.head p'), 'SDC-VISION-001 r0.2 · RUN-001. To read only.');
        assert.deepEqual(await texts('.card h2'), [
          ...['A: §1–§4 ✓Validated', 'B: §5–§7 ✎Draft', 'C: §8–§9 ○Not started'],
        ]);
        assert.deepEqual(await texts('[data-text]'), ['Text of the vision', 'Second', 'No text yet']);
        assert.deepEqual(await buttons(), []);
        await click('#view .btn');
        await titled('RUN-001');
        await ready();
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-RUN-07, BR-RUN-05: an inactive run says that it can only be read, and its documents are read whole',
      async (t) => {
        const site = await onRun(t, {
          run: 'RUN-001',
          before({ save, activateRun }) {
            activateRun('RUN-001');
            save('A', '  One\n\n\ttwo   three');
            activateRun('RUN-002');
          },
        });
        const { notices, text, read, titled, goOn, deactivateRun, again, texts, summary } = site;
        assert.equal(await text('[data-notices]'), 'This run is not active. Its documents can be read, not changed.');
        assert.match(await summary(), /○Inactive.*0 of 3$/);
        await read("document.querySelector('[data-document] a').click()");
        await titled('Vision');
        assert.equal(await read("document.querySelector('[data-text]').innerText"), '  One\n\n\ttwo   three');
        assert.equal(await read("document.querySelectorAll('#view input, #view textarea, #view button').length"), 0);
        deactivateRun('RUN-002');
        await goOn('/RUN-001', 'RUN-001');
        assert.deepEqual(await notices(), ['No run is active.']);
        // An empty run says so, in the words for its status.
        await goOn('/RUN-002', 'RUN-002');
        assert.deepEqual(await texts('.state h2'), ['No documents in this run']);
        site.activateRun('RUN-002');
        await goOn('/RUN-001', 'RUN-001');
        await again();
        await goOn('/RUN-002', 'RUN-002');
        assert.deepEqual([await notices(), await texts('.state h2')], [[], ['No documents yet']]);
        assert.match(await summary(), /None yet$/);
      },
    ],
    [
      'RUN-04, RULE-PRJ-13: the card of a document says when its file is waiting, failed or was changed by hand',
      async (t) => {
        const site = await onRun(t, {
          run: 'RUN-001',
          runs: 1,
          before({ save, inside, change, projectId }) {
            const output = inside('sdc', 'sia');
            mkdirSync(output, { recursive: true });
            change((transaction) =>
              transaction.run('UPDATE project_revision SET output_folder = ? WHERE project_id = ?', [
                output,
                projectId('SDC'),
              ]),
            );
            save('A', 'Text');
          },
        });
        const { again, text, runJobs, change, save, set } = site;
        const line = () => text('[data-file]');
        const WAITING = 'Its file is not in the output folder yet. SIA writes it by itself.';
        assert.equal(await line(), WAITING);
        await runJobs();
        await again();
        assert.equal(await line(), undefined);
        assert.equal(await text('[data-document] h2 .tag'), DOCUMENT);
        for (const [problem, wanted] of [
          ['failed', /^Its file could not be written to the output folder\..*The text is safe in SIA\.$/],
          ['changed_by_hand', /^Its file was changed by hand, so SIA leaves it alone\./],
        ]) {
          change((transaction) =>
            transaction.run('UPDATE document_file SET problem = ?, written_at = NULL', [problem]),
          );
          await again();
          assert.match(await line(), wanted);
        }
        save('A', 'Another text');
        set('A', 'in_review');
        await again();
        assert.equal(await line(), WAITING);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RUN-05, BR-RUN-07, RULE-RUN-11: the configuration at the start and now, what changed, and why two texts can still be the same',
      async (t) => {
        const site = await onRun(t);
        const { row, again, change, saveProject, later, notices, runs, person, texts } = site;
        const partsNow = () => runs.getRun(person(meera), 'SDC', 'RUN-002').data.configuration;
        const [{ now: profile }] = partsNow();
        assert.deepEqual(await texts('[data-part] td:first-child'), ['Project profile', 'Compliance packs']);
        assert.deepEqual(await row('profile'), ['Project profile', profile, profile, 'Same']);
        assert.deepEqual(await row('packs'), ['Compliance packs', 'None', 'None', 'Same']);
        assert.deepEqual(await notices(), []);

        later(1);
        saveProject({ customer: 'AISMITH', description: 'Teams order.' });
        const setShown = (part, shown) =>
          change((transaction) =>
            transaction.run('UPDATE run_configuration SET shown = ? WHERE part = ?', [shown, part]),
          );
        setShown('profile', 'r0.1, saved 1 Dec 2026');
        setShown('packs', 'DPDP r0.1'); // with the mark of now, as after a confirmation
        await again();
        const [{ now }] = partsNow();
        assert.deepEqual(await row('profile'), ['Project profile', 'r0.1, saved 1 Dec 2026', now, 'Changed']);
        const why = 'SameWhat goes into prompts is the same. A new revision can come from a confirmation alone.';
        assert.deepEqual(await row('packs'), ['Compliance packs', 'DPDP r0.1', 'None', why]);
        assert.deepEqual(await notices(), ['The configuration changed after this run started.']);

        // Two saves on one day look the same, and the second one counts.
        setShown('profile', now);
        await again();
        assert.deepEqual(await row('profile'), ['Project profile', now, now, 'ChangedIt was saved again since.']);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RUN-08, RUN-09, BR-RUN-04, RULE-RUN-06: the run is deactivated and activated on its own page, with the keyboard, and Esc changes nothing',
      async (t) => {
        const site = await onRun(t);
        const { read, press, inDialog, noDialog, said, hasStatus, buttons, activeOf, texts, notices, confirm, goOn } =
          site;
        const focusButton = () => read("document.querySelector('[data-switch]').focus()");
        await focusButton();
        await press('Enter');
        await inDialog('Deactivate RUN-002?');
        await inDialog('nothing can be saved until a run is active again');
        await press('Escape');
        await noDialog();
        assert.equal(activeOf(), 'RUN-002');
        await focusButton();
        await press('Enter');
        await inDialog('Deactivate RUN-002?');
        await confirm();
        await said('RUN-002 deactivated.');
        await hasStatus('Inactive');
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        assert.deepEqual([await buttons(), await notices()], [['Activate RUN-002'], ['No run is active.']]);
        assert.equal(activeOf(), null);
        const latest = async () => (await texts('[data-activity] li'))[0];
        assert.match(await latest(), new RegExp(`^${TIME} · Rajesh V, Project admin · deactivated the run$`));

        site.activateRun('RUN-001');
        await goOn('/RUN-001', 'RUN-001');
        await goOn('/RUN-002', 'RUN-002');
        await focusButton();
        await press('Enter');
        await inDialog('RUN-001 is active and will be deactivated. Nothing in it is lost.');
        await confirm();
        await said('RUN-002 activated.');
        await hasStatus('●Active');
        assert.deepEqual([await buttons(), await notices(), activeOf()], [['Deactivate RUN-002'], [], 'RUN-002']);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RULE-RUN-09, BR-RUN-03: after a conflict the page of a run says who did what and when, and shows the new status',
      async (t) => {
        const site = await onRun(t);
        const { click, confirm, until, text, hasStatus, activateRun, deactivateRun, noDialog, buttons, activeOf } =
          site;
        const problem = (words) =>
          new RegExp(`^Meera Shah ${words} in the meantime, so nothing was done\\. That was ${TIME}\\.$`);
        activateRun('RUN-001');
        await click('[data-switch=deactivate]');
        await confirm();
        await hasStatus('Inactive');
        await noDialog();
        assert.match(await text('[role=alert][data-problem]'), problem('deactivated RUN-002'));
        assert.deepEqual(await buttons(), ['Activate RUN-002']);
        assert.equal(await text('#message'), '');

        // The page names RUN-001 as the one to replace, and it is not active any more.
        deactivateRun('RUN-001');
        await click('[data-switch=activate]');
        await confirm();
        await until("document.querySelector('[data-problem]')?.textContent.includes('deactivated RUN-001')");
        assert.match(await text('[data-problem]'), problem('deactivated RUN-001'));
        assert.equal(activeOf(), null);
        assert.equal(await text('[data-notices] b'), 'No run is active.');
      },
    ],
    [
      'BR-RUN-13, BR-RUN-14: a team member has no buttons and reads who can act, in an archived project nobody has one, and the latest eight entries are there',
      async (t) => {
        const site = await onRun(t, {
          id: tom,
          before({ activateRun, deactivateRun }) {
            for (let turn = 0; turn < 4; turn += 1) {
              deactivateRun('RUN-002');
              activateRun('RUN-002');
            }
          },
        });
        const { buttons, text, texts, step, again, notices, read, openAddress, address, signIn } = site;
        assert.deepEqual(await buttons(), []);
        assert.equal(await text('[data-why]'), 'Ask a project admin to activate or deactivate a run.');
        const said = (await texts('[data-activity] li')).map((line) => line.split(' · ').slice(1).join(', '));
        const [on, off] = ['activated', 'deactivated'].map((what) => `Meera Shah, Project admin, ${what} the run`);
        assert.deepEqual(said, [on, off, on, off, on, off, on, off]);
        step('archive');
        const isClosed = async () => {
          assert.equal(await text('[data-why]'), 'The project is archived. Restore it first.');
          assert.deepEqual([await buttons(), await notices()], [[], ['This project is archived.']]);
        };
        await again();
        await isClosed();
        await read("fetch('/api/v1/session', { method: 'DELETE' })");
        await openAddress(`${address}/${RUNS}/RUN-002`);
        await signIn(rajesh, 'RUN-002');
        await isClosed();
        assert.deepEqual(await texts('.crumb li'), ['Work', 'SDC', 'Runs', 'RUN-002']);
      },
    ],
    [
      'S11-5, S03-8: loading, load error and trying again, and a run or document that does not exist',
      async (t) => {
        const site = await onRun(t, {
          before({ save, startRun }) {
            save('A', 'Text', { run: 'RUN-002' });
            startRun('In OCP', { code: 'OCP' });
          },
        });
        const { goTo, titled, read, until, text, ready, goOn } = site;
        const nowhere = async (address, title, sentence) => {
          await goTo(address);
          await titled(title);
          assert.equal(await text('.state h2'), sentence);
          assert.equal(await text('.state a'), 'Go to the runs');
        };
        const NO_RUN = 'This run does not exist, or you cannot open it';
        const NO_DOCUMENT = 'This document does not exist, or you cannot open it';
        await nowhere(`${RUNS}/RUN-009`, 'Run not found', NO_RUN);
        await nowhere('#/projects/OCP/runs/RUN-002', 'Run not found', NO_RUN);
        await nowhere(`${RUNS}/RUN-001/read/${DOCUMENT}`, 'Document not found', NO_DOCUMENT);
        await nowhere(`#/projects/NOPE/runs/RUN-001`, 'Run not found', NO_RUN);
        await goTo(`${RUNS}/RUN-002/read/${DOCUMENT.toLowerCase()}`);
        await titled('Page not found');
        await goOn('/RUN-001', 'RUN-001');

        for (const [address, waiting, title] of [
          ['/RUN-002', 'RUN-002', 'RUN-002'],
          [`/RUN-002/read/${DOCUMENT}`, DOCUMENT, 'Vision'],
        ]) {
          await read(
            '{ window.real = window.fetch; window.fails = []; window.fetch = () => new Promise((_done, failed) => { window.fails.push(failed); }); }',
          );
          await goTo(`${RUNS}${address}`);
          await titled(waiting);
          assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
          await read("for (const fail of window.fails) fail(new TypeError('gone'))");
          await until(
            "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
          );
          await read('{ window.fetch = window.real; document.querySelector("[data-again]").click(); }');
          await titled(title);
          await ready();
          await until("document.querySelector('.note.bad') === null");
        }
        assert.equal(await text('[data-text]'), 'Text');
      },
    ],
    [
      'S05-6: script text in a document, its title and the purpose of its run is shown as text',
      async (t) => {
        const SCRIPT = '<img src=x onerror=alert(1)> & "Co"';
        const definition = definitionOf({ title: SCRIPT, chunks: [{ code: 'A', title: SCRIPT }] });
        const site = await onRun(t, {
          run: 'RUN-001',
          runs: 0,
          before({ startRun, save }) {
            startRun(SCRIPT);
            save('A', SCRIPT, { definition });
          },
        });
        const { text, read, titled, click } = site;
        const isText = async () => assert.equal(await read("document.querySelector('img') === null"), true);
        assert.equal(await text('.head p'), SCRIPT);
        assert.equal(await text('.chunk .small'), SCRIPT);
        await isText();
        await click('[data-document] a');
        await titled(SCRIPT);
        assert.equal(await text('[data-text]'), SCRIPT);
        await isText();
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'BR-RUN-09, BR-RUN-11, RULE-RUN-14: the pages say which run RAM shows, that publishing failed, and that RAM may show a later one',
      async (t) => {
        const site = await onRun(t, { before: ({ save }) => save('A', 'Text', { run: 'RUN-002' }) });
        const { goOn, notices, again, texts, text, runJobs, later, outside, exchange, runs, person, buttons } = site;
        const publish = async () => {
          const { version, changes, published } = runs.getRun(person(rajesh), 'SDC', 'RUN-002').data;
          const replaces = published.shown?.run ?? null;
          await runs.publishRun(person(rajesh), 'SDC', 'RUN-002', { version, changes, replaces });
        };
        const inRam = () => texts('tbody tr:has(.tag) td:first-child');
        await publish();
        await goOn('', 'Runs');
        assert.deepEqual(await inRam(), []); // it is on its way
        await runJobs();
        await again();
        await goOn('', 'Runs');
        assert.deepEqual(await inRam(), ['RUN-002']);

        // Three attempts without the folder.
        site.save('A', 'Another text', { run: 'RUN-002' });
        renameSync(outside('exchange'), outside('gone'));
        await publish();
        for (const minutes of [1, 5, 1]) {
          await runJobs();
          later(minutes);
        }
        renameSync(outside('gone'), outside('exchange'));
        await goOn('/RUN-002', 'RUN-002');
        assert.deepEqual(await notices(), ['This run was not published, because its file could not be written.']);
        assert.match(await text('[data-notices]'), /RAM still shows it as it was published before\.$/);
        assert.equal(await text('.note.bad b'), 'This run was not published, because its file could not be written.');
        // SIA did this by itself, so nobody is named.
        assert.match(
          (await texts('[data-activity] li'))[0],
          new RegExp(`^${TIME} · SIA, .+ · could not publish the run$`),
        );
        assert.deepEqual(await buttons(), ['Deactivate RUN-002']); // publishing has no button yet

        const LATER = 'RAM may show a later publish than SIA knows.';
        await publish();
        await runJobs();
        const file = { ...(await newestOf(site)), sequence: 9 };
        await exchange.write(file, SCHEMAS);
        await runs.whyNoDeletion(site.projects.findProject('SDC'), 'SDC'); // looks into the folder
        await goOn('', 'Runs');
        assert.deepEqual(await notices(), [LATER]);
        await goOn('/RUN-001', 'RUN-001');
        assert.deepEqual(await notices(), ['This run is not active.', LATER]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'S09-6, S11-7: contrast and width of the page of a run and of a document, wide and on a phone, light and dark',
      async (t) => {
        const long = 'W'.repeat(200);
        const document = `SDC-${'X'.repeat(90)}`;
        const chunks = ['A', 'B', 'C', 'D', 'E'].map((code) => ({ code, title: long }));
        const site = await onRun(t, {
          run: 'RUN-001',
          runs: 0,
          before({ startRun, save, set }) {
            startRun(long);
            const where = { document, definition: definitionOf({ title: long, chunks }) };
            for (const chunk of ['A', 'B', 'C', 'D']) save(chunk, `${long}\n${'word '.repeat(100)}`, where);
            set('A', 'validated', where);
            set('B', 'in_review', where);
            set('C', 'validated', where);
            set('C', 'rework', { ...where, reason: 'Too short.' });
            set('D', 'needs_regeneration', { ...where, by: null, reason: 'Changed.' });
          },
        });
        const { read, size, goOn, change, step, click, inDialog, press, noDialog } = site;
        const look = async (what) => {
          for (const mode of ['light', 'dark']) {
            await read(`document.documentElement.dataset.theme = '${mode}'`);
            const contrast = await read(CONTRAST);
            assert.ok(contrast >= 4.5, `${what} ${mode}: ${contrast}`);
          }
          assert.equal(await read(FITS), true, what);
        };
        const lookAtBoth = async (what) => {
          for (const width of [1280, 390]) {
            await size(width);
            await goOn(`/RUN-001/read/${document}`, long);
            await look(`document ${width}`);
            await goOn('/RUN-001', 'RUN-001');
            await look(`${what} ${width}`);
          }
        };
        await lookAtBoth('active');
        await click('[data-switch]');
        await inDialog('Deactivate RUN-001?');
        await look('deactivate 390');
        await press('Escape');
        await noDialog();
        change((transaction) =>
          transaction.run("UPDATE run_configuration SET shown = 'DPDP r0.1' WHERE part = 'packs'"),
        );
        step('archive');
        await lookAtBoth('archived');
      },
    ],
  ];
};
