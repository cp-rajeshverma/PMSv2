// The answers of one run while a person works on them: what is saved, what was typed, and whether both fit together.
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { changedIn, differencesOf, isTyped, mergedOnto, namesOf, valuesOf } from './typed.mjs';

/** All answers are one text, so one store has all of them. */
export const answersText = (code, run) => textOf(`vision/${code}/${run}/answers`);

/**
 * answer: of the server. text: of answersText. typed: { values, base, seen, sent }, what was typed on top of "base", or
 * nothing. backAt: when it was typed, if it comes from the store.
 * Gives { code, run, data, can, text, saved, values, base, seen, sent, backAt, differs, isSavedAlready }.
 * values: what the page shows. differs: after a conflict the keys that differ. Until the person has chosen nothing can be
 * typed, and "waiting" is what the person typed.
 */
export function canvasOf({ code, run, answer, text, typed, backAt }) {
  const { data, can } = answer;
  const saved = valuesOf(data);
  const seen = data.version === null ? null : { revision: data.revision, version: data.version };
  const same = { code, run, data, can, text, saved };
  const fresh = { ...same, values: structuredClone(saved), base: saved, seen, sent: [] };
  if (!isTyped(typed)) return fresh;
  const values = mergedOnto(saved, typed);
  const differs = differencesOf(values, saved);
  if (differs.length === 0) {
    text.drop();
    return { ...fresh, isSavedAlready: true };
  }
  if ((typed.seen?.version ?? null) === data.version) return { ...same, ...typed, seen, values, backAt };
  return { ...fresh, values, differs, waiting: typed };
}

export const changedKeys = (canvas) => (canvas.differs ? canvas.differs : changedIn(canvas));
/** RULE-VIS-03: what is typed already can be typed on while nothing can be saved. Everything else can only be read then. */
export const isFixed = (canvas) =>
  canvas.differs !== undefined || (!canvas.can.save.ok && changedKeys(canvas).length === 0);

/** After every change. */
export function keep(canvas) {
  const { code, run, values, base, seen, sent, text } = canvas;
  if (changedKeys(canvas).length === 0) text.drop();
  else text.keep(`${code}, answers of the vision in ${run}`, { values, base, seen, sent });
}
/** For the frame, once a page with these answers is shown. While nobody can save, leaving asks nothing (RULE-RUN-08). */
export function openText(canvas) {
  canvas.text.open({ isUnsaved: changedKeys(canvas).length > 0 });
  canvas.text.mayWait = !canvas.can.save.ok;
}
/** The names of what is typed and not saved: Q03, the volumes. */
export const unsavedParts = (canvas) => namesOf(changedKeys(canvas));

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
