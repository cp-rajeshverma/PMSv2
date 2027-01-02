// What the pages of the reviews decide without a browser, with the examples of the contract.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import {
  bodyOf,
  bothText,
  choiceOf,
  countsOf,
  isNothingWaiting,
  keptFrom,
  problemsOf,
  saidAfter,
} from '../02_code/sia/browser/values.mjs';
import { inSentence, isReview, numberText, rolesText, whyNotSent } from '../02_code/sia/browser/words.mjs';

const EXAMPLES = resolve(import.meta.dirname, '../../../02_design/10_review/02_contracts/examples');
const example = (name) => JSON.parse(readFileSync(join(EXAMPLES, `${name}.json`), 'utf8'));
const typed = (more = {}) => ({ role: undefined, person: undefined, comment: '', ...more });

test('REV-05, RULE-REV-22: the number in the navigation has mine first, and there is none when nothing waits', () => {
  assert.equal(numberText(example('readWaiting').data), '2 of 4');
  assert.equal(numberText({ run: 'RUN-003', mine: 0, all: 4 }), '0 of 4');
  assert.equal(numberText(example('readWaiting-no-run').data), '');
});

test('the menu marks "Section review" on its own pages, and "Runs" on the others', () => {
  const pages = ['', '/SDC-VISION-001/C', '/SDC-MOCKUP-001/SCR-01'];
  for (const page of pages) assert.ok(isReview(`/projects/SDC/runs/RUN-003/review${page}`), page);
  assert.ok(isReview('/projects/SDC/review'));
  for (const other of ['/projects/SDC/runs', '/projects/SDC/runs/RUN-003', '/projects/SDC/runs/RUN-003/vision/C'])
    assert.ok(!isReview(other), other);
});

test('roles are named as in a sentence', () => {
  assert.equal(rolesText(['Product owner']), 'Product owner');
  assert.equal(rolesText(['Product owner', 'Experience designer']), 'Product owner and experience designer');
  assert.deepEqual(['QA', 'DBA', 'Module SME', 'Dev lead'].map(inSentence), ['QA', 'DBA', 'module SME', 'dev lead']);
});

test('BR-REV-01, RULE-REV-02: why a chunk cannot be sent: first what is not saved, then what the server says', () => {
  const draft = example('readChunkReview-draft');
  assert.equal(whyNotSent(draft, {}), undefined);
  assert.equal(whyNotSent(draft, { isUnsaved: true }), 'Save the text first.');
  const isOther = 'Somebody saved another text meanwhile. Load the page again to see it.';
  assert.equal(whyNotSent(draft, { isOther: true }), isOther); // RULE-REV-11
  const no = (why, checks = draft.data.checks) => ({
    data: { ...draft.data, checks },
    can: { ...draft.can, send: { ok: false, why } },
  });
  // The role or the run: saving would not help.
  assert.equal(whyNotSent(no('You only read.'), { isUnsaved: true }), 'You only read.');
  assert.equal(whyNotSent(no('You only read.'), { isOther: true }), 'You only read.');
  // A check that fails now says nothing about a text that is not saved yet.
  const fails = no('Section 9 is missing.', [{ result: 'blocking', text: 'Section 9 is missing.' }]);
  assert.equal(whyNotSent(fails, { isUnsaved: true }), 'Save the text first.');
  assert.equal(whyNotSent(fails, {}), 'Section 9 is missing.');
});

test('RULE-REV-06, RULE-REV-07, RULE-REV-14: the form begins with my own role, and then with one that has not decided', () => {
  const { roles } = example('readChunkReview').data;
  assert.deepEqual(choiceOf(roles, typed()), { role: roles[0], hasDecided: false, person: '' });
  const two = example('reviewChunk-first-role').data.roles; // the product owner has decided, and is the person who asks
  const begin = choiceOf(two, typed());
  assert.deepEqual([begin.role.role, begin.hasDecided, begin.person], ['experience_designer', false, '']);
  const own = choiceOf(two, typed({ role: 'product_owner' }));
  assert.deepEqual([own.role.role, own.hasDecided], ['product_owner', true]);
  // Who has the role is filled in, until somebody types another name, also an empty one.
  const people = [{ ...two[1], people: ['Nina Park', 'Jo Lee'] }];
  assert.equal(choiceOf(people, typed()).person, 'Nina Park');
  assert.equal(choiceOf(people, typed({ person: '' })).person, '');
  assert.equal(choiceOf(people, typed({ role: 'gone', person: 'Jo Lee' })).person, 'Jo Lee');
  // All have validated: my own one can be sent back.
  const all = example('readChunkReview-validated').data.roles;
  assert.deepEqual([choiceOf(all, typed()).role.role, choiceOf(all, typed()).hasDecided], ['product_owner', true]);
});

test('RULE-REV-07, RULE-REV-12: what is missing is said before anything is sent', () => {
  const check = (more) => problemsOf({ decision: 'validated', isMine: true, person: '', comment: '', ...more });
  assert.deepEqual(check({}), {});
  assert.deepEqual(check({ isMine: false, person: ' ' }), { decided_by: 'Name the person who decided.' });
  assert.deepEqual(check({ isMine: false, person: 'N'.repeat(61) }), {
    decided_by: 'Write a name of up to 60 characters.',
  });
  assert.deepEqual(check({ decision: 'sent_back', comment: ' \n' }), { comment: 'Say what has to change.' });
  assert.deepEqual(check({ comment: '😀'.repeat(1000) }), {});
  assert.deepEqual(check({ comment: 'x'.repeat(1001) }), { comment: 'Write a comment of up to 1,000 characters.' });
});

test('RULE-REV-11: a decision says which version and which earlier decision of the role the page showed', () => {
  const { data } = example('reviewChunk-first-role');
  const [owner, designer] = data.roles;
  assert.deepEqual(bodyOf(data, { role: owner, decision: 'sent_back', person: 'Nobody', comment: ' Not yet. ' }), {
    ...{ version: 3, role: 'product_owner', seen: 4, decision: 'sent_back', comment: 'Not yet.', decided_by: '' },
  });
  assert.deepEqual(bodyOf(data, { role: designer, decision: 'validated', person: ' Nina Park ', comment: '' }), {
    ...{ version: 3, role: 'experience_designer', seen: null, decision: 'validated', comment: '' },
    decided_by: 'Nina Park',
  });
});

test('BR-REV-02: the message after a decision says who is left', () => {
  assert.equal(
    saidAfter(example('reviewChunk-first-role').data, 'validated', 'product_owner'),
    'Validated. Experience designer still has to decide.',
  );
  assert.equal(
    saidAfter(example('reviewChunk').data, 'validated', 'experience_designer'),
    'Mockups chunk SCR-01 is validated.',
  );
  assert.match(saidAfter(example('reviewChunk-sent-back').data, 'sent_back', 'product_owner'), /^Sent back\. /);
  // RULE-REV-11, RULE-REV-17: the first answer was lost, and when the same is sent again the chunk is another one.
  const late = 'Your decision was saved. The chunk was changed since, so it does not count any more.';
  for (const [name, decision] of [
    ['readChunkReview-draft', 'validated'],
    ['reviewChunk-sent-back', 'validated'],
    ['readChunkReview', 'validated'], // sent once more, and nobody has decided yet
    ['readChunkReview-draft', 'sent_back'],
    ['readChunkReview', 'sent_back'],
  ])
    assert.equal(saidAfter(example(name).data, decision, 'product_owner'), late, name);
});

test('BR-REV-08: the figures count reviews and requirements together, and say how many of each', () => {
  const { data } = example('readSectionReview');
  assert.deepEqual(countsOf(data), { mine: 2, all: 4 });
  assert.equal(bothText(1, 1), '1 review, 1 requirement to confirm');
  assert.equal(bothText(0, 2), '0 reviews, 2 requirements to confirm');
  assert.equal(isNothingWaiting(data), false);
  assert.equal(isNothingWaiting(example('readSectionReview-empty').data), true);
});

test('S11-6: what the browser kept is used only when this page can read it', () => {
  const kept = { role: 'qa', person: 'Nina', comment: 'Too long' };
  assert.deepEqual(keptFrom(kept), kept);
  assert.deepEqual(keptFrom({ comment: 'x' }), typed({ comment: 'x' }));
  for (const wrong of [undefined, null, 'x', {}, { comment: 7 }]) assert.deepEqual(keptFrom(wrong), typed());
});
