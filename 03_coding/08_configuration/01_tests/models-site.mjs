// SIA with models in a real browser. Stored answers take the place of a model, and jobs run as in a server.
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { siteOf as usageSite } from '../../06_usage/01_tests/site.mjs';
import { storedSender } from './models-place.mjs';

export { SDC, VISION } from '../../05_vision/01_tests/site.mjs';
export { BROKEN, failed, held, KEY, OPUS, SONNET, said } from './models-place.mjs';
export const PROJECT = '#/projects/SDC';
export const CALLS = `${PROJECT}/calls`;
export const MODELS = '#/models';
export const TITLE = 'Models and routing';

const { meera } = PEOPLE;

/** More tools for a test. limit: of SDC in dollars, or null. given: as for the site of usage. */
export async function siteOf(t, { limit = 20, before = () => {}, ...given } = {}) {
  const sender = storedSender();
  const toolsOf = (place) => {
    const { models, person, database, change } = place;
    const admin = person(meera, 'Platform admin');
    const versionOf = (code) => models.readProjectCalls(admin, code).data.version;
    /** What a colleague does meanwhile, by the rules of the service. */
    const setLimit = (dollars, code = 'SDC') =>
      models.saveLimit(admin, code, { version: versionOf(code), limit: dollars });
    const exclude = (...excluded) => models.saveAllowedModels(admin, 'SDC', { version: versionOf('SDC'), excluded });
    const configure = (work, by = meera) => {
      const { data } = models.readModelConfiguration();
      work(data.content);
      const body = { version: data.version, as_revision: false, content: data.content };
      return models.saveModelConfiguration(person(by, 'Platform admin'), body).data;
    };
    const calls = () => database.all('SELECT * FROM model_call ORDER BY id').map((row) => ({ ...row }));
    /** What calls cost already in this month, in millionths of a dollar. */
    const spend = (cost) =>
      change((transaction) =>
        transaction.run(
          `INSERT INTO usage (org_id, project_id, run_number, stage, activity_type, activity_subtype, activity_text,
             use_case, started_at, ended_at, source, requests, input, cache_write, cache_read, output, cost, session, mark,
             is_call, created_at, changed_at)
           SELECT org_id, id, NULL, 0, 'x', 'x', 'x', '', :at, :at, 'measured', 1, 1, 0, 0, 1, :cost, 'x', :mark, 1, :at, :at
           FROM project WHERE code = 'SDC'`,
          [{ at: place.now().toISOString().slice(0, 19).concat('Z'), cost, mark: `spent ${Math.random()}` }],
        ),
      );
    return { setLimit, exclude, configure, calls, spend };
  };
  const site = await usageSite(t, {
    ...given,
    sender,
    async before(place) {
      place.jobs.open();
      const tools = toolsOf(place);
      if (limit !== null) tools.setLimit(limit);
      await before({ ...place, ...tools, sender });
    },
  });
  const { read, until, press, choose, text } = site;
  const press_ = async (selector) => {
    await read(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    await press('Enter');
  };
  /** Chooses "SIA asks a model", with the keyboard. */
  const byModel = async () => {
    await press_('[data-way=model]');
    await until("document.querySelector('[data-by=model]').hidden === false");
  };
  const isRead = () => until("document.activeElement.id === 'check'");
  /** What the browser says beside a refusal that the test expects. */
  const others = (status) => site.problems.filter((one) => !one.includes(`status of ${status} `));
  const receivers = () => text('[data-card=answer] dl');
  return { ...site, ...toolsOf(site), sender, press: press_, key: press, choose, byModel, isRead, receivers, others };
}
