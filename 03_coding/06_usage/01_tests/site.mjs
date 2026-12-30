// SIA with usage in a real browser: what was counted before somebody looks. Answers are counted by the real modules, and
// entries of the token log are rows, as the command writes them. The tests never use the inside of the service.
import assert from 'node:assert/strict';
import { CONTRAST, FITS } from '../../00_foundation/01_tests/browser.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { ANSWERED, siteOf as visionSite } from '../../05_vision/01_tests/site.mjs';

export { SDC, VISION } from '../../05_vision/01_tests/site.mjs';
export const PROJECT = '#/projects/SDC';
export const USAGE = `${PROJECT}/usage`;
export const PRICES = '#/prices';
export const OPUS = 'claude-opus-5-6';
export const NOT_SHOWN = 'Tokens and cost are shown only to people of the company that runs this platform.';
/** What nobody of a customer may read anywhere: an amount, or a word about it. */
export const TRACE = /\$\s?\d|\btokens?\b|\bcosts?\b|\busage\b|model prices|no price|estimated|not measured/i;

const { rajesh } = PEOPLE;
const LOGGED = {
  ...{ run_number: null, stage: 5, activity_type: 'Coding', activity_subtype: 'Story', activity_text: 'Built a story' },
  ...{ use_case: 'Runs', started_at: '2026-12-01T09:00:00Z', ended_at: '2026-12-01T10:30:00Z' },
  ...{ provider: 'Anthropic', model: 'Claude Opus', model_version: '5.6', source: 'measured', requests: 3 },
  ...{ input: 12, cache_write: 1000, cache_read: 20_000, output: 300, cost: 15_048, session: 'one', note: '' },
};

/** More tools for a test. given: as for the site of the vision. before(place): what was counted already. */
export async function siteOf(t, given = {}) {
  let number = 0;
  const countingOf = (place) => {
    const { sendAs, saveAs, answerFor, later, add, projectId, database } = place;
    const asked = async (method, path, more) => {
      const { status, body } = await sendAs(method, path, more);
      assert.equal(status, 200, JSON.stringify(body));
      return body;
    };
    /**
     * Somebody pastes the answer to a chunk, and SIA reads it, "minutes" after the prompt was made. Gives what an entry is
     * calculated from: { prompt, answer }, both in characters. run: has to be the active one.
     */
    const count = async (chunk, { by = rajesh, model = null, minutes = 5, run = 'RUN-002' } = {}) => {
      if (!(await place.visionNow(run)).data.revision) await saveAs(rajesh, { ...ANSWERED, run });
      const { data } = await asked('GET', `/prompts/${chunk}`, { by, run });
      const content = await answerFor(chunk);
      later(minutes);
      const body = { kind: 'answer', content, made_from: data.made_from, model };
      await asked('POST', `/prompts/${chunk}/check`, { by, run, body });
      return { prompt: data.characters, answer: [...content].length };
    };
    /** Entries of the token log. more: what differs from LOGGED. */
    const logged = (code, ...entries) => {
      const { org_id } = database.get('SELECT org_id FROM project WHERE code = ?', [code]);
      for (const more of entries) {
        number += 1;
        add('usage', { org_id, project_id: projectId(code), ...LOGGED, mark: `line ${number}`, ...more });
      }
    };
    return { count, logged };
  };
  const { before = () => {}, ...more } = given;
  const site = await visionSite(t, {
    ...{ part: USAGE, title: 'Usage' },
    ...more,
    before: (place) => before({ ...place, ...countingOf(place) }),
  });
  const { read, until, texts, inPage, size } = site;
  /** The cells of the entries, each as its lines. */
  const entries = () =>
    read(
      "[...document.querySelectorAll('[data-entries] tbody tr')].map((row) => [...row.cells].map((one) => { const copy = one.cloneNode(true); copy.querySelector('details')?.remove(); return copy.innerHTML.split('<br>').map((line) => line.replace(/<[^>]+>/g, ' ').replaceAll('&amp;', '&').replace(/\\s+/g, ' ').trim()); }))",
    );
  const tiles = () => texts('.kpi');
  const byRun = () => texts('[data-runs] tbody tr');
  /** Once the list that was asked for is there. */
  const settled = () => until("document.querySelector('[data-part=entries]')?.getAttribute('aria-busy') === null");
  /** Chooses in a filter, as a person does it. */
  const filter = async (name, value) => {
    await read(
      `{ const one = document.querySelector('#u-${name}'); one.focus(); one.value = '${value}'; one.dispatchEvent(new Event('change', { bubbles: true })); }`,
    );
    await settled();
  };
  const filters = () => inPage('.filters select', 'one.value');
  const page = async (name, index = 0) => {
    await read(
      `{ const one = [...document.querySelectorAll('.pager button')].filter((button) => button.textContent === '${name}')[${index}]; one.focus(); one.click(); }`,
    );
    await settled();
  };
  const focus = () => read('document.activeElement.id || document.activeElement.tagName');
  /** Contrast, width and names of the fields, wide and on a phone, light and dark (S09-6). */
  const lookAt = async (what) => {
    for (const width of [1280, 390]) {
      await size(width);
      for (const mode of ['light', 'dark']) {
        await read(`document.documentElement.dataset.theme = '${mode}'`);
        const contrast = await read(CONTRAST);
        assert.ok(contrast >= 4.5, `${what} ${width} ${mode}: ${contrast}`);
      }
      assert.equal(await read(FITS), true, `${what} ${width}`);
      const nameless =
        "[...document.querySelectorAll('#view input, #view select, #view textarea, dialog input, dialog select')].filter((one) => !one.labels?.length && !one.getAttribute('aria-label')).length";
      assert.equal(await read(nameless), 0, `${what} ${width}`);
      const broken =
        "[...document.querySelectorAll('td.oneline')].filter((one) => getComputedStyle(one).whiteSpace !== 'nowrap').length";
      assert.equal(await read(broken), 0, `${what} ${width}`);
    }
    await size(1280);
  };
  const own = { entries, tiles, byRun, settled, filter, filters, page, focus, lookAt };
  return { ...site, ...countingOf(site), ...own };
}

const numbers = new Intl.NumberFormat('en-US');
export const numberOf = (number) => numbers.format(number);
/** RULE-USE-08, calculated here again. each: characters for one token. */
export const tokensOf = ({ prompt, answer }, each) =>
  [prompt, answer].map((characters) => Math.ceil((characters * 10) / (each * 10)));
/** RULE-USE-13 and RULE-USE-17 with $4 and $20. */
export const costOf = ([input, output]) => {
  const amount = input * 4 + output * 20;
  return amount < 10_000 ? 'less than $0.01' : `$${(Math.floor((amount + 5000) / 10_000) / 100).toFixed(2)}`;
};
