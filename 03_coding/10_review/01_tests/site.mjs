// SIA with chunks to review in a real browser, and what colleagues do meanwhile. They use the API like everybody, so these tools know only the
// contract. Without a browser see place.mjs.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { journeySiteOf } from '../../09_discovery/01_tests/journey-site.mjs';

export { JOURNEYS } from '../../09_discovery/01_tests/journey-site.mjs';
export { PROJECT, SDC } from '../../09_discovery/01_tests/site.mjs';
export const { rajesh, elena, paul, tom } = PEOPLE;
export const RUN = '#/projects/SDC/runs/RUN-002';
export const SECTION = `${RUN}/review`;
export const TITLE = 'Section review';
export const VISION = 'SDC-VISION-001';
export const MOCKUPS = 'SDC-MOCKUP-001';
export const PO = 'product_owner';
/** What stands above the review of a chunk, and above its own page. */
export const REVIEW_C = 'Vision chunk C: §8–§9';
export const CHUNK_C = 'Chunk C: Users, Key features';
export const CHUNK_B = 'Chunk B: Objectives, Products and services, Market';
export const reviewOf = (document, chunk) => `${SECTION}/${document}/${chunk}`;

const toolsOf = (place) => {
  const { sendAs, saveChunkAs, database, change, now } = place;
  const call = async (by, method, path, { part, body } = {}) => {
    const { status, body: answer } = await sendAs(method, path, { by, body, part });
    assert.ok(status < 300, JSON.stringify(answer));
    return answer;
  };
  const partOf = (document, chunk) => `documents/${document}/chunks/${chunk}`;
  const reviewNow = async (document, chunk) =>
    (await call(rajesh, 'GET', '/review', { part: partOf(document, chunk) })).data;
  const decidedNow = async () => (await call(rajesh, 'GET', '', { part: 'reviews' })).data;
  const sendForReviewAs = async (by, document, chunk) => {
    const { version } = await reviewNow(document, chunk);
    return call(by, 'POST', '/send-for-review', { part: partOf(document, chunk), body: { version } });
  };
  /** more: { decision, comment, decided_by: the name of somebody else, role }. Without it the product owner validates. */
  const reviewAs = async (by, document, chunk, more = {}) => {
    const given = { role: PO, decision: 'validated', comment: '', decided_by: '', ...more };
    const { version, roles } = await reviewNow(document, chunk);
    const seen = roles.find((one) => one.role === given.role).review?.number ?? null;
    return call(by, 'POST', '/review', { part: partOf(document, chunk), body: { version, seen, ...given } });
  };
  /** Somebody saves chunk C of the vision with one more sentence. */
  const saveOtherAs = async (by) => {
    const { text } = (await place.chunkNow('C')).data;
    return saveChunkAs(by, 'C', { text: text.replace('## 9. Key features\n', '## 9. Key features\n\nIn short.\n') });
  };
  /** Takes section 9 out of the saved text. No save would accept that, so it stands for a template that changed later. */
  const breakText = () =>
    change((transaction) =>
      transaction.run(
        `UPDATE chunk_text SET text = substr(text, 1, instr(text, '## 9.') - 1)
         WHERE chunk_id = (SELECT c.id FROM document_chunk c JOIN document d ON d.id = c.document_id WHERE d.code = ? AND c.code = 'C')`,
        [VISION],
      ),
    );
  /** So many decisions about chunk B as nobody could make one after the other in a test. The first request of the run is the pattern. */
  const addEarlier = (count) => {
    const request = database.get('SELECT * FROM review_request ORDER BY id LIMIT 1');
    const at = now()
      .toISOString()
      .replace(/\.\d+Z$/, 'Z');
    change((transaction) => {
      for (let number = 1; number <= count; number += 1) {
        const { lastInsertRowid } = transaction.run(
          `INSERT INTO review_request (org_id, run_id, document_code, chunk_code, revision, roles, created_at, created_by, changed_at, changed_by)
           SELECT org_id, run_id, document_code, 'B', revision, roles, :at, created_by, :at, created_by
           FROM review_request WHERE id = :request`,
          [{ request: request.id, at }],
        );
        transaction.run(
          `INSERT INTO review (org_id, request_id, role, decision, comment, is_own_text, created_at, created_by, changed_at, changed_by)
           VALUES (:org, :id, 'product_owner', 'sent_back', :comment, 0, :at, :by, :at, :by)`,
          [{ org: request.org_id, id: Number(lastInsertRowid), comment: `Comment ${number}`, at, by: elena }],
        );
      }
    });
  };
  return { reviewNow, decidedNow, sendForReviewAs, reviewAs, saveOtherAs, breakText, addEarlier };
};

/**
 * SDC with the drafts B and C of the vision, which Rajesh saved. Tom (team member) writes, Elena is the product owner, Paul an architect, whom no
 * document asks, and Rajesh is project admin without a reviewer role. Nobody is experience designer. hasMockup: also a plan, two journeys and
 * the mockup SCR-01. id: who is at the browser, Elena if nobody else is named.
 */
export async function reviewSiteOf(t, { hasMockup = false, before = () => {}, ...given } = {}) {
  const site = await journeySiteOf(t, {
    ...{ id: elena, part: SECTION, title: TITLE },
    ...(hasMockup ? { drafted: ['PLAN', 'UJ-01', 'UJ-02'] } : { requirements: [] }),
    ...given,
    async before(place) {
      if (hasMockup) await place.mockupAs(rajesh, 'SCR-01');
      await before({ ...place, ...toolsOf(place) });
    },
  });
  const { read, until, text, texts, goOn, press } = site;
  const quote = JSON.stringify;
  /** The number behind "Section review", or nothing. It comes a moment after the page. */
  const waits = (wanted) =>
    until(
      `(document.querySelector('.side a[href="#/projects/SDC/review"] .count')?.firstChild.textContent ?? '') === ${quote(wanted)}`,
    );
  const openReview = async (document, chunk, title) => {
    await goOn(reviewOf(document, chunk), title);
    await until("document.querySelector('[data-card=decide]') !== null");
  };
  /** One deciding role, as the review of a chunk shows it. */
  const role = (code) => text(`[data-role="${code}"]`);
  const status = () => text('.head .badge');
  /** Once the page shows this status, after a decision. */
  const becomes = (word) => until(`document.querySelector('.head .badge')?.textContent.includes(${quote(word)})`);
  const figures = () => texts('.kpi .v');
  /** Presses one of the two buttons, with the keyboard. */
  const decide = async (decision) => {
    await site.forget();
    await press(`[data-decision=${decision}]`);
  };
  /** Waits for what the server said no to. */
  const problem = async () => {
    await until("document.querySelector('[data-problem]') !== null");
    return text('[data-problem]');
  };
  const isOff = (selector) => read(`document.querySelector(${quote(selector)}).disabled`);
  /** The card on the page of a chunk. */
  const card = () => text('[data-card=review]');
  const own = { waits, openReview, role, status, becomes, figures, decide, problem, isOff, card };
  return { ...site, ...toolsOf(site), ...own };
}
