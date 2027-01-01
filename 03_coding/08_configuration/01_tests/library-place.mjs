// Packs and templates on pages: the real modules of SIA with the real library, and requests through the API. Everything is invented.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { withFeatures } from '../../01_project/01_tests/place.mjs';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import { STAFFDESK } from '../../05_vision/01_tests/place.mjs';
import deliveredLibrary from '../02_code/sia/server/library.json' with { type: 'json' };
import { libraryService } from '../02_code/sia/server/service.mjs';
import { example, held, meera, modelsOf, paul, rajesh, said, tom } from './models-place.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const CONTRACT = '02_design/08_configuration/02_contracts/api-library.yaml';
const documents = readContracts(ROOT);
const ajv = new Ajv({ strict: false });
const idOf = (file) => `https://x/${file}`;
for (const [file, document] of documents) ajv.addSchema({ ...document, $id: idOf(file) }, undefined, undefined, false);
const schemaOf = (name) => ajv.compile({ $ref: `${idOf(CONTRACT)}#/components/schemas/${name}` });
const error = ajv.compile({
  $ref: `${idOf('02_design/00_foundation/05_contracts/common.yaml')}#/components/schemas/Error`,
});
const FITS = {
  ...{ packs: schemaOf('PacksAnswer'), pack: schemaOf('PackAnswer'), pdf: schemaOf('PdfAnswer') },
  ...{ templates: schemaOf('TemplatesAnswer'), template: schemaOf('TemplateAnswer') },
  ...{ trial: schemaOf('TrialAnswer'), checked: schemaOf('CheckedAnswer') },
};
const TABLES = {
  library_item: 'SELECT * FROM library_item ORDER BY id',
  library_item_revision: 'SELECT * FROM library_item_revision ORDER BY id',
  library_draft: 'SELECT * FROM library_draft ORDER BY id',
  library_file: 'SELECT id, org_id, revision_id, name, bytes, content_hash, created_by FROM library_file ORDER BY id',
  activity: 'SELECT * FROM activity ORDER BY id',
};
export const REASON = 'Decided by the platform admin';
export const PDF = Buffer.from('%PDF-1.7\nAn invented file');
export { example };

/** onlyInOther: Paul has a role in OCP and none in SDC. Meera and Tom are platform admins. OCP belongs to the own company and has an active run with its answers, SDC to a customer. */
export async function libraryPagesOf(t, { onlyInOther = false, ...given } = {}) {
  const place = await modelsOf(t, given);
  const { go, database, access, now } = place;
  place.giveRole(tom, 'platform_admin');
  place.create({ code: 'OCP', title: 'Own company project' });
  place.approve('OCP');
  await place.started('Try it', null, { by: meera, code: 'OCP' });
  if (onlyInOther) {
    place.database.housekeeping((transaction) =>
      transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id = ?', [paul]),
    );
    place.giveRole(paul, 'architect', place.projectId('OCP'));
  }
  const answered = await place.put(STAFFDESK, { code: 'OCP' });
  assert.equal(answered.status, 200, JSON.stringify(answered.body));
  const call = (kind, wanted) => async (answer) => {
    const { status, body } = await answer;
    const fits = status === wanted ? FITS[kind] : error;
    if (fits) assert.ok(fits(body), JSON.stringify([status, body.data?.id ?? body, fits.errors]));
    return { status, body };
  };
  const good = async (answer) => {
    const { status, body } = await answer;
    const reason = () => place.lines.findLast((line) => line.includes('request_failed')) ?? '';
    assert.ok(status < 300, `${JSON.stringify(body)} ${status === 500 ? reason() : ''}`);
    return body;
  };
  /** The same tools for the platform and for one project. base: '' or /projects/SDC. by: who asks if nobody else is named. */
  const toolsAt = (base, by) => {
    const [PACKS, T] = [`${base}/packs`, `${base}/templates/vision`];
    const list = (more = {}) => call('packs', 200)(go('GET', PACKS, { by, ...more }));
    const read = (id = 'dpdp', query = '', more = {}) =>
      call('pack', 200)(go('GET', `${PACKS}/${id}${query}`, { by, ...more }));
    const add = (body, more = {}) => call('pack', 201)(go('POST', PACKS, { by, body, ...more }));
    const put = (body, { id = 'dpdp', ...more } = {}) =>
      call('pack', 200)(go('PUT', `${PACKS}/${id}/draft`, { by, body, ...more }));
    const drop = (version, { id = 'dpdp', ...more } = {}) =>
      go('DELETE', `${PACKS}/${id}/draft?version=${version}`, { by, ...more });
    const use = (body, { id = 'dpdp', ...more } = {}) =>
      call('pack', 200)(go('POST', `${PACKS}/${id}/use`, { by, body, ...more }));
    const confirm = (body, { id = 'dpdp', ...more } = {}) =>
      call('pack', 200)(go('POST', `${PACKS}/${id}/confirm`, { by, body, ...more }));
    const offer = (body, { id = 'dpdp', ...more } = {}) =>
      call('pack', 200)(go('PUT', `${PACKS}/${id}/offered`, { by, body, ...more }));
    const attach = ({ content = PDF, ...body }, { id = 'dpdp', ...more } = {}) => {
      const sent = { ...body, content: content.toString('base64') };
      return call('pack', 201)(go('POST', `${PACKS}/${id}/pdf`, { by, body: sent, ...more }));
    };
    const pdf = (revision = 'r0.1', { id = 'dpdp', ...more } = {}) =>
      call('pdf', 200)(go('GET', `${PACKS}/${id}/pdf/${revision}`, { by, ...more }));
    const templates = (more = {}) => call('templates', 200)(go('GET', `${base}/templates`, { by, ...more }));
    const template = (query = '', more = {}) => call('template', 200)(go('GET', `${T}${query}`, { by, ...more }));
    const putTemplate = (body, more = {}) => call('template', 200)(go('PUT', `${T}/draft`, { by, body, ...more }));
    const dropTemplate = (version, more = {}) => go('DELETE', `${T}/draft?version=${version}`, { by, ...more });
    const useTemplate = (body, more = {}) => call('template', 200)(go('POST', `${T}/use`, { by, body, ...more }));
    const where = { version: 1, project: 'OCP', run: 'RUN-001', prompt: 'A' };
    const tryIt = (body, more = {}) =>
      call('trial', 200)(go('POST', `${T}/trial`, { by, body: { ...where, ...body }, ...more }));
    const checkIt = (body, more = {}) =>
      call('checked', 200)(go('POST', `${T}/trial/check`, { by, body: { ...where, ...body }, ...more }));
    /** Only of a project. */
    const begin = (more = {}) => call('template', 201)(go('POST', `${T}/own`, { by, ...more }));
    const end = (version, { draft, ...more } = {}) =>
      call(
        'template',
        200,
      )(go('DELETE', `${T}/own?version=${version}${draft ? `&draft=${draft}` : ''}`, { by, ...more }));

    const bodyOf = ({ draft, revision, content: inUse }, edit) => {
      const content = structuredClone(draft?.content ?? inUse);
      edit(content);
      return { seen: draft?.version ?? null, begun_from: draft ? draft.begun_from : revision, content };
    };
    /** Saves a draft of what is there now, changed by edit(content). Has to work, also with mistakes. */
    const draft = async (edit = () => {}, { id = 'dpdp', ...more } = {}) => {
      const { data } = await good(read(id));
      return good(put(bodyOf(data, edit), { id, ...more }));
    };
    const draftTemplate = async (edit, more = {}) => {
      const { data } = await good(template());
      return good(putTemplate(bodyOf(data, edit), more));
    };
    /** The same and into use. */
    const change = async (edit, { id = 'dpdp' } = {}) => {
      const { data } = await draft(edit, { id });
      return good(use({ version: data.draft.version, reason: REASON }, { id }));
    };
    const changeTemplate = async (edit) => {
      const { data } = await draftTemplate(edit);
      return good(useTemplate({ version: data.draft.version, reason: REASON }));
    };
    return {
      ...{
        list,
        read,
        add,
        put,
        drop,
        use,
        confirm,
        offer,
        attach,
        pdf,
        templates,
        template,
        putTemplate,
        dropTemplate,
      },
      ...{ useTemplate, tryIt, checkIt, begin, end, draft, draftTemplate, change, changeTemplate },
    };
  };
  /** What belongs to one project. Rajesh is project admin of SDC, and Meera of OCP, which she made. */
  const ofProject = (code = 'SDC', by = code === 'SDC' ? rajesh : meera) => {
    const tools = toolsAt(`/projects/${code}`, by);
    /** A pack of the project that is in use, with this rule. */
    const pack = async (id, rules = [newRule('HOST-01')], more = {}) => {
      await good(tools.add({ id, short_name: more.short_name ?? id }));
      return tools.change(
        (content) =>
          Object.assign(content, { name: `Pack ${id}`, standard: 'x', scope: 'x', reason: 'Agreed', rules, ...more }),
        { id },
      );
    };
    return { ...tools, pack };
  };

  /** SDC has these packs from now on, as if somebody had chosen them. */
  const choosePacks = (...ids) => {
    const revision = database.get(
      "SELECT r.id, r.org_id FROM project p JOIN project_revision r ON r.project_id = p.id AND r.number = p.revision WHERE p.code = 'SDC'",
    );
    for (const value of ids)
      place.add('project_choice', { org_id: revision.org_id, revision_id: revision.id, kind: 'pack', value });
  };

  const rows = (table) => database.all(TABLES[table]).map((row) => ({ ...row }));
  const everything = () => JSON.stringify(Object.keys(TABLES).map(rows));
  /** A refused request changes nothing. Gives [status, code, message, fields]. */
  const refused = async (work) => {
    const before = everything();
    const { status, body } = await work();
    assert.ok(status >= 400, `accepted with ${status}`);
    assert.equal(everything(), before);
    return [status, body.code, body.message, body.fields];
  };
  const entriesOf = (action) =>
    rows('activity')
      .filter((row) => row.action === action)
      .map(({ text, reason, changed, created_by }) => ({
        text,
        reason,
        changed: JSON.parse(changed),
        by: created_by,
      }));

  /** The next version of the library, changed by edit(library). Gives its service, as the command makes one. */
  let version = deliveredLibrary.version;
  const delivered = (edit) => {
    const library = structuredClone(deliveredLibrary);
    version += 1;
    library.version = version;
    edit(library);
    const activity = activityService({ now });
    return libraryService({ database, now, activity, access: withFeatures(access), library });
  };
  const own = {
    ...toolsAt('', meera),
    ...{ ofProject, delivered, choosePacks, rows, everything, refused, entriesOf, good },
  };
  return { ...place, ...own };
}
export { held, meera, paul, rajesh, said, tom };
/** The template of the vision in a library: others come before it. */
export const visionIn = ({ templates }) => templates.find(({ id }) => id === 'vision');
export const pack = (library, id = 'dpdp') => library.packs.find((one) => one.id === id);
export const newRule = (id, more = {}) => ({
  id,
  title: 'A new rule',
  text: 'Something is described.',
  stages: [2],
  artifacts: ['brd'],
  ...more,
});
