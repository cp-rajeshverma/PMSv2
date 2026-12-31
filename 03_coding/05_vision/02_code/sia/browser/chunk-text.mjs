// The text of a chunk: correcting it by hand, checking it again, the save pair, and what happens when somebody else was
// faster. Saving checks everything again (RULE-VIS-19), so the page only says what it knows already.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { isUnclear, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { afterSave, bodyOf, problemOfText, whyNotYet, withCheck, withMine, withSent, withText } from './drafted.mjs';
import { apiOf, chunkAddress, visionAddress } from './places.mjs';

/** The text that the page shows, or null. */
const textNow = (state, data) => state.draft?.text ?? data.text;

/** page: see chunk.mjs. A text that is typed already can be typed on while nothing can be saved (RULE-RUN-08). */
export function textCard({ loaded: { answer } }, state, step) {
  const { data, can } = answer;
  const text = textNow(state, data);
  const isFixed = !can.save.ok && !state.draft;
  return html`<div data-form="text"><form novalidate>${
    text !== null &&
    html`<section class="card" data-card="text"><h2>${step('text')}Text</h2>${textField({ data, text, isFixed })}${
      can.save.ok &&
      html`<div class="row"><button type="button" data-check-text>Check the text</button><span class="small muted" role="status" data-checking></span></div>`
    }</section>`
  }${noticePlace}<div data-save-pair>${savePair(state, data, can)}</div></form></div>`;
}
/** "tall" and "mono": a table of the document is easier to correct when its letters have the same width. */
const textField = ({ data, text, isFixed }) => html`<div class="field"><label for="text">Text of ${data.title}</label>
  <textarea id="text" name="text" class="mono tall${isFixed && ' fixed'}"${isFixed && html` readonly`} autocomplete="off" spellcheck="true" aria-describedby="text-hint">\n${text}</textarea>
  <span class="hint" id="text-hint">${isFixed ? '' : 'Correct small things here. SIA checks the text again when you save.'}</span></div>`;

/* ---- Save pair ---- */
const savePair = (state, data, can) => {
  const why = can.save.ok ? whyNotYet(state, data) : can.save.why;
  const button = (as, words, look) =>
    html`<button class="${look}" data-save="${as}" aria-describedby="why"${why && html` disabled`}>${words}</button>`;
  return html`<div class="save" role="group" aria-label="Save"><div class="why" id="why" role="status">${
    why ? html`${why}${!can.save.ok && state.draft && ` ${STAYS}`}` : whatHappens(data)
  }</div>${button('update', 'Save', 'primary')}${data.seen !== null && button('revision', 'Save as revision', '')}</div>`;
};
const STAYS = 'What you typed stays in this browser for 7 days, and can be saved once saving is possible again.';
function whatHappens({ seen, saves: { update, revision, locked } }) {
  if (seen === null) return `Saving starts ${update}.`;
  // GEN-06: a validated text never changes, so both buttons start the next one.
  if (locked) return `The text of ${seen.revision} is validated and locked, so both buttons start ${revision}.`;
  return `Save updates ${update}. Save as revision keeps ${update} and starts ${revision}.`;
}

/** work: see chunk.mjs. */
export function startText(work) {
  const { view, state, data, keep, madeFrom } = work;
  const place = view.querySelector('[data-form=text]');
  const pair = place.querySelector('[data-save-pair]');
  let shown = String(savePair(state, data, work.can));
  work.showPair = () => {
    const next = savePair(state, data, work.can);
    if (String(next) === shown) return; // a screen reader reads every change
    shown = String(next);
    const focused = pair.contains(document.activeElement) && document.activeElement.dataset.save;
    show(pair, next);
    if (focused) pair.querySelector(`[data-save="${focused}"]`)?.focus();
  };
  const input = place.querySelector('#text');
  if (input)
    input.oninput = () => {
      Object.assign(state, withText(state, input.value, data, madeFrom));
      keep();
      work.showPair();
    };
  const form = startForm(place, {
    check: () => named('text', textNow(state, data) !== null && problemOfText(textNow(state, data))),
    send: (_values, button) => sendText(work, button?.dataset.save ?? 'update'),
  });
  const check = place.querySelector('[data-check-text]');
  if (check) check.onclick = () => checkByHand(work, form, place);
}
const named = (name, problem) => (problem ? { [name]: problem } : {});

/* ---- Checking by hand ---- */
const checkOf = ({ code, run, chunk, state, data, madeFrom }) =>
  ask(`${apiOf(code, run)}/prompts/${chunk}/check`, {
    ...{ kind: 'text', content: textNow(state, data) },
    made_from: state.draft?.made_from ?? data.made_from ?? madeFrom,
  });

async function checkByHand(work, form, place) {
  const { state, data, isShown, showState, reload } = work;
  const line = place.querySelector('[data-checking]');
  const wrong = problemOfText(textNow(state, data));
  if (wrong) return form.markAll({ text: wrong });
  if (line.textContent === CHECKING || place.querySelector('form').hasAttribute('aria-busy')) return;
  line.textContent = CHECKING;
  const checked = textNow(state, data);
  try {
    const answer = await checkOf(work);
    if (!isShown()) return;
    if (textNow(state, data) !== checked) {
      line.textContent = 'You typed on meanwhile. Check the text again.';
      return;
    }
    showState(withCheck(state, answer), '#check');
  } catch (error) {
    if (!isShown()) return;
    line.textContent = '';
    if ([403, 404, 422].includes(error.status)) return reload(error.message);
    show(place.querySelector('[data-notice]'), noticeOf(error.message));
  }
}
const CHECKING = 'Checking …';

/* ---- Sending ---- */
const stays = (error) => {
  error.message += ' Your text is still on this page.';
  return error;
};

async function sendText(work, as) {
  const { code, run, chunk, state, data, isShown, keep, text } = work;
  const body = bodyOf(state, data, as);
  let saved;
  try {
    saved = (await ask(`${apiOf(code, run)}/chunks/${chunk}`, body, 'PUT')).data;
  } catch (error) {
    if (!isShown()) throw error; // the person has left, and gave the text up
    if (error.status === 401 || error.code === 'other_person') throw stays(error);
    if (isUnclear(error)) {
      Object.assign(state, withSent(state, body)); // nobody knows whether it is saved
      keep();
      throw stays(error);
    }
    return showRefusal(work, error);
  }
  const revision = saved.seen.revision;
  const isNext = data.seen !== null && revision !== data.seen.revision;
  say(`Chunk ${chunk} saved ${isNext ? 'as' : 'in'} ${revision}. Not published yet.`);
  work.forgetCall(); // when it does not arrive, the answer goes after 7 days
  if (!isShown()) return text.drop();
  keep(afterSave(state));
  text.mayWait = true;
  location.hash = saved.next ? chunkAddress(code, run, saved.next) : visionAddress(code, run);
}

const BLOCKED = 'RULE-VIS-19'; // the code of the server for a text with a blocking problem
const NOT_SAVED = 'Nothing was saved, because the text has a problem. It is named under "Check".';

/** The server said no. */
async function showRefusal(work, error) {
  const { state, isShown, showState, reload } = work;
  if (error.fields?.text) throw error;
  if (error.code === BLOCKED) {
    // The text was changed since the last check. The page shows what is wrong with it, and where.
    const answer = await checkOf(work).catch(() => undefined);
    if (!isShown()) return;
    if (answer && !answer.can.save.ok) return showState(withCheck(state, answer), '#check', NOT_SAVED);
  }
  const message = textOfRefusal(error);
  reload(error.code === 'changed' ? `${message} Your text is still here.` : message);
}

/* ---- Somebody else was faster ---- */
/** AD-9: both texts, and the person chooses. */
export function conflictCard({ loaded: { answer }, problem }, { draft, questions }) {
  const { data, can } = answer;
  const why = problem ?? 'This text was changed after you began, so yours is not saved. Your text is still here.';
  const both = [
    ['saved-text', 'Saved now', data.text ?? ''],
    ['own-text', 'Your text', draft.text],
  ];
  return html`<section class="card" aria-labelledby="differs" data-conflict><div role="alert">${noticeOf(why, 'warn')}</div>
    <h2 id="differs">Two texts</h2><div class="two">${both.map(
      ([name, label, value]) => html`<div class="field"><label for="${name}">${label}</label>
        <textarea id="${name}" name="${name}" class="mono tall fixed" readonly>\n${value}</textarea></div>`,
    )}</div>
    ${questions.length > 0 && html`<p class="under">The questions that came back stay only with your text.</p>`}
    <div class="row under"><button type="button" data-use-saved>Use the saved version</button>
      ${can.save.ok && html`<button type="button" class="primary" data-keep-mine>Keep my text</button>`}</div>
    ${!can.save.ok && html`<p class="small muted under" data-why>${can.save.why} Your text stays in this browser for 7 days.</p>`}</section>`;
}
export function startConflict({ view, state, data, showState }) {
  view.querySelector('[data-use-saved]').onclick = () => showState(afterSave(state));
  const mine = view.querySelector('[data-keep-mine]');
  if (mine) mine.onclick = () => showState(withMine(state, data));
}
