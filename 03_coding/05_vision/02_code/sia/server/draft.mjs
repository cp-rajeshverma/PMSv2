// The draft of a run as it is saved. Its texts belong to the run module (ADR-007): this file asks for them and says what a
// chunk needs before it can be drafted.
import { progressOf } from './answers.mjs';
import { checksOf } from './checks.mjs';
import { earlierTables, withRows } from './named.mjs';
import { changesSince } from './outdated.mjs';
import { inputsOfChunk } from './prompts.mjs';
import { answerFirst, together } from './words.mjs';

export const documentOf = (code) => `${code}-VISION-001`;
/** What the run module makes with the first saved chunk. */
export const definitionOf = (template) => ({
  ...{ type: 'vision', title: 'Vision', stage: 0, position: 1 },
  chunks: template.chunks.map(({ code, title }) => ({ code, title })),
});

/** The state of every chunk by its code, as readChunk of the run service gives it: null while there is no document. */
export const statesOf = (runs, { code, run, template }) =>
  new Map(template.chunks.map((chunk) => [chunk.code, runs.readChunk(code, run, documentOf(code), chunk.code)]));
export const textIn = (states, chunk) => states.get(chunk)?.text ?? null;
/** The chunks that have a text, among these codes (RULE-VIS-21). */
export const withText = (states, codes) => codes.filter((code) => textIn(states, code) !== null);

/** What a chunk names from those before, with the rows of now: { goals: { title, section, columns, rows: or null } }. */
export const earlierOf = ({ template, states }, chunk) =>
  withRows(earlierTables(template, chunk), (code) => textIn(states, code));

/**
 * Why a chunk cannot be drafted or saved now, as [code, text], or undefined (RULE-VIS-01, RULE-VIS-13). draft: { set, template,
 * content: the saved answers, states }.
 */
export function whyNoDraft(draft, chunk) {
  const { missing } = progressOf(draft.set, draft.content);
  if (missing.length > 0) return ['RULE-VIS-01', answerFirst(missing)];
  const empty = (chunk.earlier ?? []).filter((code) => textIn(draft.states, code) === null);
  if (empty.length === 1) return ['RULE-VIS-13', `Chunk ${empty[0]} has no text yet. Draft it first.`];
  if (empty.length > 1) return ['RULE-VIS-13', `Chunks ${together(empty)} have no text yet. Draft them first.`];
  // A later template can want other columns than those that were saved.
  const unread = Object.values(earlierOf(draft, chunk)).find(({ rows }) => rows === null);
  if (!unread) return undefined;
  const what = `The ${unread.title.toLowerCase()} in chunk ${unread.chunk} cannot be read`;
  return ['RULE-VIS-13', `${what}. Draft chunk ${unread.chunk} again first.`];
}

/** What the prompt of a chunk would be made from now, as in the contract. */
export const inputsNow = (draft, chunk) => inputsOfChunk({ ...draft, chunk, earlier: earlierOf(draft, chunk) });

/** The checks of a text against everything that is saved now. warnings: of reading the answer. */
export function checkDraft(draft, chunk, { text, made_from, warnings = [] }) {
  const earlier = earlierOf(draft, chunk);
  const now = inputsOfChunk({ ...draft, chunk, earlier });
  const changes = changesSince(made_from.inputs, now, draft.template).map(
    (what) => `${what} changed since this prompt was made.`,
  );
  return checksOf({ text, template: draft.template, chunk, content: draft.content, earlier, changes, warnings });
}
