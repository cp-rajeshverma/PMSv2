// The page of one run, and reading a document, in a real browser. pages.mjs runs these tests with its own site.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { move } from '../../00_foundation/01_tests/folder.mjs';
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
/** Publishes a run as it is now, without its page. site: of siteOf. */
const publishAs = ({ runs, person }, id, run) => {
  const { version, changes, published } = runs.getRun(person(id), 'SDC', run).data;
  return runs.publishRun(person(id), 'SDC', run, { version, changes, replaces: published.shown?.run ?? null });
};
const publishesIn = ({ database }) => database.all('SELECT id FROM run_publish');
/** How often the page asked for the run by itself, and how many of these requests were open at once at most. */
const COUNT_REQUESTS = `{
  const real = window.fetch;
  Object.assign(window, { asked: 0, open: 0, most: 0, isBroken: false });
  window.fetch = async (address, given) => {
    if (!/\\/runs\\/RUN-\\d+$/.test(address) || !given.headers.unattended) return real(address, given);
    window.asked += 1;
    window.open += 1;
    window.most = Math.max(window.most, window.open);
    try {
      if (window.isBroken) throw new TypeError('gone');
      return await real(address, given);
    } finally {
      window.open -= 1;
    }
  };
}`;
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
    /** Each as ["now" or "again", whether it can be pressed]. */
    const publishButtons = () =>
      place.read("[...document.querySelectorAll('[data-publish]')].map((one) => [one.dataset.publish, !one.disabled])");
    const lastPublished = () => text('#published');
    const tools = { goOn, hasStatus, buttons, notices, again, row, summary, publishButtons, lastPublished };
    return { ...place, ...tools };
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
          new RegExp(
            `^Status\\s?●Active\\s?Started\\s?${TIME}, by Rajesh V Chunks validated\\s?1 of 6Usage\\s?Not measured yet Last published\\s?Not published yet\\. RAM shows nothing of this project\\.$`,
          ),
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
        // A chunk is a link when its stage has a page, as the vision does. What has none yet is no link.
        const links = "[...document.querySelectorAll('#view a')].map((one) => one.getAttribute('href'))";
        const address = (document) => `${RUNS}/RUN-001/read/${document}`;
        assert.deepEqual(await read(links), [
          address(DOCUMENT),
          ...['A', 'B', 'C'].map((chunk) => `${RUNS}/RUN-001/vision/${chunk}`),
          address('SDC-BRD-PROJECT'),
        ]);
        assert.deepEqual(await buttons(), ['Deactivate RUN-001', 'Publish RUN-001']);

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
        assert.equal(await read("document.querySelectorAll('.chunk[href]').length"), 0); // its pages save nothing
        assert.equal(await text('[data-notices]'), 'This run is not active. Its documents can be read, not changed.');
        assert.match(await summary(), /○Inactive.*0 of 3Usage.* Last/);
        await read("document.querySelector('[data-document] a').click()");
        await titled('Vision');
        assert.equal(await read("document.querySelector('[data-text]').innerText"), '  One\n\n\ttwo   three');
        assert.deepEqual(await texts('.card h2'), [
          'A: §1–§4 ✎Draft',
          'B: §5–§7 ○Not started',
          'C: §8–§9 ○Not started',
        ]);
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
        assert.match(await summary(), /None yet.* Last/);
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
        assert.deepEqual(await texts('[data-part] td:first-child'), [
          'Project profile',
          'Compliance packs',
          'Models and routing',
        ]);
        assert.deepEqual(await row('profile'), ['Project profile', profile, profile, 'Same']);
        assert.deepEqual(await row('packs'), ['Compliance packs', 'None', 'None', 'Same']);
        assert.deepEqual(await row('models'), ['Models and routing', 'r0.1', 'r0.1', 'Same']);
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
        assert.deepEqual(
          [await buttons(), await notices()],
          [['Delete run RUN-002', 'Activate RUN-002'], ['No run is active.']],
        );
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
        assert.deepEqual(
          [await buttons(), await notices(), activeOf()],
          [['Deactivate RUN-002', 'Publish RUN-002'], [], 'RUN-002'],
        );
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
        assert.deepEqual(await buttons(), ['Delete run RUN-002', 'Activate RUN-002']);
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
        assert.equal(
          await text('[data-why]'),
          'Ask a project admin to activate or deactivate a run. Ask a project admin to publish a run. Ask a project admin to delete a run.',
        );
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
      'RUN-11, RUN-06, BR-RUN-10, RULE-RUN-13, RULE-RUN-14: the question names documents, unfinished chunks and the replaced run, and the page shows by itself when the run is published',
      async (t) => {
        const site = await onRun(t, {
          async before(place) {
            const { activateRun, save, set, runJobs } = place;
            activateRun('RUN-001');
            save('A', 'First');
            await publishAs(place, meera, 'RUN-001');
            await runJobs();
            activateRun('RUN-002');
            for (const chunk of ['A', 'B']) save(chunk, chunk, { run: 'RUN-002' });
            set('A', 'validated', { run: 'RUN-002' });
            save('C', 'Third', { ...BRD, run: 'RUN-002' });
          },
        });
        const { read, press, inDialog, noDialog, said, text, texts, until, runJobs, publishButtons, lastPublished } =
          site;
        assert.equal(await lastPublished(), 'RUN-002 is not in RAM. RAM shows RUN-001.');
        assert.deepEqual(await publishButtons(), [['now', true]]);
        const ask = async () => {
          await read("document.querySelector('[data-publish]').focus()");
          await press('Enter');
          await inDialog('Publish RUN-002?');
        };
        await ask();
        assert.deepEqual(await texts('dialog p'), [
          'RAM will show this run as it is now: 2 documents, 1 of 6 chunks validated. It replaces RUN-001 there.',
          '2 chunks with a text are not validated. RAM shows each with its status.',
          '3 chunks have no text yet.',
        ]);
        assert.deepEqual(await texts('dialog li'), [
          'Vision SDC-VISION-001 r0.1 · 1 of 3 validated',
          'BRD SDC-BRD-PROJECT r0.1 · 0 of 3 validated',
        ]);
        await press('Escape');
        await noDialog();
        assert.equal(publishesIn(site).length, 1); // only the one of RUN-001
        await ask();
        await site.confirm();
        await said('RUN-002 is being published.');
        await until("document.querySelector('[data-publish]')?.disabled === true");
        assert.equal(await lastPublished(), 'RUN-002 is not in RAM. RAM shows RUN-001.The run is being published.');
        assert.deepEqual(await publishButtons(), [['now', false]]);

        // The keyboard is on another button, and the page is scrolled.
        await site.size(1280, 300);
        await read("document.querySelector('[data-switch]').focus(); scrollTo(0, 150)");
        const configuration = "document.querySelector('[data-part-of=configuration] table')";
        await read(`window.kept = ${configuration}`);
        // A message stays for 5 seconds, and a slow browser can take longer. So each one is written down.
        await read(
          "{ window.messages = ''; const place = document.querySelector('#message'); new MutationObserver(() => { window.messages += place.textContent; }).observe(place, { childList: true, subtree: true }); }",
        );
        await runJobs();
        await until("document.querySelector('#published').textContent.includes('no changes since')");
        assert.match(
          await lastPublished(),
          new RegExp(`^${TIME}, by Rajesh V · no changes sinceNothing has changed since this run was published\\.$`),
        );
        await until("window.messages.includes('RUN-002 published.')");
        assert.equal(await read('document.activeElement.dataset.switch'), 'deactivate');
        assert.equal(await read('scrollY'), 150);
        assert.equal(await read(`window.kept === ${configuration}`), true); // what is the same is not drawn again
        const described =
          "document.getElementById(document.querySelector('[data-publish]').getAttribute('aria-describedby'))";
        assert.match(await read(`${described}.textContent`), /Nothing has changed since this run was published\.$/);
        assert.match((await texts('[data-activity] li'))[0], /Rajesh V, Project admin · published the run$/);

        site.save('B', 'Again', { run: 'RUN-002' });
        await site.again();
        assert.match(await lastPublished(), new RegExp(`^${TIME}, by Rajesh V · 1 change since$`));
        await ask();
        assert.match(await text('dialog p'), new RegExp(`It replaces what was published ${TIME}\\.$`));
        assert.deepEqual(site.problems, []);
        // Nothing leads to RAM, whose address is not known.
        assert.equal(
          (await texts('#view a')).some((link) => link.includes('RAM')),
          false,
        );
        // A run that started after that publish was certainly never published.
        site.later(1);
        site.startRun('Third');
        await site.goOn('/RUN-003', 'RUN-003');
        assert.match(await lastPublished(), /^Not published yet\. RAM shows RUN-002\./);
      },
    ],
    [
      'RULE-RUN-13, RULE-RUN-15, BR-RUN-13: publishing is off without a document or while another run is on its way, and is not offered on an inactive run or to a team member',
      async (t) => {
        const site = await onRun(t);
        const { again, goOn, publishButtons, lastPublished, activateRun, text, read, openAddress, address, signIn } =
          site;
        const NOTHING = 'Not published yet. RAM shows nothing of this project.';
        assert.equal(
          await lastPublished(),
          `${NOTHING}There is nothing to publish before the first document is saved.`,
        );
        assert.deepEqual(await publishButtons(), [['now', false]]);
        activateRun('RUN-001');
        site.save('A', 'One');
        await publishAs(site, meera, 'RUN-001');
        await goOn('/RUN-001', 'RUN-001');
        assert.equal(await lastPublished(), `${NOTHING}The run is being published.`);
        activateRun('RUN-002');
        site.save('A', 'Two', { run: 'RUN-002' });
        await again();
        assert.equal(await lastPublished(), `${NOTHING}RUN-001 is being published.`);
        assert.deepEqual(await publishButtons(), [['now', false]]);
        await goOn('/RUN-001', 'RUN-001');
        assert.deepEqual(await publishButtons(), []);
        assert.equal(await lastPublished(), `${NOTHING}A run of this project is being published.`);
        await site.runJobs();
        await site.until("document.querySelector('#published').textContent.includes('no changes since')");
        assert.deepEqual(await publishButtons(), []);

        // It was replaced, so it is not in RAM any more. "Not published yet" would be wrong.
        await publishAs(site, meera, 'RUN-002');
        await site.runJobs();
        await again();
        await goOn('/RUN-001', 'RUN-001');
        assert.equal(await lastPublished(), 'RUN-001 is not in RAM. RAM shows RUN-002.');

        site.save('A', 'Three', { run: 'RUN-002' });
        await read("fetch('/api/v1/session', { method: 'DELETE' })");
        await openAddress(`${address}/${RUNS}/RUN-002`);
        await signIn(tom, 'RUN-002');
        assert.deepEqual(await publishButtons(), []);
        assert.equal(
          await text('[data-why]'),
          'Ask a project admin to activate or deactivate a run. Ask a project admin to publish a run. Ask a project admin to delete a run.',
        );
        assert.match(await lastPublished(), /, by Meera Shah · 1 change since$/);
      },
    ],
    [
      'S11-6, RUN-11: while a publish is on its way an open question stays, a lost request changes nothing, and leaving the page ends the asking',
      async (t) => {
        const site = await onRun(t, {
          async before(place) {
            place.save('A', 'Text', { run: 'RUN-002' });
            await publishAs(place, meera, 'RUN-002');
          },
        });
        const { read, until, inDialog, click, noDialog, runJobs, goOn, again, lastPublished } = site;
        await read(COUNT_REQUESTS);
        const asked = () => read('window.asked');
        const moreThan = (number) => until(`window.asked > ${number}`);
        await moreThan(0);
        await again(); // the page is there a second time, and only one of them asks
        await read('window.asked = 0');
        await sleep(5000);
        assert.ok((await asked()) <= 3, `asked ${await asked()} times in 5 seconds`);
        assert.equal(await read('window.most'), 1);

        // Without an answer it goes on.
        await read('window.isBroken = true');
        const before = await asked();
        await moreThan(before + 1);
        await read('window.isBroken = false');

        await click('[data-switch=deactivate]');
        await inDialog('Deactivate RUN-002?');
        await read("document.querySelector('[data-cancel]').focus()");
        await runJobs();
        await sleep(3000);
        assert.equal(await read("document.activeElement.hasAttribute('data-cancel')"), true);
        assert.match(await lastPublished(), /The run is being published\.$/); // nothing changes behind the question
        await click('[data-cancel]');
        await noDialog();
        await until("document.querySelector('#published').textContent.includes('no changes since')");
        const atEnd = await asked();
        await sleep(3000);
        assert.equal(await asked(), atEnd); // it is done

        site.save('A', 'Another', { run: 'RUN-002' });
        await publishAs(site, meera, 'RUN-002');
        await again();
        await moreThan(atEnd + 1);
        await goOn('/RUN-001/read/SDC-VISION-009', 'Document not found');
        const atLeaving = await asked();
        await sleep(3000);
        assert.equal(await asked(), atLeaving);
      },
    ],
    [
      'S05-3, RUN-11: when the session ends or a role is taken away while a publish is on its way, nobody is asked to sign in, and the run is not shown any more',
      async (t) => {
        const site = await onRun(t, {
          async before(place) {
            place.save('A', 'Text', { run: 'RUN-002' });
            await publishAs(place, meera, 'RUN-002');
          },
        });
        const { read, until, change, projectId, titled, has, again, text } = site;
        await read(COUNT_REQUESTS);
        const setSession = (ended) =>
          change((transaction) => transaction.run('UPDATE user_session SET is_active = ?', [ended ? 0 : 1]));
        setSession(true);
        await until('window.asked > 0');
        await sleep(5000);
        assert.equal(await read('window.asked'), 1); // not again and again
        assert.deepEqual([await has('dialog'), await text('h1')], [false, 'RUN-002']);
        setSession(false);
        await again();
        change((transaction) =>
          transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND project_id = ?', [
            rajesh,
            projectId('SDC'),
          ]),
        );
        await titled('Run not found');
      },
    ],
    [
      'BR-RUN-10, RULE-RUN-09: after a conflict the page says who did what and when, and the next question has the new numbers',
      async (t) => {
        const site = await onRun(t, {
          before: ({ save }) => save('A', 'Text', { run: 'RUN-002' }),
        });
        const { click, confirm, until, text, texts, noDialog, inDialog, set, save, runJobs, said } = site;
        const conflict = async (words) => {
          await click('[data-publish]');
          await inDialog('Publish RUN-002?');
          await confirm();
          await until(`document.querySelector('[data-problem]')?.textContent.includes(${JSON.stringify(words)})`);
          await noDialog();
          assert.match(
            await text('[role=alert][data-problem]'),
            new RegExp(`^${words} in the meantime, so nothing was done\\. That was ${TIME}\\.$`),
          );
        };
        save('B', 'Second', { run: 'RUN-002', by: meera });
        set('A', 'validated', { run: 'RUN-002', by: meera });
        await conflict('Meera Shah changed a chunk of RUN-002');
        assert.equal(publishesIn(site).length, 0);
        await click('[data-publish]');
        await inDialog('1 document, 1 of 3 chunks validated. RAM shows nothing of this project yet.');
        assert.deepEqual((await texts('dialog p')).slice(1), [
          '1 chunk with a text is not validated. RAM shows it with its status.',
          '1 chunk has no text yet.',
        ]);
        await click('[data-cancel]');
        await noDialog();

        // Somebody else is faster, and the file is not written yet.
        await click('[data-publish]');
        await inDialog('Publish RUN-002?');
        await publishAs(site, meera, 'RUN-002');
        await confirm();
        const FASTER = /^Meera Shah published RUN-002 in the meantime, so nothing was done\. That was /;
        await until("document.querySelector('[data-problem]')?.textContent.includes('Meera Shah published RUN-002')");
        await noDialog();
        await runJobs();
        await until("document.querySelector('#published').textContent.includes('no changes since')");
        assert.match(await text('[data-problem]'), FASTER); // it is still true
        assert.equal(publishesIn(site).length, 1);
        save('B', 'Third', { run: 'RUN-002' });
        await site.again();
        save('B', 'Fourth', { run: 'RUN-002' });
        await conflict('You changed a chunk of RUN-002');
        await click('[data-publish]');
        await inDialog('It replaces what was published today');
        await confirm();
        await said('RUN-002 is being published.');
        assert.equal(publishesIn(site).length, 2);
      },
    ],
    [
      'S03-4, S11-6: when the answer to publishing is lost, the same can be sent again and publishes once, and closing shows what is there',
      async (t) => {
        const site = await onRun(t, { before: ({ save }) => save('A', 'Text', { run: 'RUN-002' }) });
        const { click, confirm, inDialog, noDialog, noticed, loseAnswer, said, text, until, runJobs, lastPublished } =
          site;
        await click('[data-publish]');
        await inDialog('Publish RUN-002?');
        const question = await text('dialog form');
        await loseAnswer('POST');
        await confirm();
        await noticed('The server did not answer.');
        assert.equal(await text('dialog form'), question);
        await confirm();
        await said('RUN-002 is being published.');
        assert.equal(publishesIn(site).length, 1);
        await runJobs();
        await until("document.querySelector('#published').textContent.includes('no changes since')");

        site.save('A', 'Another', { run: 'RUN-002' });
        await site.again();
        await click('[data-publish]');
        await inDialog('Publish RUN-002?');
        await loseAnswer('POST');
        await confirm();
        await noticed('The server did not answer.');
        await click('[data-cancel]');
        await noDialog();
        await until("document.querySelector('[data-publish]')?.disabled === true");
        assert.match(await lastPublished(), /1 change sinceThe run is being published\.$/);
      },
    ],
    [
      'BR-RUN-11, RUN-11: a failed publish shows one notice with "Try again", and only the notice when nobody can publish the run any more',
      async (t) => {
        const site = await onRun(t, {
          async before(place) {
            place.save('A', 'Text', { run: 'RUN-002' });
            await move(place.outside('exchange'), place.outside('gone'));
            await publishAs(place, rajesh, 'RUN-002');
          },
        });
        const { runJobs, later, until, read, text, texts, publishButtons, again, press, inDialog, confirm, said } =
          site;
        const { deactivateRun, activateRun, step, change, goOn, notices } = site;
        const NOT_WRITTEN = 'This run was not published, because its file could not be written.';
        const failures = async () => (await notices()).filter((one) => one === NOT_WRITTEN).length;
        await read("document.querySelector('[data-switch]').focus()");
        for (const minutes of [1, 5, 0]) {
          await runJobs();
          later(minutes);
        }
        await move(site.outside('gone'), site.outside('exchange'));
        // The page finds it by itself, and a screen reader reads it.
        await until("document.querySelector('[data-publish=again]') !== null");
        assert.equal(await read("document.querySelector('.note.bad').closest('[role=status]') !== null"), true);
        assert.equal(await read('document.activeElement.dataset.switch'), 'deactivate'); // although "Publish" is on now
        assert.equal(await failures(), 1);
        assert.match(await text('.note.bad'), /RAM shows nothing of this project yet\.\s?Try again to publish$/);
        assert.deepEqual(await publishButtons(), [
          ['now', true],
          ['again', true],
        ]);

        // Without the button: another person, an inactive run and an archived project.
        const onlySaid = async (...others) => {
          await again();
          assert.deepEqual(await notices(), [...others, NOT_WRITTEN]);
          assert.deepEqual(await publishButtons(), []);
          assert.equal((await texts('#view')).join().includes('Try again'), false);
        };
        deactivateRun('RUN-002');
        await onlySaid('No run is active.');
        activateRun('RUN-001');
        await onlySaid('This run is not active.');
        await goOn('/RUN-001', 'RUN-001');
        assert.equal(await failures(), 0); // it was another run
        step('archive');
        await onlySaid('This project is archived.');
        step('restore');
        activateRun('RUN-002');
        const setRole = (role) =>
          change((transaction) =>
            transaction.run(
              'UPDATE user_role_map SET role_id = (SELECT id FROM role WHERE code = ?) WHERE user_id = ? AND project_id = ?',
              [role, rajesh, site.projectId('SDC')],
            ),
          );
        setRole('team_member');
        await onlySaid();
        setRole('project_admin');
        await again();
        await read("document.querySelector('[data-publish=again]').focus()");
        await press('Enter');
        await inDialog('Publish RUN-002?');
        await confirm();
        await said('RUN-002 is being published.');
        await until("document.querySelector('.note.bad') === null");
        await runJobs();
        await until("document.querySelector('#published').textContent.includes('no changes since')");
        assert.equal((await newestOf(site)).run.code, 'RUN-002');
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'BR-RUN-09, BR-RUN-11, RULE-RUN-14: the pages say which run RAM shows, that publishing failed, and that RAM may show a later one',
      async (t) => {
        const site = await onRun(t, { before: ({ save }) => save('A', 'Text', { run: 'RUN-002' }) });
        const { goOn, notices, again, texts, text, runJobs, later, outside, exchange, runs, buttons } = site;
        const publish = () => publishAs(site, rajesh, 'RUN-002');
        const inRam = () => texts('tbody tr:has(.tag) a');
        await publish();
        await goOn('', 'Runs');
        assert.deepEqual(await inRam(), []); // it is on its way
        await runJobs();
        await again();
        await goOn('', 'Runs');
        assert.deepEqual(await inRam(), ['RUN-002']);

        // Three attempts without the folder.
        site.save('A', 'Another text', { run: 'RUN-002' });
        await move(outside('exchange'), outside('gone'));
        await publish();
        for (const minutes of [1, 5, 1]) {
          await runJobs();
          later(minutes);
        }
        await move(outside('gone'), outside('exchange'));
        await goOn('/RUN-002', 'RUN-002');
        assert.deepEqual(await notices(), ['This run was not published, because its file could not be written.']);
        assert.match(
          await text('[data-notices]'),
          /RAM still shows it as it was published before\.\s?Try again to publish$/,
        );
        assert.equal(await text('.note.bad b'), 'This run was not published, because its file could not be written.');
        // SIA did this by itself, so nobody is named.
        assert.match(
          (await texts('[data-activity] li'))[0],
          new RegExp(`^${TIME} · SIA, .+ · could not publish the run$`),
        );
        assert.deepEqual(await buttons(), ['Deactivate RUN-002', 'Publish RUN-002', 'Try again to publish']);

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
        const UNKNOWN = 'SIA does not know what RAM shows.';
        assert.equal(await text('#published'), `${UNKNOWN} The last publish that it knows is of RUN-002.`);
        await goOn('/RUN-002', 'RUN-002');
        const asksFor = async (words) => {
          await site.click('[data-publish]');
          await site.inDialog(`chunks validated. ${words}`);
          await site.press('Escape');
          await site.noDialog();
        };
        await asksFor('RAM may show a later publish than SIA knows. This one replaces it.');
        // A backup from before the first publish.
        site.change((transaction) => transaction.run('UPDATE run_publish SET is_active = 0'));
        await again();
        assert.equal(await text('#published'), UNKNOWN);
        await asksFor('RAM may show a later publish than SIA knows. This one replaces it.');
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
        await click('[data-publish]');
        await inDialog('Publish RUN-001?');
        await look('publish 390');
        await press('Escape');
        await noDialog();
        await publishAs(site, rajesh, 'RUN-001');
        await lookAtBoth('on its way');
        change((transaction) => transaction.run("UPDATE run_publish SET state = 'failed'"));
        await lookAtBoth('failed');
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
