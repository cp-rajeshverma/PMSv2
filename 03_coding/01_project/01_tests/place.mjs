// SIA with its real modules and invented people, in a temporary folder. Projects are made by the tests.
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { folderWith } from '../../00_foundation/01_tests/folder.mjs';
import { until } from '../../00_foundation/01_tests/installation.mjs';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { createExchange } from '../../00_foundation/02_code/packages/exchange.mjs';
import { createFolders } from '../../00_foundation/02_code/packages/folders.mjs';
import { createJobs } from '../../00_foundation/02_code/packages/jobs.mjs';
import { createLog } from '../../00_foundation/02_code/packages/log.mjs';
import { createServer } from '../../00_foundation/02_code/packages/server.mjs';
import { modulesOf } from '../../00_foundation/02_code/sia/modules.mjs';
import { questionApi, runApi } from '../../02_run/02_code/sia/server/service.mjs';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import { emptyOf, insert } from '../../04_user-access/01_tests/place.mjs';
import { accessApi } from '../../04_user-access/02_code/sia/server/service.mjs';
import { visionApi } from '../../05_vision/02_code/sia/server/service.mjs';
import { usageApi } from '../../06_usage/02_code/sia/server/service.mjs';
import { libraryApi, libraryService, modelApi } from '../../08_configuration/02_code/sia/server/service.mjs';
import { discoveryApi, journeyApi } from '../../09_discovery/02_code/sia/server/service.mjs';
import { reviewApi } from '../../10_review/02_code/sia/server/service.mjs';
import { projectApi } from '../02_code/sia/server/service.mjs';

const ADDRESS = 'https://sia.example.com';
const AT = '2026-12-27T09:00:00Z';
const TIMES = { created_at: AT, changed_at: AT };
/** SOFTSMITH is the own company, with Meera as platform admin. Elena and Paul work for the customer AISMITH. */
export const PEOPLE = { meera: 1, rajesh: 2, elena: 3, paul: 4, tom: 5 };
const USERS = [
  [PEOPLE.meera, 1, 'meera-shah', 'Meera Shah'],
  [PEOPLE.rajesh, 1, 'rajesh-v', 'Rajesh V'],
  [PEOPLE.elena, 2, 'elena-rossi', 'Elena Rossi'],
  [PEOPLE.paul, 2, 'paul-weber', 'Paul Weber'],
  [PEOPLE.tom, 1, 'tom-berg', 'Tom Berg'],
];

const PROFILE = {
  title: 'Software Development Center',
  description: '',
  customer: '',
  primary_domain: null,
  other_domain: '',
  secondary_domain: null,
  sub_domains: [],
  other_sub_domains: '',
  regions: [],
  data_types: [],
  packs: [],
  packs_removed: [],
  compliance_owner: '',
  repository_folder: '',
  output_folder: '',
};
/** What the form sends for a new project. */
export const form = ({ code = 'SDC', ...profile } = {}) => ({ code, profile: { ...PROFILE, ...profile } });

const documents = readContracts(resolve(import.meta.dirname, '../../..'));
const asText = (file) =>
  JSON.stringify(documents.get(file)).replaceAll('../../00_foundation/05_contracts/common.yaml', 'https://x/common');
const ajv = new Ajv({ strict: false });
ajv.addSchema({ $id: 'https://x/common', ...JSON.parse(asText('02_design/00_foundation/05_contracts/common.yaml')) });
ajv.addSchema({ $id: 'https://x/project', ...JSON.parse(asText('02_design/01_project/02_contracts/api.yaml')) });
export const fits = ajv.compile({ $ref: 'https://x/project#/components/schemas/ProjectAnswer' });
export const fitsRevisions = ajv.compile({ $ref: 'https://x/project#/components/schemas/RevisionListAnswer' });
export const fitsFolders = ajv.compile({ $ref: 'https://x/project#/components/schemas/FoldersAnswer' });
export const fitsCheck = ajv.compile({ $ref: 'https://x/project#/components/schemas/FolderCheckAnswer' });
export const fitsSuggestion = ajv.compile({ $ref: 'https://x/project#/components/schemas/SuggestionAnswer' });
export const fitsOptions = ajv.compile({ $ref: 'https://x/project#/components/schemas/OptionsAnswer' });
export const fitsList = ajv.compile({ $ref: 'https://x/project#/components/schemas/ProjectListAnswer' });

/** For a second library service, as a later build brings it: the features of this one are saved already. */
export const withFeatures = (access) => ({ ...access, declareFeatures() {} });

/**
 * sender: what answers instead of a model, see 08_configuration/01_tests/models-place.mjs. Without it no key is set. pause: of modulesOf.
 * address and pages: for a test in a browser. newMark: of modulesOf. earlierLibrary: the content of an earlier library.json,
 * for an installation that has not imported the one of this build. files: in the folder that also has the workspace, for example 'workspace/a/b.md'.
 */
export async function siaOf(t, { address = ADDRESS, pages, files = {}, newMark, earlierLibrary, sender, pause } = {}) {
  const place = await emptyOf(t);
  const ofPlatform = { 'platform/sia.db': 'data', 'exchange/.keep': '' };
  const root = realpathSync.native(folderWith(t, { 'workspace/.keep': '', ...ofPlatform, ...files }));
  const outside = (...names) => join(root, ...names);
  const inside = (...names) => join(root, 'workspace', ...names);
  const folders = createFolders({ workspace: inside(), platform: [outside('platform')] });
  const { database, change, now } = place;
  place.addOwner();
  const lines = [];
  const log = createLog({ write: (line) => lines.push(line), now });
  const jobs = createJobs({ database, now, log });
  t.after(() => jobs.close({ seconds: 0 })); // also after a failed test: otherwise its process would never end
  const exchangeOf = (app) => createExchange({ folder: outside('exchange'), app, log });
  const exchange = exchangeOf('sia');
  const settings = { ADDRESS: address, OWN_COMPANY: 'SOFTSMITH' };
  const modules = modulesOf({ folders, database, now, jobs, exchange, settings, log, newMark, sender, pause });
  const { access, projects, library, runs, usage, vision, discovery, models, review } = modules;
  const features = access.saveFeatures();
  if (earlierLibrary) {
    const activity = activityService({ now });
    const ofEarlier = { database, now, activity, access: withFeatures(access), log, library: earlierLibrary };
    libraryService(ofEarlier).loadFirst();
  }
  library.loadFirst(); // the real one, as a start does it. It changes nothing when an earlier one is loaded
  usage.loadFirst();
  models.loadFirst();
  const add = (table, row) => change((transaction) => insert(transaction, table, { ...TIMES, ...row }));
  add('organization', { id: 2, org_id: 2, code: 'aismith', name: 'AISMITH' });
  for (const [id, org_id, code, name] of USERS)
    add('user', { id, org_id, code, name, email: `${code}@x.example`, password_hash: 'hash' });
  const orgOf = (user) => database.get('SELECT org_id FROM user WHERE id = ?', [user]).org_id;
  const giveRole = (user_id, role, project_id = null) => {
    const { id: role_id } = database.get('SELECT id FROM role WHERE code = ?', [role]);
    add('user_role_map', { org_id: orgOf(user_id), user_id, role_id, project_id });
  };
  giveRole(PEOPLE.meera, 'platform_admin');

  /** What the check of a request gives. */
  const person = (id, role = 'Project admin') => {
    const { name } = database.get('SELECT name FROM user WHERE id = ?', [id]);
    return { id, name, role };
  };
  const create = (given = {}, by = person(PEOPLE.meera, 'Platform admin')) =>
    projects.createProject(by, form(given), database.change);
  /** Saves with the version of now. given: what differs from an empty form. */
  const save = (
    given = {},
    { by = person(PEOPLE.meera, 'Platform admin'), code = 'SDC', as = 'update', version } = {},
  ) => {
    const seen = version ?? database.get('SELECT version FROM project WHERE code = ?', [code]).version;
    return projects.saveProject(by, code, { version: seen, save: as, profile: form(given).profile });
  };
  /** Sets columns of a project, as the stories to come will do it. */
  const setProject = (set, code = 'SDC') => {
    change((transaction) => transaction.run(`UPDATE project SET ${set} WHERE code = ?`, [code]));
    if (!set.includes("'in_review'")) return;
    // In review there is always somebody who has sent it.
    const { id, org_id } = projects.findProject(code);
    const revision = database.get('SELECT max(id) AS id FROM project_revision WHERE project_id = ?', [id]).id;
    add('project_approval', { org_id, project_id: id, revision_id: revision, step: 'sent', created_by: PEOPLE.rajesh });
  };
  /** Approves the current revision, without the rules of approving. */
  const approve = (code = 'SDC') => {
    setProject("status = 'approved', version = version + 1", code);
    change((transaction) =>
      transaction.run(
        `UPDATE project_revision SET approved_at = '2026-12-27T10:00:00Z'
         WHERE (project_id, number) = (SELECT id, revision FROM project WHERE code = ?)`,
        [code],
      ),
    );
  };
  /** Everything that can change, to see that a refused request changed nothing. */
  const all = () =>
    [
      'project',
      'project_revision',
      'project_choice',
      'project_approval',
      'organization',
      'user',
      'user_role_map',
      'activity',
      'request_key',
      'job',
    ].map((table) => database.all(`SELECT * FROM ${table} ORDER BY id`).map((row) => ({ ...row })));
  const entries = () =>
    place
      .entries()
      .filter(({ action }) => !['feature_update', 'library_load', 'model_load', 'routing_load'].includes(action));
  const projectId = (code) => database.get('SELECT id FROM project WHERE code = ?', [code]).id;

  /** Runs the jobs that are due now, as a server does it after its start. */
  const runJobs = async () => {
    jobs.open();
    const isOpen = ({ status, next_attempt_at: next }) =>
      status === 'running' || (status === 'waiting' && next <= timeText(now()));
    await until(() => !database.all('SELECT * FROM job').some(isOpen));
    await jobs.close({ seconds: 5 });
  };
  const server = createServer({
    log,
    health: {},
    address,
    pages,
    check: access.check,
    features,
    database,
    now,
    apis: [
      ...[accessApi(access), projectApi(projects), runApi(runs), questionApi(runs)],
      ...[
        visionApi(vision),
        discoveryApi(discovery),
        journeyApi(discovery),
        reviewApi(review),
        usageApi(usage),
        modelApi(models),
        libraryApi(library),
      ],
    ],
  });
  t.after(() => {
    const closed = server.close();
    server.server.closeAllConnections(); // otherwise an answer that a page never read keeps it open for a minute
    return closed;
  });
  const signIn = (user_id) => {
    const secret = String(user_id).repeat(43);
    const at = timeText(now());
    const token_hash = createHash('sha256').update(secret).digest('hex');
    add('user_session', {
      org_id: orgOf(user_id),
      user_id,
      token_hash,
      last_used_at: at,
      expires_at: '2099-01-01T00:00:00Z',
    });
    return `__Host-sia_session=${secret}`;
  };
  const send = async (method, url, { body, cookie, key, page } = {}) => {
    const answer = await server.inject({
      method,
      url: `/api/v1${url}`,
      headers: {
        origin: address,
        ...(cookie ? { cookie } : {}),
        ...(key ? { 'request-key': key } : {}),
        ...(page ? { 'page-person': page } : {}),
      },
      ...(body ? { payload: body } : {}),
    });
    return { status: answer.statusCode, body: answer.json(), set: answer.headers['set-cookie'] };
  };
  const disk = { folders, inside, outside, exchange, exchangeOf, jobs, runJobs };
  const tools = {
    ...disk,
    add,
    giveRole,
    person,
    create,
    save,
    setProject,
    approve,
    all,
    entries,
    projectId,
    signIn,
    send,
  };
  return {
    ...place,
    ...tools,
    access,
    projects,
    library,
    runs,
    usage,
    vision,
    discovery,
    models,
    review,
    server,
    lines,
  };
}

/** What a refused action says: [status, code, the wrong fields]. */
export function refusal(work) {
  try {
    work();
  } catch (error) {
    if (!error.status) throw error;
    return [error.status, error.code, error.more.fields ?? {}];
  }
  return 'accepted';
}
