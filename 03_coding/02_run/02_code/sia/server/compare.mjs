// Two runs of one project side by side (BR-RUN-08, RULE-RUN-20, RULE-RUN-21). Only reads, also in an archived project.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { runCode } from './codes.mjs';
import * as compareStore from './compare-store.mjs';
import { startedWith } from './configuration.mjs';
import { findChunk } from './document-store.mjs';
import { progressOf, revisionText } from './documents.mjs';
import * as store from './store.mjs';
import { runOf } from './switch.mjs';

/** Two lists matched by code: [{ code, left, right }], in the order of the pages. One side can be undefined. */
function matched(left, right) {
  const pairs = new Map(left.map((one) => [one.code, { code: one.code, left: one }]));
  for (const one of right) pairs.set(one.code, { ...pairs.get(one.code), code: one.code, right: one });
  const place = (pair) => pair.right ?? pair.left; // the later run says where something stands
  return [...pairs.values()].sort((one, other) => {
    const [a, b] = [place(one), place(other)];
    return a.stage - b.stage || a.position - b.position;
  });
}

/** The rows of a run as its documents, each with its chunks. */
const documentsIn = (rows) =>
  [...Map.groupBy(rows, ({ document }) => document).values()].map((chunks) => {
    const [{ document: code, document_title: title, stage, document_position: position, revision }] = chunks;
    return { code, title, stage, position, revision, chunks };
  });

/** RULE-RUN-21. Nothing on both sides is not the same text. left, right: { mark } or undefined. */
function resultOf(left, right) {
  if (!left?.mark && !right?.mark) return 'no_text';
  if (!right?.mark) return 'only_left';
  if (!left?.mark) return 'only_right';
  return left.mark === right.mark ? 'same' : 'different';
}

/** published: of published.mjs. later: of later-modules.mjs. */
export function comparing({ database, projects, published, later }) {
  /** RULE-RUN-20: two different runs of one project, the lower number first. one, other: their codes, in any order. */
  const pairOf = (code, one, other) => {
    const project = projects.findProject(code);
    const [first, second] = [one, other].map((run) => Number(run.slice('RUN-'.length)));
    if (first === second) throw new Refusal(422, 'RULE-RUN-20', 'Choose two different runs to compare.');
    const rows = [one, other].map((run) => runOf(database, project, run));
    return { project, rows: rows.sort((a, b) => a.number - b.number) };
  };

  return {
    /** Without texts. facts: of modules that are built later, only what this person may see. */
    compareRuns(person, code, one, other) {
      const { project, rows } = pairOf(code, one, other);
      const progress = progressOf(database, rows);
      const isShown = published.shownIn(project);
      const [left, right] = rows.map((row) => ({
        ...{ run: runCode(row.number), purpose: row.purpose, status: row.is_active === 1 ? 'active' : 'inactive' },
        ...{ in_ram: isShown(row), started_at: row.created_at, progress: progress.get(row.id) },
        configuration: startedWith(store.configurationOf(database, row.id)),
        facts: later.factsOf({ person, project, run: row.number }),
      }));
      const documents = matched(...rows.map(({ id }) => documentsIn(compareStore.listChunks(database, id)))).map(
        (pair) => ({
          ...{ code: pair.code, title: (pair.right ?? pair.left).title },
          left: pair.left ? revisionText(pair.left.revision) : null,
          right: pair.right ? revisionText(pair.right.revision) : null,
          chunks: matched(pair.left?.chunks ?? [], pair.right?.chunks ?? []).map((chunk) => ({
            ...{
              code: chunk.code,
              title: (chunk.right ?? chunk.left).title,
              result: resultOf(chunk.left, chunk.right),
            },
            ...{ left: chunk.left?.status ?? null, right: chunk.right?.status ?? null },
          })),
        }),
      );
      const results = documents.flatMap(({ chunks }) => chunks.map(({ result }) => result));
      const count = (...wanted) => results.filter((result) => wanted.includes(result)).length;
      return {
        data: {
          ...{ left, right },
          count: { different: count('different'), same: count('same'), only_one: count('only_left', 'only_right') },
          documents,
        },
      };
    },

    /** The newest text of one chunk in both runs, on the same sides as in "compareRuns". null: that run has none. */
    compareChunk(code, one, other, document, chunk) {
      const { rows } = pairOf(code, one, other);
      const [left, right] = rows.map(({ id }) => findChunk(database, { run: id, document, chunk }));
      if (!left && !right) throw new Refusal(404, 'not_found', 'This chunk does not exist, or you cannot open it.');
      return { data: { left: left?.text ?? null, right: right?.text ?? null } };
    },
  };
}
