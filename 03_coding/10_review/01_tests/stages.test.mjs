// What the stages bring: who decides, the checks of a saved text, and the requirements to confirm.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { business, item, technical } from '../../09_discovery/01_tests/place.mjs';
import { elena, MOCKUPS, paul, rajesh, reviewsOf, tom } from './place.mjs';

test('RULE-REV-04: vision, plan and journeys need the product owner, and a mockup the experience designer too', async (t) => {
  const { vision, discovery } = await reviewsOf(t, { hasMockup: false });
  const [po, xd] = ['product_owner', 'experience_designer'];
  const stages = [vision.forReview, discovery.journeysForReview, discovery.mockupsForReview];
  assert.deepEqual(
    stages.map(({ type, rolesOf }) => [type, rolesOf('A')]),
    [
      ['vision', [po]],
      ['journeys', [po]],
      ['mockups', [po, xd]],
    ],
  );
});

test('RULE-REV-13: the checks of a review are those that the page of the stage shows for the saved text', async (t) => {
  const { one, check, madeBy, checkMockup, madeForMockup, checks, good200, runs } = await reviewsOf(t);
  const savedOf = (document, chunk) => runs.readChunk('SDC', 'RUN-001', document, chunk).text;
  const ofVision = await checks('C', savedOf('SDC-VISION-001', 'C'));
  assert.deepEqual((await one('C')).data.checks, ofVision.checks);
  for (const chunk of ['PLAN', 'UJ-01', 'UJ-02']) {
    const given = { kind: 'text', content: savedOf('SDC-UXJ-001', chunk), made_from: await madeBy(chunk) };
    assert.deepEqual((await one(chunk)).data.checks, (await good200(check(chunk, given))).data.checks, chunk);
  }
  const given = { kind: 'text', content: savedOf(MOCKUPS, 'SCR-02'), made_from: await madeForMockup('SCR-02') };
  assert.deepEqual((await one('SCR-02')).data.checks, (await good200(checkMockup('SCR-02', given))).data.checks);
});

test('BR-REV-04: what changed since the text was made is a warning, and stops nothing', async (t) => {
  const { one, sent, saveAgain, answers } = await reviewsOf(t, { hasMockup: false });
  await answers('UJ-01', [{ question: 'How?', answer: 'Fast' }]);
  const { data, can } = await one('UJ-01');
  assert.ok(data.checks.every(({ result }) => result !== 'blocking'));
  assert.ok(
    data.checks.some(
      ({ result, text }) =>
        result === 'warning' && /answers about UJ-01 changed since the prompt of this text was made/.test(text),
    ),
  );
  assert.deepEqual(can.send, { ok: true });
  await saveAgain('C');
  await sent('UJ-01');
});

test('RULE-REV-22: the requirements to confirm, each once, those of this person first, and at most 20 in the list', async (t) => {
  const { discovery, person, say, translate, yes, answer, good, started } = await reviewsOf(t, { hasMockup: false });
  const waiting = (by) => discovery.waitingOf(person(by), 'SDC', 'RUN-001');
  assert.deepEqual(waiting(elena), { mine: 0, all: 0, first: [] });
  const [first, second] = await say(['Many', 'More']);
  const many = Array.from({ length: 19 }, (_, index) => business(`Requirement ${index}.`));
  await translate([
    item(first, [business('A new one.', { belongs_to: 'new' }), ...many]),
    item(second, [business('One more.'), technical('With folders.')]),
  ]);
  const [ofOwner, ofMember, ofReader] = [elena, tom, paul].map(waiting);
  assert.deepEqual(
    [ofOwner, ofMember, ofReader].map(({ mine, all }) => [mine, all]),
    [
      [22, 22],
      [21, 22],
      [0, 22],
    ],
  );
  assert.equal(ofMember.first.length, 20);
  assert.ok(ofMember.first.every(({ is_mine, is_new_feature }) => is_mine && !is_new_feature));
  assert.deepEqual(ofOwner.first[0], { id: 'NT-0003', text: 'A new one.', is_new_feature: true, is_mine: true });
  await yes(first);
  await yes(second);
  assert.deepEqual([waiting(rajesh).mine, waiting(rajesh).all], [0, 1]); // only the new feature is left
  // No longer wanted: this has to be confirmed too. Two wishes about the same requirement count once.
  const two = [];
  for (const wish of ['Without the first', 'Also without it']) {
    const [id] = await say([wish]);
    await translate([item(id, [{ action: 'end', of: 'NT-0004' }])]);
    two.push(id);
  }
  const { all, first: shown } = waiting(tom);
  assert.equal(all, 2);
  assert.deepEqual(
    shown.map(({ id, is_mine }) => [id, is_mine]),
    [
      ['NT-0004', true],
      ['NT-0003', false],
    ],
  );
  // When somebody confirmed the one, the other cannot be confirmed any more: it waits for an explanation.
  await yes(two[0]);
  assert.deepEqual(
    waiting(tom).first.map(({ id, is_mine }) => [id, is_mine]),
    [
      ['NT-0003', false],
      ['NT-0004', false],
    ],
  );
  await good(answer(two[1], { version: 2, explanation: 'Forget it' }));
  assert.equal(waiting(tom).all, 1);
  // In a run that is not active nobody can confirm.
  await started('Attempt 2', 'RUN-001');
  assert.deepEqual([waiting(elena).mine, waiting(elena).all], [0, 1]);
});
