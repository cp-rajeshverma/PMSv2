// SIA with packs and templates in a real browser, and what colleagues do meanwhile. They use the API like everybody, so these
// tools know only the contract.
import assert from 'node:assert/strict';
import { PEOPLE, withFeatures } from '../../01_project/01_tests/place.mjs';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import { TEXTS } from '../../05_vision/01_tests/drafts.mjs';
import { NEEDED } from '../../05_vision/01_tests/site.mjs';
import deliveredLibrary from '../02_code/sia/server/library.json' with { type: 'json' };
import { libraryService } from '../02_code/sia/server/service.mjs';
import { siteOf as modelsSite } from './models-site.mjs';

export const PACKS = '#/packs';
export const PACKS_TITLE = 'Compliance packs';
export const TEMPLATES = '#/templates';
export const VISION_TEMPLATE = `${TEMPLATES}/vision`;
export const VISION_TITLE = 'Template: Vision';
export const DPDP = 'DPDP Act (India)';
/** The colleague. Tom is a platform admin too in these tests, and never the person at the browser. */
export const COLLEAGUE = 'Tom Berg';
const { tom } = PEOPLE;
const COOKIE = `__Host-sia_session=${String(tom).repeat(43)}`; // as "signIn" of the place gives it

/** More tools for a test. given: as for the site of models. The person is a platform admin, if no other is named. */
export async function siteOf(t, { before = () => {}, id = PEOPLE.meera, ...given } = {}) {
  let keys = 0;
  const toolsOf = (place) => {
    const { send, database, now, access } = place;
    const call = async (method, path, body) => {
      keys += 1;
      const key = method === 'POST' ? { key: `key-of-the-colleague-${keys}` } : {};
      const answer = await send(method, path, { cookie: COOKIE, body, ...key });
      assert.ok(answer.status < 300, JSON.stringify(answer.body));
      return answer.body;
    };
    const packNow = async (pack = 'dpdp', query = '') => (await call('GET', `/packs/${pack}${query}`)).data;
    const templateNow = async () => (await call('GET', '/templates/vision')).data;
    /** Saves the draft of a pack or a template as it is now, changed by edit(content). */
    const savedDraft = async (path, edit) => {
      const { draft, revision, content } = (await call('GET', path)).data;
      const next = structuredClone(draft?.content ?? content);
      edit(next);
      const body = { seen: draft?.version ?? null, begun_from: draft?.begun_from ?? revision, content: next };
      return (await call('PUT', `${path}/draft`, body)).data;
    };
    const savePack = (edit, pack = 'dpdp') => savedDraft(`/packs/${pack}`, edit);
    const saveTemplate = (edit) => savedDraft('/templates/vision', edit);
    const used = async (path) => {
      const { version } = (await call('GET', path)).data.draft;
      return (await call('POST', `${path}/use`, { version, reason: 'Decided by a colleague' })).data;
    };
    const usePack = (pack = 'dpdp') => used(`/packs/${pack}`);
    const useTemplate = () => used('/templates/vision');
    /** Somebody imports a newer library while SIA runs, which the command never does. So a page sees what a restart would bring. */
    const importNext = (edit) => {
      const library = structuredClone(deliveredLibrary);
      library.version += 1;
      edit(library);
      const activity = activityService({ now });
      libraryService({ database, now, activity, access: withFeatures(access), library }).importLibrary({
        reason: 'Decided',
      });
    };
    /** OCP belongs to the own company, so a draft can be tried with its run. Everything that the draft needs is answered. */
    const answerOcp = async () => {
      place.startRun('Try it', { code: 'OCP' });
      const path = '/projects/OCP/runs/RUN-001/vision';
      const { data } = await call('GET', path);
      await call('PUT', `${path}/answers`, {
        ...{ seen: null, as: 'update', growth: data.growth, later: [] },
        answers: NEEDED.map((one) => ({ id: one, text: `Answer to ${one}`, does_not_apply: false })),
        volumes: data.volumes.map(({ five_years: _years, ...row }) => ({
          ...row,
          normal: row.id === 'VOL-01' ? 330 : row.normal,
        })),
      });
    };
    /** The same run gets users and features, and one expectation that waits to be translated. After answerOcp. */
    const expectInOcp = async () => {
      const path = '/projects/OCP/runs/RUN-001';
      for (const chunk of ['B', 'C']) {
        const { made_from } = (await call('GET', `${path}/vision/prompts/${chunk}`)).data;
        const { seen } = (await call('GET', `${path}/vision/chunks/${chunk}`)).data;
        const body = { as: 'update', seen, text: TEXTS[chunk], made_from, open_questions: [] };
        await call('PUT', `${path}/vision/chunks/${chunk}`, body);
      }
      const added = [{ text: 'A wish of OCP', raised_by: 'Meera Shah' }];
      await call('POST', `${path}/expectations`, { as: 'update', seen: null, added, changed: [], removed: [] });
    };
    /** The expectation is confirmed as NT-0001, so journeys can be planned. After expectInOcp. */
    const agreeInOcp = async () => {
      const path = '/projects/OCP/runs/RUN-001/expectations';
      const requirement = { action: 'new', kind: 'business', text: 'A wish of OCP.', belongs_to: 'FEAT-01' };
      const items = [{ expectation: 'EXP-001', understood: 'A wish.', requirements: [requirement] }];
      const { made_from } = (await call('GET', `${path}/prompt`)).data;
      const content = `=== SIA ITEMS ===\n${JSON.stringify(items)}\n=== SIA QUESTIONS ===\n[]\n=== SIA END ===`;
      const [entry] = (await call('POST', `${path}/translation`, { content, made_from })).data.expectations;
      const requirements = entry.requirements.map((link) => ({
        ...{ id: link.requirement.id, version: link.requirement.version },
      }));
      await call('POST', `${path}/EXP-001/confirm`, { version: entry.version, requirements, on_behalf_of: '' });
    };
    /** Saves the plan of the journeys of this run. */
    const planInOcp = async (text) => {
      const path = '/projects/OCP/runs/RUN-001/journeys/PLAN';
      const { made_from } = (await call('GET', `${path}/prompt`)).data;
      const { seen } = (await call('GET', path)).data;
      await call('PUT', path, { as: 'update', seen, text, made_from, open_questions: [] });
    };
    /** What belongs to SDC: a pack in use with one rule, and its own template in use, changed by edit(content). */
    const ownPack = async (id, more = {}) => {
      await call('POST', '/projects/SDC/packs', { id, short_name: 'House rules' });
      await savedDraft(`/projects/SDC/packs/${id}`, (content) =>
        Object.assign(content, {
          ...{ name: 'Hosting rules', standard: 'Internal, 2026', scope: 'This project', reason: 'Agreed' },
          rules: [{ id: 'HOST-01', title: 'Place', text: 'The country is named.', stages: [0], artifacts: ['vision'] }],
          ...more,
        }),
      );
      return used(`/projects/SDC/packs/${id}`);
    };
    const OWN_TEMPLATE = '/projects/SDC/templates/vision';
    const ownTemplate = async (edit) => {
      await call('POST', `${OWN_TEMPLATE}/own`);
      await savedDraft(OWN_TEMPLATE, edit);
      return used(OWN_TEMPLATE);
    };
    const own = { ownPack, ownTemplate, savedDraft, used };
    return {
      call,
      packNow,
      templateNow,
      savePack,
      saveTemplate,
      usePack,
      useTemplate,
      importNext,
      answerOcp,
      expectInOcp,
      agreeInOcp,
      planInOcp,
      ...own,
    };
  };
  const site = await modelsSite(t, {
    ...{ id, part: PACKS, title: PACKS_TITLE },
    ...given,
    async before(place) {
      place.giveRole(tom, 'platform_admin');
      place.signIn(tom);
      await before({ ...place, ...toolsOf(place) });
    },
  });
  const { read, until, type, texts } = site;
  const fill = async (values) => {
    for (const [name, text] of Object.entries(values)) await type(name, text);
  };
  const quote = JSON.stringify;
  /** Ticks or takes a tick away, as a person does it. */
  const tick = (name, value) =>
    read(`{ const one = document.querySelector('[name="${name}"][value="${value}"]'); one.focus(); one.click(); }`);
  const select = (name, value) =>
    read(
      `{ const one = document.querySelector('[name="${name}"]'); one.focus(); one.value = ${quote(value)}; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
    );
  /** Once the dialog is gone. */
  const takeOver = async () => {
    await site.confirm();
    await site.noDialog();
  };
  const lines = (card) => texts(`[data-card=${card}] tbody tr`);
  const mistakes = () => texts('[data-card=mistakes] li > span:last-child');
  const isOff = (selector) => read(`document.querySelector(${quote(selector)}).disabled`);
  const wrongInDialog = () =>
    read(
      "[...document.querySelectorAll('dialog [aria-invalid=true]')].map((one) => [one.name, document.getElementById(one.name + '-hint').textContent])",
    );
  /** What is focused: its first data attribute, its name, its id or its tag. */
  const focus = () =>
    read(
      "(() => { const one = document.activeElement; const data = [...one.attributes].find(({ name }) => name.startsWith('data-')); return data ? data.name + (data.value ? '=' + data.value : '') : one.name || one.id || one.tagName; })()",
    );
  const isFocused = (selector) => until(`document.activeElement?.matches(${quote(selector)})`);
  const menu = async () => {
    await site.size(1280);
    return texts('.side a .t');
  };
  const own = { fill, tick, select, takeOver, lines, mistakes, isOff, wrongInDialog, focus, isFocused, menu };
  return { ...site, ...toolsOf(site), ...own };
}
