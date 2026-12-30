// What stage 1 gets from the vision (BR-VIS-11, RULE-VIS-26). It is read each time and never copied, so it is always of now.
import { documentOf, statesOf, textIn } from './draft.mjs';
import { tablesOf, withRows } from './named.mjs';
import { contentIn, GROWTH, NOT_LOADED_NOTICE } from './read.mjs';
import * as store from './store.mjs';
import { fiveYears } from './volumes.mjs';
import { revisionText, together } from './words.mjs';

const VALIDATED = 'validated';
const OUTDATED = 'needs_regeneration';
const NOT_STARTED = 'not_started';
const chunksText = (codes) => `${codes.length === 1 ? 'Chunk' : 'Chunks'} ${together(codes)}`;

/** How far the chunks are: which are not validated, need regeneration or are missing. parts: with chunk, status and rows. */
function noticesOf(parts, states) {
  const byChunk = Map.groupBy(parts, ({ chunk }) => chunk);
  const statusOf = (chunk) => states.get(chunk)?.status ?? NOT_STARTED;
  const codesWith = (isMine) => [...byChunk.keys()].filter((chunk) => isMine(statusOf(chunk)));
  const isAnyValidated = [...states.keys()].some((chunk) => statusOf(chunk) === VALIDATED);
  const waiting = codesWith((status) => ![VALIDATED, OUTDATED, NOT_STARTED].includes(status));
  const outdated = codesWith((status) => status === OUTDATED);
  const missing = [...byChunk].flatMap(([chunk, list]) => {
    const empty = list.filter(({ rows }) => rows === null);
    if (empty.length === 0) return [];
    const why = statusOf(chunk) === NOT_STARTED ? 'has no text yet' : 'has a table that cannot be read';
    return [`Chunk ${chunk} ${why}, so there are no ${together(empty.map(({ title }) => title.toLowerCase()))}.`];
  });
  return [
    !isAnyValidated && { kind: 'info', text: 'No chunk of the vision is validated yet.' },
    isAnyValidated &&
      waiting.length > 0 && {
        ...{ kind: 'info', text: `${chunksText(waiting)} ${waiting.length === 1 ? 'is' : 'are'} not validated yet.` },
      },
    outdated.length > 0 && {
      ...{ kind: 'warn', text: `${chunksText(outdated)} ${outdated.length === 1 ? 'needs' : 'need'} regeneration.` },
    },
    ...missing.map((text) => ({ kind: 'warn', text })),
  ].filter(Boolean);
}

/** runs: the service of 02_run. reading: of read.mjs. */
export const contexts = ({ database, runs, reading }) => ({
  /** For a later stage, and for the page. Also of an inactive run. A text that cannot be read gives an empty list. */
  visionContext(code, run) {
    const place = runs.placeOf(code, run);
    const loaded = reading.loaded();
    const row = store.findInput(database, place.id);
    const { volumes, growth } = row || loaded ? contentIn(row, loaded?.set) : { volumes: [], growth: GROWTH };
    const template = loaded?.template ?? { chunks: [] };
    const states = statesOf(runs, { code, run, template });
    const parts = Object.values(withRows(template.chunks.flatMap(tablesOf), (chunk) => textIn(states, chunk)));
    const { revision = null } = [...states.values()].find(Boolean) ?? {};
    return {
      data: {
        ...{ run, document: documentOf(code), revision },
        parts: parts.map(({ part, title, chunk, columns, rows }) => ({
          ...{ part, title, chunk, status: states.get(chunk)?.status ?? NOT_STARTED },
          ...{ columns, rows: rows ?? [] },
        })),
        volumes: {
          ...{ revision: row ? revisionText(row.revision) : null, growth },
          rows: volumes.map((one) => ({ ...one, five_years: fiveYears(one.normal, growth) })),
        },
        notices: [...place.notices, ...(loaded ? noticesOf(parts, states) : [NOT_LOADED_NOTICE])],
      },
    };
  },
});
