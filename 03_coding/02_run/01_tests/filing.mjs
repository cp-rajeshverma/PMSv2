// A project with real folders, for tests of the files that SIA writes.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { timeText } from '../../00_foundation/02_code/packages/database.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { stageOf } from './stage.mjs';
import { switchesOf } from './switching.mjs';

const { meera } = PEOPLE;
export const [WRITE, CHECK] = ['run_file_write', 'run_file_check'];

/**
 * SDC with the output folder sdc/sia, the active run RUN-001 and a stage. The nightly look of today is over, so a job
 * that runs now is the one of a save.
 */
export async function filesOf(t) {
  const place = await switchesOf(t, 1);
  const { projects, person, database, inside, get, rows, runJobs, later, change, now } = place;
  /** Gives the project other folders, as its page does. */
  const useOutput = async (...output) => {
    const { profile, version } = {
      ...projects.getProject(person(meera), 'SDC').data,
      ...database.get("SELECT version FROM project WHERE code = 'SDC'"),
    };
    const folders = { repository_folder: inside('sdc'), output_folder: inside(...output) };
    const given = { version, save: 'update', profile: { ...profile, description: 'Teams order.', ...folders } };
    await projects.saveWithFolders(person(meera), 'SDC', given);
    assert.equal(projects.outputFolder('SDC'), inside(...output));
  };
  await useOutput('sdc', 'sia');
  await runJobs();
  /** A day later, with everybody still signed in. */
  const night = () => {
    later(24 * 60);
    change((transaction) =>
      transaction.run('UPDATE user_session SET created_at = :at, last_used_at = :at', [{ at: timeText(now()) }]),
    );
  };
  const pathOf = ({ revision = 'r0.1', run = 'RUN-001', document = 'SDC-VISION-001', output = ['sdc', 'sia'] } = {}) =>
    inside(...output, 'runs', run, `${document}-${revision}.md`);
  const read = (where) => (existsSync(pathOf(where)) ? readFileSync(pathOf(where), 'utf8') : null);
  const type = (text, where) => writeFileSync(pathOf(where), text);
  /** What the page of a run says about the file of its first document. */
  const said = async (run = 'RUN-001') => (await get(`/${run}`)).body.data.documents[0].file;
  const jobsOf = (kind = WRITE) =>
    database.all('SELECT * FROM job WHERE kind = ? ORDER BY id', [kind]).map((row) => ({ ...row }));
  const fileRows = () => rows('document_file');
  return { ...place, ...stageOf(place), useOutput, night, pathOf, read, type, said, jobsOf, fileRows };
}

/** The content of a file of the test stage. texts: of the chunks A, B and C, null for one without a text. */
export const contentOf = (texts, { revision = 'r0.1', run = 'RUN-001' } = {}) =>
  [
    ...['# Vision', '', `SDC-VISION-001, ${revision}, ${run}`, ''],
    ...['A: §1–§4', 'B: §5–§7', 'C: §8–§9'].flatMap((title, index) => [
      ...[`## ${title}`, '', texts[index] ?? '*This part has no text yet.*'],
      ...(index < 2 ? [''] : []),
    ]),
    '',
  ].join('\n');

/** Every file and folder below a folder, with its content: { path: content }. */
export const treeOf = (root) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        return [relative(root, path).split(sep).join('/'), entry.isFile() ? readFileSync(path, 'utf8') : 'folder'];
      })
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** The next call of a function of the folders module does something else around the real work. */
export function once(folders, name, around) {
  const real = folders[name];
  folders[name] = async (...given) => {
    folders[name] = real;
    return around(() => real(...given), given);
  };
}
