// The pages of models and calls in a real browser, with the real modules of SIA. One file for each browser uses it. "SIA asks a
// model" on the pages of the vision is in answer-pages.mjs.
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { answerPageTests } from './answer-pages.mjs';
import { CALLS, KEY, MODELS, OPUS, PROJECT, SDC, SONNET, siteOf, TITLE, VISION } from './models-site.mjs';

const { meera, rajesh, elena, paul } = PEOPLE;
let browser;
let pages;
const site = (t, given) => siteOf(t, { browser, pages, ...given });
const onCalls = (t, given) => site(t, { id: meera, part: CALLS, title: 'Calls by SIA', ...given });
const onModels = async (t, given) => {
  const place = await site(t, { id: meera, part: MODELS, title: TITLE, ...given });
  const { read, press, type, noDialog, choose, confirm } = place;
  const select = (name, value) =>
    read(
      `{ const one = document.querySelector('[name="${name}"]'); one.value = '${value}'; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
    );
  const fill = async (values) => {
    for (const [name, text] of Object.entries(values)) await type(name, text);
  };
  const takeOver = async () => {
    await confirm();
    await noDialog();
  };
  const lines = (card) => place.texts(`[data-card=${card}] tbody tr`);
  const isOff = () => read("[...document.querySelectorAll('[data-save]')].every((one) => one.disabled)");
  return { ...place, select, fill, takeOver, lines, isOff, press, choose };
};
const wrongIn = (place) =>
  place.read(
    "[...document.querySelectorAll('dialog [aria-invalid=true]')].map((one) => [one.name, document.getElementById(one.name + '-hint').textContent])",
  );
const SCRIPT = '<img src=x onerror=alert(1)>';

const tests = [
  [
    'CFG-10, RULE-CFG-36, RULE-CFG-42: with the keyboard: a platform admin sets a limit, corrects a mistake, and switches calls off again',
    async (t) => {
      const place = await onCalls(t, { limit: null });
      const { text, texts, press, type, inDialog, noDialog, said, confirm, focused, until, key, problems } = place;
      assert.deepEqual(await texts('.crumb li'), ['Configuration', 'Calls by SIA']);
      assert.deepEqual(await texts('.side [aria-current] .t'), ['Calls by SIA']);
      assert.equal(
        await text('[data-state=off] div'),
        'SIA makes no calls for this project. Set a monthly limit to switch them on.',
      );
      await press('[data-limit]');
      await inDialog('Monthly limit');
      for (const wrong of ['0', '1.5', '100001', 'x']) {
        await type('limit', wrong);
        await confirm();
        await until("document.querySelector('dialog [aria-invalid=true]') !== null");
        assert.deepEqual(await wrongIn(place), [
          ['limit', 'Enter a whole number from 1 to 100,000, or leave the field empty.'],
        ]);
      }
      await type('limit', '$1,020');
      await key('Enter');
      await said('Limit saved.');
      await noDialog();
      assert.deepEqual(await texts('.kpi'), [
        'Used$0.000% of the limit',
        'Set aside$0.00No call is running',
        (await texts('.kpi'))[2],
      ]);
      assert.match((await texts('.kpi'))[2], /^Limit\$1,020\.00Set by Meera Shah, today, \d\d:\d\d$/);
      assert.match(await text('[data-card=limit] h2'), /^Limit for [A-Z][a-z]+ \d{4}$/);
      assert.equal(await focused(), 'BUTTON');
      await press('[data-limit]');
      await inDialog('Monthly limit');
      await type('limit', '');
      await key('Enter');
      await said('Calls are switched off.');
      await until("document.querySelector('[data-state=off]') !== null");
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-41, RULE-CFG-43: from 80% on a notice, then "reached". A person of a customer reads only that nothing fits, and which models are allowed',
    async (t) => {
      const place = await onCalls(t, { id: rajesh });
      const { text, texts, spend, goOn, has, openTab: _tab, read } = place;
      const again = async () => {
        await goOn('#/account', 'Your account');
        await goOn(CALLS, 'Calls by SIA');
      };
      assert.deepEqual([await has('[data-state]'), await has('[data-limit]')], [false, false]);
      spend(16_400_000);
      await again();
      assert.equal(
        await text('[data-state=warning]'),
        '82% of the limit is used. At 100% SIA makes no more calls until the next month.',
      );
      assert.match(await text('[data-card=limit] .badge'), /82% used$/);
      assert.equal(await read("document.querySelector('progress').value"), 82);
      spend(3_590_000);
      await again();
      assert.match(
        await text('[data-state=reached]'),
        /^No more calls fit into the limit of this month\. The next month begins on 1 [A-Z][a-z]{2}\. A platform admin can set a higher limit\. Copy and paste works\.$/,
      );
      assert.equal((await texts('.kpi'))[0], 'Used$19.9999% of the limit');
      const customer = await onCalls(t, { id: elena, before: ({ spend: use }) => use(16_400_000) });
      assert.doesNotMatch(await customer.read("document.querySelector('#view').innerText"), /\$|%|used|cost/i);
      assert.deepEqual(await customer.texts('[data-card=models] tbody tr td:first-child'), ['Yes', 'Yes']);
      assert.deepEqual([place.problems, customer.problems], [[], []]);
    },
  ],
  [
    'BR-CFG-17, RULE-CFG-54: a project admin takes a tick away, each tick counts at once, and two people do not overwrite each other',
    async (t) => {
      const place = await onCalls(t, { id: rajesh });
      const { read, said, until, models, person, exclude, text, rule, forget } = place;
      const allowed = () =>
        models
          .readProjectCalls(person(rajesh), 'SDC')
          .data.models.filter((one) => one.allowed)
          .map(({ model }) => model);
      const tick = (model) =>
        read(`{ const one = document.querySelector('[data-allow="${model}"]'); one.focus(); one.click(); }`);
      await tick(OPUS);
      await said('Claude Opus 5.6 is not used for this project any more.');
      assert.deepEqual(allowed(), [SONNET]);
      await until(`document.activeElement.dataset.allow === '${OPUS}'`);
      await tick(OPUS);
      await said('Claude Opus 5.6 is allowed.');
      await until(`document.querySelector('[data-allow="${OPUS}"]').checked`);
      exclude(SONNET); // a colleague
      await tick(OPUS);
      await until("document.querySelector('.note.warn') !== null");
      assert.match(await text('.note.warn'), /^Meera Shah changed this in the meantime, so nothing was saved\./);
      assert.deepEqual(allowed(), [OPUS]);
      assert.deepEqual(await read("[...document.querySelectorAll('[data-allow]')].map((one) => one.checked)"), [
        true,
        false,
      ]);
      await forget();
      await rule('fail', 'PUT', '/calls/models');
      await tick(SONNET);
      await until("document.querySelector('[data-card=models] .note') !== null");
      assert.equal(await read(`document.querySelector('[data-allow="${SONNET}"]').checked`), false); // as it is saved
      assert.deepEqual(place.others(409), []);
    },
  ],
  [
    'BR-CFG-15: a platform admin sees all projects and sets the limit of one of them, and nobody else opens this page',
    async (t) => {
      const place = await onCalls(t);
      const { read, titled, ready, texts, press, inDialog, type, key, said, text, until, problems } = place;
      await press('[data-scope=all]');
      await titled('Calls of all projects');
      await ready();
      const lines = () => texts('tbody tr');
      assert.match(
        (await lines())[0],
        /^AISMITH ?Software Development Center SDC ?●On ?\$0\.00 ?\$0\.00 ?\$20 ?Change limit/,
      );
      assert.match(
        (await lines())[1],
        /^Not entered yet ?Open Capability Platform OCP ?○Off ?\$0\.00 ?\$0\.00 ?None ?Set a limit/,
      );
      await press('[data-limit-of=OCP]');
      await inDialog('Monthly limit of Open Capability Platform');
      await type('limit', '7');
      await key('Enter');
      await said('Limit saved.');
      await until("document.querySelector('[data-project=OCP]').textContent.includes('$7')");
      assert.equal(await read('document.activeElement.dataset.limitOf'), 'OCP');
      await press('[data-scope=one]');
      await titled('Calls by SIA');
      const other = await site(t, { id: rajesh, part: '#/calls', title: 'Calls of all projects' });
      assert.match(await other.text('.state'), /^This area is for platform admins/);
      const none = await site(t, { id: paul, part: '#/projects/OCP/calls', title: 'Project not found' });
      assert.deepEqual([problems, other.others(403), none.others(404), await text('h1')], [[], [], [], 'Calls by SIA']);
    },
  ],
  [
    'CFG-07, CFG-08, RULE-CFG-18, RULE-CFG-24: a model and a rule are added, changed and moved, and saved together',
    async (t) => {
      const place = await onModels(t);
      const { lines, press, inDialog, fill, select, takeOver, isOff, text, save, models, until, problems, texts } =
        place;
      const { read, confirm } = place;
      assert.equal(await isOff(), true);
      assert.equal(await text('#why'), 'Nothing has changed.');
      assert.match(
        (await lines('models'))[0],
        /^Drafting ?Chunks of documents ?Claude Opus 5\.6 ?Anthropic\. Keeps prompts and answers for 30 days\. ?400,000 characters ?32,000 tokens ?✓Set ?SIA_KEY_ANTHROPIC ?Change Drafting ?Check key of Drafting$/,
      );
      assert.match(
        (await lines('rules'))[1],
        /^2 ?Draft ?Any ?Any ?up to 400,000 ?1\. Drafting ?2\. Drafting, second choice/,
      );
      await press('[data-add-model]');
      await inDialog('Add a model with a use');
      await fill({ name: 'drafting', longest_answer: '5', key_name: ['sk', 'ant', 'x'].join('-') });
      await confirm();
      await until("document.querySelector('dialog [aria-invalid=true]') !== null");
      assert.deepEqual(await wrongIn(place), [
        ['name', 'There is a model with this name already.'],
        ['model', 'Choose a model.'],
        ['longest_answer', 'Enter a whole number from 1,000 to 64,000.'],
        [
          'key_name',
          'This looks like a key. Enter only the name of the variable, and replace this key at the provider.',
        ],
      ]);
      await fill({ name: SCRIPT, longest_answer: '8,000', key_name: KEY });
      await select('model', 'claude-haiku-5-5');
      await takeOver();
      assert.match((await lines('models'))[3], /^<img src=x onerror=alert\(1\)> New/);
      assert.equal(await isOff(), false);
      await press('[data-add-rule]');
      await inDialog('Add a rule');
      await confirm();
      await until("document.querySelector('dialog [aria-invalid=true]') !== null");
      assert.deepEqual(await wrongIn(place), [['use-0', 'Choose a model.']]);
      await select('kind', 'draft');
      await select('stage', '0');
      await select('chunk', 'A');
      await select('use-0', SCRIPT.replaceAll("'", "\\'"));
      await fill({ largest: '1,000' });
      await takeOver();
      assert.match((await lines('rules'))[2], /^3 ?Draft ?0 Initiation & Governance ?A ?up to 1,000 ?1\. <img/);
      await press('[data-up="2"]');
      assert.equal(await read('document.activeElement.dataset.up'), '1');
      await press('[data-up="1"]');
      assert.match((await lines('rules'))[0], /^1 ?Draft ?0 Init/);
      await save(`${TITLE} saved in r0.1.`);
      const { content } = models.readModelConfiguration().data;
      assert.deepEqual(
        [content.models[3].id, content.rules[0].use],
        ['img-src-x-onerror-alert-1', ['img-src-x-onerror-alert-1']],
      );
      await press('[data-remove-rule="0"]');
      await press('[data-model="3"]');
      await inDialog(`Change ${SCRIPT}`);
      await read("document.querySelector('[name=offered]').click()");
      await takeOver();
      await read("document.querySelector('[data-save=revision]').click()");
      await place.said(`${TITLE} saved in r0.2.`);
      assert.match((await lines('models'))[3], /Not offered/);
      assert.deepEqual([(await texts('[data-rule-line]')).length, problems], [2, []]);
    },
  ],
  [
    'CFG-09, BR-CFG-11: a prompt is tried against rules that are not saved, and the page says which model, which next, and why not',
    async (t) => {
      const place = await onModels(t, { before: ({ exclude }) => exclude(OPUS) });
      const { choose, until, texts, select, type, press, text, sender, inDialog, fill, takeOver, wrongAt, problems } =
        place;
      const tried = async () => {
        await choose('Try');
        await until("document.activeElement.hasAttribute('data-tried')");
        return texts('[data-tried] p, [data-tried] li');
      };
      const LAST = 'Copy and paste';
      assert.deepEqual(await tried(), [
        'Rule 2: Drafting, Claude Opus 5.6',
        'Drafting is used',
        'Drafting, second choice comes next when it fails',
        LAST,
      ]);
      await select('try-project', 'SDC');
      assert.deepEqual(await tried(), [
        'Rule 2: Drafting, second choice, Claude Sonnet 5.6',
        'Drafting is skipped. It is not allowed in this project.',
        'Drafting, second choice is used',
        LAST,
      ]);
      await type('try-characters', '400,001');
      assert.deepEqual(await tried(), ['No rule fits. Copy and paste.']);
      await press('[data-rule="1"]');
      await inDialog('Change rule 2');
      await fill({ largest: '' });
      await takeOver();
      assert.match((await tried())[1], /^Drafting is skipped\. /);
      assert.deepEqual(sender.sent, []);
      await type('try-characters', 'many');
      await choose('Try');
      await until("document.querySelector('#try-characters-hint').className === 'fail'");
      assert.equal((await wrongAt('try-characters'))[1], 'Enter a whole number of characters, for example 9400.');
      assert.equal(await text('[data-card=try] h2'), 'Try a prompt');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-25, RULE-CFG-26: "Check key" says what the provider says, and a missing or refused key has a notice with what to do',
    async (t) => {
      const place = await onModels(t);
      const { press, said, sender, until, text, texts, goOn, has, problems, forget } = place;
      await press('[data-check="0"]');
      await said('The provider accepts this key, and the model is there.');
      assert.deepEqual(sender.checks, [[KEY, OPUS]]);
      sender.result = 'not_accepted';
      await forget();
      await press('[data-check="0"]');
      await said('The provider does not accept this key.');
      await until("document.querySelector('[data-not-accepted]') !== null");
      assert.match(
        await text('[data-not-accepted]'),
        /^The provider does not accept SIA_KEY_ANTHROPIC\. It may have been/,
      );
      assert.deepEqual(await texts('[data-card=models] .badge'), Array(3).fill('✕Not accepted'));
      sender.keys.clear();
      await goOn('#/account', 'Your account');
      await goOn(MODELS, TITLE);
      assert.equal(await has('[data-not-accepted]'), false);
      assert.match(
        await text('[data-no-key]'),
        /^No key is set, so SIA cannot call a model\. Whoever runs the server enters it there, as SIA_KEY_ANTHROPIC, and starts SIA again\./,
      );
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S11-6, AD-9: changes stay after a failed save and a reload, and after somebody else saved both come together',
    async (t) => {
      const place = await onModels(t, { before: ({ giveRole }) => giveRole(rajesh, 'platform_admin') });
      const {
        press,
        inDialog,
        fill,
        takeOver,
        rule,
        read,
        until,
        reload,
        text,
        configure,
        lines,
        models,
        save,
        isOff,
      } = place;
      const { confirm, noDialog } = place;
      await press('[data-model="0"]');
      await inDialog('Change Drafting');
      await fill({ longest_answer: '24000' });
      await takeOver();
      await rule('fail', 'PUT', '/model-configuration');
      await press('[data-save=update]');
      await until("document.querySelector('[data-saving] .note') !== null");
      assert.match(await text('[data-saving] .note'), /Your changes are still on this page\.$/);
      await reload(TITLE);
      assert.match(await text('[data-back]'), /^What you changed today, \d\d:\d\d is back\. It is not saved yet\./);
      assert.match((await lines('models'))[0], /24,000 tokens/);
      configure((content) => {
        content.models[0].longest_answer = 16_000;
        content.models[1].use = 'Changed by a colleague';
      }, rajesh);
      await press('[data-save=update]');
      await until("document.querySelector('[data-conflict]') !== null");
      assert.match(
        await text('[data-conflict]'),
        /^Rajesh V saved this today, \d\d:\d\d\. Nothing of yours was saved\./,
      );
      assert.equal(await isOff(), true);
      await press('[data-differs]');
      await inDialog('What differs');
      assert.equal(await text('dialog dl'), 'Longest answer of "Drafting"Yours: 24000. Saved now: 16000');
      await confirm();
      await noDialog();
      assert.match((await lines('models'))[1], /Changed by a colleague/);
      await save(`${TITLE} saved in r0.1.`);
      const { content } = models.readModelConfiguration().data;
      assert.deepEqual([content.models[0].longest_answer, content.models[1].use], [24_000, 'Changed by a colleague']);
      assert.equal(await read("localStorage.getItem('texts')"), '[]');
      assert.deepEqual(place.others(409), []);
    },
  ],
  [
    'RULE-CFG-24, BR-CFG-10: a revision that was used is locked, and a rule that is never reached is named after saving',
    async (t) => {
      const place = await onModels(t, {
        async before({ saveAs, models, person, database }) {
          await saveAs(rajesh, {
            answers: Object.fromEntries(['Q01', 'Q02', 'Q04', 'Q09', 'Q10', 'Q12', 'Q13'].map((id) => [id, 'x'])),
          });
          const given = { prompt: 'vision/missing', model: SONNET, trial: null };
          models.startCall(person(rajesh), 'SDC', 'RUN-002', given, database.change);
        },
      });
      const { press, inDialog, fill, takeOver, text, save, texts, problems } = place;
      await press('[data-rule="1"]');
      await inDialog('Change rule 2');
      await place.select('kind', 'questions');
      await fill({ largest: '' });
      await takeOver();
      assert.equal(await text('#why'), 'r0.1 was used for a call and is locked, so both buttons start r0.2.');
      await save(`${TITLE} saved in r0.2.`);
      assert.deepEqual(await texts('[data-warning]'), [
        'Rule 2 is never used, because rule 1 fits everything before it.',
        'Drafting has no rule, so it is only possible with copy and paste.',
      ]);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'S05-3, S11-4: who is no platform admin has no entry in the menu, and reads whose area it is',
    async (t) => {
      const place = await site(t, { id: rajesh, part: MODELS, title: TITLE });
      const { texts, text, size, titled, read } = place;
      await size(1280);
      assert.ok(!(await texts('.side a .t')).includes(TITLE));
      assert.match(await text('.state'), /^This area is for platform admins/);
      await read("document.querySelector('.state a').click()");
      await titled('Calls by SIA');
      const admin = await onModels(t);
      await admin.size(1280);
      assert.deepEqual(await admin.texts('.side a .t'), [
        ...[
          'Runs',
          'Section review',
          'Usage',
          'Vision canvas',
          'Expectations',
          'Journeys and screens',
          'Project setup',
          'Calls by SIA',
          'Model prices',
          'Templates',
          'Compliance packs',
          TITLE,
          'Your account',
        ],
      ]);
      assert.deepEqual([place.others(403), admin.problems], [[], []]);
    },
  ],
  [
    'S07-5: a part of the application that cannot be loaded says so, and "Try again" loads it',
    async (t) => {
      const place = await site(t, { id: rajesh, part: '', title: 'Runs' });
      const { offline, goTo, titled, until, text, choose, ready } = place;
      await offline(true);
      await goTo(CALLS);
      await until("document.querySelector('[data-again]') !== null");
      assert.match(await text('.note.bad'), /^This page could not be loaded\. Try again\./);
      await offline(false);
      await choose('Try again');
      await titled('Calls by SIA');
      await ready();
    },
  ],
  [
    'S09-6: contrast, width and names of the fields, wide and on a phone, in light and dark',
    async (t) => {
      const place = await onModels(t);
      const { lookAt, press, inDialog, read, noDialog, goOn, key, size, spend, problems } = place;
      await lookAt(TITLE);
      for (const button of ['[data-add-model]', '[data-model="0"]', '[data-rule="1"]']) {
        await press(button);
        await inDialog('');
        await lookAt(button);
        await key('Escape');
        await noDialog();
      }
      await place.choose('Try');
      await lookAt('tried');
      await goOn('#/calls', 'Calls of all projects');
      await lookAt('all');
      spend(16_400_000);
      await goOn(CALLS, 'Calls by SIA');
      await lookAt('warning');
      await size(390);
      assert.equal(await read("document.querySelector('.pick').offsetHeight >= 44"), true);
      assert.deepEqual([problems, SDC.length > 0, PROJECT.length > 0, VISION.length > 0], [[], true, true, true]);
    },
  ],
];

/** Two files for each browser, because one would need too much of the 300 seconds that a file has. */
export const runTests = (name) => browserTests(name, tests, keep);
export const runAnswerTests = (name) => browserTests(name, answerPageTests({ siteOf: site }), keep);
const keep = (tools) => {
  ({ browser, pages } = tools);
};
