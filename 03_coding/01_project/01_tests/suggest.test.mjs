// Suggesting a code from the title.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitsSuggestion, form, PEOPLE, siaOf } from './place.mjs';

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
