// Deleting a run in a real browser, from the page Runs and from the page of the run. pages.mjs runs these tests with its own
// site.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { move } from '../../00_foundation/01_tests/folder.mjs';
import { SCHEMAS } from './publishing.mjs';
import { DOCUMENT, definitionOf, stageOf } from './stage.mjs';

const RUNS = '#/projects/SDC/runs';
const BRD = {
  document: 'SDC-BRD-PROJECT',
  definition: definitionOf({ type: 'brd', title: 'BRD', stage: 2, chunks: [{ code: 'A', title: 'Part A' }] }),
};
const TIME = '(today|yesterday), \\d\\d:\\d\\d';
const [ACTIVE, INACTIVE] = ['●Active', '○Inactive'];

const SECOND = ['RUN-002', 'Attempt 2', ACTIVE];
const NEVER = 'An active run cannot be deleted.';
const STAYS =
  'Its activity and usage records stay, and its number is not used again. A file that somebody changed by hand stays too. Backups keep the text for up to 30 days.';
const LATER = 'RAM may show a later publish than SIA knows. Publish again. Until then no run can be deleted.';

/** people, siteOf: as for runPageTests. */
export const deletePageTests = ({ siteOf, people: { meera, rajesh, tom } }) => {
  /**
   * RUN-001 is inactive and has two documents with their files, RUN-002 is active. before(site): what is there besides that.
   * page: the code of a run on whose page somebody starts, instead of the list.
   */
  const onRuns = async (t, { id = rajesh, page, before = () => {} } = {}) => {
    const site = await siteOf(t);
    const place = { ...site, ...stageOf(site), openAddress: site.open };
    const { runs, person, save, activateRun, inside, change, projectId, runJobs, database } = place;
    const output = inside('sdc', 'sia');
    mkdirSync(output, { recursive: true });
    change((transaction) =>
      transaction.run('UPDATE project_revision SET output_folder = ? WHERE project_id = ?', [output, projectId('SDC')]),
    );
    activateRun('RUN-001');
    save('A', 'Vision of the first');
    save('A', 'BRD of the first', BRD);
    activateRun('RUN-002');
    await runJobs();
    /** What a colleague does meanwhile. */
    const deleteAs = (by, run = 'RUN-001') =>
      runs.deleteRun(person(by), 'SDC', run, { version: runs.getRun(person(by), 'SDC', run).data.version });
    const publish = async (run) => {
      const { version, changes, published } = runs.getRun(person(meera), 'SDC', run).data;
      const replaces = published.shown?.run ?? null;
      await runs.publishRun(person(meera), 'SDC', run, { version, changes, replaces });
      await runJobs();
    };
    const fileOf = (document) => inside('sdc', 'sia', 'runs', 'RUN-001', `${document}-r0.1.md`);
    const deletions = () => place.entries().filter(({ action }) => action === 'run_delete');
    const isDeleted = () => database.get('SELECT deleted_at FROM run WHERE id = 1').deleted_at !== null;
    const tools = { deleteAs, publish, fileOf, deletions, isDeleted };
    await before({ ...place, ...tools });
    await place.signedIn(id, page ? { title: page, part: `${RUNS}/${page}` } : {});
    const { read, goTo, titled, ready, texts } = place;
    const goOn = async (part, title) => {
      await goTo(`${RUNS}${part}`);
      await titled(title);
      await ready();
    };
    const pressDelete = (run = 'RUN-001') => read(`document.querySelector('[data-delete="${run}"]').click()`);
    const buttons = () => texts('#view button');
    return { ...place, ...tools, goOn, pressDelete, buttons };
  };

  return [
    [
      'RUN-10, BR-RUN-12, RULE-RUN-19: a run is deleted from the list, with the keyboard, after a question that says what goes and what stays',
      async (t) => {
        const site = await onRuns(t);
        const { read, press, inDialog, noDialog, texts, text, listed, said, isDeleted, buttons, deletions } = site;
        assert.deepEqual(await buttons(), [
          ...['Compare', 'New run', 'Deactivate RUN-002', 'Activate RUN-001', 'Delete RUN-001'],
        ]);
        assert.equal(await text('[data-why]'), NEVER);
        await read(`document.querySelector('[data-delete="RUN-001"]').focus()`);
        await press('Enter');
        await inDialog('Delete RUN-001?');
        assert.deepEqual(await texts('dialog p'), [
          '2 documents and all reviews of this run are deleted, also from the output folder and from earlier published files. This cannot be undone.',
          STAYS,
        ]);
        assert.deepEqual(await texts('dialog button'), ['Cancel', 'Delete run']);
        assert.equal(await read("document.querySelector('dialog button:not([data-cancel])').className"), 'danger');
        await press('Escape');
        await noDialog();
        assert.equal(isDeleted(), false);

        await read(`document.querySelector('[data-delete="RUN-001"]').focus()`);
        await press('Enter');
        await inDialog('Delete RUN-001?');
        await read("document.querySelector('dialog button:not([data-cancel])').focus()");
        await press('Enter');
        await said('RUN-001 deleted.');
        await listed(SECOND);
        assert.equal(await read('location.hash'), RUNS);
        assert.equal(await read('document.activeElement.tagName'), 'H1');
        assert.equal(await text('[data-left], [data-problem]'), undefined);
        assert.deepEqual(await buttons(), ['New run', 'Deactivate RUN-002']);
        assert.deepEqual([isDeleted(), deletions().length], [true, 1]);
        assert.deepEqual(site.problems, []);
      },
    ],
    [
      'RUN-10, RULE-RUN-19: from the page of the run it leads to the list, which names the files that stay, and "back" finds no run',
      async (t) => {
        const site = await onRuns(t, {
          page: 'RUN-001',
          before: ({ fileOf }) => writeFileSync(fileOf(DOCUMENT), 'mine'),
        });
        const { click, confirm, inDialog, said, listed, texts, text, titled, read, buttons, runJobs, goOn, fileOf } =
          site;
        assert.deepEqual(await buttons(), ['Delete run RUN-001', 'Activate RUN-001']);
        await click('[data-delete]');
        await inDialog('2 documents and all reviews');
        await confirm();
        await said('RUN-001 deleted.');
        await listed(SECOND);
        assert.equal(
          await text('[data-left] b'),
          'Files of RUN-001 that somebody changed by hand stay in the output folder.',
        );
        assert.deepEqual(await texts('[data-left] li'), [`runs/RUN-001/${DOCUMENT}-r0.1.md`]);
        await runJobs();
        assert.ok(existsSync(fileOf(DOCUMENT)));
        assert.equal(existsSync(fileOf(BRD.document)), false);

        await read('history.back()');
        await titled('Run not found');
        assert.equal(await text('.state h2'), 'This run does not exist, or you cannot open it');
        await goOn('', 'Runs');
        assert.equal(await text('[data-left]'), undefined); // said once
      },
    ],
    [
      'RULE-RUN-18: the pages say why a run cannot be deleted: it is active, RAM shows it, or nobody knows what RAM shows',
      async (t) => {
        const site = await onRuns(t, {
          async before({ activateRun, publish }) {
            activateRun('RUN-001');
            await publish('RUN-001');
            activateRun('RUN-002');
          },
        });
        const { text, buttons, goOn, exchange, exchangeOf, runs, projects, pressDelete, confirm, until, isDeleted } =
          site;
        const SHOWN = 'RAM shows RUN-001. It can be deleted after another run was published.';
        assert.equal(await text('[data-why]'), `${NEVER} ${SHOWN}`);
        assert.ok(!(await buttons()).includes('Delete RUN-001'));
        await goOn('/RUN-001', 'RUN-001');
        assert.equal(await text('[data-why]'), SHOWN);
        assert.deepEqual(await buttons(), ['Activate RUN-001']);
        await goOn('/RUN-002', 'RUN-002');
        assert.ok((await text('[data-why]')).endsWith(NEVER));

        // Another one is in RAM now, and then a restore: somebody else has published something that SIA does not know.
        site.save('A', 'Second', { run: 'RUN-002' });
        await site.publish('RUN-002');
        await goOn('', 'Runs');
        assert.ok((await buttons()).includes('Delete RUN-001'));
        const ram = exchangeOf('ram');
        const [file] = await ram.newest('run');
        await exchange.write({ ...(await ram.read(file, SCHEMAS)), sequence: 9 }, SCHEMAS);
        // The page does not know it yet. The server looks, and its reason comes above the runs of now.
        await pressDelete();
        await confirm();
        await until("document.querySelector('[data-problem]') !== null");
        assert.equal(await text('[role=alert][data-problem]'), LATER);
        assert.equal(await text('[data-why]'), `${NEVER} ${LATER}`);
        assert.ok(!(await buttons()).includes('Delete RUN-001'));
        await goOn('/RUN-001', 'RUN-001');
        assert.equal(await text('[data-why]'), LATER);
        assert.equal(isDeleted(), false);
        assert.ok(await runs.whyNoDeletion(projects.findProject('SDC'), 'SDC'));
      },
    ],
    [
      'BR-RUN-13, RULE-RUN-10: a team member has no button to delete and reads who can, and in an archived project nobody has one',
      async (t) => {
        const site = await onRuns(t, { id: tom });
        const { text, buttons, goOn, step, read, openAddress, address, signIn, ready } = site;
        const ASK = 'Ask a project admin to delete a run.';
        assert.deepEqual(await buttons(), ['Compare']);
        assert.ok((await text('[data-why]')).endsWith(ASK));
        await goOn('/RUN-001', 'RUN-001');
        assert.deepEqual(await buttons(), []);
        assert.ok((await text('[data-why]')).endsWith(ASK));
        await read("fetch('/api/v1/session', { method: 'DELETE' })");
        step('archive');
        await openAddress(`${address}/${RUNS}`);
        await signIn(rajesh);
        await ready();
        assert.deepEqual(await buttons(), ['Compare']);
        assert.equal(await text('[data-why]'), 'The project is archived. Restore it first.');
      },
    ],
    [
      'RULE-RUN-09: when somebody else was faster the page says who did what and when, and an open page of a deleted run says "not found"',
      async (t) => {
        const site = await onRuns(t);
        const { pressDelete, confirm, until, text, listed, activateRun, goOn, deleteAs, titled, click, noDialog } =
          site;
        const problem = (words) =>
          new RegExp(`^Meera Shah ${words} in the meantime, so nothing was done\\. That was ${TIME}\\.$`);
        const isRefused = () => until("document.querySelector('[data-problem]') !== null");
        activateRun('RUN-001');
        await pressDelete();
        await confirm();
        await isRefused();
        await noDialog();
        assert.match(await text('[data-problem]'), problem('activated RUN-001'));
        await listed(['RUN-002', 'Attempt 2', INACTIVE], ['RUN-001', 'Attempt 1', ACTIVE]);
        assert.equal(await text('#message'), '');

        activateRun('RUN-002');
        await goOn('/RUN-001', 'RUN-001');
        await deleteAs(meera);
        await click('[data-delete]');
        await confirm();
        await titled('Run not found');
        assert.match(await text('[data-problem]'), problem('deleted RUN-001'));
        assert.equal(await text('.state h2'), 'This run does not exist, or you cannot open it');
        assert.equal(site.deletions().length, 1);
      },
    ],
    [
      'RUN-10: another action on a run that was deleted, its documents and its comparison are "not found" too, said once',
      async (t) => {
        const site = await onRuns(t, { page: 'RUN-001' });
        const { deleteAs, click, confirm, titled, text, goTo } = site;
        await deleteAs(meera);
        await click('[data-switch=activate]');
        await confirm();
        await titled('Run not found');
        assert.equal(await text('[data-problem]'), undefined); // the page says exactly this already
        await goTo(`${RUNS}/RUN-001/read/${DOCUMENT}`);
        await titled('Document not found');
        await goTo(`${RUNS}/compare/RUN-001/RUN-002`);
        await titled('Run not found');
      },
    ],
    [
      'S03-4: when the answer gets lost the question stays, and sending it again deletes nothing twice and still names the files',
      async (t) => {
        const site = await onRuns(t, {
          page: 'RUN-001',
          before: ({ fileOf }) => writeFileSync(fileOf(DOCUMENT), 'mine'),
        });
        const { click, confirm, loseAnswer, inDialog, said, listed, texts, deletions } = site;
        await click('[data-delete]');
        await loseAnswer('DELETE');
        await confirm();
        await inDialog('The server did not answer.');
        assert.equal(deletions().length, 1);
        await confirm();
        await said('RUN-001 deleted.');
        await listed(SECOND);
        assert.deepEqual(await texts('[data-left] li'), [`runs/RUN-001/${DOCUMENT}-r0.1.md`]);
        assert.equal(deletions().length, 1);
      },
    ],
    [
      'RUN-10: somebody who goes to another page while the run is being deleted stays there, and Runs names the files later',
      async (t) => {
        const site = await onRuns(t, {
          before: ({ fileOf }) => writeFileSync(fileOf(DOCUMENT), 'mine'),
        });
        const { goOn, click, confirm, read, titled, texts, until, said, folders } = site;
        await goOn('/RUN-001', 'RUN-001');
        let isLooking = false;
        let goAhead;
        const { kept } = folders;
        folders.kept = async (...given) => {
          folders.kept = kept;
          isLooking = true;
          await new Promise((done) => {
            goAhead = done;
          });
          return kept(...given);
        };
        await click('[data-delete]');
        await confirm();
        while (!isLooking) await new Promise((done) => setTimeout(done, 20));
        await read("location.hash = '#/account'");
        await until("location.hash === '#/account'");
        goAhead();
        await said('RUN-001 deleted.');
        assert.equal(await read('location.hash'), '#/account');
        await titled('Your account');
        await goOn('', 'Runs');
        assert.deepEqual(await texts('[data-left] li'), [`runs/RUN-001/${DOCUMENT}-r0.1.md`]);
      },
    ],
    [
      'S03-4: closing the question after a lost answer shows what is true now',
      async (t) => {
        const site = await onRuns(t);
        const { pressDelete, confirm, loseAnswer, inDialog, click, listed } = site;
        await pressDelete();
        await loseAnswer('DELETE');
        await confirm();
        await inDialog('The server did not answer.');
        await click('[data-cancel]');
        await listed(SECOND);
      },
    ],
    [
      'RULE-RUN-19, S08-2: when SIA could not look at the files, the list says so and does not guess',
      async (t) => {
        const site = await onRuns(t);
        const { inside, pressDelete, confirm, listed, text, texts, runJobs, filesHere } = {
          ...site,
          filesHere: () => readdirSync(site.inside('sdc', 'sia', 'runs')),
        };
        await move(inside('sdc'), inside('away'));
        await pressDelete();
        await confirm();
        await listed(SECOND);
        assert.equal(
          await text('[data-left]'),
          'SIA could not look at every file of RUN-001 in the output folder. It tries again by itself and removes them. A file that somebody changed by hand stays.',
        );
        assert.deepEqual(await texts('[data-left] li'), []);
        await move(inside('away'), inside('sdc'));
        assert.deepEqual(filesHere(), ['RUN-001']);
        site.later(24 * 60);
        await runJobs();
        assert.deepEqual(filesHere(), []);
      },
    ],
    [
      'S09-6, S11-7: contrast and width of the question, the buttons and the files that stay, wide and on a phone, light and dark',
      async (t) => {
        const site = await onRuns(t, {
          async before({ activateRun, save, change }) {
            activateRun('RUN-001');
            for (let number = 0; number < 25; number += 1) save('A', `Text ${number}`, { as: 'revision' });
            activateRun('RUN-002');
            // As if a person had changed each of them, in a folder that is not there now.
            change((transaction) =>
              transaction.run("UPDATE document SET title = ? WHERE code = 'SDC-VISION-001'", ['W'.repeat(80)]),
            );
          },
        });
        const { read, size, pressDelete, inDialog, press, noDialog, goOn, click, confirm, listed, texts, runJobs } =
          site;
        await runJobs();
        const folder = site.inside('sdc', 'sia', 'runs', 'RUN-001');
        for (const name of readdirSync(folder)) writeFileSync(`${folder}/${name}`, 'mine');
        const look = async (what) => {
          for (const mode of ['light', 'dark']) {
            await read(`document.documentElement.dataset.theme = '${mode}'`);
            const contrast = await read(CONTRAST);
            assert.ok(contrast >= 4.5, `${what} ${mode}: ${contrast}`);
          }
          assert.equal(await read(FITS), true, what);
        };
        for (const width of [1280, 390]) {
          await size(width);
          await goOn('', 'Runs');
          await look(`list ${width}`);
          await pressDelete();
          await inDialog('Delete RUN-001?');
          await look(`question ${width}`);
          await press('Escape');
          await noDialog();
          await goOn('/RUN-001', 'RUN-001');
          await look(`run ${width}`);
        }
        await click('[data-delete]');
        await confirm();
        await listed(SECOND);
        const names = await texts('[data-left] li');
        assert.deepEqual([names.length, names.at(-1)], [21, 'and 7 more']);
        await look('what stays 390');
        await size(1280);
        await look('what stays 1280');
      },
    ],
  ];
};
