// What the key flows of the stages share: a project that is approved, what colleagues do while SIA is stopped, and waiting
// for what SIA does by itself.
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { findScripts, openDatabase } from '../../00_foundation/02_code/packages/database.mjs';
import { createExchange } from '../../00_foundation/02_code/packages/exchange.mjs';
import { createFolders } from '../../00_foundation/02_code/packages/folders.mjs';
import { createJobs } from '../../00_foundation/02_code/packages/jobs.mjs';
import { modulesOf } from '../../00_foundation/02_code/sia/modules.mjs';
import { CHOICES } from '../../01_project/01_tests/complete.mjs';
import { addRajesh } from '../../01_project/01_tests/flow.mjs';
import { form, PEOPLE } from '../../01_project/01_tests/place.mjs';

export const QUIET = { info() {}, warn() {}, error() {} };
const SECONDS = 20;

/**
 * What colleagues do while SIA is stopped, by the rules of the services: nobody else can open its database while it runs.
 * Documents come from the test stage, because no stage is built yet. The jobs stay in the database, and SIA does them after
 * its start. So the process of SIA has nothing of the test in it.
 */
export async function meanwhile(env, work) {
  const now = () => new Date();
  const { DATABASE_FILE: file, BACKUP_DIR: backupFolder } = env;
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const database = await openDatabase({ app: 'sia', file, backupFolder, scripts, now, log: QUIET });
  try {
    const parts = {
      folders: createFolders({ workspace: env.WORKSPACE_DIR, platform: [] }),
      exchange: createExchange({ folder: env.EXCHANGE_DIR, app: 'sia', log: QUIET }),
      jobs: createJobs({ database, now, log: QUIET }), // never opened
    };
    const modules = modulesOf({ database, now, settings: env, log: QUIET, ...parts });
    const person = (id, role) => ({ id, name: id === PEOPLE.meera ? 'Meera Shah' : 'Rajesh V', role });
    await work({ ...modules, database, person });
  } finally {
    database.close();
  }
}

/**
 * SDC with real folders, created and approved by Meera, and sent by Rajesh, who gets an account in between. How they do it
 * on the pages is the flow of 01_project.
 */
export async function approvedProject(env, repository) {
  const people = ({ person }) => [person(PEOPLE.meera, 'Platform admin'), person(PEOPLE.rajesh, 'Project admin')];
  await meanwhile(env, async (modules) => {
    modules.library.loadFirst(); // as the first start of SIA does it
    const folders = { repository_folder: repository, output_folder: join(repository, 'sia') };
    const given = { description: 'Teams order parts.', customer: 'AISMITH', ...CHOICES, ...folders };
    await modules.projects.createWithFolders(people(modules)[0], form(given), modules.database.change);
  });
  addRajesh(env);
  await meanwhile(env, async (modules) => {
    const { projects } = modules;
    const [meera, rajesh] = people(modules);
    const seen = () => ({ version: projects.getProject(meera, 'SDC').data.version });
    await projects.sendProject(rajesh, 'SDC', seen());
    projects.approveProject(meera, 'SDC', seen());
  });
}

/**
 * Waits until something is as wanted. Otherwise the test says what it is instead. A file can get its name, or go, between
 * the look into its folder and reading it: then the next look counts.
 */
export async function becomes(get, wanted, what) {
  const end = Date.now() + SECONDS * 1000;
  const look = async () => {
    try {
      return await get();
    } catch (error) {
      if (!['ENOENT', 'EBUSY', 'EPERM'].includes(error.code)) throw error;
      return error.message;
    }
  };
  let found = await look();
  while (!isDeepStrictEqual(found, wanted) && Date.now() < end) {
    await sleep(50);
    found = await look();
  }
  assert.deepEqual(found, wanted, what);
}
