// The pages of templates in a real browser, with the real modules of SIA. One file for each browser uses it. Stored answers take
// the place of a model (S09-7).
import assert from 'node:assert/strict';
import { browserTests } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { answerWith, TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { said } from './models-site.mjs';
import { COLLEAGUE, siteOf, TEMPLATES, VISION_TEMPLATE, VISION_TITLE } from './packs-site.mjs';

const { rajesh, elena } = PEOPLE;
let browser;
let pages;
const site = (t, given) => siteOf(t, { browser, pages, part: VISION_TEMPLATE, title: VISION_TITLE, ...given });
const instructionsOf = (content, code) => content.chunks.find((one) => one.code === code);
/** The plan of a run with one confirmed requirement. */
const PLAN = `## 1. Journeys

| Id | Journey | Who | Requirements | Screens |
| --- | --- | --- | --- | --- |
| UJ-01 | Ask for something | PER-01 | NT-0001 | SCR-01 |

## 2. Screens

| Id | Screen | What it is for |
| --- | --- | --- |
| SCR-01 | One request | Ask for something |

## 3. Requirements without a journey

| Requirement | Why |
| --- | --- |
`;
/** A draft without a mistake. */
const drafted = (content) => {
  instructionsOf(content, 'B').instructions = 'Give each goal an id, and be brief.';
};

/** The ways of a person on the page of a template. */
const changing = (place) => {
  const { press, inDialog, type, confirm, until, noDialog, said: heard, forget, text } = place;
  return {
    /** Opens one text, types into a field, and saves. */
    async change(part, title, name, words) {
      await forget();
      await press(`[data-part="${part}"]`);
      await inDialog(title);
      await type(name, words);
      await confirm();
      await heard('Draft saved. Nobody uses it yet.');
      await noDialog();
      await until(`document.activeElement.dataset.part === '${part}'`);
    },
    why: () => text('#why'),
    inDialogNotice: () => until("document.querySelector('dialog .note') !== null"),
  };
};
/** Chooses OCP with its run and a prompt, and makes the prompt. */
const makePrompt = async ({ select, until, choose }, prompt = 'B') => {
  await select('trial-project', 'OCP');
  await until("document.querySelector('#trial-run option[value=RUN-001]') !== null");
  await select('trial-run', 'RUN-001');
  await select('trial-prompt', prompt);
  await choose('Make the prompt');
  await until("document.querySelector('[data-trial] h3') === document.activeElement");
};
const isChecked = ({ until }) => until("document.activeElement.id === 'trial-check'");

const tests = [
  [
    'BR-CFG-20, S11-4: a project admin reads every text and changes nothing, and who has another role reads whose area it is',
    async (t) => {
      const place = await site(t, { id: rajesh, part: TEMPLATES, title: 'Templates' });
      const { texts, text, has, press, inDialog, read, confirm, noDialog, menu, goOn, problems, titled, ready } = place;
      assert.ok((await menu()).includes('Templates'));
      assert.deepEqual(await texts('th'), ['Template', 'Stage', 'Chunks', 'Questions', 'Revision']);
      assert.match((await texts('[data-template=vision]'))[0], /^Vision ?0 Initiation & Governance ?5 ?20 ?r0\.1$/);
      await read("document.querySelector('[data-template=vision] a').click()");
      await titled(VISION_TITLE);
      await ready();
      assert.equal(await text('.side [aria-current] .t'), 'Templates');
      for (const one of ['[data-use]', '[data-discard]', '[data-card=trial]', '[data-save]'])
        assert.equal(await has(one), false, one);
      assert.equal((await texts('[data-card=chunks] tbody tr')).length, 5);
      assert.match(await text('[data-part="chunk B"]'), /^Read chunk B$/);
      await press('[data-part="chunk B"]');
      await inDialog('Chunk B');
      assert.deepEqual(await read("[...document.querySelectorAll('dialog textarea')].map((one) => one.readOnly)"), [
        true,
        true,
      ]);
      assert.match(await read("document.querySelector('dialog [name=text]').value"), /^## 5\. Objectives/);
      assert.deepEqual(await texts('dialog button'), ['Close']);
      await confirm();
      await noDialog();
      const other = await site(t, { id: elena, part: TEMPLATES, title: 'Templates' });
      assert.ok(!(await other.menu()).includes('Templates'));
      assert.match(await other.text('.state'), /^This area is for project admins and platform admins/);
      await goOn(`${TEMPLATES}/not-there`, 'This template does not exist');
      assert.deepEqual([place.others(404), other.others(403), problems.length > 0], [[], [], true]);
    },
  ],
  [
    'BR-CFG-20, BR-CFG-21, RULE-CFG-44, RULE-CFG-45, RULE-CFG-47: a chunk, a prompt and a question go into one draft, mistakes are named, and it is put into use',
    async (t) => {
      const place = await site(t);
      const { text, texts, isOff, mistakes, press, inDialog, type, confirm, noDialog, said: heard, read } = place;
      const { templateNow, until, has, key, problems } = place;
      const { change, why } = changing(place);
      const before = (await templateNow()).content;
      assert.deepEqual([await isOff('[data-use]'), await why()], [true, 'Nothing has changed.']);
      assert.equal(await has('[data-no-trial]'), true);
      await change('chunk B', 'Chunk B', 'instructions', 'Be very brief.');
      assert.match(await text('[data-waiting]'), /^A change is waiting\. Meera Shah saved it today/);
      await read("document.querySelector('[data-card=questions] details').open = true");
      await change('question Q01', 'Question Q01', 'text', 'What do you want to build, in one sentence?');
      assert.match((await texts('[data-card=questions] tbody tr'))[0], /^Q01 ?What do you want to build, in one/);
      await change('prompt draft', 'Prompt for a draft', 'prompt', `${before.draft}\n{{ANSWER}}`);
      assert.match((await mistakes()).join('\n'), /Prompt for a draft: .*\{\{ANSWER\}\}/);
      assert.deepEqual([await isOff('[data-use]'), await why()], [true, 'Correct 1 mistake first.']);
      assert.equal(await text('[data-no-trial]'), 'Correct the mistakes in the draft first.');
      await change('prompt draft', 'Prompt for a draft', 'prompt', `${before.draft}\nBe exact.`);
      const text_ = instructionsOf(before, 'B').text;
      await change('chunk B', 'Chunk B', 'text', text_.replace('## 6.', '## 9.'));
      assert.match((await mistakes()).join('\n'), /Chunk B: /);
      await change('chunk B', 'Chunk B', 'text', text_);
      assert.deepEqual([await mistakes(), await why()], [[], 'The draft was not tried yet. Nobody uses it.']);
      await press('[data-use]');
      await inDialog('Put Vision r0.2 into use?');
      assert.match(await text('[data-not-tried]'), /^This draft was not tried\./);
      await confirm();
      await until("document.querySelector('#reason-hint').className === 'fail'");
      await type('reason', 'Shorter drafts');
      await confirm();
      await heard('Vision r0.2 is in use.');
      await noDialog();
      const { content, draft, revision } = await templateNow();
      assert.deepEqual([revision, draft, await text('.head .mono')], ['r0.2', null, 'r0.2']);
      assert.deepEqual(
        [instructionsOf(content, 'B'), content.draft],
        [{ code: 'B', instructions: 'Be very brief.', text: text_ }, `${before.draft}\nBe exact.`],
      );
      assert.equal(content.questions[0].text, 'What do you want to build, in one sentence?');
      await read("document.querySelector('[data-card=revisions] details').open = true");
      await press('[data-revision="r0.1"]');
      await until("document.querySelector('[data-earlier]') !== null");
      assert.equal(await has('[data-use]:not(:disabled)'), false);
      await press('[data-part="chunk B"]');
      await inDialog('Chunk B');
      assert.equal(
        await read("document.querySelector('dialog [name=instructions]').value"),
        instructionsOf(before, 'B').instructions,
      );
      await key('Escape');
      await noDialog();
      await place.choose('Show the one in use');
      await until("document.querySelector('[data-earlier]') === null");
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-44, AD-9: after somebody else saved, the dialog keeps the typed text, shows that of the colleague, and goes on from there',
    async (t) => {
      const place = await site(t);
      const { press, inDialog, type, saveTemplate, confirm, text, read, templateNow, noDialog, said: heard } = place;
      const { change, inDialogNotice } = changing(place);
      await press('[data-part="chunk B"]');
      await inDialog('Chunk B');
      await type('instructions', 'Mine');
      await saveTemplate((content) => {
        instructionsOf(content, 'B').instructions = 'Of the colleague';
        instructionsOf(content, 'C').instructions = 'Also of the colleague';
      });
      await confirm();
      await inDialogNotice();
      assert.match(
        await text('dialog .note'),
        new RegExp(`^${COLLEAGUE} changed this in the meantime.*This text is different now, see below\\.`),
      );
      assert.deepEqual(
        await read(
          "['instructions', 'now-instructions'].map((name) => document.querySelector(`[name=${name}]`).value)",
        ),
        ['Mine', 'Of the colleague'],
      );
      assert.equal(await place.has('[name=now-text]'), false);
      await confirm();
      await heard('Draft saved.');
      await noDialog();
      const { content } = (await templateNow()).draft;
      assert.deepEqual(
        ['B', 'C'].map((code) => instructionsOf(content, code).instructions),
        ['Mine', 'Also of the colleague'],
      );
      // Another text was changed: nothing stands below, and the next save takes it over.
      await press('[data-part="prompt draft"]');
      await inDialog('Prompt for a draft');
      await type('prompt', `${content.draft}\nMine.`);
      await saveTemplate(({ chunks }) => {
        chunks[0].instructions = 'A third one';
      });
      await confirm();
      await inDialogNotice();
      assert.match(await text('dialog .note'), /This text is still the same\./);
      await confirm();
      await noDialog();
      const last = (await templateNow()).draft.content;
      assert.deepEqual([last.chunks[0].instructions, last.draft.endsWith('\nMine.')], ['A third one', true]);
      // The colleague puts it into use meanwhile.
      await place.useTemplate();
      await press('[data-part="chunk A"]');
      await inDialog('Chunk A');
      await type('instructions', 'After that');
      await confirm();
      await inDialogNotice();
      await confirm();
      await noDialog();
      const { revision, draft } = await templateNow();
      assert.deepEqual([revision, draft.begun_from], ['r0.2', 'r0.2']);
      await change('chunk A', 'Chunk A', 'instructions', 'Once more');
      assert.deepEqual(place.others(409), []);
    },
  ],
  [
    'S11-6: a text that could not be saved stays in the dialog, and comes back after a reload until it is saved or discarded',
    async (t) => {
      const place = await site(t);
      const { press, inDialog, type, rule, confirm, text, reload, read, noDialog, said: heard, has, key } = place;
      const { inDialogNotice } = changing(place);
      await press('[data-part="chunk B"]');
      await inDialog('Chunk B');
      await type('instructions', 'Typed for an hour');
      await rule('fail', 'PUT', '/templates/vision/draft');
      await confirm();
      await inDialogNotice();
      assert.match(await text('dialog .note'), /Your text is still here\.$/);
      await reload(VISION_TITLE);
      assert.match(await text('[data-back]'), /^What you changed in Chunk B today, \d\d:\d\d is back\./);
      await press('[data-go-on]');
      await inDialog('Chunk B');
      assert.equal(await read("document.querySelector('[name=instructions]').value"), 'Typed for an hour');
      await confirm();
      await heard('Draft saved.');
      await noDialog();
      assert.equal(await has('[data-back]'), false);
      await press('[data-part="chunk A"]');
      await inDialog('Chunk A');
      await type('instructions', 'Not wanted');
      await key('Escape');
      await noDialog();
      await reload(VISION_TITLE);
      assert.equal(await has('[data-back]'), false);
      await press('[data-part="chunk A"]');
      await inDialog('Chunk A');
      await type('instructions', 'Not wanted');
      await reload(VISION_TITLE);
      await press('[data-undo]');
      assert.equal(await has('[data-back]'), false);
      assert.equal(await read("localStorage.getItem('texts')"), '[]');
      assert.deepEqual(place.problems, []);
    },
  ],
  [
    'RULE-CFG-44, AD-9: a text that comes back after a reload shows what a colleague has saved there meanwhile',
    async (t) => {
      const place = await site(t);
      const { press, inDialog, type, reload, read, has, confirm, said: heard, noDialog, text, saveTemplate } = place;
      await press('[data-part="chunk B"]');
      await inDialog('Chunk B');
      await type('instructions', 'Typed for an hour');
      await saveTemplate((content) => {
        instructionsOf(content, 'B').instructions = 'Of the colleague';
      });
      await reload(VISION_TITLE);
      await press('[data-go-on]');
      await inDialog('Chunk B');
      assert.equal(await read("document.querySelector('[name=instructions]').value"), 'Typed for an hour');
      assert.equal(await read("document.querySelector('[name=now-instructions]').value"), 'Of the colleague');
      assert.equal(await has('[name=now-text]'), false); // only what differs
      await confirm();
      await heard('Draft saved.');
      await noDialog();
      assert.match(await text('[data-card=chunks]'), /Typed for an hour/);
      assert.deepEqual(place.problems, []);
    },
  ],
  [
    'RULE-CFG-44: a draft is discarded, and the template stays as it is',
    async (t) => {
      const place = await site(t, { before: ({ saveTemplate }) => saveTemplate(drafted) });
      const { press, inDialog, takeOver, said: heard, templateNow, until, isOff, problems } = place;
      await press('[data-discard]');
      await inDialog('r0.1 stays as it is.');
      await takeOver();
      await heard('The draft is discarded.');
      await until("document.querySelector('[data-waiting]') === null");
      const { draft, revision } = await templateNow();
      assert.deepEqual([draft, revision, await isOff('[data-use]'), problems], [null, 'r0.1', true, []]);
    },
  ],
  [
    'RULE-CFG-45, RULE-CFG-49: when an import brought a newer template, both texts are shown, and going on from it keeps the draft',
    async (t) => {
      const place = await site(t, {
        async before({ saveTemplate, importNext }) {
          await saveTemplate(drafted);
          importNext(({ templates }) => {
            templates.find(({ id }) => id === 'vision').draft += '\nOf the import.';
          });
        },
      });
      const { text, texts, press, inDialog, takeOver, said: heard, has, templateNow, isOff, problems } = place;
      assert.match(await text('[data-newer]'), /^r0\.2 is in use now, and this draft began with r0\.1\./);
      assert.equal(await isOff('[data-use]'), true);
      await press('[data-both]');
      await inDialog('Both texts');
      assert.deepEqual(await texts('[data-differs] tbody th'), ['Chunk B', 'Prompt for a draft']);
      await takeOver();
      await heard('The draft goes on from r0.2.');
      assert.equal(await has('[data-newer]'), false);
      const { draft } = await templateNow();
      assert.deepEqual(
        [draft.begun_from, instructionsOf(draft.content, 'B').instructions, draft.content.draft.endsWith('import.')],
        ['r0.2', 'Give each goal an id, and be brief.', true],
      );
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-50: a draft is tried with the answers of a run by copying, its answer is checked, and nothing is saved in the run',
    async (t) => {
      const place = await site(t, {
        async before({ saveTemplate, answerOcp }) {
          await saveTemplate(drafted);
          await answerOcp();
        },
      });
      const { choose, until, wrongAt, select, text, texts, read, type, call, press, inDialog, has, key } = place;
      const { noDialog, problems } = place;
      const { why } = changing(place);
      const runNow = async () => JSON.stringify((await call('GET', '/projects/OCP/runs/RUN-001/vision')).data);
      const before = await runNow();
      await choose('Make the prompt');
      await until("document.querySelector('#trial-project-hint').className === 'fail'");
      assert.equal((await wrongAt('trial-prompt'))[1], 'Choose one.');
      await select('trial-project', 'SDC'); // it belongs to a customer
      await until("document.querySelector('#trial-run option[value=RUN-002]') !== null");
      await select('trial-run', 'RUN-002');
      await select('trial-prompt', 'B');
      await choose('Make the prompt');
      await until("document.querySelector('[data-trial-form] .note') !== null");
      await makePrompt(place);
      assert.match(await read("document.querySelector('#trial-text').value"), /Give each goal an id, and be brief\./);
      assert.match(await text('[data-trial] .tag'), /^[\d,]+ characters$/);
      await choose('Check the answer');
      await until("document.querySelector('#pasted-hint').className === 'fail'");
      await type('pasted', 'Half an answer');
      await choose('Check the answer');
      await isChecked(place);
      assert.match((await texts('[data-checked] li'))[0], /Blocking/);
      assert.equal(await why(), 'The draft was not tried yet. Nobody uses it.');
      await type('pasted', answerWith(TEXTS.B, []));
      await choose('Check the answer');
      await isChecked(place);
      assert.match((await texts('[data-checked] li')).join('\n'), /Passed/);
      assert.equal(await why(), 'The draft was tried. Nobody uses it yet.');
      assert.equal(await runNow(), before);
      await press('[data-use]');
      await inDialog('Put Vision r0.2 into use?');
      assert.equal(await has('[data-not-tried]'), false);
      await key('Escape');
      await noDialog();
      await place.goOn('#/account', 'Your account');
      await place.goOn(VISION_TEMPLATE, VISION_TITLE);
      assert.equal(await why(), 'The draft was tried. Nobody uses it yet.');
      await makePrompt(place, 'missing');
      assert.match(await read("document.querySelector('#trial-text').value"), /before a vision document is written/);
      assert.deepEqual(
        problems.filter((one) => !one.includes('status of 422')),
        [],
      );
    },
  ],
  [
    'RULE-CFG-50, GEN-03: SIA sends the prompt of a draft itself, the answer is checked at once, and the call counts for the project',
    async (t) => {
      const place = await site(t, {
        async before({ saveTemplate, answerOcp, setLimit }) {
          await saveTemplate(drafted);
          await answerOcp();
          setLimit(20, 'OCP');
        },
      });
      const { sender, byModel, press, text, texts, calls, until, has, said: heard, problems, read } = place;
      const { why } = changing(place);
      sender.plan(said(answerWith(TEXTS.B, [])));
      await makePrompt(place);
      assert.equal(await text('[data-suggested]'), 'Suggested model: Claude Opus 5.6');
      await byModel();
      assert.match(await place.receivers(), /^Model ?Claude Opus 5\.6/);
      await press('[data-send]');
      await isChecked(place);
      assert.match((await texts('[data-checked] li')).join('\n'), /Passed/);
      assert.match(await text('[data-answered]'), /^The last answer came from Claude Opus 5\.6\./);
      assert.equal(await why(), 'The draft was tried. Nobody uses it yet.');
      const [{ prompt_name: name, project_id: project }] = calls();
      assert.deepEqual([name, project], ['vision/B-trial', place.projectId('OCP')]);
      assert.match(sender.sent[0].prompt, /Give each goal an id, and be brief\./);
      await press('[data-discard-call]');
      await heard('The answer is discarded.');
      await until("document.querySelector('[data-checked]').hidden");
      assert.equal(await has('[data-answered]'), false);
      assert.equal(await read('document.activeElement.dataset.way'), 'model');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-47, RULE-CFG-50, DIS-02: a template whose answer is a list shows only what it has, and its one prompt is changed and tried',
    async (t) => {
      const place = await site(t, {
        part: `${TEMPLATES}/expectations`,
        title: 'Template: Expectations',
        async before({ answerOcp, expectInOcp }) {
          await answerOcp();
          await expectInOcp();
        },
      });
      const { texts, text, has, lookAt, select, until, choose, read, type, press, inDialog, confirm, problems } = place;
      const { change, why } = changing(place);
      for (const card of ['chunks', 'questions']) assert.equal(await has(`[data-card=${card}]`), false, card);
      assert.deepEqual(await texts('[data-card=prompts] tbody td:first-child'), ['For a draft']);
      await lookAt('a template without chunks');
      const before = await read("fetch('/api/v1/templates/expectations').then((one) => one.json())");
      const { draft } = before.data.content;
      await change('prompt draft', 'Prompt for a draft', 'prompt', draft.replace('{{VISION}}', 'The vision'));
      assert.match((await place.mistakes()).join('\n'), /Prompt for a draft: \{\{VISION\}\} is missing\./);
      await change(
        'prompt draft',
        'Prompt for a draft',
        'prompt',
        draft.replace('Invent nothing.', 'Never invent anything.'),
      );
      await select('trial-project', 'OCP');
      await until("document.querySelector('#trial-run option[value=RUN-001]') !== null");
      await select('trial-run', 'RUN-001');
      assert.deepEqual(await texts('#trial-prompt option'), ['Choose a prompt', 'What is translated next']);
      await select('trial-prompt', 'next');
      await choose('Make the prompt');
      await until("document.querySelector('[data-trial] h3') === document.activeElement");
      assert.match(
        await read("document.querySelector('#trial-text').value"),
        /Never invent anything\..*A wish of OCP/s,
      );
      await type('pasted', 'Half an answer');
      await choose('Check the answer');
      await isChecked(place);
      assert.match((await texts('[data-checked] li'))[0], /Blocking/);
      const items = [
        { expectation: 'EXP-001', understood: 'x', requirements: [{ action: 'new', kind: 'technical', text: 'x' }] },
      ];
      await type('pasted', `=== SIA ITEMS ===\n${JSON.stringify(items)}\n=== SIA QUESTIONS ===\n[]\n=== SIA END ===`);
      await choose('Check the answer');
      await until("document.querySelector('[data-checked]').textContent.includes('Passed')");
      assert.equal(await why(), 'The draft was tried. Nobody uses it yet.');
      await press('[data-use]');
      await inDialog('Put Expectations r0.2 into use?');
      await type('reason', 'Shorter');
      await confirm();
      await until("document.querySelector('.head .mono').textContent === 'r0.2'");
      assert.equal(await text('#why'), 'Nothing has changed.');
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-50, DIS-07: the template of the journeys is tried with the plan or with one journey of the chosen run, and a run without a plan says so',
    async (t) => {
      const place = await site(t, {
        part: `${TEMPLATES}/journeys`,
        title: 'Template: Journeys and screens',
        async before({ answerOcp, expectInOcp, agreeInOcp, savedDraft }) {
          await answerOcp();
          await expectInOcp();
          await agreeInOcp();
          await savedDraft('/templates/journeys', (content) => {
            instructionsOf(content, 'PLAN').instructions += ' Tried for the plan.';
            instructionsOf(content, 'JOURNEY').instructions += ' Tried for a journey.';
          });
        },
      });
      const { texts, text, has, select, until, choose, read, type, wrongAt, lookAt, call } = place;
      const { planInOcp, isFocused, problems } = place;
      const promptText = () => read("document.querySelector('#trial-text').value");
      const isMade = () => until("document.querySelector('[data-trial] h3') === document.activeElement");
      await makePrompt(place, 'PLAN');
      assert.deepEqual(await texts('#trial-prompt option'), [
        'Choose a prompt',
        'Chunk PLAN, Journeys and screens',
        'One journey',
      ]);
      assert.match(await promptText(), /Tried for the plan\..*A wish of OCP\./s);
      assert.equal(await has('#trial-part'), false);
      await select('trial-prompt', 'JOURNEY');
      await until("document.querySelector('#trial-part') !== null");
      await isFocused('#trial-prompt');
      assert.match(await text('#trial-part-hint'), /^This run has no plan with a journey yet\./);
      await choose('Make the prompt');
      await until("document.querySelector('#trial-part-hint').className === 'fail'");
      assert.equal((await wrongAt('trial-part'))[1], 'Choose one.');

      await planInOcp(PLAN);
      await select('trial-run', '');
      await until("document.querySelector('#trial-part-hint').textContent === 'First choose a run.'");
      await select('trial-run', 'RUN-001');
      await until("document.querySelectorAll('#trial-part option').length === 2");
      assert.deepEqual(await texts('#trial-part option'), ['Choose a journey', 'UJ-01, Ask for something']);
      await select('trial-part', 'UJ-01');
      await lookAt('trying one journey');
      await choose('Make the prompt');
      await isMade();
      assert.match(await promptText(), /Tried for a journey\./);
      assert.match(await promptText(), /UJ-01/);
      await type('pasted', 'Half an answer');
      await choose('Check the answer');
      await isChecked(place);
      assert.match((await texts('[data-checked] li'))[0], /Blocking/);
      // Nothing is saved in the run.
      const { data } = await call('GET', '/projects/OCP/runs/RUN-001/journeys/UJ-01');
      assert.deepEqual([data.text, data.status], [null, 'not_started']);
      assert.deepEqual(problems, []);
    },
  ],
  [
    'RULE-CFG-50, DIS-08: the template of the mockups is tried with one screen of the chosen run, and says which journey comes first',
    async (t) => {
      const place = await site(t, {
        part: `${TEMPLATES}/mockups`,
        title: 'Template: Mockups',
        async before({ answerOcp, expectInOcp, agreeInOcp, planInOcp, savedDraft }) {
          await answerOcp();
          await expectInOcp();
          await agreeInOcp();
          await planInOcp(PLAN);
          await savedDraft('/templates/mockups', (content) => {
            instructionsOf(content, 'SCREEN').instructions += ' Tried for a screen.';
          });
        },
      });
      const { texts, text, select, until, choose, lookAt, problems } = place;
      await until("document.querySelector('#trial-project') !== null");
      await select('trial-project', 'OCP');
      await until("document.querySelector('#trial-run option[value=RUN-001]') !== null");
      await select('trial-run', 'RUN-001');
      await select('trial-prompt', 'SCREEN');
      await until("document.querySelectorAll('#trial-part option').length > 1");
      assert.deepEqual((await texts('#trial-part option')).slice(0, 2), ['Choose a screen', 'SCR-01, One request']);
      await select('trial-part', 'SCR-01');
      await lookAt('trying one screen');
      await choose('Make the prompt');
      await until("document.querySelector('[data-trial-form] [data-notice]').textContent !== ''");
      assert.match(await text('[data-trial-form] [data-notice]'), /^UJ-01 describes SCR-01 and has no text yet\./);
      assert.ok(
        problems.every((one) => one.includes('status of 422')),
        problems.join(),
      );
    },
  ],
  [
    'RULE-CFG-50, RULE-CFG-44: when a colleague changes the draft during a trial, the page is read again and says so',
    async (t) => {
      const place = await site(t, {
        async before({ saveTemplate, answerOcp }) {
          await saveTemplate(drafted);
          await answerOcp();
        },
      });
      const { saveTemplate, type, choose, until, text, has } = place;
      await makePrompt(place);
      await saveTemplate(({ chunks }) => {
        chunks[0].instructions = 'Changed during the trial';
      });
      await type('pasted', answerWith(TEXTS.B, []));
      await choose('Check the answer');
      await until("document.querySelector('[data-problem]') !== null");
      assert.match(await text('[data-problem]'), new RegExp(`^${COLLEAGUE} changed this`));
      assert.match(await text('[data-card=chunks]'), /Changed during the trial/);
      assert.equal(await has('[data-trial] h3'), false);
      assert.deepEqual(place.others(409), []);
    },
  ],
  [
    'S09-6: contrast, width and names of the fields, wide and on a phone, in light and dark',
    async (t) => {
      const place = await site(t, {
        async before({ saveTemplate, answerOcp }) {
          await saveTemplate(drafted);
          await answerOcp();
        },
      });
      const { lookAt, press, inDialog, key, noDialog, goOn, read, problems } = place;
      await read("for (const one of document.querySelectorAll('details')) one.open = true");
      await lookAt('template');
      for (const part of ['chunk D', 'prompt draft', 'question Q01']) {
        await press(`[data-part="${part}"]`);
        await inDialog('Save draft');
        await lookAt(part);
        await key('Escape');
        await noDialog();
      }
      await press('[data-use]');
      await inDialog('into use?');
      await lookAt('use');
      await key('Escape');
      await noDialog();
      await makePrompt(place);
      await lookAt('trial');
      await goOn(TEMPLATES, 'Templates');
      await lookAt('list');
      assert.deepEqual(problems, []);
    },
  ],
];

export const runTests = (name) =>
  browserTests(name, tests, (tools) => {
    ({ browser, pages } = tools);
  });
