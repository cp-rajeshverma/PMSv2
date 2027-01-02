// Reviews in a run, with the real modules of SIA and requests through the API. Everything is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { mockupsOf } from '../../09_discovery/01_tests/mockups.mjs';
import { elena, meera, paul, rajesh, tom } from '../../09_discovery/01_tests/place.mjs';

export { elena, meera, paul, rajesh, tom };

const ROOT = resolve(import.meta.dirname, '../../..');
const CONTRACT = '02_design/10_review/02_contracts/api.yaml';
const ajv = new Ajv({ strict: false });
const idOf = (file) => `https://x/${file}`;
for (const [file, document] of readContracts(ROOT))
  ajv.addSchema({ ...document, $id: idOf(file) }, undefined, undefined, false);
export const fitsOf = (name, file = CONTRACT) => ajv.compile({ $ref: `${idOf(file)}#/components/schemas/${name}` });
const FITS = {
  waiting: fitsOf('WaitingAnswer'),
  section: fitsOf('SectionReviewAnswer'),
  list: fitsOf('ReviewListAnswer'),
  chunk: fitsOf('ChunkReviewAnswer'),
  error: fitsOf('Error', '02_design/00_foundation/05_contracts/common.yaml'),
};
export const EXAMPLES = join(ROOT, '02_design/10_review/02_contracts/examples');
/** An example of the contract, for example readChunkReview-draft. */
export const example = (name) => JSON.parse(readFileSync(join(EXAMPLES, `${name}.json`), 'utf8'));

export const TABLES = ['review_request', 'review'];
export const VISION = 'SDC-VISION-001';
export const JOURNEYS = 'SDC-UXJ-001';
export const MOCKUPS = 'SDC-MOCKUP-001';
/** Of a chunk, by its code alone: C, UJ-01, PLAN or SCR-01. */
export const documentOf = (chunk) =>
  chunk.startsWith('SCR-') ? MOCKUPS : chunk === 'PLAN' || chunk.startsWith('UJ-') ? JOURNEYS : VISION;
export const PO = 'product_owner';
export const XD = 'experience_designer';

/**
 * SDC with RUN-001: chunks B and C of the vision, the plan, two journeys and the mockup SCR-02 are drafts of Tom. Elena is product owner,
 * Paul architect, a reviewer who has to decide about nothing, Tom team member, Rajesh project admin, Meera platform admin.
 */
export async function reviewsOf(t, { hasMockup = true, ...given } = {}) {
  const place = await mockupsOf(t, given);
  const { send, cookies, database, change, runs, everything: all, entries, projectId, giveRole } = place;
  giveRole(elena, PO, projectId('SDC'));
  if (hasMockup) await place.keepMockup('SCR-02');

  const fitting = (name) => async (answer) => {
    const { status, body } = await answer;
    const fits = status === 200 ? FITS[name] : FITS.error;
    const reason = status === 500 ? place.lines.findLast((line) => line.includes('request_failed')) : '';
    assert.ok(fits(body), JSON.stringify([status, body, fits.errors, reason]).slice(0, 3000));
    return { status, body };
  };
  /** One request. path: behind the project. */
  const ask = (method, path, { by = tom, code = 'SDC', ...more } = {}) =>
    send(method, `/projects/${code}${path}`, { cookie: cookies[by], ...more });
  const pathOf = (chunk, { run = 'RUN-001', document = documentOf(chunk) } = {}) =>
    `/runs/${run}/documents/${document}/chunks/${chunk}`;
  const readWaiting = (given) => fitting('waiting')(ask('GET', '/waiting-reviews', given));
  const readSection = ({ run = 'RUN-001', ...given } = {}) =>
    fitting('section')(ask('GET', `/runs/${run}/review`, given));
  const readList = (query = '', { run = 'RUN-001', ...given } = {}) =>
    fitting('list')(ask('GET', `/runs/${run}/reviews${query}`, given));
  const readOne = (chunk, { run, document, ...given } = {}) =>
    fitting('chunk')(ask('GET', `${pathOf(chunk, { run, document })}/review`, given));
  const postSend = (chunk, body, { run, document, ...given } = {}) =>
    fitting('chunk')(ask('POST', `${pathOf(chunk, { run, document })}/send-for-review`, { ...given, body }));
  const postReview = (chunk, body, { run, document, by = elena, ...given } = {}) =>
    fitting('chunk')(ask('POST', `${pathOf(chunk, { run, document })}/review`, { by, ...given, body }));

  const good = async (work) => {
    const { status, body } = await work;
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const one = (chunk, given) => good(readOne(chunk, given));
  const versionOf = (chunk, run = 'RUN-001') => runs.readChunk('SDC', run, documentOf(chunk), chunk).version;
  /** Has to work. */
  const sent = (chunk, given) => good(postSend(chunk, { version: versionOf(chunk) }, given));
  /** What the page sends when it was opened just now. more: what differs. */
  const decisionFor = async (chunk, more = {}, given = {}) => {
    const { data } = await one(chunk, { by: elena, ...given });
    const role = more.role ?? PO;
    const seen = data.roles.find((shown) => shown.role === role)?.review?.number ?? null;
    return { version: data.version, role, seen, decision: 'validated', comment: '', decided_by: '', ...more };
  };
  /** Somebody decides, on a page that was opened just now. Has to work. */
  const decided = async (chunk, more, given) => good(postReview(chunk, await decisionFor(chunk, more, given), given));
  const back = (chunk, comment = 'Something is missing.', more = {}, given = {}) =>
    decided(chunk, { decision: 'sent_back', comment, ...more }, given);
  const stateOf = (chunk) => {
    const { status, reason } = runs.readChunk('SDC', 'RUN-001', documentOf(chunk), chunk);
    return [status, reason];
  };
  /** Somebody saves the same text again with a note at its end, or exactly the same one. */
  const saveAgain = async (chunk, { by = tom, isSame = false } = {}) => {
    const { text } = runs.readChunk('SDC', 'RUN-001', documentOf(chunk), chunk);
    if (chunk.startsWith('SCR-'))
      return place.keepMockup(chunk, isSame ? text : text.replace('invented', 'made-up'), { by });
    const other = isSame ? text : `${text.trimEnd()}\n\nOne more sentence.\n`;
    if (documentOf(chunk) === JOURNEYS) return place.keep(chunk, other, { by });
    return place.draft(chunk, { text: other }, { by });
  };
  /** Ends a chunk as a later template or a mistake would find it: a check of its stage fails. */
  const breakText = (chunk, text = 'Nothing that a stage can read.\n') =>
    change((transaction) =>
      transaction.run(
        'UPDATE chunk_text SET text = ? WHERE chunk_id = (SELECT id FROM document_chunk WHERE code = ?)',
        [text, chunk],
      ),
    );
  /** As in an installation that has not imported the questions and prompts yet. */
  const unload = () =>
    change((transaction) =>
      transaction.run("UPDATE library_item SET is_active = 0 WHERE kind IN ('template', 'question_set')"),
    );
  const rows = (table) => {
    assert.ok(TABLES.includes(table));
    return database.all(`SELECT * FROM ${table} ORDER BY id`).map((row) => ({ ...row }));
  };
  const everything = () => [...all(), ...TABLES.map(rows)];
  /** A refused request changes nothing. Gives [status, code, message, fields or who changed it]. */
  const refused = async (work) => {
    const before = everything();
    const { status, body } = await work();
    assert.ok(status >= 400, `accepted with ${status}`);
    assert.deepEqual(everything(), before);
    return [status, body.code, body.message, body.fields ?? body.changed];
  };
  const last = () => entries().at(-1);
  const takeAway = (user, role) =>
    change((transaction) =>
      transaction.run(
        'UPDATE user_role_map SET is_active = 0 WHERE user_id = ? AND role_id = (SELECT id FROM role WHERE code = ?)',
        [user, role],
      ),
    );
  const give = (user, role) => giveRole(user, role, projectId('SDC'));
  const own = {
    ...{ askReview: ask, readWaiting, readSection, readList, readOne, postSend, postReview, one, sent, decisionFor },
    ...{ decided, back, stateOf, saveAgain, breakText, unload, versionOf, last, takeAway, give, good200: good },
  };
  return { ...place, ...own, reviewRows: rows, everything, refused };
}
