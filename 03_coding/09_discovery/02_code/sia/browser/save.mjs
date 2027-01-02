// The save pair of the expectations: everything added, changed and removed at once, in the revision that the line names (GEN-06),
// and what differs after somebody else was faster (RULE-DIS-05).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { isUnclear, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { apiOf, readAll, whole } from './places.mjs';
import {
  hasChanges,
  isFull,
  nothingTyped,
  ontoSaved,
  problemsOf,
  sendingOf,
  withMine,
  withNext,
  withSaved,
} from './typed.mjs';

const after = (revision) => `r0.${Number(revision.slice('r0.'.length)) + 1}`;

/** page: of expectations.mjs. After a conflict there is none: the person chooses first. */
export function savePair(page) {
  const { answer, typed, isFixed } = page;
  if (isFixed) return undefined;
  const { revision } = answer.data;
  const isOff = !answer.can.save.ok || !hasChanges(typed);
  const button = (as, words, look) =>
    html`<button class="${look}" data-save="${as}" aria-describedby="why"${isOff && html` disabled`}>${words}</button>`;
  return html`<div class="save" role="group" aria-label="Save"><div class="why" id="why" role="status">${whatHappens(page)}</div>
    ${button('update', 'Save', 'primary')}${revision !== null && button('revision', 'Save as revision', '')}</div>`;
}
function whatHappens({ answer: { data, can }, typed }) {
  if (!can.save.ok)
    return `${can.save.why}${hasChanges(typed) ? ' What you typed stays in this browser for 7 days, and can be saved once saving is possible again.' : ''}`;
  if (!hasChanges(typed)) return 'Nothing has changed.';
  const { revision } = data;
  if (revision === null) return 'Saving starts r0.1.';
  return `Save updates ${revision}. Save as revision keeps ${revision} and starts ${after(revision)}.`;
}

/** After a change: only when it says something else, so the keyboard keeps its place and a screen reader stays calm. */
export function showSavePair(view, page) {
  const place = view.querySelector('[data-save-pair]');
  const isOff = place.querySelector('[data-save]')?.disabled === true;
  const isOffNow = !page.answer.can.save.ok || !hasChanges(page.typed);
  if (isOff === isOffNow) return;
  const focused = place.contains(document.activeElement) && document.activeElement.dataset.save;
  show(place, html`${savePair(page)}`);
  if (focused) place.querySelector(`[data-save="${focused}"]`)?.focus();
}

/** For startForm: what stands in the fields is saved too, so it has to be right. */
export function wrongFields({ typed }) {
  if (typed.next.text.trim() === '') return {};
  const { text, raised_by: nobody } = problemsOf(typed.next);
  return { ...(text && { wish: text }), ...(nobody && { raised: nobody }) };
}

/** work: of expectations.mjs. as: the button. */
export async function sendExpectations(work, as = 'update') {
  const { page } = work;
  const { code, run, name, answer } = page;
  if (!hasChanges(page.typed)) throw new Error('There is nothing to save yet. Add an expectation first.');
  // One more than a save takes stays in the fields.
  const isLeft = page.typed.next.text.trim() === '' || isFull(page.typed, 'added');
  const typed = isLeft ? page.typed : withNext(page.typed, name);
  const { body, sent } = sendingOf(typed, answer.data, as);
  page.typed = { ...typed, sent };
  work.keep(); // the page can be closed before the answer is there
  try {
    const saved = await whole(code, run, await ask(apiOf(code, run), body, 'POST', { 'request-key': typed.key }));
    const { next, dialogs } = page.typed;
    page.typed = { ...nothingTyped(name), next, dialogs };
    work.keep();
    say(`Expectations saved in ${saved.data.revision}.`);
    askWhatWaits(); // what was removed does not wait any more
    if (work.isShown()) work.show({ answer: saved }, '#list');
  } catch (error) {
    if (!work.isShown()) throw error; // the person has left, and gave the text up
    const stays = { ...page, notice: `${textOfRefusal(error)} What you typed is still on this page.` };
    if (error.status === 401 || error.code === 'other_person' || isUnclear(error))
      return work.show(stays, `[data-save="${as}"]`);
    askWhatWaits(); // somebody else was faster
    await showNow(work, error, stays, as);
  }
}

/** The server said no, so the page shows something else than the server has: the run, the role or the expectations of now. */
async function showNow(work, error, stays, as) {
  const { page } = work;
  const answer = await readAll(page.code, page.run).catch(() => undefined);
  if (!work.isShown()) return;
  const onto = answer ? ontoSaved(answer.data, page.typed) : { typed: page.typed, differs: [] };
  // The next save is another one, whatever it holds (S03-5).
  const typed = { ...onto.typed, sent: null, key: crypto.randomUUID() };
  const wasSaved = error.code === 'request_key_used';
  const said = wasSaved
    ? 'Your text was saved already, before your last changes. What is not saved yet is still here.'
    : stays.notice;
  const fields = error.status === 400 ? Object.values(error.fields ?? {}) : [];
  const more =
    onto.differs.length > 0
      ? { notice: undefined, conflict: textOfRefusal(error) }
      : { notice: [said, ...new Set(fields)].join(' ') };
  work.show({ ...stays, ...(answer && { answer }), typed, differs: onto.differs, ...more }, `[data-save="${as}"]`);
}

/* ---- What differs ---- */
/** Only the entries that differ. Everything else that was typed stays as it is. */
export function conflictCard({ differs, conflict, answer }) {
  const names = differs.map(({ id }) => id);
  const message = conflict ?? `${listOf(names)} ${names.length === 1 ? 'was' : 'were'} changed after you began.`;
  const [first, ...others] = message.split(/(?<=\.) /);
  const { ok, why } = answer.can.save;
  const isNew = differs.some(({ mine, isOpen }) => mine && !isOpen);
  return html`<section class="card" aria-labelledby="differs" data-conflict>
    <div class="note warn" role="alert"><div><b>${first}</b> ${others.join(' ')} Your text is still here.</div></div>
    <h2 id="differs" tabindex="-1">What differs</h2>
    <div class="scroll" tabindex="0" role="region" aria-labelledby="differs"><table>
      <thead><tr><th scope="col">Id</th><th scope="col">Saved</th><th scope="col">Your text</th></tr></thead>
      <tbody>${differs.map(
        ({ id, saved, mine }) =>
          html`<tr data-differs="${id}"><th scope="row" class="mono">${id}</th><td>${wordsIn(saved)}</td><td>${wordsIn(mine)}</td></tr>`,
      )}</tbody></table></div>${
        isNew &&
        html`<p class="under" data-becomes-new>Where a requirement came from an expectation, or where it was removed, its words cannot change any more. If you keep your text there, it becomes a new expectation.</p>`
      }
    <div class="row under"><button type="button" data-use-saved>Use the saved version</button>${
      ok && html`<button type="button" class="primary" data-keep-mine>Keep my text</button>`
    }</div>${!ok && html`<p class="small muted under">${why} Your text stays in this browser for 7 days.</p>`}</section>`;
}
const wordsIn = (words) =>
  words
    ? html`<div data-text>${words.text}</div><p class="small muted">Raised by ${words.raised_by}</p>`
    : html`<span class="muted">Removed</span>`;

export function startConflict(view, work) {
  const { page } = work;
  const choose = (selector, change) => {
    const button = view.querySelector(selector);
    if (!button) return;
    button.onclick = () => {
      page.typed = change(page.typed, page.differs);
      work.keep();
      work.show({ differs: [], conflict: undefined }, '#list');
    };
  };
  choose('[data-use-saved]', withSaved);
  choose('[data-keep-mine]', withMine);
}
