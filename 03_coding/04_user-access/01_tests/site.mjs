// The server of SIA with the invented people, for tests that go through its routes.
import { createHash, scryptSync } from 'node:crypto';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { createLog } from '../../00_foundation/02_code/packages/log.mjs';
import { createServer } from '../../00_foundation/02_code/packages/server.mjs';
import projectContract from '../../01_project/02_code/sia/server/contract.json' with { type: 'json' };
import { accessApi } from '../02_code/sia/server/service.mjs';
import { peopleOf } from './place.mjs';

const ORIGIN = 'https://sia.example.com';
export const PASSWORD = 'correct horse battery';
export const NEW_COOKIE = /^__Host-sia_session=([\w-]{43}); Path=\/; HttpOnly; Secure; SameSite=Lax$/;
const COMMON = '02_design/00_foundation/05_contracts/common.yaml';
const ACCESS = '02_design/04_user-access/02_contracts/api.yaml';

export const hashOf = (text) => createHash('sha256').update(text).digest('hex');
/** The same format as in the application, with less work. */
export const cheapHash = (password) => {
  const salt = Buffer.from('salt-of-the-test');
  const hash = scryptSync(password, salt, 32, { N: 1024, r: 8, p: 1 });
  return `scrypt$1024$8$1$${salt.toString('base64url')}$${hash.toString('base64url')}`;
};
const HASH = cheapHash(PASSWORD);

const documents = readContracts(resolve(import.meta.dirname, '../../..'));
const ajv = new Ajv({ strict: false });
// The references between the files, as addresses that both know.
const asText = (file) =>
  JSON.stringify(documents.get(file)).replaceAll('../../00_foundation/05_contracts/common.yaml', 'https://x/common');
ajv.addSchema({ $id: 'https://x/common', ...JSON.parse(asText(COMMON)) });
ajv.addSchema({ $id: 'https://x/access', ...JSON.parse(asText(ACCESS)) });
/** Whether an answer fits its schema in the contract. */
export const fits = (name) => ajv.compile({ $ref: `https://x/access#/components/schemas/${name}` });

const PROJECTS = new Map([
  [1, { code: 'SIARAM', title: 'AI SDLC Pipe Platform' }],
  [2, { code: 'SDC', title: 'Software Development Center' }],
]);

/** The pages of SIA ask for the approved projects before the first one. Here none is approved. */
const { listProjects } = projectContract.operations;
const noProjects = {
  contract: { ...projectContract, operations: { listProjects: { ...listProjects, feature: 'signed_in' } } },
  handlers: {
    listProjects: () => ({ data: [], more: false, waiting: 0, can: { create: { ok: false, why: 'Not here.' } } }),
  },
};

/**
 * The server of SIA with eight people. Everybody who has signed up has the same password.
 * origin and pages: for a test in a browser.
 */
export async function siteOf(t, { origin: address = ORIGIN, pages } = {}) {
  const people = await peopleOf(t);
  const { database, change, newAccess, now } = people;
  change((transaction) => transaction.run('UPDATE user SET password_hash = ? WHERE password_hash IS NOT NULL', [HASH]));
  const access = newAccess({ projectWithId: (id) => PROJECTS.get(id) });
  const lines = [];
  const server = createServer({
    log: createLog({ write: (line) => lines.push(line), now }),
    health: {},
    address,
    pages,
    check: access.check,
    features: access.saveFeatures(),
    database,
    now,
    apis: [accessApi(access), noProjects],
  });
  t.after(() => server.close());
  const send = async (method, url, { body, cookie, network = '192.0.2.7', origin = ORIGIN } = {}) => {
    const answer = await server.inject({
      method,
      url: `/api/v1${url}`,
      remoteAddress: network,
      headers: { origin, ...(cookie ? { cookie } : {}) },
      ...(body ? { payload: body } : {}),
    });
    const set = answer.headers['set-cookie'];
    return { status: answer.statusCode, body: answer.json(), text: answer.body, set, cookie: set?.split(';')[0] };
  };
  const signIn = (code, password = PASSWORD, more = {}) =>
    send('POST', '/session', {
      body: { email: code.includes('@') ? code : `${code}@softsmith.example`, password },
      ...more,
    });
  const signOut = (cookie, more) => send('DELETE', '/session', { cookie, ...more });
  const isIn = (cookie) => {
    try {
      return access.check({ cookie }, 'signed_in').id;
    } catch (error) {
      return error.status;
    }
  };
  const sessions = () => database.all('SELECT * FROM user_session ORDER BY id').map((row) => ({ ...row }));
  const attempts = () => database.all('SELECT * FROM sign_in_attempt ORDER BY id').map((row) => ({ ...row }));
  const waits = () => people.entries().filter(({ action }) => action === 'user_wait');
  const set = (sql, ...values) => change((transaction) => transaction.run(sql, values));
  return { ...people, access, server, lines, send, signIn, signOut, isIn, sessions, attempts, waits, set };
}
