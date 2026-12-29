// A project that is complete, for tests that take steps with it through the API.
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { form, PEOPLE, siaOf } from './place.mjs';

const { meera, rajesh } = PEOPLE;
export const CHOICES = { primary_domain: 'retail', regions: ['in'], data_types: ['personal'], packs: ['dpdp'] };

/** SDC, complete and with its folders, created by Rajesh, who is its project admin. Everybody is signed in. more: of siaOf. */
export async function completeOf(t, given = {}, more = {}) {
  const sia = await siaOf(t, more);
  const { send, signIn, inside, database, create, giveRole, projectId, projects, person, later } = sia;
  create({ code: 'OWN', title: 'Own' });
  giveRole(rajesh, 'project_admin', projectId('OWN'));
  const cookies = Object.fromEntries(Object.values(PEOPLE).map((id) => [id, signIn(id)]));
  const FULL = {
    ...{ description: 'Teams order.', customer: 'AISMITH', ...CHOICES },
    ...{ repository_folder: inside('sdc'), output_folder: inside('sdc', 'sia'), ...given },
  };
  await projects.createWithFolders(person(rajesh), form(FULL), database.change);
  const versionOf = (code) => database.get('SELECT version FROM project WHERE code = ?', [code]).version;
  /** One step, a minute after the one before. */
  const step = (name, { by = meera, code = 'SDC', version = versionOf(code), ...more } = {}) => {
    later(1);
    return send('POST', `/projects/${code}/${name}`, { cookie: cookies[by], body: { version, ...more } });
  };
  const get = async (path = '', by = meera) =>
    (await send('GET', `/projects/SDC${path}`, { cookie: cookies[by] })).body;
  const put = (profile, { by = rajesh, as = 'update' } = {}) => {
    const body = { version: versionOf('SDC'), save: as, profile: form({ ...FULL, ...profile }).profile };
    return send('PUT', '/projects/SDC', { cookie: cookies[by], body });
  };
  const steps = () =>
    database.all('SELECT * FROM project_approval ORDER BY id').map(({ step: name, comment, created_by, org_id }) => ({
      ...{ name, comment, created_by, org_id },
    }));
  const entry = () => sia.entries().at(-1);
  /** A refused step changes nothing. */
  const refused = async (work) => {
    const before = sia.all();
    const { status, body } = await work();
    assert.deepEqual(sia.all(), before);
    return [status, body.code, body.message, body.fields];
  };
  return { ...sia, cookies, FULL, versionOf, step, get, put, steps, entry, refused };
}
export const canOf = ({ can }) =>
  Object.entries(can)
    .filter(([, { ok }]) => ok)
    .map(([name]) => name);

/** The next request that looks at the folders waits before the disk, until go() is called. */
export function holdNext(folders) {
  const real = folders.create;
  const { promise: gate, resolve: go } = Promise.withResolvers();
  const { promise: isWaiting, resolve: arrived } = Promise.withResolvers();
  folders.create = async (...given) => {
    folders.create = real;
    arrived();
    await gate;
    return real(...given);
  };
  return { isWaiting, go };
}
export const breakFolder = (path) => {
  rmSync(path, { recursive: true, force: true });
  writeFileSync(path, 'a file');
};
