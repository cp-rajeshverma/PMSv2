// What waits for a decision and what was decided, as the pages get it, and what this person may do now (AD-3).
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { revisionText } from '../../../../00_foundation/02_code/packages/words.mjs';
import { SEND_FEATURE } from './features.mjs';
import * as store from './store.mjs';
import { COUNTS, IN_REVIEW, noChecksText, titleOf, VALIDATED } from './words.mjs';

const MOST_EARLIER = 100; // as in the contract
const NOT_READY = ['draft', 'rework', 'needs_regeneration'];
const NO_TEXT = 'This chunk has no text yet.';
const NOT_IN_REVIEW = 'This chunk is not in review.';
const NO_REVIEWER = 'You need a reviewer role in this project. A project admin can give it to you.';
const NO_WRITER = 'Your role cannot send a chunk for review. Ask a project admin.';

const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });
export const notThere = () => new Refusal(404, 'not_found', 'This chunk does not exist, or you cannot open it.');
const isBlocking = ({ result }) => result === 'blocking';
const keyOf = (document, chunk) => `${document} ${chunk}`;

/** RULE-REV-23. chunks: those of one document. */
function documentStatus(chunks) {
  if (chunks.every(({ status }) => status === VALIDATED)) return 'approved';
  return chunks.some(({ status }) => status === IN_REVIEW) ? 'in_review' : 'draft';
}

/** access, runs: the services of 04_user-access and 02_run. stageOf(type): see service.mjs. requirementsFor: of 09_discovery. */
export function reading({ database, access, runs, stageOf, requirementsFor }) {
  const roleNames = new Map(access.reviewerRoles.map(({ role, name }) => [role, name]));
  const projectOf = ({ project_id: id, org_id }) => ({ id, org_id });

  /** As in the contract. titles: a Map from the code of each document to its title. */
  const entryOf = (row, titles) => {
    const enteredBy = access.nameOfUser(row.created_by);
    const isForOther = row.decided_by !== '';
    return {
      ...{ number: row.id, document: row.document_code, chunk: row.chunk_code },
      title: titleOf({ title: titles.get(row.document_code) }, row.chunk_code),
      ...{ revision: revisionText(row.revision), role: roleNames.get(row.role), decision: row.decision },
      decided_by: isForOther ? row.decided_by : enteredBy,
      entered_by: isForOther ? enteredBy : '',
      ...{ is_own_text: row.is_own_text === 1, comment: row.comment, at: row.created_at },
    };
  };
  const titlesIn = (documents) => new Map(documents.map(({ code, title }) => [code, title]));
  const sentOf = (request) => ({ at: request.created_at, by: access.nameOfUser(request.created_by) });

  /** Who has each role, asked once for each of them. */
  const peopleOf = (person, project) => {
    const mine = new Set(access.reviewRoles(person.id, project).map(({ role }) => role));
    const known = new Map();
    return (role) => {
      if (!known.has(role))
        known.set(role, {
          ...{ role, name: roleNames.get(role), is_mine: mine.has(role) },
          people: access.namesWithRole(role, project),
        });
      return known.get(role);
    };
  };

  /**
   * The chunks that wait for a role, those that wait longest first: [{ document, chunk: both of documentsIn, request, roles: codes that
   * have not decided }]. run: its id. Nothing says that a request is over: it follows from the status.
   */
  const waitingIn = (source, run, documents) => {
    const requests = new Map(
      store.newestRequests(source, run).map((one) => [keyOf(one.document_code, one.chunk_code), one]),
    );
    const found = documents
      .filter(({ type }) => stageOf(type))
      .flatMap((document) =>
        document.chunks
          .filter(({ status }) => status === IN_REVIEW)
          .map((chunk) => ({ document, chunk, request: requests.get(keyOf(document.code, chunk.code)) })),
      )
      .filter(({ request }) => request);
    const decided = Map.groupBy(
      store.reviewsOf(
        source,
        found.map(({ request }) => request.id),
      ),
      ({ request_id }) => request_id,
    );
    return found
      .map((one) => {
        const done = new Set((decided.get(one.request.id) ?? []).map(({ role }) => role));
        return { ...one, roles: JSON.parse(one.request.roles).filter((role) => !done.has(role)) };
      })
      .sort((a, b) => a.request.id - b.request.id);
  };

  /** { checks, problem: why they cannot be made, or undefined }. */
  const checksOf = (stage, where) => {
    try {
      return { checks: stage.checksOf(where), problem: undefined };
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return { checks: [], problem: noChecksText(error) };
    }
  };

  /** What this person can do with one chunk, as in the contract. The run comes first: then nobody could help either. */
  const canOf = (person, { place, state, checks, problem, request }) => {
    const project = projectOf(place);
    const { status } = state;
    const ofRun = place.why?.replace('so nothing can be saved', 'so nothing can be decided');
    const first = ofRun ?? (state.text === null ? NO_TEXT : undefined);
    const ofChecks = (what) => {
      const wrong = checks.find(isBlocking);
      return problem ?? (wrong && `Nobody can ${what} it while a check fails. ${wrong.text}`);
    };
    const ofRole = access.reviewRoles(person.id, project).length > 0 ? undefined : NO_REVIEWER;
    const ofSending = access.mayUse(person.id, SEND_FEATURE, project) ? undefined : NO_WRITER;
    const ofDecided = status === VALIDATED ? 'This chunk is validated already.' : undefined;
    const ofState = request ? undefined : NOT_IN_REVIEW;
    const back = allowed(first ?? ofState ?? ofRole);
    return {
      send: allowed(
        first ??
          (status === 'draft' ? undefined : 'Only a draft can be sent for review.') ??
          ofSending ??
          ofChecks('send'),
      ),
      validate: allowed(first ?? ofDecided ?? ofState ?? ofRole ?? ofChecks('validate')),
      ...{ send_back: back, enter_for_others: back },
    };
  };

  return {
    roleNames,

    /** RULE-REV-22, for the navigation. Reads no text. Entering for somebody else is never "mine". */
    readWaiting(person, code) {
      const run = runs.activeRun(code);
      if (run === null) return { data: { run, mine: 0, all: 0 } };
      const place = runs.placeOf(code, run);
      // In an archived project nobody can decide, so nothing waits for anybody in person.
      const own = place.why ? [] : access.reviewRoles(person.id, projectOf(place));
      const mine = new Set(own.map(({ role }) => role));
      const roles = waitingIn(database, place.id, runs.documentsIn(code, run)).flatMap((one) => one.roles);
      const requirements = requirementsFor(person, code, run);
      return {
        data: {
          run,
          mine: roles.filter((role) => mine.has(role)).length + requirements.mine,
          all: roles.length + requirements.all,
        },
      };
    },

    readSectionReview(person, code, run) {
      const place = runs.placeOf(code, run); // also says that there is no such run
      const documents = runs.documentsIn(code, run);
      const who = peopleOf(person, projectOf(place));
      const canDecide = place.why === undefined; // RULE-REV-22: only the active run counts
      const waiting = waitingIn(database, place.id, documents).map(({ document, chunk, request, roles }) => {
        const waits_for = roles.map(who);
        return {
          ...{ document: document.code, chunk: chunk.code, title: titleOf(document, chunk.code), name: chunk.title },
          ...{ revision: revisionText(request.revision), sent: sentOf(request), waits_for },
          is_mine: canDecide && waits_for.some(({ is_mine }) => is_mine),
        };
      });
      const roles = waiting.flatMap(({ waits_for }) => waits_for);
      const chunks = documents.flatMap((document) => document.chunks);
      return {
        data: {
          run,
          reviews: { mine: canDecide ? roles.filter(({ is_mine }) => is_mine).length : 0, all: roles.length },
          requirements: requirementsFor(person, code, run),
          chunks: [...waiting.filter(({ is_mine }) => is_mine), ...waiting.filter(({ is_mine }) => !is_mine)],
          not_ready: documents
            .filter(({ type }) => stageOf(type))
            .flatMap((document) =>
              document.chunks
                .filter(({ status }) => NOT_READY.includes(status))
                .map(({ code: chunk, status, reason, page }) => ({
                  ...{ document: document.code, chunk, title: titleOf(document, chunk), status, reason },
                  ...(page === undefined ? {} : { page }),
                })),
            ),
          documents: documents.map((document) => ({
            ...{ document: document.code, title: document.title, status: documentStatus(document.chunks) },
          })),
          progress: {
            ...{ documents: documents.length, chunks: chunks.length },
            validated: chunks.filter(({ status }) => status === VALIDATED).length,
          },
          notices: place.notices,
        },
      };
    },

    /** before: a number of a decision, or left out. */
    listReviews(code, run, { limit, before = null }) {
      const { id } = runs.placeOf(code, run);
      const titles = titlesIn(runs.documentsIn(code, run));
      const rows = store.listReviews(database, { run: id, before, limit: limit + 1 });
      return { data: rows.slice(0, limit).map((row) => entryOf(row, titles)), more: rows.length > limit };
    },

    /** One chunk for this person. document, name: codes. */
    readChunkReview(person, code, run, document, name) {
      const place = runs.placeOf(code, run);
      const documents = runs.documentsIn(code, run);
      const found = documents.find((one) => one.code === document);
      const stage = found && stageOf(found.type);
      const chunk = found?.chunks.find((one) => one.code === name);
      if (!stage || !chunk) throw notThere();
      const state = runs.readChunk(code, run, document, name);
      const hasText = state.text !== null;
      const { checks, problem } = hasText
        ? checksOf(stage, { code, run, chunk: name })
        : { checks: [], problem: undefined };
      const where = { run: place.id, document, chunk: name };
      const request = COUNTS.includes(state.status) ? store.newestRequest(database, where) : undefined;
      const rows = store.reviewsOfChunk(database, where); // the newest first
      const titles = titlesIn(documents);
      const counting = new Map();
      for (const row of rows)
        if (row.request_id === request?.id && !counting.has(row.role)) counting.set(row.role, row);
      const earlier = rows.filter((row) => row.request_id !== request?.id).slice(0, MOST_EARLIER);
      const who = peopleOf(person, projectOf(place));
      const roles = request ? JSON.parse(request.roles) : stage.rolesOf(name);
      return {
        data: {
          ...{ run, document, type: found.type, chunk: name, title: titleOf(found, name), name: chunk.title },
          ...{ revision: state.text_revision ?? state.revision, version: state.version, status: state.status },
          ...{ reason: state.reason, text: state.text, ...(chunk.page === undefined ? {} : { page: chunk.page }) },
          saved: hasText
            ? { at: state.saved_at, by: access.nameOfUser(state.saved_by), is_me: state.saved_by === person.id }
            : null,
          sent: request ? sentOf(request) : null,
          checks,
          roles: roles.map((role) => {
            const row = counting.get(role);
            return { ...who(role), review: row ? entryOf(row, titles) : null };
          }),
          earlier: earlier.map((row) => entryOf(row, titles)),
          questions: runs
            .questionsOf(code, run, document)
            .filter((question) => question.chunk === name && question.state === 'open'),
          notices: [...place.notices, ...(problem ? [{ kind: 'warn', text: problem }] : [])],
        },
        can: canOf(person, { place, state, checks, problem, request }),
      };
    },

    /** RULE-REV-24, for a publish: every decision of the run, the oldest first, and every role that had not decided. run: RUN-003. */
    reviewsForRam(transaction, code, run) {
      const { id } = runs.placeOf(code, run);
      const all = store.listReviews(transaction, { run: id, before: null, limit: -1 }).reverse();
      const titles = new Map();
      return {
        reviews: all.map((row) => {
          const { document, chunk, revision, role, decision, decided_by, entered_by, at } = entryOf(row, titles);
          return { document, chunk, revision, role, decision, decided_by, entered_by, at };
        }),
        waiting: waitingIn(transaction, id, runs.documentsIn(code, run)).flatMap(
          ({ document, chunk, request, roles }) =>
            roles.map((role) => ({
              ...{ document: document.code, chunk: chunk.code, role: roleNames.get(role), since: request.created_at },
            })),
        ),
      };
    },
  };
}
