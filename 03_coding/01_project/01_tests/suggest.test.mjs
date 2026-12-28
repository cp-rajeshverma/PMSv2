// Suggesting a code from the title.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitsSuggestion, form, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;

/** What the page sends for a new project. */
const request = (title, more = {}) => {
  const { profile } = form({ title });
  const { description, customer, primary_domain, secondary_domain, regions, data_types, packs, packs_removed } =
    profile;
  const rest = { description, customer, primary_domain, secondary_domain, regions, data_types, packs, packs_removed };
  return { title, ...rest, ...more };
};

test('RULE-PRJ-02: the first letters of the words, then the next consonants of the last one', async (t) => {
  const { projects } = await siaOf(t);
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
  for (const [title, code] of Object.entries(wanted))
    assert.equal(projects.suggest(request(title)).data.code, code, title);
});

test('RULE-PRJ-02: a code that is taken gets one more consonant, up to six letters, then there is none', async (t) => {
  const { projects, create, setProject } = await siaOf(t);
  for (const code of ['SDC', 'SDCN', 'SDCNT', 'SDCNTR']) {
    assert.equal(projects.suggest(request('Software Development Center')).data.code, code);
    create({ code, title: `Taken ${code}` });
    setProject('is_active = 0', code); // archived ones count
  }
  assert.equal(projects.suggest(request('Software Development Center')).data.code, null);
  create({ code: 'LBR', title: 'Another' });
  assert.equal(projects.suggest(request('Library')).data.code, 'LBRR');
  create({ code: 'OWN', title: 'Taken' });
  assert.equal(projects.suggest(request('Own')).data.code, null); // no consonant is left
});

test('RULE-PRJ-03: a project that is saved already gets no other code', async (t) => {
  const { projects } = await siaOf(t);
  assert.equal(projects.suggest(request('Shop Orders', { code: 'SDC' })).data.code, null);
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
