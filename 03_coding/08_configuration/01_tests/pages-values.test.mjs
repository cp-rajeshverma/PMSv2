// What the pages of packs and templates do with plain values, without a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { STAGES as OF_SERVER } from '../../00_foundation/02_code/packages/stages.mjs';
import {
  continued,
  differences,
  goOn,
  hasChanged,
  isKept,
  isNewer,
  isOutdated,
  ruleFrom,
  sizeText,
  stateOf,
  suggestedText,
  withoutRule,
  withRule,
  wrongFile,
  wrongInRule,
} from '../02_code/sia/browser/pack-values.mjs';
import { differentParts, mergedParts, revisionAfter } from '../02_code/sia/browser/parts.mjs';
import { STAGES } from '../02_code/sia/browser/stage-names.mjs';
import {
  merged as mergedTemplate,
  partOf,
  partOfPrompt,
  partsToTry,
  promptsOf,
  shortText,
  differences as templateDifferences,
  withPart,
} from '../02_code/sia/browser/template-values.mjs';

const rule = (id, more = {}) => ({ id, title: `Title ${id}`, text: 'x', stages: [2, 3], artifacts: ['brd'], ...more });
const pack = (more = {}) => ({
  ...{ short_name: 'DPDP', name: 'DPDP Act', standard: 'The Act', scope: 'India', reason: 'Personal data' },
  ...{ for_any_project: false, domains: [], data_types: ['personal'], regions: ['in'] },
  rules: [rule('DPDP-01'), rule('DPDP-02')],
  ...more,
});
const CHOICES = {
  domains: [{ id: 'it', name: 'Information Technology' }],
  data_types: [
    { id: 'personal', name: 'Personal data' },
    { id: 'health', name: 'Health data' },
  ],
  regions: [
    { id: 'in', name: 'India' },
    { id: 'eu', name: 'European Union' },
  ],
};
const answer = (more = {}) => ({ revision: 'r0.1', content: pack(), draft: null, ...more });
const draftOf = (content, more = {}) => ({ version: 3, begun_from: 'r0.1', content, ...more });

test('S11-2, RULE-CFG-15: the names of the stages are those of the server', () => {
  assert.deepEqual(STAGES, OF_SERVER);
});

test('RULE-CFG-44, AD-9: what a person did not change is taken over, and what the person changed stays', () => {
  const part = (key, value) => ({ key, label: key, value });
  const base = [part('a', 1), part('b', 1), part('c', 1), part('d', 1), part('e', 1)];
  const mine = [part('a', 2), part('b', 1), part('d', 2), part('e', 1), part('new', 5)]; // c was removed
  const now = [part('a', 3), part('b', 3), part('c', 1), part('other', 9)]; // d and e were removed
  const values = mergedParts({ base, mine, now }).map(({ key, value }) => [key, value]);
  assert.deepEqual(values, [
    ['a', 2],
    ['b', 3],
    ['other', 9],
    ['d', 2],
    ['new', 5],
  ]);
  const textOf = ({ value }) => String(value);
  assert.deepEqual(differentParts({ base, mine, now }, textOf), [
    { label: 'a', mine: '2', now: '3' },
    { label: 'd', mine: '2', now: 'Not there' },
  ]);
  assert.equal(differentParts({ mine, now }, textOf).length, 7);
});

test('RULE-CFG-44: a person begins with the draft when there is one, and is told when it is another one now', () => {
  const first = stateOf(answer());
  assert.deepEqual([first.seen, first.begun_from, hasChanged(first), isKept(first)], [null, 'r0.1', false, true]);
  const typed = { ...first, content: pack({ name: 'Mine' }) };
  assert.equal(hasChanged(typed), true);
  assert.equal(isOutdated(typed, answer()), false);
  const other = answer({ draft: draftOf(pack({ name: 'Other', scope: 'Changed' }), { version: 1 }) });
  assert.equal(isOutdated(typed, other), true);
  assert.equal(isOutdated(typed, answer({ revision: 'r0.2' })), true); // put into use, or imported
  assert.deepEqual(differences({ base: typed.base, mine: typed.content, now: other.draft.content }, CHOICES), [
    { label: 'Name', mine: 'Mine', now: 'Other' },
  ]);
  const next = continued(typed, other);
  assert.deepEqual([next.seen, next.begun_from, next.content.name, next.content.scope], [1, 'r0.1', 'Mine', 'Changed']);
  for (const wrong of [undefined, {}, { seen: 1 }, { ...first, content: { rules: 1 } }, { ...first, seen: 'x' }])
    assert.equal(isKept(wrong), false);
});

test('RULE-CFG-49: going on from a newer text keeps the changes of the draft on top of it, and is not saved yet', () => {
  const first = pack();
  const draft = draftOf(pack({ name: 'Of the draft', rules: [rule('DPDP-01', { text: 'draft' })] })); // without rule 02
  const data = answer({
    ...{ revision: 'r0.2', draft },
    content: pack({ scope: 'Of the import', rules: [rule('DPDP-01'), rule('DPDP-02'), rule('DPDP-03')] }),
  });
  assert.equal(isNewer(data), true);
  const state = goOn(first, draft.content, data);
  const { name, scope, rules } = state.content;
  assert.deepEqual([state.seen, state.begun_from, hasChanged(state)], [3, 'r0.2', true]);
  assert.deepEqual(
    [name, scope, rules.map(({ id, text }) => [id, text])],
    [
      ...['Of the draft', 'Of the import'],
      [
        ['DPDP-01', 'draft'],
        ['DPDP-03', 'x'],
      ],
    ],
  );
  assert.equal(isOutdated(state, data), false); // also after a reload
  assert.equal(isOutdated(state, { ...data, revision: 'r0.3' }), true);
  // A draft that began before anything was in use.
  assert.equal(goOn(undefined, draft.content, data).content.name, 'Of the draft');
});

test('RULE-CFG-47: a rule needs an id of the right form that no other rule has, and everything else can come later', () => {
  const typed = (id) => ({ id, title: ' T ', text: '', stages: ['3'], artifacts: [] });
  assert.deepEqual(wrongInRule(typed(' DPDP-07 '), ['DPDP-01']), {});
  for (const wrong of ['', 'dpdp-07', 'DPDP-7', 'DPDP', 'D-01'])
    assert.deepEqual(wrongInRule(typed(wrong), []), { 'rule-id': 'Enter an id like DPDP-07.' });
  assert.match(wrongInRule(typed('DPDP-01'), ['DPDP-01'])['rule-id'], /already/);
  assert.deepEqual(ruleFrom(typed(' DPDP-07 ')), { id: 'DPDP-07', title: 'T', text: '', stages: [3], artifacts: [] });
  const more = withRule(pack(), undefined, rule('DPDP-03'));
  assert.deepEqual(
    withoutRule(withRule(more, 0, rule('DPDP-09')), 1).rules.map(({ id }) => id),
    ['DPDP-09', 'DPDP-03'],
  );
});

test('RULE-CFG-48: a file is checked before it is read, and its size is never said smaller than the limit', () => {
  assert.equal(wrongFile({ name: 'a.PDF', size: 10_000_000 }), undefined);
  assert.equal(
    wrongFile({ name: 'a.pdf', size: 10_000_001 }),
    'The file was not added. It has 10.1 MB. At most 10 MB are possible.',
  );
  assert.match(wrongFile({ name: 'a.pdf.exe', size: 5 }), /ends with \.pdf/);
  assert.match(wrongFile({ name: 'a.pdf', size: 0 }), /It is empty/);
  assert.match(wrongFile({ name: `${'a'.repeat(117)}.pdf`, size: 5 }), /more than 120/);
  assert.deepEqual([999, 1500, 999_600, 1_843_200].map(sizeText), ['999 bytes', '2 KB', '1.0 MB', '1.8 MB']);
});

test('RULE-CFG-03: who gets a pack suggested, in words', () => {
  assert.equal(suggestedText(pack(), CHOICES), 'Personal data. Region India');
  assert.equal(
    suggestedText(pack({ domains: ['it'], data_types: ['health', 'gone'], regions: ['in', 'eu'] }), CHOICES),
    'Health data, gone. Information Technology. Regions India, European Union',
  );
  assert.match(suggestedText(pack({ for_any_project: true }), CHOICES), /^Nobody\. /);
  assert.equal(suggestedText(pack({ data_types: [], regions: [] }), CHOICES), 'Nobody yet');
});

const TEMPLATE = {
  questions: [
    { id: 'Q01', text: 'What?', example: 'A shop' },
    { id: 'Q02', text: 'Why?', example: 'Less paper' },
  ],
  chunks: [{ code: 'A', instructions: 'Be brief.', text: '## 1. Purpose' }],
  ...{ missing: 'Ask', draft: 'Write' },
};

test('RULE-CFG-47, BR-CFG-20: one text of a template changes, and everything else goes back to the server as it came', () => {
  const next = withPart(TEMPLATE, 'question Q02', { text: 'Why now?' });
  assert.deepEqual(next, {
    ...TEMPLATE,
    questions: [TEMPLATE.questions[0], { id: 'Q02', text: 'Why now?', example: 'Less paper' }],
  });
  assert.equal(withPart(TEMPLATE, 'prompt draft', { prompt: 'New' }).draft, 'New');
  assert.equal(withPart(TEMPLATE, 'chunk A', { instructions: 'Long.' }).chunks[0].text, '## 1. Purpose');
  assert.deepEqual(withPart(TEMPLATE, 'chunk Z', { text: 'x' }), TEMPLATE);
  assert.deepEqual([partOf(TEMPLATE, 'chunk A').label, partOf(TEMPLATE, 'chunk Z')], ['Chunk A', undefined]);
  assert.deepEqual(templateDifferences({ mine: next, now: TEMPLATE }), [
    {
      label: 'Question Q02',
      ...{ mine: 'Text: Why now?\n\nExample: Less paper', now: 'Text: Why?\n\nExample: Less paper' },
    },
  ]);
});

test('RULE-CFG-47, RULE-CFG-49: a draft goes on from a newer template with the questions and chunks of that one', () => {
  const mine = withPart(TEMPLATE, 'prompt draft', { prompt: 'Mine' });
  const now = {
    ...withPart(TEMPLATE, 'chunk A', { instructions: 'Imported.' }),
    questions: [TEMPLATE.questions[0], { id: 'Q03', text: 'Who?', example: 'All' }],
  };
  const changed = withPart(mine, 'question Q02', { text: 'Gone by now' });
  const next = mergedTemplate({ base: TEMPLATE, mine: changed, now });
  assert.deepEqual(next, { ...now, draft: 'Mine' });
});

test('RULE-CFG-47, DIS-02: a template without chunks, questions and a prompt for what is missing keeps it that way', () => {
  const list = { questions: [], chunks: [], missing: null, draft: 'Translate' };
  const mine = withPart(list, 'prompt draft', { prompt: 'Translate all' });
  assert.deepEqual(mine, { ...list, draft: 'Translate all' });
  assert.deepEqual(
    [partOf(list, 'prompt missing'), partOf(list, 'prompt draft').value.prompt],
    [undefined, 'Translate'],
  );
  assert.deepEqual(templateDifferences({ mine, now: list }), [
    { label: 'Prompt for a draft', mine: 'Translate all', now: 'Translate' },
  ]);
  assert.deepEqual(mergedTemplate({ base: list, mine, now: { ...list, draft: 'Imported' } }), mine);
});

test('S11-2: revisions go up by one, and a table shows the first words', () => {
  assert.deepEqual([revisionAfter(null), revisionAfter('r0.1'), revisionAfter('r0.19')], ['r0.1', 'r0.2', 'r0.20']);
  assert.deepEqual([shortText('a\n b'), shortText('abcdef', 3)], ['a b', 'abc…']);
});

test('RULE-CFG-50: every prompt of a template can be tried, and the one that stands for all journeys or screens needs one of them', () => {
  const DESIGN = resolve(import.meta.dirname, '../../../02_design');
  const example = (capability, name) =>
    JSON.parse(readFileSync(resolve(DESIGN, capability, '02_contracts/examples', `${name}.json`), 'utf8'));
  /** As soon as somebody has changed it: only a draft can be tried. */
  const draftOfTemplate = (name) => {
    const { data } = example('08_configuration', name);
    return { ...data, draft: { content: data.content } };
  };
  const journeys = draftOfTemplate('readTemplate-journeys');
  assert.deepEqual(promptsOf(journeys), [
    { id: 'PLAN', name: 'Chunk PLAN, Journeys and screens' },
    { id: 'JOURNEY', name: 'One journey' },
  ]);
  assert.deepEqual(
    ['PLAN', 'JOURNEY', ''].map((prompt) => partOfPrompt(journeys, prompt)),
    [null, 'journey', null],
  );
  const mockups = draftOfTemplate('readTemplate-mockups');
  assert.deepEqual(promptsOf(mockups), [{ id: 'SCREEN', name: 'One screen' }]);
  assert.equal(partOfPrompt(mockups, 'SCREEN'), 'screen');
  const vision = draftOfTemplate('readTemplate');
  assert.ok(promptsOf(vision).some(({ id }) => id === 'missing'));
  assert.ok(promptsOf(vision).every(({ id }) => partOfPrompt(vision, id) === null));
  assert.deepEqual(
    promptsOf(draftOfTemplate('readTemplate-expectations')).map(({ id }) => id),
    ['next'],
  );
  const answer = example('09_discovery', 'readJourneys');
  assert.deepEqual(partsToTry('journey', answer), {
    list: [
      { id: 'UJ-01', name: 'UJ-01, Apply for leave' },
      { id: 'UJ-02', name: 'UJ-02, Decide about a request' },
    ],
    hint: undefined,
  });
  assert.deepEqual(partsToTry('screen', answer).list[1], { id: 'SCR-02', name: 'SCR-02, New request' });
  const nothing = { data: { ...answer.data, journeys: [], screens: [] } };
  assert.match(partsToTry('screen', nothing).hint, /^This run has no plan with a screen yet\./);
  const none = partsToTry('journey', nothing);
  assert.deepEqual(none.list, []);
  assert.match(none.hint, /^This run has no plan with a journey yet\./);
});
