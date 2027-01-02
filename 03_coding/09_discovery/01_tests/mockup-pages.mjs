// The mockup of a screen and walking through a journey in a real browser, with the real modules of SIA. One file for each browser uses it. What an
// attack could do there is in mockup-walls.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { said as answered } from '../../08_configuration/01_tests/models-site.mjs';
import library from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import {
  firstText,
  JOURNEYS,
  journeySiteOf,
  mockupAnswer,
  mockupCode,
  mockupText,
  OVERVIEW,
  question,
} from './journey-site.mjs';
import { PROJECT } from './site.mjs';

const { rajesh, paul } = PEOPLE;
let browser;
let pages;
const ALL = ['PLAN', 'UJ-01', 'UJ-02'];
const HREF = "one.getAttribute('href')";
const SCR1 = 'Mockup SCR-01: My requests';
const SCR2 = 'Mockup SCR-02: New request';
const WALK = 'Walk through: Apply for leave';
const SCRIPT = mockupCode('My requests', '<script>send()</script>');

/** More tools for the pages of mockups. before: gets mockupAs too. */
async function site(t, given) {
  const place = await journeySiteOf(t, { browser, pages, drafted: ALL, ...given });
  const { read, goOn, until, insideFrames } = place;
  /** What the frame asks for: [the path behind "mockups/", the words of the address]. */
  const source = async () => {
    const address = await read("document.querySelector('iframe')?.getAttribute('src') ?? null");
    if (address === null) return null;
    const { pathname, searchParams } = new URL(address, 'https://x');
    return { path: pathname.split('/mockups/')[1], ...Object.fromEntries(searchParams) };
  };
  /** Waits until a frame shows this text. The page itself cannot know it. */
  const framed = async (text) => {
    const end = Date.now() + 20_000;
    let found = [];
    while (!found.some((html) => html.includes(text))) {
      assert.ok(Date.now() < end, `no frame shows "${text}": ${found.join('\n').slice(0, 600)}`);
      await new Promise((done) => setTimeout(done, 50));
      found = await insideFrames();
    }
  };
  const openMockup = async (screen, title = screen === 'SCR-01' ? SCR1 : SCR2) => {
    await goOn(`${JOURNEYS}/${screen}`, title);
    await until("document.querySelector('.skel') === null");
  };
  /** Goes on without saving what was read or typed. */
  const leaveTo = async (hash, title) => {
    await place.goTo(hash);
    await until("document.querySelector('dialog') !== null");
    await place.confirm();
    await place.titled(title);
    await place.ready();
  };
  return { ...place, source, framed, openMockup, leaveTo };
}

const tests = [
  [
    'BR-DIS-11, RULE-DIS-25, RULE-DIS-34, RULE-DIS-36, BR-DIS-13: with the keyboard from the overview to a mockup: an answer with a script is refused, the next one is seen before it is saved, and the overview shows it',
    async (t) => {
      const place = await site(t);
      const { size, read, press, titled, ready, texts, text, inPage, has, readAnswer, checksOf, pair, said } = place;
      const { source, framed, goOn, mockupNow, problems, openMockup, stored, forget } = place;
      await size(1280);
      assert.deepEqual(await texts('[data-next]'), ['Draft the mockup of SCR-01']);
      await press('[data-next]');
      await titled(SCR1);
      await ready();
      assert.equal(await read('document.activeElement.tagName'), 'H1');
      assert.deepEqual(await texts('.side [aria-current] .t'), [OVERVIEW]);
      assert.equal((await texts('.crumb li')).at(-1), 'SCR-01');
      assert.equal(await text('[data-before] b'), 'UJ-01 is not validated yet.');
      assert.deepEqual([await has('[data-card=mockup]'), await has('#text')], [false, false]);
      const prompt = await read("document.querySelector('#prompt').value");
      assert.ok(prompt.includes('See what was asked for.') && prompt.includes('Elements: h1 h2'));

      await readAnswer(mockupAnswer(SCRIPT));
      assert.match(
        (await checksOf('Blocking')).join(),
        /^Line \d+ of the code has the element "script"\. A mockup only shows\./,
      );
      assert.match(await text('[data-not-shown]'), /^This mockup cannot be shown\./);
      assert.deepEqual([await has('iframe'), (await pair())[1]], [false, true]);
      assert.equal(await read("document.querySelector('[data-card=text]').open"), true); // so it can be corrected

      await readAnswer(mockupAnswer(mockupCode('Seen before saved')));
      assert.deepEqual(await checksOf('Blocking'), []);
      assert.match((await checksOf('Passed')).join(), /nothing in it can run/);
      assert.match(await text('[data-card=mockup] h2'), /^The mockup ?Not saved yet$/);
      const { path, preview } = await source();
      assert.equal(path, 'SCR-01/page');
      assert.match(preview, /^[\w-]{32}$/);
      await framed('<h1>Seen before saved</h1>');
      assert.match(await text('[data-mockup]'), /Mockup with invented data\. Nothing is saved or sent\./);
      assert.deepEqual([(await mockupNow('SCR-01')).data.text, await pair()], [null, ['Saving starts r0.1.', false]]);
      assert.equal(await read("document.querySelector('[data-card=text]').open"), false);
      assert.equal(await read("document.querySelector('iframe').getAttribute('sandbox')"), '');
      assert.equal(await read("document.querySelector('iframe').title"), 'Mockup: My requests');
      assert.deepEqual(await inPage('[data-leads-to] li', "one.textContent.replace(/\\s+/g, ' ').trim()"), [
        'Go on: SCR-02 New request',
      ]);
      await forget();
      await press('[data-save=update]');
      await said('Mockup of SCR-01 saved in r0.1. Not published yet.');
      await titled(SCR2);
      await goOn(JOURNEYS, OVERVIEW);
      assert.match((await texts('[data-screen="SCR-01"] td')).at(-1), /^✎Draft/);
      assert.deepEqual(await texts('[data-next]'), ['Draft the mockup of SCR-02']);
      await openMockup('SCR-01');
      assert.deepEqual(await source(), { path: 'SCR-01/page', theme: 'light', palette: 'blue' });
      await framed('<h1>Seen before saved</h1>');
      await press('[data-leads-to] a');
      await titled(SCR2);
      assert.deepEqual([await stored(), problems], [[], []]);
    },
  ],
  [
    'BR-DIS-11, S11-7: wide or as on a phone, shown again, light and dark, and the keyboard goes through the mockup or past it',
    async (t) => {
      const place = await site(t, { before: ({ mockupAs }) => mockupAs(rajesh, 'SCR-01') });
      const { openMockup, read, press, key, source, framed, until, size, prefers, isFocused } = place;
      await size(1280);
      await openMockup('SCR-01');
      await framed('My requests');
      const width = () => read("document.querySelector('iframe').getBoundingClientRect().width");
      const wide = await width();
      await press('[data-width=phone]');
      assert.deepEqual([(await width()) <= 392, wide > 700], [true, true]);
      assert.equal(await read("document.querySelector('[data-width=phone]').getAttribute('aria-pressed')"), 'true');
      await press('[data-width=wide]');
      assert.equal(await width(), wide);
      await read("window.before = document.querySelector('iframe')");
      const steps = await read('history.length');
      await press('[data-show-again]');
      assert.equal(await read("window.before !== document.querySelector('iframe')"), true);
      await framed('My requests');
      await prefers('dark');
      await until("document.querySelector('iframe').getAttribute('src').includes('theme=dark')");
      assert.equal((await source()).theme, 'dark');
      await framed('data-theme="dark"');
      assert.equal(await read('history.length'), steps); // the button "Back" still leads to the page before
      await press('[data-skip]');
      await isFocused('[data-behind]');
      // Without skipping: into the frame with its four fields and buttons, and out of it again.
      await read("document.querySelector('[data-skip]').focus()");
      await key('Tab');
      await until("document.activeElement.tagName === 'IFRAME'");
      for (let presses = 0; presses < 12 && (await read("document.activeElement.tagName === 'IFRAME'")); presses += 1)
        await key('Tab');
      await until("document.activeElement.matches('[data-leads-to] a')");
    },
  ],
  [
    'RULE-DIS-39, BR-DIS-02, S11-6: a correction by hand is seen after the check, comes back after a reload, and is saved',
    async (t) => {
      const place = await site(t, { before: ({ mockupAs }) => mockupAs(rajesh, 'SCR-01') });
      const {
        openMockup,
        read,
        type,
        click,
        until,
        text,
        framed,
        source,
        reload,
        press,
        mockupNow,
        has,
        wrongAt,
        titled,
      } = place;
      await openMockup('SCR-01');
      await read("document.querySelector('[data-card=text]').open = true");
      const mine = mockupText(mockupCode('My own title'));
      await type('text', mine);
      await until("document.querySelector('[data-older]').hidden === false");
      await click('[data-check-text]');
      await until("document.activeElement.id === 'check'");
      await framed('<h1>My own title</h1>');
      const { preview } = await source();
      // Back to the saved text: the frame still has the other one, and the page says so.
      await type('text', mockupText());
      await until("document.querySelector('[data-older]').hidden === false");
      await type('text', mine);
      await reload(SCR1);
      assert.match(await text('[data-back]'), /^What you typed .* is back\./);
      assert.equal((await source()).preview, preview);
      await framed('<h1>My own title</h1>');
      await type('text', `${mine}<b>`);
      await reload(SCR1);
      assert.match(await text('[data-not-shown]'), /^This code was not checked yet\./);
      assert.equal(await has('iframe'), false);
      // Nothing is hidden when something is wrong with it.
      await type('text', ' ');
      await read("document.querySelector('[data-card=text]').open = false");
      await click('[data-save=update]');
      assert.equal((await wrongAt('text'))[0], true);
      assert.equal(await read("document.querySelector('[data-card=text]').open"), true);
      await type('text', mine);
      await press('[data-save=update]');
      await titled(SCR2);
      assert.equal((await mockupNow('SCR-01')).data.text, mine);
    },
  ],
  [
    'BR-DIS-14, RULE-DIS-44, RULE-DIS-45, GEN-05, RULE-DIS-05: another UX summary marks the mockup, a question comes back and its answer is in the next prompt, and an answer to the earlier one is not saved',
    async (t) => {
      const place = await site(t, {
        async before({ mockupAs, draftAs }) {
          await mockupAs(rajesh, 'SCR-01');
          await draftAs(rajesh, 'UJ-01', { text: firstText({ fields: [['Month', 'List', 'No', 'The person']] }) });
        },
      });
      const {
        text,
        texts,
        openMockup,
        readAnswer,
        checksOf,
        decide,
        choose,
        said,
        until,
        read,
        press,
        says,
        answersAs,
      } = place;
      const { titled, goOn, mockupNow, has } = place;
      assert.match(
        (await texts('[data-screen="SCR-01"] td')).at(-1),
        /Needs regeneration.*The UX summary of SCR-01 changed/,
      );
      assert.deepEqual(await texts('[data-next]'), ['Draft the mockup of SCR-01 again']);
      await openMockup('SCR-01');
      assert.match(await text('[data-reason]'), /The UX summary of SCR-01 changed after this was drafted\./);
      const code = mockupCode().replace('Year', 'Month');
      await readAnswer(mockupAnswer(code, [question('', 'Is a day enough?', 'Yes')]));
      assert.deepEqual(await checksOf('Warning'), []);
      assert.match(await text('#answer-0-hint'), /^(?!§)/);
      await decide(0, 'use');
      await choose('Add my answers and ask again');
      await said('1 answer added. The prompt is new.');
      await until("document.querySelector('#prompt')?.value.includes('Is a day enough?') === true");
      await readAnswer(mockupAnswer(code, [question('', 'Who sees it?', 'The manager')]));
      await decide(0, 'open');
      await answersAs(rajesh, 'SCR-01', [['On a phone too?', 'Yes, on a phone too.']]);
      await press('[data-save=update]');
      await says('[data-problem]', 'Rajesh V');
      await press('[data-problem] [data-new-prompt]');
      await until("document.querySelector('#prompt')?.value.includes('Yes, on a phone too.') === true");
      await readAnswer(mockupAnswer(code));
      await press('[data-save=update]');
      await titled(SCR2);
      assert.equal((await mockupNow('SCR-01')).data.status, 'draft');
      await goOn(JOURNEYS, OVERVIEW);
      assert.match(await text('[data-question=OQ-001]'), /^OQ-001 ?Who sees it\? ?Chunk SCR-01 ?The manager/);
      assert.equal(await has('[data-change="OQ-001"]'), true);
      assert.equal(await read("document.querySelector('#view').textContent.includes('§')"), false);
    },
  ],
  [
    'BR-DIS-11, DIS-07: walking through a journey with the keyboard: each step beside its mockup, words where there is none, and nothing changes',
    async (t) => {
      const place = await site(t, {
        async before({ mockupAs, draftAs }) {
          const text = firstText().replace(
            /(\| 2 \|[^\n]*\n)/,
            '$1| 3 |  | Tells the manager | Background |  |\n| 4 |  | Writes it down | Background |  |\n| 5 | Looks at the list again | Shows it | SCR-01 | NT-0001 |\n',
          );
          await draftAs(rajesh, 'UJ-01', { text });
          await mockupAs(rajesh, 'SCR-01', mockupCode('The list'));
        },
      });
      const {
        press,
        titled,
        ready,
        text,
        texts,
        read,
        has,
        framed,
        size,
        inPage,
        sentTo,
        problems,
        until,
        goOn,
        isFocused,
      } = place;
      await size(1280);
      await press('[data-journey="UJ-01"] [data-walk]');
      await titled(WALK);
      await ready();
      assert.deepEqual((await texts('.crumb li')).slice(-3), [OVERVIEW, 'UJ-01', 'Walk through']);
      assert.match(await text('.head p'), /PER-01 Employee/);
      assert.deepEqual(await texts('#at'), ['Step 1 of 5']);
      assert.match(await text('[data-card=screen] h2'), /^SCR-01 My requests$/);
      assert.match(await text('[data-mockup]'), /Mockup with invented data\./); // RULE-DIS-36
      await framed('<h1>The list</h1>');
      assert.equal(await text('[data-card=steps] [aria-current=step]'), 'Opens My requests');
      assert.equal(await read('document.querySelector(\'[data-go="-1"]\').disabled'), true);

      await press('[data-go="1"]');
      await isFocused('#step');
      assert.deepEqual([await text('#step'), await has('iframe')], ['Opens New request', false]);
      assert.match(await text('[data-card=screen]'), /No mockup yet\..*Ask for days off\..*Draft the mockup$/);
      assert.deepEqual(await inPage('[data-card=screen] a', HREF), [`${JOURNEYS}/SCR-02`]);
      await press('[data-go="2"]');
      assert.match(await text('[data-background]'), /^Nobody sees a page in this step\. Tells the manager$/);
      assert.equal(await text('#step'), 'The application');
      await press('[data-go="3"]');
      assert.match(await text('[data-background]'), /Writes it down$/);
      await press('[data-go="4"]');
      await framed('<h1>The list</h1>');
      assert.deepEqual(await texts('[data-card=steps] a.btn'), ['Done']);
      await press('[data-go="3"]');
      await until("document.querySelector('#at').textContent === 'Step 4 of 5'");
      // On a phone the step stands above the mockup.
      await size(390);
      await press('[data-go="4"]');
      const [step, screen] = await inPage('[data-card=steps], [data-card=screen]', 'one.getBoundingClientRect().top');
      assert.ok(step < screen);
      await press('[data-card=steps] a.btn');
      await titled(OVERVIEW);
      assert.deepEqual([await sentTo('', 'PUT'), await sentTo('', 'POST'), problems], [[], [], []]);
      await goOn(`${JOURNEYS}/UJ-09/walk`, 'UJ-09 is not in the plan');
    },
  ],
  [
    'GEN-03, RULE-DIS-40: SIA asks a model for a mockup with its name, and the link of a call leads to its page',
    async (t) => {
      const place = await site(t);
      const { openMockup, sender, byModel, press, isRead, calls, framed, text, goOn, titled } = place;
      await openMockup('SCR-02');
      assert.equal(await text('[data-packs]'), 'Compliance packs: no rule for mockups');
      sender.plan(answered(mockupAnswer(mockupCode('Of a model'))));
      await byModel();
      await press('[data-send]');
      await isRead();
      await framed('<h1>Of a model</h1>');
      assert.deepEqual(
        calls().map(({ prompt_name: name }) => name),
        ['mockups/SCR-02'],
      );
      await press('[data-save=update]');
      await titled('Mockup SCR-03: Swap a day');
      await goOn(`${PROJECT}/runs/RUN-002/mockups/SCR-02`, SCR2);
    },
  ],
  [
    'RULE-DIS-02, RULE-DIS-25, RULE-DIS-46, S11-4, S11-5: a role that only reads, a journey without a text, an inactive run, an installation without the template and a screen that is not there',
    async (t) => {
      const place = await site(t, {
        ...{ id: paul, drafted: ['PLAN', 'UJ-01'] },
        before: ({ mockupAs }) => mockupAs(rajesh, 'SCR-01'),
      });
      const { openMockup, framed, pair, has, text, goOn, deactivateRun, read, source } = place;
      assert.equal(await has('[data-next]'), false);
      await openMockup('SCR-01');
      await framed('My requests');
      assert.deepEqual([await has('#prompt'), (await pair())[1]], [false, true]);
      assert.equal(await read("document.querySelector('#text').readOnly"), true);
      await openMockup('SCR-02');
      assert.equal(await text('[data-instead] h2'), 'This screen has no mockup yet');
      deactivateRun('RUN-002');
      await goOn(JOURNEYS, OVERVIEW);
      await openMockup('SCR-01');
      assert.match(await text('[data-notices]'), /^No run is active\./);
      assert.equal((await source()).path, 'SCR-01/page');
      await framed('My requests');
      await goOn(`${JOURNEYS}/UJ-01/walk`, WALK);
      assert.match(await text('[data-notices]'), /^No run is active\./);

      const writer = await site(t, { drafted: ['PLAN', 'UJ-01'] });
      await writer.openMockup('SCR-03', 'Mockup SCR-03: Swap a day');
      assert.equal(await writer.text('[data-instead] h2'), 'Nothing to draft from yet');
      assert.match(await writer.text('[data-instead] p'), /^UJ-02 describes SCR-03 and has no text yet\./);
      assert.deepEqual(await writer.inPage('[data-instead] a', HREF), [`${JOURNEYS}/UJ-02`]);
      await writer.goOn(`${JOURNEYS}/UJ-02/walk`, 'Walk through: Swap a day');
      assert.equal(await writer.text('.state h2'), 'This journey has no steps yet');
      await writer.goOn(`${JOURNEYS}/SCR-09`, 'SCR-09 is not in the plan');
      assert.match(await writer.text('.state'), /^This screen is not in the plan/);
      await writer.goOn(`${PROJECT}/runs/RUN-009/journeys/SCR-01`, 'Run not found');
      await writer.goOn(`${PROJECT}/runs/RUN-009/journeys/UJ-01/walk`, 'Run not found');

      const templates = library.templates.filter(({ id }) => id !== 'mockups');
      const earlier = await site(t, { earlierLibrary: { ...library, version: 4, templates } });
      await earlier.openMockup('SCR-01');
      assert.match(await earlier.text('#view'), /The prompts for mockups are not loaded yet\. A platform admin/);
      assert.deepEqual(await earlier.texts('[data-instead] a'), ['Back to journeys and screens']);
      assert.deepEqual([await earlier.has('#prompt'), (await earlier.pair())[1]], [false, true]);
    },
  ],
  [
    'RUN-04, S11-5, RULE-DIS-35: the run page leads to each mockup, the texts of all can be read, and a preview that is over says so in its frame',
    async (t) => {
      const place = await site(t, { before: ({ mockupAs }) => mockupAs(rajesh, 'SCR-01') });
      const {
        goOn,
        inPage,
        press,
        text,
        openMockup,
        readAnswer,
        framed,
        later,
        ready,
        titled,
        goTo,
        rule,
        until,
        click,
        leaveTo,
      } = place;
      await goOn(`${PROJECT}/runs/RUN-002`, 'RUN-002');
      assert.deepEqual(
        await inPage('[data-document="SDC-MOCKUP-001"] .chunk', HREF),
        ['SCR-01', 'SCR-02', 'SCR-03'].map((screen) => `${JOURNEYS}/${screen}`),
      );
      await goOn(JOURNEYS, OVERVIEW);
      await press('[data-card=screens] h2 a');
      await titled('Mockups');
      await ready();
      assert.match(await text('#view'), /<h1>My requests<\/h1>/); // as text
      await openMockup('SCR-02');
      await readAnswer(mockupAnswer(mockupCode('For an hour')));
      await framed('For an hour');
      later(31); // in two steps, because a session ends after one hour without use
      await press('[data-show-again]');
      await framed('For an hour');
      later(31);
      await press('[data-show-again]');
      await framed('This preview is over. Check the text again.');
      await leaveTo(`${PROJECT}/runs`, 'Runs');
      await rule('fail', 'GET', '/journeys$');
      await goTo(`${JOURNEYS}/UJ-01/walk`);
      await until(
        "document.querySelector('.note.bad[role=alert]')?.textContent.includes('The server did not answer.')",
      );
      await click('[data-again]');
      await titled(WALK);
    },
  ],
  [
    'S09-6, S11-7: contrast, width and names of the fields of a mockup and of walking through, wide and on a phone, light and dark',
    async (t) => {
      const long = 'W'.repeat(190);
      const place = await site(t, {
        async before({ mockupAs, draftAs, answersAs }) {
          await draftAs(rajesh, 'UJ-01', { text: firstText({ goal: long, fields: [[long, long, 'No', long]] }) });
          await mockupAs(rajesh, 'SCR-01', `${mockupCode(long)}<p>${long}</p>`);
          await answersAs(rajesh, 'SCR-01', [[long, long]]);
        },
      });
      const { lookAt, read, openMockup, readAnswer, goOn, press, text, leaveTo } = place;
      await openMockup('SCR-01');
      await read("for (const one of document.querySelectorAll('details')) one.open = true");
      await lookAt('a saved mockup');
      await readAnswer(mockupAnswer(`<p>${long}</p>`, [question('', long, long, long)]));
      await lookAt('a mockup that is not saved, with warnings and a question');
      await readAnswer(mockupAnswer(SCRIPT));
      await lookAt('a mockup that is refused');
      await leaveTo(`${JOURNEYS}/SCR-02`, SCR2);
      await lookAt('no mockup yet');
      await goOn(`${JOURNEYS}/UJ-01/walk`, WALK);
      await lookAt('walking through, with a mockup');
      await press('[data-go="1"]');
      await lookAt('walking through, without one');
      assert.match(await text('#at'), /^Step 2 of 2$/);
      await goOn(`${JOURNEYS}/SCR-09`, 'SCR-09 is not in the plan');
      await lookAt('a screen that is not in the plan');
      await goOn(JOURNEYS, OVERVIEW);
      await lookAt('the overview with mockups');
    },
  ],
];

/** name: Edge or Chrome. */
export const runTests = (name) =>
  browserTests(name, tests, (parts) => {
    ({ browser, pages } = parts);
  });
