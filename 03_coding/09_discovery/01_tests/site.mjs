// SIA with expectations in a real browser, and what colleagues do meanwhile. They use the API like everybody, so these tools know
// only the contract. Stored answers take the place of a model (S09-7).
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { ANSWERED } from '../../05_vision/01_tests/site.mjs';
import { siteOf as modelsSite } from '../../08_configuration/01_tests/models-site.mjs';

const { rajesh, elena, tom } = PEOPLE;
export const PROJECT = '#/projects/SDC';
export const EXPECTATIONS = `${PROJECT}/runs/RUN-002/expectations`;
export const TITLE = 'Expectations';
export const TRANSLATE = 'Translate expectations';
export const SDC = 'Software Development Center';
export const MEERA = 'Meera Shah';

/** One requirement of an answer. more: of, belongs_to, user. */
export const business = (text, { action = 'new', belongs_to = 'FEAT-01', ...more } = {}) => ({
  ...{ action, kind: 'business', text, belongs_to },
  ...more,
});
export const technical = (text, more = {}) => ({ action: 'new', kind: 'technical', text, ...more });
export const item = (expectation, understood, ...requirements) => ({ expectation, understood, requirements });
export const question = (expectation, text, recommended = 'Two days', why = 'It is not said.') => ({
  ...{ expectation, question: text, why, recommended },
});
/** As an assistant gives it: a polite sentence around a code block. */
export const answerWith = (items, questions = []) =>
  `Here you are:\n\`\`\`\n=== SIA ITEMS ===\n${JSON.stringify(items)}\n=== SIA QUESTIONS ===\n${JSON.stringify(questions)}\n=== SIA END ===\n\`\`\`\n`;

/**
 * SDC with the active run RUN-002, and a vision with the user PER-01 and the feature FEAT-01, if hasFeatures says nothing else.
 * Tom (team member) is at the browser, if no other is named. Elena is the product owner. Rajesh is project admin, Paul only reads.
 */
export async function siteOf(t, { before = () => {}, hasFeatures = true, hasOwner = true, ...given } = {}) {
  const toolsOf = (place) => {
    const { sendAs } = place;
    const call = async (by, method, path, { part = 'expectations', run = 'RUN-002', body } = {}) => {
      const { status, body: answer } = await sendAs(method, path, { by, run, body, part });
      assert.ok(status < 300, JSON.stringify(answer));
      return answer;
    };
    const now = (run, by = rajesh) => call(by, 'GET', '?limit=500', { run });
    const entryNow = async (id, run) => (await now(run)).data.expectations.find((one) => one.id === id);
    const requirementNow = async (id, run) => {
      const { data } = await now(run);
      return data.expectations.flatMap(({ requirements }) => requirements).find((one) => one.requirement.id === id);
    };
    /** Somebody saves. given: { added: [[text, name]], changed: { 'EXP-001': [text, name] }, removed: [ids], as }. */
    const expectAs = async (by, { added = [], changed = {}, removed = [], as = 'update', run } = {}) => {
      const { data } = await now(run);
      const versionOf = (id) => data.expectations.find((one) => one.id === id).version;
      const words = ([text, raised_by = MEERA]) => ({ text, raised_by });
      const body = {
        ...{ as, seen: data.version, added: added.map(words) },
        changed: Object.entries(changed).map(([id, one]) => ({ id, version: versionOf(id), ...words(one) })),
        removed: removed.map((id) => ({ id, version: versionOf(id) })),
      };
      return (await call(by, 'POST', '', { run, body })).data;
    };
    /** Somebody translates what is next, with this answer of a model. */
    const translateAs = async (by, items, questions = [], run = 'RUN-002') => {
      const { data } = await call(by, 'GET', '/prompt', { run });
      const body = { content: answerWith(items, questions), made_from: data.made_from };
      return (await call(by, 'POST', '/translation', { run, body })).data;
    };
    const confirmAs = async (by, id, behalf = '', run = 'RUN-002') => {
      const { version, requirements } = await entryNow(id, run);
      const shown = requirements
        .filter(
          ({ waits, relation, requirement: { place: where } }) =>
            waits && !(relation === 'brings' && where === 'new_feature'),
        )
        .map(({ requirement }) => ({ id: requirement.id, version: requirement.version }));
      const body = { version, requirements: shown, on_behalf_of: behalf };
      return (await call(by, 'POST', `/${id}/confirm`, { run, body })).data;
    };
    const decideAs = async (by, id, decision, reason = '') => {
      const { requirement } = await requirementNow(id);
      const body = { version: requirement.version, decision, reason };
      return (await call(by, 'POST', `/${id}/decide`, { part: 'requirements', body })).data;
    };
    const wordAs = async (by, id, text) => {
      const { requirement } = await requirementNow(id);
      return (await call(by, 'PUT', `/${id}`, { part: 'requirements', body: { version: requirement.version, text } }))
        .data;
    };
    const explainAs = async (by, id, explanation) => {
      const { version } = await entryNow(id);
      return (await call(by, 'POST', `/${id}/answers`, { body: { version, explanation, answers: [] } })).data;
    };
    /** Two wishes, the first one translated and confirmed as NT-0001 in FEAT-01. */
    const confirmedOne = async (run) => {
      await expectAs(rajesh, { added: [['I want to ask for days off without paper.', 'Tom Berg']], run });
      const first = business('An employee can apply for leave.', { user: 'PER-01' });
      await translateAs(rajesh, [item('EXP-001', 'You apply for leave in the application.', first)], [], run);
      return confirmAs(rajesh, 'EXP-001', 'Tom Berg', run);
    };
    const doing = { expectAs, translateAs, confirmAs, decideAs, wordAs, explainAs, confirmedOne };
    return { expectationsNow: now, entryNow, requirementNow, ...doing };
  };
  const site = await modelsSite(t, {
    ...{ id: tom, part: EXPECTATIONS, title: TITLE },
    ...given,
    async before(place) {
      if (hasOwner) place.giveRole(elena, 'product_owner', place.projectId('SDC'));
      if (hasFeatures) {
        await place.saveAs(rajesh, ANSWERED);
        for (const chunk of ['B', 'C']) await place.saveChunkAs(rajesh, chunk);
      }
      await before({ ...place, ...toolsOf(place) });
    },
  });
  const { read, until, texts, text, press } = site;
  const quote = JSON.stringify;
  /** The rows of the list, each as its texts, without the actions. */
  const rows = () =>
    read(
      "[...document.querySelectorAll('[data-list] tbody tr')].map((row) => [...row.cells].slice(0, 5).map((one) => one.textContent.replace(/\\s+/g, ' ').trim()))",
    );
  const cards = () => read("[...document.querySelectorAll('[data-waiting]')].map((one) => one.dataset.waiting)");
  const card = (id) => text(`[data-waiting="${id}"]`);
  const isFocused = (selector) => until(`document.activeElement?.matches(${quote(selector)})`);
  /** Presses a button, and waits for its dialog. */
  const openIn = async (selector, title) => {
    await site.forget();
    await press(selector);
    await site.inDialog(title);
  };
  /** Types a wish with its name, and adds it. */
  const add = async (wish, raised) => {
    await site.type('wish', wish);
    if (raised) await site.type('raised', raised);
    await press('[data-add]');
  };
  const select = (name, value) =>
    read(
      `{ const one = document.querySelector('[name="${name}"]'); one.focus(); one.value = ${quote(value)}; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
    );
  const isOff = (selector) => read(`document.querySelector(${quote(selector)}).disabled`);
  const buttonsIn = (selector) => texts(`${selector} button`);
  const own = { rows, cards, card, isFocused, openIn, add, select, isOff, buttonsIn };
  return { ...site, ...toolsOf(site), ...own };
}
