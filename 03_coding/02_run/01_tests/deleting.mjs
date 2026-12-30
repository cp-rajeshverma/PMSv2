// Deleting runs through the API, for tests: two runs with documents, real folders, and what was published.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { fitsDeleted } from './place.mjs';
import { publishesOf } from './publishing.mjs';

export const SECRET = 'Text of the first attempt';
const QUESTION = { section: '5', text: `${SECRET}, a question?`, answer: '' };
/** Everything of a run that goes with it. Its files and publishes keep their rows. */
export const PARTS = ['run_configuration', 'document', 'document_chunk', 'chunk_text', 'open_question'];

/**
 * SDC with the output folder sdc/sia. RUN-001 is inactive and has two revisions of a document, RUN-002 is active and has one.
 * RAM showed first RUN-001 and shows RUN-002 now. isPublished: false when nothing was published.
 */
export async function deletesOf(t, { isPublished = true } = {}) {
  const place = await publishesOf(t, { text: null });
  const { change, projectId, inside, save, started, published, runJobs, later, send, cookies, versionOf, rows } = place;
  mkdirSync(inside('sdc', 'sia'), { recursive: true });
  /** Without the rules of saving a project. */
  const useOutput = (...output) =>
    change((transaction) =>
      transaction.run('UPDATE project_revision SET output_folder = ? WHERE project_id = ?', [
        inside(...output),
        projectId('SDC'),
      ]),
    );
  useOutput('sdc', 'sia');
  save('A', SECRET);
  save('B', `${SECRET}, part B`, { as: 'revision', questions: [QUESTION] });
  if (isPublished) await published('RUN-001');
  later(1);
  await started('Attempt 2', 'RUN-001');
  save('A', 'Text of the second attempt', { run: 'RUN-002', questions: [{ ...QUESTION, text: 'Another one?' }] });
  if (isPublished) await published('RUN-002');
  await runJobs();
  later(1);

  /** What a page sends that shows the run as it is now. */
  const remove = (run = 'RUN-001', { by = PEOPLE.rajesh, code = 'SDC', version = versionOf(run, code) } = {}) =>
    send('DELETE', `/projects/${code}/runs/${run}?version=${version}`, { cookie: cookies[by] });
  /** The answer has to fit the contract. */
  const deleted = async (run = 'RUN-001', given = {}) => {
    const { status, body } = await remove(run, given);
    assert.equal(status, 200, JSON.stringify(body));
    assert.ok(fitsDeleted(body), JSON.stringify(fitsDeleted.errors));
    return body;
  };
  /** The rows of one run in each of PARTS, as { table: Set of ids }. */
  const idsOf = (run) => {
    const { id } = rows('run').find(
      (row) => row.project_id === projectId('SDC') && row.number === Number(run.slice(4)),
    );
    const ids = {};
    const pick = (table, isMine) => {
      ids[table] = new Set(
        rows(table)
          .filter(isMine)
          .map((row) => row.id),
      );
    };
    pick('run_configuration', (row) => row.run_id === id);
    pick('document', (row) => row.run_id === id);
    pick('open_question', (row) => row.run_id === id);
    pick('document_chunk', (row) => ids.document.has(row.document_id));
    pick('chunk_text', (row) => ids.document_chunk.has(row.chunk_id));
    return ids;
  };
  const fileOf = (revision = 'r0.1', { run = 'RUN-001', output = ['sdc', 'sia'] } = {}) =>
    inside(...output, 'runs', run, `SDC-VISION-001-${revision}.md`);
  const type = (text, ...where) => writeFileSync(fileOf(...where), text);
  const read = (...where) => (existsSync(fileOf(...where)) ? readFileSync(fileOf(...where), 'utf8') : null);
  /** The names in the folder of a run, or null when it is not there. */
  const filesIn = (run = 'RUN-001', output = ['sdc', 'sia']) => {
    const folder = inside(...output, 'runs', run);
    return existsSync(folder) ? readdirSync(folder).sort() : null;
  };
  /** The rows of files that wait for their removal, or stay. */
  const leftRows = () => rows('document_file').filter((row) => row.is_active === 0);
  const night = () => place.wait(24 * 60);
  const own = { night, useOutput, remove, deleted, idsOf, fileOf, type, read, filesIn, leftRows };
  return { ...place, ...own };
}
