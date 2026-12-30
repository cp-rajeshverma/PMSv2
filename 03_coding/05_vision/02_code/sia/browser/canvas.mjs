// The answers of one run while a person works on them: what is saved, what was typed, and whether both fit together.
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { changedIn, differencesOf, goneIn, isTyped, mergedOnto, namesOf, valuesOf } from './typed.mjs';

/** All answers are one text, so one store has all of them. */
export const answersText = (code, run) => textOf(`vision/${code}/${run}/answers`);

/**
 * answer: of the server. text: of answersText. typed: { values, base, seen, sent, sentRows, gone }, what was typed on top of
 * "base", or nothing. backAt: when it was typed, if it comes from the store. gone: without "typed", what is still kept.
 * Gives { code, run, data, can, text, saved, values, base, seen, sent, sentRows, gone, backAt, differs, isSavedAlready }.
 * values: what the page shows. differs: after a conflict the keys that differ. Until the person has chosen nothing can be
 * typed, and the store keeps the text as it was. sent, sentRows: see typed.mjs. gone: of goneIn. It stays until the person
 * dismisses it, also after a save.
 */
export function canvasOf({ code, run, answer, text, typed, backAt, gone = {} }) {
  const { data, can } = answer;
  const saved = valuesOf(data);
  const seen = data.version === null ? null : { revision: data.revision, version: data.version };
  const same = { code, run, data, can, text, saved, base: saved, seen };
  const fresh = { ...same, values: structuredClone(saved), sent: [], sentRows: [], gone };
  if (!isTyped(typed)) return fresh;
  const lost = goneIn(saved, typed);
  const all = { ...typed.gone, ...lost };
  const isCurrent = (typed.seen?.version ?? null) === data.version;
  const values = mergedOnto(saved, typed);
  const differs = differencesOf(values, saved);
  if (differs.length === 0 && (isCurrent || Object.keys(lost).length === 0)) {
    const isSavedAlready = Object.keys(all).length === 0;
    if (isSavedAlready) text.drop();
    return { ...fresh, gone: all, isSavedAlready };
  }
  if (!isCurrent) return { ...fresh, values, differs, gone: all };
  const { sent, sentRows = [] } = typed;
  return { ...same, values, sent: sent.filter((key) => !(key in all)), sentRows, gone: all, backAt };
}
/** The same without what was typed. A text that has no place any more stays, because the person decides about it alone. */
export function withoutTyped({ code, run, data, can, text, gone }) {
  const canvas = canvasOf({ code, run, answer: { data, can }, text, gone });
  keep(canvas);
  return canvas;
}

/** What can be saved. */
export const changedKeys = (canvas) => canvas.differs ?? changedIn(canvas);
const goneKeys = ({ gone }) => Object.keys(gone);
export const hasGone = (canvas) => goneKeys(canvas).length > 0;
/** RULE-VIS-03: what is typed already can be typed on while nothing can be saved. Everything else can only be read then. */
export const isFixed = (canvas) =>
  canvas.differs !== undefined || (!canvas.can.save.ok && changedKeys(canvas).length === 0);
const isUnsaved = (canvas) => changedKeys(canvas).length > 0 || hasGone(canvas);
/** While nobody can save, leaving asks nothing (RULE-RUN-08). The same for a text that has no place any more. */
const mayWait = (canvas) => !canvas.can.save.ok || changedKeys(canvas).length === 0;

/** After every change. */
export function keep(canvas) {
  const { code, run, values, base, seen, sent, sentRows, gone, text } = canvas;
  if (!isUnsaved(canvas)) return text.drop();
  text.keep(`${code}, answers of the vision in ${run}`, { values, base, seen, sent, sentRows, gone });
  text.mayWait = mayWait(canvas);
}
/** For the frame, once a page with these answers is shown. */
export function openText(canvas) {
  canvas.text.open({ isUnsaved: isUnsaved(canvas) });
  canvas.text.mayWait = mayWait(canvas);
}
/** The names of what is typed and can be saved: Q03, the volumes. */
export const unsavedParts = (canvas) => namesOf(changedKeys(canvas));
/** Also of what has no place any more. */
export const allParts = (canvas) => namesOf([...changedKeys(canvas), ...goneKeys(canvas)]);

/** Where a part of unsavedParts or allParts is found. The first place shows what has no place any more. */
export function placeOfPart(part, data) {
  const places = placesOf(data).map(({ id }) => id);
  if (/^the /.test(part)) return 'volumes';
  const wanted = /^LA-/.test(part) ? 'later' : part;
  return places.includes(wanted) ? wanted : places[0];
}

/** Every place of the questions, in order: { id, step, question }. The table and the later answers have no question. */
export function placesOf({ steps, later }) {
  const places = steps.flatMap((step, index) =>
    step.questions.map((question) => ({ id: question.id, index, question })),
  );
  if (places.length === 0) return [];
  // The table belongs behind the questions about size. When the library has no such step, it is the last one.
  const size = steps.findIndex(({ id }) => id === 'size');
  const index = size < 0 ? steps.length - 1 : size;
  const after = places.findLastIndex((place) => place.index === index);
  places.splice(after + 1, 0, { id: 'volumes', index });
  return later.length > 0 ? [...places, { id: 'later' }] : places;
}

/**
 * Whether a question counts as answered. Q13 can be answered by a figure of the table, which only the server knows, so that
 * follows with the save (RULE-VIS-01).
 */
export function isAnswered({ data, values, saved }, { id, needed }) {
  const { text, does_not_apply } = values.answers[id];
  if (does_not_apply || text.trim() !== '') return true;
  return needed && saved.answers[id].text === '' && !data.progress.missing.includes(id);
}
