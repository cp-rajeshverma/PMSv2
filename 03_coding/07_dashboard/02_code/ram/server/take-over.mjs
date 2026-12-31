// Takes over what SIA published: the list of projects and the newest run of each. Everything comes from complete files, and a
// file is taken over whole or not at all.
import { setImmediate as giveWay } from 'node:timers/promises';
import Ajv from 'ajv/dist/2020.js';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { withLimit } from '../../../../00_foundation/02_code/packages/limit.mjs';
import { cleanLine } from '../../../../00_foundation/02_code/packages/text.mjs';
import { NO_FOLDER, problemOf } from './notices.mjs';
import listSchema from './project-list.schema.json' with { type: 'json' };
import runSchema from './published-run.schema.json' with { type: 'json' };
import * as store from './store.mjs';

const LIST = { kind: 'project-list', schemas: { 1: listSchema } };
const RUN = { kind: 'run', schemas: { 1: runSchema } };
const SECONDS_BETWEEN = 10;
const TIME_FOR_FOLDER = 5000; // milliseconds
const TIME_FOR_FILE = 30_000; // one can have 100 MB
/** These can change without a new file, so the next look tries again. */
const PASSING = ['unreachable', 'link', 'missing'];
/** Of SQLite: the database is in use, the disk has a problem or is full. */
const PASSING_WHILE_SAVING = [5, 6, 10, 13];
const isPassing = ({ errcode }) => PASSING_WHILE_SAVING.includes(errcode & 0xff);

const numberOfRun = (code) => Number(code.slice('RUN-'.length));

/**
 * parts: what other modules registered, by name: { schema, replace }. customerWork: what they do when a project gets another
 * customer. Gives { begin, look, problemsOf }.
 */
export function takingOver({ database, now, access, exchange, log, parts, customerWork }) {
  const ajv = new Ajv({ strict: false });
  const checks = new Map(); // name of a part: the function that checks it
  // What is known about the newest files: { mark: undefined to read it again, problem: for the notice }.
  let list = {};
  const runs = new Map(); // by the code of the project
  let folder; // the problem of the folder, or undefined
  const said = new Map(); // what is in the log already, so that it is there once and not every ten seconds
  let isEnding = false;
  let hasWaited = false; // whether this look has waited for a file in vain

  const sayOnce = (level, about, event, details) => {
    const text = JSON.stringify([event, details]);
    if (said.get(about) === text) return;
    said.set(about, text);
    log[level]('dashboard', event, details);
  };

  /** What stays known about a file that could not be taken over. The exchange module has its own problems in the log. */
  const failed = (file, error) => {
    if (error.isLate) return { problem: NO_FOLDER };
    if (PASSING.includes(error.reason)) return { problem: error.reason === 'missing' ? undefined : NO_FOLDER };
    if (!error.reason) {
      const { kind, project, number } = file;
      sayOnce('error', `file ${kind} ${project}`, 'not_taken_over', { kind, project, number, error: error.message });
      if (isPassing(error)) return { problem: problemOf(error) }; // it has nothing to do with the file
    }
    return { mark: file.mark, problem: problemOf(error) };
  };

  /* ---- The list of projects ---- */
  /** RULE-DSH-07: without a name it is the own company. */
  const customerOf = (transaction, name) =>
    cleanLine(name) === '' ? access.ownerId() : access.organizationNamed(transaction, name, null).id;

  function takeList({ projects, sequence }) {
    const wanted = new Map(projects.map((one) => [one.code, one]));
    if (wanted.size !== projects.length) throw new Error('The list names a project twice');
    database.housekeeping((transaction) => {
      const at = timeText(now());
      const known = store.allProjects(transaction);
      for (const project of known) {
        const line = wanted.get(project.code);
        // One that is not in the list any more keeps its title and customer.
        const org = line ? customerOf(transaction, line.customer) : project.org_id;
        const title = line?.title ?? project.title;
        const isActive = line?.status === 'approved' ? 1 : 0;
        if (org === project.org_id && title === project.title && isActive === project.is_active) continue;
        store.updateProject(transaction, { id: project.id, org, title, isActive, at });
        if (org === project.org_id) continue;
        store.changeOrganization(transaction, { project: project.id, org, at });
        for (const work of customerWork) work(transaction, { id: project.id, org_id: org, code: project.code });
      }
      const codes = new Set(known.map(({ code }) => code));
      for (const { code, title, customer, status } of projects) {
        if (codes.has(code) || status !== 'approved') continue; // an archived one was never here, and nobody would see it
        store.addProject(transaction, { org: customerOf(transaction, customer), code, title, at });
      }
    });
    log.info('dashboard', 'list_taken_over', { number: sequence, projects: projects.length });
  }

  /* ---- One run ---- */
  /** The place and the rule, never the value (S06-4). */
  const misfitOf = (name, schema, part) => {
    if (!checks.has(name)) checks.set(name, ajv.compile(schema));
    const check = checks.get(name);
    if (check(part)) return undefined;
    const [{ instancePath, message }] = check.errors;
    return `${instancePath || '/'} ${message}`;
  };

  function checkParts(content) {
    for (const [name, { schema }] of parts) {
      const part = content.parts[name];
      const problem = part !== undefined && misfitOf(name, schema, part);
      if (problem) throw new Error(`The part ${name} does not fit its contract: ${problem}`);
    }
  }

  function takeRun({ project: code, sequence, time, published_by, run, parts: content }) {
    database.housekeeping((transaction) => {
      const { id, org_id } = store.findProject(transaction, code);
      store.savePublish(transaction, {
        ...{ org: org_id, project: id, sequence, published_at: time, published_by },
        ...{ run_number: numberOfRun(run.code), purpose: run.purpose, run_started_at: run.started_at },
        at: timeText(now()),
      });
      const publish = { sequence, at: time, run: run.code };
      for (const [name, { replace }] of parts) replace(transaction, { id, org_id, code }, content[name], publish);
    });
    log.info('dashboard', 'run_taken_over', { project: code, number: sequence, run: run.code });
  }

  /* ---- One look at the folder ---- */
  const newestList = exchange && withLimit(() => exchange.newest(LIST.kind), TIME_FOR_FOLDER);
  const newestRuns = exchange && withLimit(() => exchange.newest(RUN.kind), TIME_FOR_FOLDER);

  const readers = new Map(); // by kind and project: { file, isLate, ask }. While one does not answer nobody asks for it again
  const readerOf = ({ kind, project }, schemas) => {
    const name = `${kind} ${project}`;
    if (!readers.has(name)) {
      const reader = { isLate: false };
      reader.ask = withLimit(() => exchange.read(reader.file, schemas), TIME_FOR_FILE);
      readers.set(name, reader);
    }
    return readers.get(name);
  };
  /**
   * The content of a file. When it does not come in time, this look ends for all: the next files would probably take as
   * long. From the next look on this file fails at once, so the others have their turn.
   */
  async function contentOf(file, schemas) {
    const reader = readerOf(file, schemas);
    reader.file = file;
    try {
      const content = await reader.ask();
      reader.isLate = false;
      return content;
    } catch (error) {
      if (error.isLate && !reader.isLate) hasWaited = true;
      reader.isLate = error.isLate === true;
      throw error;
    }
  }

  /** Reads one file and takes it over. Gives what is known about it then, or undefined when RAM stops meanwhile. */
  async function read(file, { schemas }, work) {
    try {
      const content = await contentOf(file, schemas);
      await giveWay(); // reading and saving are two pauses for a request, and not one long one
      if (isEnding) return undefined;
      await work(content);
      return { mark: file.mark };
    } catch (error) {
      return failed(file, error);
    }
  }

  async function lookAtList() {
    const [file] = await newestList();
    if (!file)
      list = {}; // nothing was published, or the folder is a new one. What RAM has stays
    else if (file.mark !== list.mark && !isEnding) list = (await read(file, LIST, takeList)) ?? list;
  }

  async function lookAtRuns() {
    const files = await newestRuns();
    const there = new Set(files.map(({ project }) => project));
    for (const code of runs.keys()) if (!there.has(code)) runs.delete(code);
    for (const file of files) {
      if (isEnding) return;
      const { project: code, number, mark } = file;
      const project = store.findProject(database, code);
      // RULE-DSH-05: it waits. One that is archived is known, and nobody has to do something.
      if (!project) sayOnce('warn', code, 'run_waits', { project: code, number });
      if (project?.is_active !== 1 || runs.get(code)?.mark === mark) continue;
      const known = await read(file, RUN, async (content) => {
        checkParts(content);
        await giveWay();
        if (isEnding) throw Object.assign(new Error('RAM stops'), { reason: 'missing' }); // the next start reads it
        takeRun(content);
      });
      if (known) runs.set(code, known);
      if (hasWaited) return;
      await giveWay();
    }
  }

  /** One look. It never throws, because the next one comes in any case. */
  async function look() {
    hasWaited = false;
    try {
      if (!exchange || access.ownOrganization() === undefined) return; // before the first person nobody owns a project
      await lookAtList();
      if (!hasWaited) await lookAtRuns();
      folder = undefined;
      if (said.delete('folder')) log.info('dashboard', 'folder_back');
    } catch (error) {
      folder = NO_FOLDER;
      const isFolder = error.reason || error.isLate;
      sayOnce(isFolder ? 'warn' : 'error', 'folder', isFolder ? 'folder_unreachable' : 'look_failed', {
        error: error.message,
      });
    }
  }

  /** Looks now, and again ten seconds after the end of each look. Gives the function that ends it, which waits for a look that is running. */
  function begin() {
    let timer;
    let running;
    const start = () => {
      running = look()
        .catch((error) => log.error('dashboard', 'look_failed', { error: error.message }))
        .finally(() => {
          if (!isEnding) timer = setTimeout(start, SECONDS_BETWEEN * 1000);
        });
    };
    start();
    return async () => {
      isEnding = true;
      clearTimeout(timer);
      await running;
    };
  }

  return {
    ...{ begin, look },
    /** The problems that the last look found: of the folder, of the list and, with a code, of its run. */
    problemsOf: (code) => [runs.get(code)?.problem, list.problem, folder],
  };
}
