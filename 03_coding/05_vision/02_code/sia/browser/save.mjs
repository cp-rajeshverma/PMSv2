// The save pair of the vision canvas: all answers and volumes at once, in the revision that the line names (GEN-06).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { isUnclear, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { canvasOf, changedKeys, keep, withoutTyped } from './canvas.mjs';
import { apiOf, readVision } from './places.mjs';
import { bodyOf, marksOf, placesOfFields, problemsIn } from './typed.mjs';

const after = (revision) => `r0.${Number(revision.slice('r0.'.length)) + 1}`;

/** After a conflict there is none: the person chooses first. */
export const savePair = (canvas) => canvas.differs === undefined && pairOf(canvas);
const pairOf = (canvas) => {
  const {
    data: { revision },
    can: { save },
  } = canvas;
  const button = (as, words, look) =>
    html`<button class="${look}" data-save="${as}" aria-describedby="why"${!save.ok && html` disabled`}>${words}</button>`;
  return html`<div class="save" role="group" aria-label="Save"><div class="why" id="why"><b data-marks role="status">${marksText(canvas)}</b> ${whatHappens(canvas)}</div>
    ${button('update', 'Save', 'primary')}${revision !== null && button('revision', 'Save as revision', '')}</div>`;
};
function whatHappens(canvas) {
  const { data, can } = canvas;
  if (!can.save.ok) {
    const isTyped = changedKeys(canvas).length > 0;
    return `${can.save.why}${isTyped ? ' What you typed stays in this browser for 7 days, and can be saved once saving is possible again.' : ''}`;
  }
  const { revision } = data;
  if (revision === null) return 'Nothing is needed for saving. Saving starts r0.1.';
  return `Save updates ${revision}. Save as revision keeps ${revision} and starts ${after(revision)}.`;
}
/** Before the save, so nobody is surprised by it (RULE-VIS-21). */
function marksText(canvas) {
  const marks = marksOf(canvas.data, changedKeys(canvas));
  if (marks.length === 0) return '';
  return `${marks.length === 1 ? 'Chunk' : 'Chunks'} ${listOf(marks)} will need regeneration.`;
}

/** After a change: only what differs, so the keyboard keeps its place. */
export function showSavePair(view, canvas) {
  const place = view.querySelector('[data-save-pair]');
  const isOff = place.querySelector('[data-save]')?.disabled === true;
  if (isOff === canvas.can.save.ok) {
    const focused = place.contains(document.activeElement) && document.activeElement.dataset.save;
    show(place, html`${savePair(canvas)}`);
    if (focused) place.querySelector(`[data-save="${focused}"]`)?.focus();
    return;
  }
  const marks = place.querySelector('[data-marks]');
  const text = marksText(canvas);
  if (marks && marks.textContent !== text) marks.textContent = text; // a screen reader reads every change
}

const stays = (error) => {
  error.message += ' What you typed is still on this page.';
  return error;
};

/** For startForm. work: see questions.mjs. as: the button. */
export async function sendAnswers(work, as = 'update') {
  const { canvas, isShown, replace } = work;
  const { code, run, text } = canvas;
  const changed = changedKeys(canvas);
  if (canvas.seen === null && changed.length === 0)
    throw new Error('There is nothing to save yet. Answer a question first.');
  const wrong = problemsIn(canvas.values);
  if (wrong.length > 0) return showWrong(work, wrong);
  const body = bodyOf(canvas, as);
  try {
    const answer = await ask(`${apiOf(code, run)}/answers`, body, 'PUT');
    text.drop();
    askWhatWaits(); // a chunk that was in review can need regeneration now
    const { revision } = answer.data;
    const isNext = canvas.seen !== null && revision !== canvas.seen.revision;
    say(`Answers saved ${isNext ? 'as' : 'in'} ${revision}.`);
    if (isShown()) replace(withoutTyped({ ...canvas, ...answer }), { focus: `[data-save="${as}"]` });
  } catch (error) {
    if (!isShown()) throw error; // the person has left, and gave the text up
    if (error.status === 401 || error.code === 'other_person') throw stays(error);
    if (isUnclear(error)) {
      // Nobody knows whether it is saved.
      canvas.sent = changed;
      const rows = canvas.values.rows.filter(({ key }) => changed.includes(key));
      canvas.sentRows = [...canvas.sentRows, ...structuredClone(rows)];
      keep(canvas);
      throw stays(error);
    }
    const places = placesOfFields(error.fields ?? {}, body);
    if (places.length > 0) return showWrong(work, places);
    askWhatWaits(); // somebody else was faster
    return showNow(work, error);
  }
}

/** Goes to the first place with a mistake, and says there what is wrong. */
function showWrong({ id, go }, wrong) {
  const [{ place, fields }] = wrong.some((one) => one.place === id) ? wrong.filter((one) => one.place === id) : wrong;
  if (place !== id) return go(place, { fields });
  throw Object.assign(new Error(Object.values(fields)[0]), { fields });
}

/** The server said no, so the page shows something else than the server has: the run, the role or the answers of now. */
async function showNow({ canvas, isShown, replace }, error) {
  const { code, run, text, values, base, seen, sent, sentRows, gone } = canvas;
  const answer = await readVision(code, run).catch(() => {
    throw stays(error);
  });
  if (!isShown()) return;
  const isConflict = error.code === 'changed';
  const next = canvasOf({ code, run, answer, text, typed: { values, base, seen, sent, sentRows, gone } });
  if (next.isSavedAlready) say('Your text is saved already.');
  if (isConflict && next.differs) next.message = textOfRefusal(error);
  replace(next, isConflict ? {} : { problem: error.message });
}
