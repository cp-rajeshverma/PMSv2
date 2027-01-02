// The requirement packs (BR-DIS-07, RULE-DIS-14, RULE-DIS-22 to 24): for people, for later stages and in a publish.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { business, elena, item, paul, technical, VISION } from './place.mjs';
import { DECIDE, LEAVE, planningOf } from './planning.mjs';

const ids = ({ data }) => data.requirements.map(({ requirement }) => requirement.id);
const INDIA = technical('Data stays in India.');

test('BR-DIS-07, RULE-DIS-22: each pack has what is confirmed, with who confirmed it and where it came from', async (t) => {
  const { readPack, good, yes, say, translate } = await planningOf(t, { requirements: [[LEAVE, INDIA]] });
  const [id] = await say(['Managers decide']);
  await translate([item(id, [DECIDE])]);
  const open = await good(readPack('kind=business'));
  assert.deepEqual([open.data.in_force, open.data.to_confirm, ids(open)], [1, 1, ['NT-0001']]);
  assert.deepEqual(open.data.notices.at(-1), {
    kind: 'info',
    text: '1 requirement is still to confirm. It is not in this pack.',
  });
  await yes(id, { on_behalf_of: 'Meera Shah' });
  const pack = await good(readPack('kind=business'));
  assert.deepEqual(ids(pack), ['NT-0001', 'NT-0002']);
  const { requirement, expectations } = pack.data.requirements[1];
  assert.deepEqual(
    [expectations, requirement.confirmed.on_behalf_of, requirement.feature],
    [[id], 'Meera Shah', 'FEAT-02 Approve leave'],
  );
  assert.deepEqual(pack.data.notices, []);
  const other = await good(readPack('kind=technical', { by: paul })); // everybody in the project reads
  assert.deepEqual([ids(other), other.data.features_without], [['T-0001'], []]);
  assert.equal((await readPack('kind=business', { by: elena })).status, 404);
  assert.equal((await readPack('kind=other')).status, 400);
});

test('RULE-DIS-23: what no longer counts is shown on demand, with what replaced it, why, or who ended it', async (t) => {
  const place = await planningOf(t, { requirements: [[LEAVE], [DECIDE]] });
  const { readPack, good, say, translate, yes, decide, withOwner } = place;
  const next = async (requirement) => {
    const [id] = await say(['Another wish']);
    await translate([item(id, [requirement])]);
    return id;
  };
  await yes(await next({ ...LEAVE, action: 'replace', of: 'NT-0001', text: 'Half days too.' }));
  const ending = await next({ action: 'end', of: 'NT-0002' });
  await yes(ending, { on_behalf_of: 'Meera Shah' });
  withOwner();
  await next(business('Swap days.', { belongs_to: 'new' }));
  await good(decide('NT-0004', { version: 1, decision: 'decline', reason: 'Too early' }, { by: elena }));
  await next(business('Still waits.'));
  assert.deepEqual(ids(await good(readPack('kind=business'))), ['NT-0003']);
  const all = await good(readPack('kind=business&which=all'));
  assert.deepEqual(
    all.data.requirements.map(({ requirement: one }) => [one.id, one.state, one.reason]),
    [
      ['NT-0001', 'replaced', 'Replaced by NT-0003'],
      ['NT-0002', 'ended', ''],
      ['NT-0003', 'confirmed', ''],
      ['NT-0004', 'declined', 'Too early'],
    ],
  );
  const { requirement, expectations } = all.data.requirements[1];
  assert.equal(requirement.ended.on_behalf_of, 'Meera Shah');
  assert.ok(expectations.includes(ending));
  assert.deepEqual([all.data.in_force, all.data.to_confirm], [1, 1]);
});

test('BR-DIS-06: the features of the vision that no requirement in force names are listed, and a feature that is gone is said', async (t) => {
  const { readPack, good, draft } = await planningOf(t, { requirements: [[LEAVE]] });
  const pack = await good(readPack('kind=business'));
  assert.deepEqual(pack.data.features_without, [{ feature: 'FEAT-02', name: 'Approve leave' }]);
  await draft('C', { text: VISION.replaceAll('FEAT-01', 'FEAT-07') });
  const later = await good(readPack('kind=business'));
  assert.equal(later.data.requirements[0].requirement.feature_is_gone, true);
  assert.deepEqual(
    later.data.features_without.map(({ feature }) => feature),
    ['FEAT-07', 'FEAT-02'],
  );
});

test('S03-9: a long pack comes in pages', async (t) => {
  const requirements = [Array.from({ length: 7 }, (_, index) => business(`Requirement ${index}.`))];
  const { readPack, good } = await planningOf(t, { requirements });
  const first = await good(readPack('kind=business&limit=3'));
  assert.deepEqual([ids(first), first.more, first.data.in_force], [['NT-0001', 'NT-0002', 'NT-0003'], true, 7]);
  const last = await good(readPack('kind=business&limit=5&after=NT-0003'));
  assert.deepEqual([ids(last), last.more], [['NT-0004', 'NT-0005', 'NT-0006', 'NT-0007'], false]);
});

test('BR-DIS-07, RULE-DIS-14: what a later stage gets equals the confirmed requirements, right after a change and of an inactive run', async (t) => {
  const { discovery, yes, say, translate, started } = await planningOf(t, { requirements: [[LEAVE, INDIA]] });
  const now = () => {
    const { business: one, technical: other, to_confirm } = discovery.requirementPacks('SDC', 'RUN-001');
    return [one.map(({ id }) => id), other.map(({ id }) => id), to_confirm];
  };
  const [id] = await say(['Managers decide']);
  await translate([item(id, [DECIDE])]);
  assert.deepEqual(now(), [['NT-0001'], ['T-0001'], 1]);
  await yes(id);
  await started('Attempt 2', 'RUN-001');
  assert.deepEqual(now(), [['NT-0001', 'NT-0002'], ['T-0001'], 0]);
  const [first] = discovery.requirementPacks('SDC', 'RUN-001').business;
  assert.deepEqual([first.text, first.feature, first.user], [LEAVE.text, 'FEAT-01 Apply for leave', 'PER-01 Employee']);
  assert.equal(first.confirmed.role, 'Team member');
});

test('RULE-DIS-24, BR-PRJ-10: a publish has both packs as they are at that moment, and no words of an expectation', async (t) => {
  const place = await planningOf(t, { requirements: [[LEAVE, INDIA]] });
  const { say, translate, yes, publishNow } = place;
  const [id] = await say(['Secret words of Meera']);
  await translate([
    item(id, [{ ...LEAVE, action: 'replace', of: 'NT-0001', text: 'Half days too.' }], 'Secret playback'),
  ]);
  const first = (await publishNow()).parts.requirements;
  assert.deepEqual(
    [first.to_confirm, ...first.packs.map(({ kind, requirements }) => [kind, requirements.map(({ code }) => code)])],
    [1, ['business', ['NT-0001']], ['technical', ['T-0001']]],
  );
  await yes(id, { on_behalf_of: 'Secret person' }); // a changed requirement is a change of the run
  const file = await publishNow();
  const { to_confirm, packs } = file.parts.requirements;
  const [{ code, replaces, feature, user, place: where }] = packs[0].requirements;
  assert.deepEqual(
    [to_confirm, code, replaces, feature, user, where],
    [0, 'NT-0002', 'NT-0001', 'FEAT-01', 'PER-01', 'feature'],
  );
  assert.ok(!JSON.stringify(file).includes('Secret'));
});

test('RULE-DIS-24: a publish has both packs also when nothing is confirmed', async (t) => {
  const { discovery } = await planningOf(t, { requirements: [] });
  assert.deepEqual(discovery.requirementPacks('SDC', 'RUN-001'), { business: [], technical: [], to_confirm: 0 });
  const place = await planningOf(t, { requirements: [] });
  const { parts } = await place.publishNow();
  assert.deepEqual(parts.requirements, {
    to_confirm: 0,
    packs: [
      { kind: 'business', requirements: [] },
      { kind: 'technical', requirements: [] },
    ],
  });
});
