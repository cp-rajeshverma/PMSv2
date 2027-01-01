// The first pages of RAM in a real browser: signing in, the project selector and the overview. One file for each browser uses
// it. What SIA published is given, see ram-site.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { timeOf } from '../../00_foundation/02_code/packages/browser/time.mjs';
import { CENTER, example, PASSWORD, PEOPLE, PIPE, siteOf as ramSite, SCRIPT, TRACE } from './ram-site.mjs';

const { meera, rajesh, elena, nina } = PEOPLE;
const OVERVIEW = 'Overview';
const NOT_FOUND = 'Project not found';
const [SIARAM, SDC] = ['#/projects/SIARAM', '#/projects/SDC'];
const NO_FOLDER = 'RAM cannot look for newer records at the moment.';
let tools;
const siteOf = (t, given) => ramSite(t, tools, given);

/** Somebody signed in, on the first page. id: of the person. */
async function signed(t, id, title, given) {
  const site = await siteOf(t, given);
  await site.signedIn(id, title);
  return site;
}
/** The overview of SIARAM with a part changed. */
const overview = (more, notices = []) => {
  const { data } = example('07_dashboard', 'readOverview');
  return { SIARAM: { data: { ...data, ...more }, notices } };
};
const options = "[...document.querySelectorAll('#project option')].map((one) => one.text)";
const isChosen = (title) => `document.querySelector('#project')?.selectedOptions[0].text === '${title}'`;

const signInTests = [
  [
    'ACC-05, RULE-ACC-01, S06-4: signing in to RAM leads to the wanted page, and signing out back',
    async (t) => {
      const site = await siteOf(t);
      const { open, address, text, type, press, titled, read, click, until, lines, problems, ready } = site;
      await open(`${address}/${SDC}`);
      assert.deepEqual(
        [await text('h1'), await text('.head p'), await text('.apps'), await text('.bar .long')],
        ['Sign in to RAM', 'SIA has its own account and password.', 'RAM', 'Review, Assurance & Monitoring'],
      );
      await type('email', 'rajesh-v@softsmith.example');
      await type('password', 'wrong password');
      await press('Enter');
      await until("document.querySelector('[role=alert]').textContent.includes('Email or password is wrong.')");
      problems.length = 0; // the browser names the refused request
      await type('password', PASSWORD);
      await press('Enter');
      await titled(CENTER);
      await ready();
      assert.equal(await read('location.pathname + location.hash'), `/${SDC}`);
      assert.equal(await text('.who b'), 'Rajesh VSOFTSMITH');
      await click('[data-sign-out]');
      await titled('Sign in to RAM');
      await until("document.querySelector('.note.info')?.textContent === 'You are signed out.'");
      assert.equal(await read("document.body.textContent.includes('Rajesh V')"), false);
      assert.ok(!lines.join().includes(PASSWORD));
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-ACC-28, S09-3: the link of the first person of RAM leads to an account and to the first page',
    async (t) => {
      const site = await siteOf(t, { isEmpty: true, shown: { projects: [] } });
      const { access, open, titled, type, press, text, texts, until, goOn, problems } = site;
      const { link } = access.firstPerson({ email: 'ana@example.com', name: 'Ana Ruiz' });
      await open(link);
      await titled('Welcome to RAM');
      await type('password', PASSWORD);
      await type('repeated', PASSWORD);
      await press('Enter');
      await titled(OVERVIEW);
      assert.equal(await text('.state h2'), 'No approved project yet');
      assert.equal(await text('.who b'), 'Ana RuizPlatform admin');
      await until("document.querySelector('#message').textContent === 'Your account is ready.'");
      await goOn('#/account', 'Your account');
      assert.deepEqual(await texts('.kv dd'), ['Ana Ruiz', 'ana@example.com', 'SOFTSMITH']);
      assert.deepEqual(await texts('.card .list li'), ['Platform admin, in every project']);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S11-6: when the session ended, RAM asks for the password on top of the page, and the page comes then',
    async (t) => {
      const site = await signed(t, rajesh, PIPE);
      const { later, goTo, until, type, press, titled, ready, text } = site;
      later(61);
      await goTo(SDC);
      await until("document.querySelector('dialog[open]')?.textContent.includes('Sign in again')");
      await type('password', PASSWORD);
      await press('Enter');
      await until("document.querySelector('dialog') === null");
      await titled(CENTER);
      await ready();
      assert.equal(await text('.kv dd'), 'SOFTSMITH');
    },
  ],
  [
    'BR-DSH-05: when another person signs in in the same browser, the page is closed, and each has a project of their own',
    async (t) => {
      const site = await signed(t, rajesh, PIPE);
      const { goOn, openTab, address, goTo, titled, read, click, ready } = site;
      await goOn(SDC, CENTER); // the last choice of Rajesh
      const other = await openTab();
      await other.open(`${address}/`);
      await other.titled(CENTER); // the same browser remembers it
      await other.ready();
      await other.click('[data-sign-out]');
      await other.titled('Sign in to RAM');
      await titled('You are signed out');
      await other.signIn(meera, PIPE);
      await click('[data-load]'); // the address stays, so it is the same project
      await titled(CENTER);
      await ready();
      await other.click('[data-sign-out]');
      await other.titled('Sign in to RAM');
      await titled('You are signed out');
      await other.signIn(rajesh, PIPE); // the choice of Meera is not taken over
      await click('[data-load]');
      await titled(CENTER);
      await ready();
      // Without signing out: another cookie, and a page that still is of Rajesh.
      const answer = await other.read(
        `fetch('/api/v1/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'meera-shah@softsmith.example', password: '${PASSWORD}' }) }).then((one) => one.status)`,
      );
      assert.equal(answer, 200);
      await goTo(SIARAM);
      await titled('Somebody else is signed in');
      assert.equal(await read("document.body.textContent.includes('Rajesh V')"), false);
    },
  ],
];

const pageTests = [
  [
    'BR-DSH-03, DSH-01: the overview says which run RAM shows, how old it is and who published it',
    async (t) => {
      const site = await signed(t, rajesh, PIPE);
      const { texts, text, read, click, titled, goOn, problems } = site;
      const { published } = example('07_dashboard', 'readOverview').data;
      assert.equal(await read('location.hash'), SIARAM);
      assert.equal(await text('.head p'), `RUN-003, published by SIA on ${timeOf(published.at)}`);
      assert.deepEqual(await texts('.kv dt'), ['Customer', 'Run', 'Purpose', 'Published']);
      assert.deepEqual(await texts('.kv dd'), [
        ...['SOFTSMITH', `RUN-003, started ${timeOf(published.started_at)}`, published.purpose],
        `${timeOf(published.at)}, by Rajesh V`,
      ]);
      assert.deepEqual(await texts('.crumb li'), [PIPE, OVERVIEW]);
      // Only what works is in the menu.
      assert.deepEqual(await texts('.side a .t'), [OVERVIEW, 'Usage', 'Your account']);
      assert.deepEqual(await texts('.side [aria-current] .t'), [OVERVIEW]);
      await click('main a.btn');
      await titled('Usage');
      await site.ready();
      assert.equal(await read('location.hash'), `${SIARAM}/usage`);
      assert.deepEqual(await texts('.side [aria-current] .t'), ['Usage']);
      await goOn('#/elsewhere', 'Page not found');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'BR-DSH-05, BR-ACC-14: a person of a customer sees only their project, and nothing about tokens or cost',
    async (t) => {
      const site = await signed(t, elena, CENTER);
      const { read, texts, goTo, titled, ready, has, text, goOn } = site;
      const page = () => read('document.body.innerText');
      assert.deepEqual(await read(options), [CENTER]);
      assert.deepEqual(await texts('.side a .t'), [OVERVIEW, 'Your account']);
      assert.equal(await has('main a.btn'), false);
      assert.doesNotMatch(await page(), TRACE);
      await goOn('#/account', 'Your account');
      assert.doesNotMatch(await page(), TRACE);
      for (const hash of [SIARAM, '#/projects/OCP']) {
        await goTo(hash);
        await titled(NOT_FOUND);
        await ready();
        assert.equal(await text('.state h2'), 'This project does not exist, or you cannot open it');
        assert.doesNotMatch(await page(), /AI SDLC/);
      }
      assert.equal(await text('#project option[selected]'), 'Choose a project');
    },
  ],
  [
    'BR-DSH-04, DSH-13: nothing published has its own words, says how to publish and shows no figure',
    async (t) => {
      const shown = { overview: overview({ published: null }), projects: ['SIARAM'] };
      const site = await signed(t, rajesh, PIPE, { shown });
      const { text, has, show, goOn, texts } = site;
      assert.equal(await text('.state h2'), 'Nothing published yet');
      assert.match(await text('.state p'), /Open the active run in SIA and select Publish\./);
      assert.equal(await text('.head p'), 'Customer: SOFTSMITH');
      assert.equal(await has('.kv, .note, main a.btn'), false);
      // When RAM could not look, nobody knows whether something was published.
      show({ overview: overview({ published: null }, [{ kind: 'warn', text: NO_FOLDER }]) });
      await goOn('#/account', 'Your account');
      await goOn(SIARAM, PIPE);
      assert.deepEqual(await texts('[data-notices]'), [NO_FOLDER]);
      assert.equal(await text('.state h2'), 'There is nothing to show yet');
    },
  ],
  [
    'BR-DSH-04, RULE-DSH-04, RULE-DSH-08: a notice stands above what was published before, with the reason',
    async (t) => {
      const { notices } = example('07_dashboard', 'readOverview-unreadable');
      const site = await signed(t, rajesh, PIPE, { shown: { overview: overview({}, notices), projects: ['SIARAM'] } });
      const { texts, has, show, goOn, read } = site;
      assert.deepEqual(await texts('[data-notices]'), [notices[0].text]);
      assert.match(notices[0].text, /format 2, and this RAM reads format 1/);
      assert.equal(await has('.note.bad'), true);
      assert.equal(
        await read(
          "document.querySelector('.note').getBoundingClientRect().top < document.querySelector('.kv').getBoundingClientRect().top",
        ),
        true,
      );
      assert.equal((await texts('.kv dd')).length, 4);
      const older = `${NO_FOLDER} You see what was published before.`;
      show({ overview: overview({}, [{ kind: 'warn', text: older }]) });
      await goOn('#/account', 'Your account');
      await goOn(SIARAM, PIPE);
      assert.deepEqual([await texts('[data-notices]'), await has('.note.warn')], [[older], true]);
    },
  ],
  [
    'BR-DSH-04, RULE-DSH-08: without a project RAM says that none is approved, or that it cannot look, and never both',
    async (t) => {
      const { notices } = example('07_dashboard', 'listShownProjects-no-folder');
      const site = await signed(t, meera, OVERVIEW, { shown: { projects: [], notices } });
      const { text, texts, has, show, comeBack, until, read, titled, ready } = site;
      assert.deepEqual([await texts('[data-notices]'), await has('.state')], [[NO_FOLDER], false]);
      assert.deepEqual(await read(options), ['No project']);
      show({ notices: [] });
      await comeBack();
      await until("document.querySelector('.state h2')?.textContent === 'No approved project yet'");
      assert.match(await text('.state p'), /RAM shows a project once it is approved in SIA\./);
      assert.equal(await has('.note'), false);
      assert.deepEqual(await read(options), ['No approved project']);
      assert.equal(await read("document.querySelector('#project').disabled"), true);
      assert.deepEqual(await texts('.side a .t'), [OVERVIEW, 'Your account']);
      // Once SIA has approved one, it is there by itself.
      show({ projects: ['SDC'] });
      await comeBack();
      await titled(CENTER);
      await ready();
      assert.equal(await read('location.hash'), SDC);
    },
  ],
  [
    'BR-DSH-05: somebody without a role reads whom to ask',
    async (t) => {
      const site = await signed(t, nina, OVERVIEW);
      assert.deepEqual(await site.texts('.state > *'), [
        'You are not in a project yet',
        'Ask a project admin or a platform admin.',
      ]);
      assert.deepEqual(await site.read(options), ['No project']);
      assert.doesNotMatch(await site.read('document.body.innerText'), TRACE);
    },
  ],
  [
    'BR-DSH-05, RULE-DSH-06: a project that is archived disappears from the selector and its page, and comes back',
    async (t) => {
      const site = await signed(t, rajesh, PIPE);
      const { goOn, show, comeBack, until, titled, ready, read, text } = site;
      await goOn(SDC, CENTER);
      show({ projects: ['SIARAM'] });
      await comeBack();
      await until(`!${options}.includes('${CENTER}')`); // there were two before too, so their number says nothing
      assert.deepEqual(await read(options), ['Choose a project', PIPE]);
      await goOn(`${SDC}/usage`, NOT_FOUND);
      await goOn(SDC, NOT_FOUND);
      await read("document.querySelector('.state a').click()");
      await titled(PIPE);
      await ready();
      show({ projects: ['SIARAM', 'SDC'] });
      await comeBack();
      await until(`${options}.includes('${CENTER}')`);
      await goOn(SDC, CENTER);
      assert.equal(await text('.kv dd'), 'SOFTSMITH');
    },
  ],
  [
    'GEN-12, S11-7: the selector opens another project, with the arrow keys only after Enter, and remembers it',
    async (t) => {
      const site = await signed(t, rajesh, PIPE);
      const { read, press, until, titled, ready, text, open, address } = site;
      assert.deepEqual(await read(options), [PIPE, CENTER]);
      const choose = (title) =>
        read(
          `{ const one = document.querySelector('#project'); one.focus(); one.value = [...one.options].find((option) => option.text === '${title}').value; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
        );
      await choose(CENTER);
      await titled(CENTER);
      await ready();
      await open(`${address}/`);
      await titled(CENTER);
      await ready();
      await site.goOn(`${SDC}/usage`, 'Usage');
      await read("document.querySelector('#project').focus()");
      await press('ArrowUp');
      await until(isChosen(PIPE));
      assert.deepEqual(
        [await read('location.hash'), await text('[data-enter]')],
        [`${SDC}/usage`, 'Press Enter to open it.'],
      );
      await press('Enter');
      await titled(PIPE);
      await until(isChosen(PIPE));
      assert.equal(await read('location.hash'), SIARAM);
    },
  ],
  [
    'S11-5: loading, load error and trying again, and RAM says so when it cannot be loaded',
    async (t) => {
      const site = await signed(t, rajesh, PIPE);
      const { goTo, titled, read, until, ready, goOn, open, address, show, known } = site;
      await goOn('#/account', 'Your account');
      await read(
        '{ window.real = window.fetch; window.fails = []; window.fetch = () => new Promise((_done, failed) => { window.fails.push(failed); }); }',
      );
      await goTo(SIARAM);
      await titled(PIPE);
      assert.equal(await read("document.querySelectorAll('[role=status] .skel').length"), 3);
      await read("for (const fail of window.fails) fail(new TypeError('gone'))");
      await until(
        "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
      );
      await read('{ window.fetch = window.real; document.querySelector("[data-again]").click(); }');
      await until("document.querySelector('.kv') !== null");
      const { notices } = known();
      show({ notices: undefined }); // the server fails
      await open(`${address}/`);
      await titled('RAM could not be loaded');
      show({ notices });
      await read("document.querySelector('.note a').click()");
      await titled(PIPE);
      await ready();
    },
  ],
  [
    'S05-6: script text in a title, a purpose and a name is only text',
    async (t) => {
      const { published } = example('07_dashboard', 'readOverview').data;
      const own = { title: SCRIPT, customer: SCRIPT, published: { ...published, purpose: SCRIPT, by: SCRIPT } };
      const shown = { overview: overview(own), projects: ['SIARAM'] };
      const site = await siteOf(t, { shown });
      await site.open(`${site.address}/`);
      await site.type('email', 'rajesh-v@softsmith.example');
      await site.type('password', PASSWORD);
      await site.press('Enter');
      await site.until("document.querySelector('.kv') !== null");
      assert.equal(await site.text('h1'), SCRIPT);
      assert.deepEqual(await site.read(options), [SCRIPT]);
      assert.equal((await site.texts('.kv dd')).filter((one) => one.includes(SCRIPT)).length, 3);
      assert.equal(await site.has('img'), false);
      assert.deepEqual(site.problems, []);
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields of the first pages, wide and on a phone, light and dark',
    async (t) => {
      const long = 'W'.repeat(80);
      const { data } = example('07_dashboard', 'readOverview');
      const notices = example('07_dashboard', 'readOverview-unreadable').notices;
      const wide = {
        title: long,
        customer: long,
        published: { ...data.published, purpose: 'V'.repeat(200), by: long },
      };
      const site = await siteOf(t, { shown: { overview: overview(wide, notices), projects: ['SIARAM'] } });
      const { lookAt, open, address, titled, goOn, show, comeBack, until, size, read } = site;
      await open(`${address}/`);
      await titled('Sign in to RAM');
      await lookAt('Signing in');
      await site.signIn(meera, long);
      await lookAt('Overview');
      await goOn('#/account', 'Your account');
      await lookAt('Your account');
      await goOn('#/projects/OCP', NOT_FOUND);
      await lookAt('Not found');
      show({ overview: overview({ published: null }) });
      await goOn(SIARAM, PIPE);
      await lookAt('Nothing published');
      show({ projects: [] });
      await comeBack();
      await until("document.querySelector('#project').disabled");
      await goOn('#/no-project', OVERVIEW);
      await lookAt('No project');
      // On a phone the menu is closed until somebody opens it.
      await size(390);
      await until("!document.querySelector('.side').checkVisibility()");
      await read("document.querySelector('#navbtn').click()");
      assert.equal(await read("document.querySelector('.side').checkVisibility()"), true);
      await lookAt('No project, with the menu');
    },
  ],
];

/** name: Edge or Chrome. */
export const runTests = (name) =>
  browserTests(
    name,
    [...signInTests, ...pageTests],
    (parts) => {
      tools = parts;
    },
    { app: 'ram' },
  );
