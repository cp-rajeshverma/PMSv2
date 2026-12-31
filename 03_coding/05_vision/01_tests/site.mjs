// SIA with a vision canvas in a real browser: who is there, what colleagues do meanwhile, and what happens to requests on
// their way. The tests use only these functions, never the inside of the service.
import assert from 'node:assert/strict';
import { PEOPLE, siaOf } from '../../01_project/01_tests/place.mjs';
import { toolsOf } from '../../01_project/01_tests/project-pages.mjs';
import { freePort } from '../../04_user-access/01_tests/pages.mjs';
import { cheapHash, PASSWORD } from '../../04_user-access/01_tests/site.mjs';
import { answerWith, TEXTS } from './drafts.mjs';

const { meera, rajesh, elena, paul, tom } = PEOPLE;

export { PASSWORD };
export const EMAILS = new Map([
  [meera, 'meera-shah@x.example'],
  [rajesh, 'rajesh-v@x.example'],
  [elena, 'elena-rossi@x.example'],
  [paul, 'paul-weber@x.example'],
  [tom, 'tom-berg@x.example'],
]);
export const SDC = 'Software Development Center';
export const OCP = 'Open Capability Platform';
export const PROJECT = '#/projects/SDC';
export const VISION = `${PROJECT}/runs/RUN-002/vision`;
export const CANVAS = 'Vision canvas';
/** What stands above the pages of the chunks. */
export const TITLES = {
  A: 'Chunk A: Document control, Introduction, Vision statement, Business domain and context',
  B: 'Chunk B: Objectives, Products and services, Market',
  C: 'Chunk C: Users, Key features',
};
export const DESCRIPTION = 'Attendance, leave and payroll for our own employees.';
/** The questions that the draft cannot do without (RULE-VIS-01). */
export const NEEDED = ['Q01', 'Q02', 'Q04', 'Q09', 'Q10', 'Q12', 'Q13'];
/** What the draft needs: each of them, and one figure for the table of chunk D. */
export const ANSWERED = {
  answers: Object.fromEntries(NEEDED.map((id) => [id, `Answer to ${id}`])),
  figures: { 'VOL-01': [330, null] },
};

/**
 * What a test does to requests of the page, because a server would not do it by itself. rules: [{ part: of the address,
 * method, how, left: how many more }]. how: lose (the server has done it, and the page does not know), fail (it never
 * arrives), hold (the answer waits for release), or change (work on the answer).
 */
const SIMULATE = `if (!window.rules) {
  const real = window.fetch;
  Object.assign(window, { rules: [], sent: [], waiting: [] });
  window.fetch = async (address, given = {}) => {
    const method = given.method ?? 'GET';
    if (!given.headers?.unattended) window.sent.push({ at: performance.now(), address: String(address), method, body: given.body, key: given.headers?.['request-key'] });
    const rule = window.rules.find((one) => one.left > 0 && one.method === method && one.pattern.test(address));
    if (!rule) return real(address, given);
    rule.left -= 1;
    if (rule.how === 'fail') throw new TypeError('gone');
    const answer = await real(address, given);
    if (rule.how === 'lose') throw new TypeError('lost');
    if (rule.how.startsWith('hold')) await new Promise((done) => { window.waiting.push(done); });
    if (rule.how === 'hold-and-fail') { setTimeout(() => { window.lost = 1; }, 300); throw new TypeError('lost'); }
    if (rule.how !== 'change' || !answer.ok) return answer;
    const content = await answer.json();
    rule.work(content);
    return new Response(JSON.stringify(content), { status: answer.status });
  };
}`;

/**
 * SDC and OCP are approved. In SDC Rajesh is project admin, Tom team member, Elena sponsor, and Paul is an architect, who
 * only reads. Meera is platform admin. RUN-001 and RUN-002 are there, the last one active, with runs: 2.
 */
export async function siteOf(
  t,
  {
    browser,
    pages,
    runs: count = 2,
    id = tom,
    part = VISION,
    title = CANVAS,
    before = () => {},
    earlierLibrary,
    sender,
  },
) {
  const port = await freePort();
  const address = `http://sia.localhost:${port}`; // browsers accept the cookie there without HTTPS
  const sia = await siaOf(t, { address, pages, earlierLibrary, sender });
  const { create, approve, giveRole, projectId, change, later, runs, person, database, projects, server } = sia;
  change((transaction) => transaction.run('UPDATE user SET password_hash = ?', [cheapHash(PASSWORD)]));
  later((Date.now() - sia.now().getTime()) / 60_000 - count - 5); // the clock of this computer, once everything is there
  create({ customer: 'AISMITH', description: DESCRIPTION });
  create({ code: 'OCP', title: OCP });
  for (const code of ['SDC', 'OCP']) approve(code);
  for (const code of ['SDC', 'OCP']) giveRole(rajesh, 'project_admin', projectId(code));
  for (const [user, role] of Object.entries({ [tom]: 'team_member', [elena]: 'sponsor', [paul]: 'architect' }))
    giveRole(Number(user), role, projectId('SDC'));

  /* What colleagues do meanwhile, by the rules of the services. */
  const activeOf = (code = 'SDC') => runs.listRuns(person(meera), code, { limit: 1 }).active;
  const startRun = (purpose, { by = rajesh, code = 'SDC' } = {}) =>
    runs.startRun(person(by), code, { purpose, replaces: activeOf(code) }, database.change).data.run;
  const versionOf = (run) => runs.getRun(person(meera), 'SDC', run).data.version;
  const activateRun = (run) =>
    runs.activateRun(person(meera), 'SDC', run, { version: versionOf(run), replaces: activeOf() });
  const deactivateRun = (run) => runs.deactivateRun(person(meera), 'SDC', run, { version: versionOf(run) });
  const step = (name) => {
    const { version } = projects.getProject(person(meera), 'SDC').data;
    return projects[`${name}Project`](person(meera, 'Platform admin'), 'SDC', { version });
  };
  for (let number = 1; number <= count; number += 1) {
    startRun(`Attempt ${number}`);
    later(1);
  }
  const cookies = new Map();
  let keys = 0;
  const send = async (method, path, { by = meera, run = 'RUN-002', body, part = 'vision' } = {}) => {
    if (!cookies.has(by)) cookies.set(by, sia.signIn(by));
    keys += 1;
    const answer = await server.inject({
      ...{ method, url: `/api/v1/projects/SDC/runs/${run}/${part}${path}` },
      headers: { origin: address, cookie: cookies.get(by), 'request-key': `key-of-a-colleague-${keys}` },
      ...(body ? { payload: body } : {}),
    });
    return { status: answer.statusCode, body: answer.json() };
  };
  /** What everybody sees who opens the page now. */
  const visionNow = async (run) => {
    const { status, body } = await send('GET', '', { run });
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  /** The saved answers as { Q01: 'text' }, and "none" for what does not apply. */
  const answersNow = async (run) => {
    const { data } = await visionNow(run);
    const all = data.steps.flatMap(({ questions }) => questions).filter((one) => one.answer || one.does_not_apply);
    return Object.fromEntries(all.map((one) => [one.id, one.does_not_apply ? 'none' : one.answer]));
  };
  /**
   * Somebody saves. answers: { Q01: 'text', Q07: null }, null for what does not apply. figures: { 'VOL-01': [330, null] }.
   * What is left out stays as it is.
   */
  const saveAs = async (by, given = {}) => {
    const { answers = {}, figures = {}, growth, drop = [], as = 'update', run } = given;
    const active = activeOf();
    if (run && run !== active) {
      activateRun(run); // only the active one can be saved into (RULE-VIS-03)
      const data = await saveAs(by, given);
      activateRun(active);
      return data;
    }
    const { data } = await visionNow(run);
    const known = data.steps.flatMap(({ questions }) => questions).filter((one) => one.answer || one.does_not_apply);
    const all = new Map(known.map((one) => [one.id, { text: one.answer, does_not_apply: one.does_not_apply }]));
    for (const [id, text] of Object.entries(answers)) all.set(id, { text: text ?? '', does_not_apply: text === null });
    const body = {
      seen: data.revision && { revision: data.revision, version: data.version },
      as,
      answers: [...all].map(([one, given]) => ({ id: one, ...given })),
      volumes: data.volumes
        .filter((row) => !drop.includes(row.id))
        .map(({ five_years: _years, ...row }) => {
          const [normal, busiest] = figures[row.id] ?? [row.normal, row.busiest];
          return { ...row, normal, busiest };
        }),
      growth: growth ?? data.growth,
      later: data.later.filter((one) => !drop.includes(one.id)).map(({ id: one, answer }) => ({ id: one, answer })),
    };
    const { status, body: answer } = await send('PUT', '/answers', { by, run, body });
    assert.equal(status, 200, JSON.stringify(answer));
    return answer.data;
  };
  /** Somebody answers questions that came back: [[section, question, answer]]. */
  const addLater = async (by, list) => {
    const { data } = await visionNow();
    const answers = list.map(([section, question, answer]) => ({ section, question, answer }));
    const { status, body } = await send('POST', '/later-answers', { by, body: { version: data.version, answers } });
    assert.equal(status, 201, JSON.stringify(body));
    return body.data;
  };
  const good = ({ status, body }) => {
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const chunkNow = async (chunk, run) => good(await send('GET', `/chunks/${chunk}`, { run }));
  const promptNow = async (chunk) => good(await send('GET', `/prompts/${chunk}`)).data;
  /** A text that passes every check. The one of D has the tables that SIA wrote into its prompt. */
  const textFor = async (chunk) => {
    if (chunk !== 'D') return TEXTS[chunk];
    const { text } = await promptNow('D');
    return `${text.slice(text.lastIndexOf('## 10. Volumes'), text.indexOf('### 10.3'))}### 10.3 Notes\n\nNone\n`;
  };
  /** What an assistant answers. questions: [{ section, question, why, recommended }]. */
  const answerFor = async (chunk, questions = []) => answerWith(await textFor(chunk), questions);
  /** Somebody saves a chunk. open: [[section, question, answer]]. */
  const saveChunkAs = async (by, chunk, { text, open = [], as = 'update' } = {}) => {
    const [{ data }, { made_from }] = [await chunkNow(chunk), await promptNow(chunk)];
    const open_questions = open.map(([section, question, answer]) => ({ section, question, answer }));
    const body = { as, seen: data.seen, text: text ?? (await textFor(chunk)), made_from, open_questions };
    return good(await send('PUT', `/chunks/${chunk}`, { by, body })).data;
  };
  /** Only a review can validate, and there is none yet. So it happens by the rules of the run service. */
  const validate = (chunk) => {
    const document = 'SDC-VISION-001';
    const { version } = runs.readChunk('SDC', 'RUN-002', document, chunk);
    const given = { run: 'RUN-002', document, chunk, status: 'validated', version };
    runs.change((transaction) => runs.setStatus(transaction, person(meera, 'Platform admin'), 'SDC', given));
  };
  const questionsNow = async (run) => good(await send('GET', '', { run, part: 'questions' })).data;
  /** Somebody changes an open question. change: { owner, answer, blocks, state }. */
  const changeQuestionAs = async (by, question, change) => {
    const { version, owner, answer, blocks, state } = (await questionsNow()).find((one) => one.question === question);
    const body = { version, owner, answer, blocks, state, ...change };
    return good(await send('PUT', `/${question}`, { by, part: 'questions', body })).data;
  };
  const chunks = { chunkNow, promptNow, textFor, answerFor, saveChunkAs, validate, questionsNow, changeQuestionAs };
  const doing = {
    ...chunks,
    sendAs: send, // any request of a colleague to the vision of a run
    startRun,
    activateRun,
    deactivateRun,
    step,
    activeOf,
    visionNow,
    answersNow,
    saveAs,
    addLater,
  };
  await before({ ...sia, ...doing });

  await server.listen({ port, host: '127.0.0.1' });
  const page = await browser.newPage(t);
  /** The same tools for each tab. */
  const toolsFor = (tab) => {
    const { read, until, type, press, open, problems } = tab;
    const quote = JSON.stringify;
    const titled = (wanted) => until(`document.querySelector('h1')?.textContent === ${quote(wanted)}`);
    const inPage = (selector, expression) =>
      read(`[...document.querySelectorAll(${quote(selector)})].map((one) => ${expression})`);
    const texts = (selector) => inPage(selector, "one.textContent.replace(/\\s+/g, ' ').trim()");
    const text = async (selector) => (await texts(selector))[0];
    const ready = () => until("document.querySelector('.skel') === null");
    /** Once this part of the page says so. */
    const says = (selector, part) =>
      until(`document.querySelector(${quote(selector)})?.textContent.includes(${quote(part)})`);
    const simulate = () => read(SIMULATE);
    const signIn = async (user, wanted) => {
      await type('email', EMAILS.get(user));
      await type('password', PASSWORD);
      await press('Enter');
      await titled(wanted);
      await ready();
      await simulate();
    };
    const goTo = (hash) => read(`location.hash = ${quote(hash)}`);
    /** Opens a part of SDC in the page that is there. */
    const goOn = async (hash, wanted) => {
      await goTo(hash);
      await titled(wanted);
      await ready();
    };
    /** The same address from the beginning, as after F5. */
    const reload = async (wanted) => {
      await open(`${address}/${await read('location.hash')}`);
      await titled(wanted);
      await ready();
      await simulate();
    };
    /** One question. In the page itself, because the questions replace their address. */
    const atQuestion = (one) =>
      until(`location.hash.endsWith('/questions/${one}') && document.querySelector('.skel') === null`);
    const choose = (words) =>
      read(
        `{ const one = [...document.querySelectorAll('#view button, #view a.btn')].find((button) => button.textContent.trim().startsWith(${quote(words)})); if (!one) throw new Error('no button ' + ${quote(words)}); one.focus(); one.click(); }`,
      );
    const next = async (one) => {
      await choose('Next');
      await atQuestion(one);
    };
    /** Rules for requests, see SIMULATE. work: an expression with the answer as "answer". */
    const rule = (how, method, part, { left = 1, work } = {}) =>
      read(
        `window.rules.push({ how: '${how}', method: '${method}', left: ${left}, pattern: new RegExp(${quote(part)}), work: (answer) => { ${work ?? ''} } })`,
      );
    const noRules = () => read('window.rules.length = 0');
    /** Lets answer number "index" go on its way. */
    const release = (index = 0) => read(`window.waiting[${index}]()`);
    const isHeld = (many) => until(`window.waiting.length === ${many}`);
    /** What the page asked by itself or for the person: [{ address, method, body, key }]. */
    const sentTo = async (part, method) => {
      const all = await read('window.sent');
      return all
        .filter((one) => one.address.includes(part) && one.method === method)
        .map((one) => ({ ...one, body: one.body && JSON.parse(one.body) }));
    };
    /** A message stays for 5 seconds, so the same one of an earlier step would count for the next. */
    const forget = () => read("document.querySelector('#message').replaceChildren()");
    const save = async (words) => {
      await forget();
      await read("document.querySelector('[data-save=update]').click()");
      await until(`document.querySelector('#message').textContent.includes(${quote(words)})`);
    };
    /** One chunk, with its page there. In the page itself, because a save leads from one to the next. */
    const atChunk = (chunk) =>
      until(
        `location.hash.endsWith('/vision/${chunk}') && document.querySelector('h1')?.textContent.startsWith('Chunk ${chunk}:') && document.querySelector('.skel') === null`,
      );
    /** Pastes an answer and lets SIA read it. */
    const readAnswer = async (content) => {
      await until("document.querySelector('#pasted') !== null");
      await type('pasted', content);
      await choose('Read the answer');
      await until("document.activeElement.id === 'check'");
    };
    /** What happens with question number "index" that came back: use, open or out. */
    const decide = (index, end) => read(`document.querySelector('[name=end-${index}][value=${end}]').click()`);
    /** What stands beside the save pair, and whether both buttons are off. */
    const pair = async () => [
      await text('#why'),
      await read("[...document.querySelectorAll('[data-save]')].every((one) => one.disabled)"),
    ];
    const confirm = () => read("document.querySelector('dialog form .row button:not([data-cancel])').click()");
    const look = () => read("document.dispatchEvent(new Event('visibilitychange'))");
    const focused = () =>
      read(
        'document.activeElement.name || document.activeElement.dataset.save || document.activeElement.id || document.activeElement.tagName',
      );
    /** What is wrong at a field, and whether a screen reader knows it. */
    const wrongAt = (name) =>
      read(
        `(() => { const one = document.querySelector('[name="${name}"]'); const hint = document.getElementById('${name}-hint'); return [one.getAttribute('aria-invalid') === 'true', hint.className === 'fail' ? hint.textContent : '', one.getAttribute('aria-describedby').includes(hint.id)]; })()`,
      );
    const own = {
      titled,
      text,
      texts,
      inPage,
      ready,
      says,
      signIn,
      goTo,
      goOn,
      reload,
      atQuestion,
      next,
      rule,
      noRules,
    };
    const ofChunk = { forget, atChunk, readAnswer, decide, pair };
    const more = { ...ofChunk, release, isHeld, sentTo, save, confirm, look, focused, wrongAt, simulate, choose };
    return { ...tab, ...toolsOf({ ...tab, texts }), ...own, ...more, problems };
  };
  const tools = toolsFor(page);
  await page.open(`${address}/${part}`);
  await tools.signIn(id, title);
  const openTab = async (hash, wanted) => {
    const tab = toolsFor(await page.openTab());
    await tab.open(`${address}/${hash}`);
    await tab.titled(wanted);
    await tab.ready();
    await tab.simulate();
    return tab;
  };
  return { ...sia, ...tools, ...doing, saveProject: sia.save, openTab, address };
}
