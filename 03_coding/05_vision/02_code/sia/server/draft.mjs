// The draft of a run as it is saved. Its texts belong to the run module (ADR-007): this file asks for them and says what a
// chunk needs before it can be drafted.
import { changedTemplate } from '../../../../00_foundation/02_code/packages/prompt.mjs';
import { together } from '../../../../00_foundation/02_code/packages/words.mjs';
import { progressOf } from './answers.mjs';
import { checksOf } from './checks.mjs';
import { earlierTables, withRows } from './named.mjs';
import { changesSince } from './outdated.mjs';
import { inputsOfChunk } from './prompts.mjs';
import { answerFirst } from './words.mjs';

export const documentOf = (code) => `${code}-VISION-001`;
/** What the run module makes with the first saved chunk. */
export const definitionOf = (template) => ({
  ...{ type: 'vision', title: 'Vision', stage: 0, position: 1 },
  chunks: template.chunks.map(({ code, title }) => ({ code, title })),
});

export const NOT_STARTED = 'not_started';
/** How far every chunk is, by its code, without the texts: { revision, version, status, reason }. Empty: no document yet. */
export const statesOf = (runs, { code, run }) =>
  new Map(runs.chunkStates(code, run, documentOf(code)).map(({ chunk, ...state }) => [chunk, state]));
export const statusIn = (states, chunk) => states.get(chunk)?.status ?? NOT_STARTED;
/** The chunks that have a text, among these codes (RULE-VIS-21). */
export const withText = (states, codes) => codes.filter((code) => statusIn(states, code) !== NOT_STARTED);

/**
 * The draft of a run together with what it is made from: { set, template, content: the saved answers, states, textOf(chunk): its
 * saved text, or null, earlierOf(chunk): what a chunk names from those before, with the rows of now: { goals: { title, section,
 * columns, rows: or null } } }. A text is read when it is needed, and only once.
 */
export function draftIn(runs, { code, run, set, template, content }) {
  const states = statesOf(runs, { code, run });
  const texts = new Map();
  const textOf = (chunk) => {
    if (withText(states, [chunk]).length === 0) return null;
    if (!texts.has(chunk)) texts.set(chunk, runs.readChunk(code, run, documentOf(code), chunk).text);
    return texts.get(chunk);
  };
  const tables = new Map();
  const earlierOf = (chunk) => {
    if (!tables.has(chunk)) tables.set(chunk, withRows(earlierTables(template, chunk), textOf));
    return tables.get(chunk);
  };
  return { set, template, content, states, textOf, earlierOf };
}

/** Why a chunk cannot be drafted or saved now, as [code, text], or undefined (RULE-VIS-01, RULE-VIS-13). draft: of draftIn. */
export function whyNoDraft(draft, chunk) {
  const { missing } = progressOf(draft.set, draft.content);
  if (missing.length > 0) return ['RULE-VIS-01', answerFirst(missing)];
  const empty = (chunk.earlier ?? []).filter((code) => statusIn(draft.states, code) === NOT_STARTED);
  if (empty.length === 1) return ['RULE-VIS-13', `Chunk ${empty[0]} has no text yet. Draft it first.`];
  if (empty.length > 1) return ['RULE-VIS-13', `Chunks ${together(empty)} have no text yet. Draft them first.`];
  // A later template can want other columns than those that were saved.
  const unread = Object.values(draft.earlierOf(chunk)).find(({ rows }) => rows === null);
  if (!unread) return undefined;
  const what = `The ${unread.title.toLowerCase()} in chunk ${unread.chunk} cannot be read`;
  return ['RULE-VIS-13', `${what}. Draft chunk ${unread.chunk} again first.`];
}

/** What the prompt of a chunk would be made from now, as in the contract. */
export const inputsNow = (draft, chunk) => inputsOfChunk({ ...draft, chunk, earlier: draft.earlierOf(chunk) });

/** What changed since the prompt of a chunk was made, in words that begin a sentence. made_from: as in the contract. */
export const changesSincePrompt = (draft, chunk, made_from) => [
  ...changesSince(made_from.inputs, inputsNow(draft, chunk), draft.template),
  ...changedTemplate(made_from, draft.template),
];

/** The checks of a text against everything that is saved now. warnings: of reading the answer. isSaved: it is the saved text, and nobody has a prompt before them. */
export function checkDraft(draft, chunk, { text, made_from, warnings = [], isSaved = false }) {
  const earlier = draft.earlierOf(chunk);
  const changes = changesSincePrompt(draft, chunk, made_from).map(
    (what) => `${what} changed since ${isSaved ? 'the prompt of this text' : 'this prompt'} was made.`,
  );
  return checksOf({ text, template: draft.template, chunk, content: draft.content, earlier, changes, warnings });
}
