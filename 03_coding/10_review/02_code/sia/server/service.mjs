// Reviews of chunks: sending, deciding for each role, and what waits. Every rule about them is in this folder (ADR-010).
// Other modules use only this file.
import { runCode } from '../../../../00_foundation/02_code/packages/words.mjs';
import contract from './contract.json' with { type: 'json' };
import { ACTIONS, deciding } from './decide.mjs';
import { featuresOf } from './features.mjs';
import { reading as readingOf } from './read.mjs';
import schema from './reviews.schema.json' with { type: 'json' };
import * as store from './store.mjs';

/**
 * projects, access, runs: the services of 01_project, 04_user-access and 02_run.
 * stages: what each type of document brings, [{ type, rolesOf(chunk): the codes of the roles that have to decide, at least one, and
 * without a chunk those of most chunks,
 * checksOf({ code, run, chunk }): the checks of its saved text now, [{ result, text }], or a refusal when they cannot be made }].
 * requirementsFor(person, code, run): of 09_discovery, the requirements to confirm: { mine, all, first }.
 * This module knows no stage. The start hands both over.
 */
export function reviewService({ database, now, activity, access, projects, runs, stages, requirementsFor }) {
  activity.declare(ACTIONS);
  access.declareFeatures(featuresOf(access.reviewerRoles.map(({ role }) => role)));
  const byType = new Map(stages.map((stage) => [stage.type, withRoles(stage, access.reviewerRoles)]));
  if (byType.size < stages.length) throw new Error('Two stages have the same type of document');
  const stageOf = (type) => byType.get(type);
  projects.onCustomerChange((transaction, { project }) => {
    store.changeOrganization(transaction, { runs: runs.idsOfRuns(project.id), org: project.org_id });
  });
  const reading = readingOf({ database, access, runs, stageOf, requirementsFor });
  runs.register({
    remove: (transaction, { run }) => store.removeRun(transaction, run),
    publish: {
      ...{ name: 'reviews', schema },
      freeze: (transaction, { project, run }) => reading.reviewsForRam(transaction, project.code, runCode(run)),
    },
    lastChange(run) {
      const [last] = store.listReviews(database, { run, before: null, limit: 1 });
      return last && { at: last.created_at, by: last.created_by, text: 'a review' };
    },
  });
  const { readWaiting, readSectionReview, listReviews, readChunkReview } = reading;
  return {
    ...{ readWaiting, readSectionReview, listReviews, readChunkReview },
    ...deciding({ now, activity, access, projects, runs, stageOf, reading }), // sendForReview, reviewChunk

    /** Every night: rows in use that point to nothing (S04-2). Gives [{ table, column, rows }]. */
    lostRows() {
      const isUser = (id) => access.nameOfUser(id) !== undefined;
      const isThere = {
        org_id: (id) => access.nameOfOrganization(id) !== undefined,
        run_id: runs.hasRun,
        ...{ created_by: isUser, changed_by: isUser },
      };
      const lost = store.idsOfOthers(database).filter(({ column, id }) => !isThere[column](id));
      const places = Map.groupBy(lost, ({ table, column }) => `${table} ${column}`);
      const sums = [...places.values()].map((list) => ({
        ...{ table: list[0].table, column: list[0].column },
        rows: list.reduce((sum, { rows }) => sum + rows, 0),
      }));
      return [...sums, ...store.lostRows(database).map((row) => ({ ...row }))];
    },
  };
}

/** RULE-REV-04: a chunk for which nobody decides would wait forever. Asked with each chunk, because a stage can name others for some. */
function withRoles({ type, rolesOf, checksOf }, reviewers) {
  const known = new Set(reviewers.map(({ role }) => role));
  const checked = (chunk) => {
    const roles = rolesOf(chunk);
    if (!Array.isArray(roles) || roles.length === 0 || new Set(roles).size < roles.length)
      throw new Error(`RULE-REV-04 the documents of type "${type}" do not name who decides`);
    const wrong = roles.find((role) => !known.has(role));
    if (wrong) throw new Error(`RULE-REV-04 "${wrong}" decides about "${type}", and is no reviewer role`);
    return roles;
  };
  checked(); // so a stage without a role stops the start
  return { type, checksOf, rolesOf: checked };
}

/** The routes of the reviews. */
export const reviewApi = (review) => ({
  contract,
  handlers: {
    readWaiting: ({ person, path }) => review.readWaiting(person, path.code),
    readSectionReview: ({ person, path }) => review.readSectionReview(person, path.code, path.run),
    listReviews: ({ path, query }) => review.listReviews(path.code, path.run, query),
    readChunkReview: ({ person, path }) =>
      review.readChunkReview(person, path.code, path.run, path.document, path.chunk),
    sendForReview: ({ person, path, body }) =>
      review.sendForReview(person, path.code, path.run, path.document, path.chunk, body),
    reviewChunk: ({ person, path, body }) =>
      review.reviewChunk(person, path.code, path.run, path.document, path.chunk, body),
  },
});
