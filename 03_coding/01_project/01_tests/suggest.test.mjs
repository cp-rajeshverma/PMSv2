// Suggestions: a code from the title, domains from the text, packs from what is chosen. With the real library.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitsOptions, fitsSuggestion, form, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;
const codeFor = async ({ projects, person }, given) => (await projects.suggest(person(meera), given)).data.code;

/** What the page sends for a new project. */
const request = (title, more = {}) => {
  const { profile } = form({ title });
  const { description, customer, primary_domain, secondary_domain, regions, data_types, packs, packs_removed } =
    profile;
  const rest = { description, customer, primary_domain, secondary_domain, regions, data_types, packs, packs_removed };
  return { title, ...rest, ...more };
};

test('RULE-PRJ-02: the first letters of the words, then the next consonants of the last one', async (t) => {
  const site = await siaOf(t);
  const wanted = {
    'Software Development Center': 'SDC',
    'Shop Orders': 'SOR',
    'AI SDLC Pipe Platform': 'ASP',
    Library: 'LBR',
    'shop  orders 24': 'SOR',
    'Größe Café': 'GCF',
    'E-commerce shop': 'ECS',
    "Children's books": 'CBK',
    'Smørrebrød orders': 'SOR',
    // Too few letters: a person enters the code.
    Go: null,
    Aio: null,
    李雷: null,
    2026: null,
    '': null,
    '<img src=x>': 'ISX',
  };
  for (const [title, code] of Object.entries(wanted)) assert.equal(await codeFor(site, request(title)), code, title);
});

test('RULE-PRJ-02: a code that is taken gets one more consonant, up to six letters, then there is none', async (t) => {
  const site = await siaOf(t);
  const { create, setProject } = site;
  for (const code of ['SDC', 'SDCN', 'SDCNT', 'SDCNTR']) {
    assert.equal(await codeFor(site, request('Software Development Center')), code);
    create({ code, title: `Taken ${code}` });
    setProject('is_active = 0', code); // archived ones count
  }
  assert.equal(await codeFor(site, request('Software Development Center')), null);
  create({ code: 'LBR', title: 'Another' });
  assert.equal(await codeFor(site, request('Library')), 'LBRR');
  create({ code: 'OWN', title: 'Taken' });
  assert.equal(await codeFor(site, request('Own')), null); // no consonant is left
});

test('RULE-PRJ-03: a project that is saved already gets no other code', async (t) => {
  assert.equal(await codeFor(await siaOf(t), request('Shop Orders', { code: 'SDC' })), null);
});

test('RULE-PRJ-05, S05-3: suggesting saves nothing, fits the contract, and is for who may prepare a project', async (t) => {
  const { send, signIn, create, giveRole, projectId, all } = await siaOf(t);
  create();
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  giveRole(elena, 'project_admin', projectId('SDC'));
  giveRole(tom, 'team_member', projectId('SDC'));
  const cookies = Object.fromEntries([meera, rajesh, elena, paul, tom].map((id) => [id, signIn(id)]));
  const before = all();
  const ask = (cookie, body = request('Shop Orders')) => send('POST', '/project-suggestions', { cookie, body });
  assert.equal((await ask(undefined)).status, 401);
  for (const id of [paul, tom]) assert.equal((await ask(cookies[id])).status, 403);
  for (const id of [meera, rajesh, elena]) {
    const { status, body } = await ask(cookies[id]);
    assert.equal(status, 200);
    assert.ok(fitsSuggestion(body), JSON.stringify(fitsSuggestion.errors));
    assert.equal(body.data.code, 'SOR');
  }
  assert.equal((await ask(cookies[meera], request('x'.repeat(81)))).status, 400);
  assert.deepEqual(all(), before);
});

/** What SIA suggests for these choices. */
const suggestFor = async ({ projects, person }, { title = '', ...given }) =>
  (await projects.suggest(person(meera), request(title, given))).data;
const packsOf = ({ packs }, group = 'suggested') => packs.filter((pack) => pack.group === group);
const idsOf = (list) => list.map(({ id }) => id);

test('BR-PRJ-06, RULE-PRJ-06, RULE-CFG-03: the suggestion examples of the BRD give exactly the expected packs', async (t) => {
  const site = await siaOf(t);
  const examples = [
    ['healthcare', 'us', ['health'], ['hipaa', 'wcag']],
    ['healthcare', 'in', ['personal', 'health'], ['dpdp', 'wcag']],
    ['retail', 'uk', ['personal', 'cards'], ['gdpr', 'pci-dss', 'wcag']],
    ['banking', 'us', ['financial'], ['aml-kyc', 'sox', 'wcag']],
    ['hr', undefined, ['personal'], ['dpdp', 'gdpr']],
    ['manufacturing', 'in', ['none'], []],
  ];
  for (const [primary_domain, region, data_types, expected] of examples) {
    const answer = await suggestFor(site, { primary_domain, regions: region ? [region] : [], data_types });
    assert.ok(fitsSuggestion({ data: answer }), JSON.stringify(fitsSuggestion.errors));
    const suggested = packsOf(answer);
    assert.deepEqual(idsOf(suggested), expected, primary_domain);
    for (const pack of suggested) {
      assert.deepEqual([pack.chosen, pack.check_region], [true, region === undefined], pack.id);
      assert.ok(pack.reason.length > 10); // RULE-PRJ-05
    }
    const general = packsOf(answer, 'any_project');
    assert.deepEqual(idsOf(general), ['iso-27001', 'safe', 'togaf']); // offered, and never suggested
    assert.ok(general.every(({ chosen }) => !chosen));
    assert.deepEqual(packsOf(answer, 'chosen_earlier'), []);
  }
});

test('RULE-PRJ-06: the second domain counts too, and "check the region" only for packs that name regions', async (t) => {
  const site = await siaOf(t);
  const answer = await suggestFor(site, { primary_domain: 'it', secondary_domain: 'healthcare' });
  const marks = packsOf(answer).map(({ id, check_region }) => [id, check_region]);
  assert.deepEqual(marks, [
    ['hipaa', true],
    ['wcag', false],
  ]);
  assert.deepEqual(packsOf(await suggestFor(site, {})), []);
  assert.deepEqual(packsOf(await suggestFor(site, { regions: ['us', 'in', 'eu'] })), []); // a region alone points to nothing
});

test('BR-PRJ-05, RULE-PRJ-05: domains are found by whole words, with the words that were found', async (t) => {
  const site = await siaOf(t);
  const domainsOf = async (title, description = '') => (await suggestFor(site, { title, description })).domains;
  assert.deepEqual(await domainsOf('Clinic', 'Patients see their DOCTOR.'), [
    { id: 'healthcare', words: ['clinic', 'patients', 'doctor'] },
  ]);
  assert.deepEqual(await domainsOf('Workshop of the banker', 'Taxi, patiently'), []); // only a part of a word
  assert.deepEqual(await domainsOf('李雷', '<img src=x>'), []);
  assert.deepEqual(await domainsOf(''), []);
  assert.deepEqual(idsOf(await domainsOf('E-commerce with wallet, loan and payment')), ['banking', 'retail']);
  assert.deepEqual(await domainsOf("The bank's app"), [{ id: 'banking', words: ['bank'] }]);
  // Equal: the order of the library. And never more than two.
  assert.deepEqual(idsOf(await domainsOf('Hotel, factory, school, clinic')), ['healthcare', 'education']);
});

test('RULE-PRJ-05: SIA ticks a pack that it suggests, and a person can remove it', async (t) => {
  const site = await siaOf(t);
  const given = { primary_domain: 'retail', data_types: ['personal'], regions: ['in'] };
  const ticks = async (more) =>
    packsOf(await suggestFor(site, { ...given, ...more })).map(({ id, chosen, reason }) => [id, chosen, reason !== '']);
  assert.deepEqual(await ticks({}), [
    ['dpdp', true, true],
    ['wcag', true, true],
  ]);
  site.create({ ...given, packs: ['dpdp'], packs_removed: ['wcag'] });
  const { packs, packs_removed } = site.projects.getProject(site.person(meera), 'SDC').data.profile;
  assert.deepEqual([packs, packs_removed], [['dpdp'], ['wcag']]);
});

test('RULE-PRJ-07: a removed pack is not ticked again, and a ticked one for any project stays', async (t) => {
  const site = await siaOf(t);
  const given = { primary_domain: 'retail', data_types: ['personal'], regions: ['in'] };
  const answer = await suggestFor(site, { ...given, packs: ['wcag', 'togaf', 'hipaa'], packs_removed: ['dpdp'] });
  const chosen = answer.packs.map(({ id, chosen: isChosen }) => [id, isChosen]);
  assert.deepEqual(chosen, [
    ['dpdp', false],
    ['wcag', true],
    ['iso-27001', false],
    ['safe', false],
    ['togaf', true],
  ]); // HIPAA fitted before and was never saved, so it is gone
  // In both lists it counts as chosen, as when it is saved.
  const both = await suggestFor(site, { ...given, packs: ['dpdp'], packs_removed: ['dpdp'] });
  assert.equal(both.packs.find(({ id }) => id === 'dpdp').chosen, true);
});

test('RULE-PRJ-07: a saved pack that no longer matches stays ticked until a person removes it', async (t) => {
  const site = await siaOf(t);
  const { create, save, giveRole, projects, person } = site;
  create({ primary_domain: 'healthcare', regions: ['us'], packs: ['hipaa', 'wcag', 'iso-27001'] });
  const other = { code: 'SDC', primary_domain: 'it', regions: ['us'] };
  const earlier = async (given) => packsOf(await suggestFor(site, { ...other, ...given }), 'chosen_earlier');
  const [hipaa, wcag, ...more] = await earlier({ packs: ['hipaa', 'wcag'] });
  assert.deepEqual([hipaa.id, hipaa.chosen, wcag.id, wcag.chosen, more], ['hipaa', true, 'wcag', true, []]);
  // Not saved yet, so the person can still take it back.
  assert.equal((await earlier({ packs: ['wcag'], packs_removed: ['hipaa'] }))[0].chosen, false);
  save({ primary_domain: 'it', regions: ['us'], packs: ['wcag'] });
  assert.deepEqual(idsOf(await earlier({ packs: ['wcag'] })), ['wcag']);
  // Somebody who may not open the project learns nothing about it.
  create({ code: 'OWN', title: 'Own', customer: 'AISMITH' });
  giveRole(elena, 'project_admin', site.projectId('OWN'));
  const { data } = await projects.suggest(person(elena), request('', other));
  assert.deepEqual(packsOf(data, 'chosen_earlier'), []);
});

test('RULE-PRJ-08, RULE-CFG-07: what no pack covers is named, for a region only once it is chosen', async (t) => {
  const site = await siaOf(t);
  const notices = async (given) => (await suggestFor(site, given)).not_covered;
  const outside = 'There is no pack yet for health rules outside the United States.';
  assert.ok(!(await notices({ primary_domain: 'healthcare' })).includes(outside));
  assert.ok(!(await notices({ primary_domain: 'healthcare', regions: ['us'] })).includes(outside));
  assert.deepEqual(await notices({ primary_domain: 'healthcare', regions: ['us', 'in'] }), [outside]);
  assert.deepEqual(await notices({ secondary_domain: 'insurance' }), [
    'There is no pack yet for insurance regulation.',
  ]);
  assert.deepEqual(await notices({ data_types: ['children'] }), [
    'There is no pack yet for rules on online services for children.',
  ]);
  assert.deepEqual(await notices({ data_types: ['none'], regions: ['in'] }), []);
});

test('PRJ-04, RULE-CFG-05: the options have the whole library, and are for who may prepare a project', async (t) => {
  const { send, signIn, create, giveRole, projectId, inside } = await siaOf(t);
  create();
  giveRole(rajesh, 'project_admin', projectId('SDC'));
  giveRole(tom, 'team_member', projectId('SDC'));
  assert.equal((await send('GET', '/project-options')).status, 401);
  for (const id of [paul, tom])
    assert.equal((await send('GET', '/project-options', { cookie: signIn(id) })).status, 403);
  const { status, body } = await send('GET', '/project-options', { cookie: signIn(rajesh) });
  assert.equal(status, 200);
  assert.ok(fitsOptions(body), JSON.stringify(fitsOptions.errors));
  const { domains, regions, data_types, packs, workspace } = body.data;
  assert.deepEqual([domains.length, regions.length, data_types.length, packs.length], [12, 7, 6, 12]);
  assert.deepEqual(domains[2].sub_domains[3], { id: 'retail-loyalty', name: 'Loyalty', offered: true });
  assert.deepEqual([domains.at(-1).id, data_types.at(-1).id], ['other', 'none']); // in the order of the library
  const dpdp = packs.find(({ id }) => id === 'dpdp');
  const starter = { revision: 'r0.1', confirmed: null, offered: true, own: false };
  assert.deepEqual(dpdp, { id: 'dpdp', short_name: 'DPDP', name: 'DPDP Act (India)', ...starter });
  assert.equal(workspace, inside());
});
