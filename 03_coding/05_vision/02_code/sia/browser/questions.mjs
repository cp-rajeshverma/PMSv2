// The questions of the vision canvas, one at a time, with the table of volumes and what was answered later. All of them
// are one text for the save pair: moving between them saves nothing and asks nothing.
import { askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticeOf, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { notFound } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { laterCard, startLater } from './answered-later.mjs';
import {
  allParts,
  answersText,
  canvasOf,
  hasGone,
  isAnswered,
  isFixed,
  keep,
  openText,
  placeOfPart,
  placesOf,
  unsavedParts,
  withoutTyped,
} from './canvas.mjs';
import { conflictCard, noPlaceText, startConflict } from './conflict.mjs';
import {
  apiOf,
  backToCanvas,
  crumbsBehindCanvas,
  noticesOf,
  questionAddress,
  readVision,
  visionAddress,
} from './places.mjs';
import { savePair, sendAnswers, showSavePair } from './save.mjs';
import { ANSWER, problemOfAnswer } from './typed.mjs';
import { startVolumes, volumeCard } from './volumes.mjs';

const TITLE = 'Questions';

/** place: the id of a question, "volumes", "later", or nothing for the first question. */
export const questionsPage = (code, run, place) =>
  loadPage({
    title: TITLE,
    crumbs: crumbsBehindCanvas(code, run, TITLE),
    load: () => readVision(code, run),
    page(answer) {
      const text = answersText(code, run); // read now, because another tab can have changed it while the page was loading
      const { value: typed, at: backAt } = text.earlier ?? {};
      const canvas = canvasOf({ code, run, answer, text, typed, backAt });
      const wanted = placeFor(canvas, place);
      const page = placePage(canvas, wanted);
      return place === wanted || !wanted ? page : { ...page, after: withAddress(canvas, wanted, page.after) };
    },
    failed: notFound(code, 'run'),
  });
/** An address whose place is gone, for example with the last later answer, leads to what the person typed. */
function placeFor(canvas, place) {
  const places = placesOf(canvas.data).map(({ id }) => id);
  if (!place) return places[0];
  const [part] = allParts(canvas);
  return places.length > 0 && !places.includes(place) && part ? placeOfPart(part, canvas.data) : place;
}
const withAddress =
  ({ code, run }, place, after) =>
  (view, showPage) => {
    history.replaceState(history.state, '', questionAddress(code, run, place));
    after(view, showPage);
  };

/**
 * One place of the questions. problem: what the server said to a save. fields: what is wrong in the fields of this place.
 */
function placePage(canvas, id, { problem, fields } = {}) {
  const { code, run, data } = canvas;
  const places = placesOf(data);
  const at = places.findIndex((place) => place.id === id);
  const page = {
    title: TITLE,
    crumbs: crumbsBehindCanvas(code, run, TITLE),
    intro: `Answer in your own words. You can stop at any time and go on later. ${run}.`,
  };
  const above = html`<div data-above role="status">${noticesOf(code, data, problem)}</div>`;
  if (at < 0) return { ...page, content: html`${above}${noPlace(canvas, places)}`, after: () => openText(canvas) };
  const place = places[at];
  return {
    ...page,
    content: html`${above}${canvas.differs ? conflictCard(canvas) : html`${backNotice(canvas)}${goneCard(canvas)}`}
      ${stepsCard(canvas, places, at)}<form novalidate>${cardOf(canvas, place, moves(canvas, places, at))}
      ${noticePlace}<div data-save-pair>${savePair(canvas)}</div></form>`,
    after(view, showPage) {
      openText(canvas);
      const work = workOf(view, showPage, { canvas, id });
      startMoving(view, work);
      startConflict(view, canvas, (next) => showPage(placePage(next, id)));
      startDiscard(view, () => showPage(placePage(withoutTyped(canvas), id)));
      startGone(view, canvas, () => showPage(placePage(canvas, id)));
      const form = startForm(view, { send: (_values, button) => sendAnswers(work, button?.dataset.save) });
      START[place.id]?.(view, { ...work, form });
      if (place.question) startAnswer(view, { ...work, form, question: place.question });
      if (fields && !form.markAll(fields))
        show(view.querySelector('[data-notice]'), noticeOf(Object.values(fields)[0]));
      whenLookedAt(view, work);
    },
  };
}
const START = { volumes: startVolumes, later: startLater };

/** What the parts of a page need: go to another place, tell about a change, and show other answers. */
const workOf = (view, showPage, { canvas, id }) => {
  const form = view.querySelector('form'); // of this page: the next one has another in the same place
  /**
   * more: see placePage. focus: a selector. The frame puts the keyboard on the title, which is right after "Next", but not
   * after a save or when something is wrong in a field.
   */
  const showPlace = (next, place, { focus, ...more } = {}) => {
    showPage(placePage(next, place, more));
    const target = more.fields ? '[aria-invalid]' : focus;
    if (target) view.querySelector(target)?.focus({ preventScroll: !more.fields });
  };
  return {
    ...{ view, canvas, id },
    /** Sending: nothing can be typed, and the answers of now are on their way. */
    isBusy: () => form.hasAttribute('aria-busy'),
    isShown: () => form.isConnected,
    go(next, more) {
      history.replaceState(history.state, '', questionAddress(canvas.code, canvas.run, next));
      scrollTo(0, 0);
      showPlace(canvas, next, more);
    },
    /** With every change of a field. */
    changed() {
      keep(canvas);
      showSavePair(view, canvas);
    },
    /** next: a canvas of the server. When its place is gone, for example after the last later answer, the first one follows. */
    replace(next, more) {
      const places = placesOf(next.data);
      const there = places.some((place) => place.id === id) ? id : places[0]?.id;
      if (there && there !== id)
        history.replaceState(history.state, '', questionAddress(canvas.code, canvas.run, there));
      showPlace(next, there, more);
    },
  };
};

const noPlace = ({ code, run }, places) =>
  places.length > 0
    ? html`<div class="state"><h2>This question does not exist</h2><p>The address may be old.</p>
        <a class="btn" href="${questionAddress(code, run, places[0].id)}">Go to the first question</a></div>`
    : backToCanvas(code, run); // the notice above says that the library is not loaded

/* ---- Steps ---- */
function stepsCard(canvas, places, at) {
  const { code, run, data } = canvas;
  const { index } = places[at];
  const answered = (questions) => questions.filter((question) => isAnswered(canvas, question)).length;
  const all = data.steps.flatMap(({ questions }) => questions);
  const cardOfStep = ({ title, questions }, number) => {
    const count = answered(questions);
    const status = count === questions.length ? 'completed' : count > 0 ? 'in_progress' : 'not_started';
    return html`<a class="chunk" href="${questionAddress(code, run, questions[0].id)}" data-go="${questions[0].id}"${
      number === index && html` aria-current="step"`
    }><b>${number + 1} ${title}</b>${badge(status, `${count} of ${questions.length}`)}</a>`;
  };
  const isLater = index === undefined;
  return html`<section class="card"><details><summary><b>${
    isLater
      ? 'After the questions: Answered later'
      : `Step ${index + 1} of ${data.steps.length}: ${data.steps[index].title}`
  }</b> <span class="muted num" data-count>· ${answered(all)} of ${all.length} answered</span></summary>
    <nav aria-label="Steps"><div class="chunks under">${data.steps.map(cardOfStep)}</div></nav></details>
    <progress class="under" value="${at + 1}" max="${places.length}" aria-label="Place ${at + 1} of ${places.length} in the questions"></progress></section>`;
}

/** The buttons below a place. What can be done there comes in between. */
const moves =
  ({ code, run }, places, at) =>
  (between) =>
    html`<div class="row under">
  <button type="button" data-go="${places[at - 1]?.id}"${at === 0 && html` disabled`}>Back</button>${between}${
    at < places.length - 1
      ? html`<button type="button" data-go="${places[at + 1].id}">Next</button>`
      : html`<a class="btn" href="${visionAddress(code, run)}">See all answers</a>`
  }</div>`;

/** RULE-VIS-04 and S11-6: another place is the same page for the frame, so typed text stays and nobody is asked. */
function startMoving(view, { go, isBusy }) {
  for (const one of view.querySelectorAll('[data-go]'))
    one.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return; // that opens another tab
      event.preventDefault();
      if (!isBusy()) go(one.dataset.go);
    };
}

/* ---- One question ---- */
const cardOf = (canvas, { id, question, index }, below) => {
  if (id === 'volumes') return volumeCard(canvas, below);
  if (id === 'later') return laterCard(canvas, below);
  const { text, example, needed, may_not_apply, several, empty_means, suggested } = question;
  const { text: answer, does_not_apply } = canvas.values.answers[id];
  const fixed = isFixed(canvas);
  const { note } = canvas.data.steps[index];
  const hint = [several && 'One in each line.', empty_means && `Left empty, this means: ${empty_means}.`];
  return html`<section class="card">${note && html`<p class="muted above">${note}</p>`}
    <h2 id="question"><span class="tag mono">${id}</span> ${text}${needed && html` <span class="tag">Needed</span>`}</h2>
    <p class="muted above" id="example">For example: ${example}</p>${
      does_not_apply
        ? html`<p data-none><b>This does not apply.</b> It counts as an answer.</p>`
        : html`<div class="field"><textarea id="${ANSWER}" name="${ANSWER}" class="${fixed && 'fixed'}"${
            fixed && html` readonly`
          } autocomplete="off" aria-labelledby="question" aria-describedby="example ${ANSWER}-hint">\n${answer}</textarea>
          <span class="hint" id="${ANSWER}-hint">${hint.filter(Boolean).join(' ')}</span></div>`
    }${
      suggested &&
      !fixed &&
      !does_not_apply &&
      html`<div class="row" data-suggested${answer !== '' && html` hidden`}><span class="small">Your project says: ${suggested}</span>
        <button type="button" class="quiet" data-use>Use this</button></div>`
    }${below(may_not_apply && !fixed && noneButton(does_not_apply))}</section>`;
};
const noneButton = (isNone) =>
  html`<button type="button" data-does-not-apply="${isNone ? 'no' : 'yes'}">${isNone ? 'Answer it after all' : 'Does not apply'}</button>`;

function startAnswer(view, { canvas, question, form, go, changed, isBusy }) {
  const { id, suggested } = question;
  const answer = canvas.values.answers[id];
  const field = view.querySelector(`#${ANSWER}`);
  const offer = view.querySelector('[data-suggested]');
  if (field) {
    field.oninput = () => {
      answer.text = field.value;
      if (offer) offer.hidden = field.value !== '';
      changed();
    };
    field.onchange = () => form.mark(ANSWER, problemOfAnswer(answer));
    if (!field.readOnly) form.mark(ANSWER, problemOfAnswer(answer));
  }
  // RULE-VIS-05: only the person puts it in.
  if (offer)
    offer.querySelector('[data-use]').onclick = () => {
      if (isBusy()) return;
      field.value = suggested;
      field.oninput();
      field.focus();
    };
  const none = view.querySelector('[data-does-not-apply]');
  if (!none) return;
  none.onclick = () => {
    if (isBusy()) return;
    const isNone = none.dataset.doesNotApply === 'yes';
    answer.does_not_apply = isNone; // the text stays on this page, so it is there again when the person changes their mind
    changed();
    const places = placesOf(canvas.data).map((place) => place.id);
    if (isNone) go(places[places.indexOf(id) + 1] ?? id);
    else go(id, { focus: `#${ANSWER}` });
  };
}

/* ---- Text from before ---- */
const backNotice = (canvas) =>
  canvas.backAt &&
  unsavedParts(canvas).length > 0 &&
  html`<div class="note info" data-back><div><b>Your text from ${timeOf(canvas.backAt)} is back.</b> It is not saved yet: ${listOf(unsavedParts(canvas))}.</div>
    <button type="button" data-discard>Discard</button></div>`;
function startDiscard(view, showSaved) {
  const button = view.querySelector('[data-discard]');
  if (!button) return;
  button.onclick = () => {
    showSaved();
  };
}

/** Text whose question is gone. It can only be copied, and stays until the person dismisses it. */
const goneCard = (canvas) =>
  hasGone(canvas) &&
  html`<section class="card" data-gone aria-labelledby="gone"><h2 id="gone">Text without a place</h2>
    <p class="above">${noPlaceText(canvas.gone)}</p>${Object.entries(canvas.gone).map(
      ([id, { text, question }]) =>
        html`${field({
          ...{
            name: `gone-${id}`,
            label: question || id,
            type: 'lines',
            value: text,
            autocomplete: 'off',
            isFixed: true,
          },
          hint: id,
        })}<p class="above"><button type="button" class="quiet danger" data-dismiss="${id}">Remove this text<span class="sr"> ${id}</span></button></p>`,
    )}</section>`;
function startGone(view, canvas, showAgain) {
  for (const button of view.querySelectorAll('[data-dismiss]'))
    button.onclick = () => {
      delete canvas.gone[button.dataset.dismiss];
      keep(canvas);
      showAgain();
    };
}

/* ---- Coming back to the tab ---- */
/**
 * RULE-RUN-08: the run can have been deactivated or activated meanwhile. The page asks by itself, so it does not keep the
 * session alive. What somebody types stays as it is, also the place of the keyboard.
 */
function whenLookedAt(view, { canvas, replace, isBusy }) {
  const form = view.querySelector('form');
  const look = async () => {
    if (!form.isConnected) return document.removeEventListener('visibilitychange', look);
    if (document.hidden || canvas.differs) return;
    const answer = await askOnce(apiOf(canvas.code, canvas.run), undefined, 'GET', { unattended: '1' }).catch(
      () => undefined, // any other problem is said when the person does something
    );
    if (!answer || !form.isConnected || isBusy()) return;
    const isOther = answer.data.version !== canvas.data.version || answer.can.save.ok !== canvas.can.save.ok;
    if (!isOther) return;
    if (unsavedParts(canvas).length === 0) return replace(withoutTyped({ ...canvas, ...answer }));
    // What was typed stays on top of the version that it began with. So a save still finds what somebody else saved.
    canvas.can = answer.can;
    canvas.data.notices = answer.data.notices;
    canvas.text.mayWait = !canvas.can.save.ok;
    show(view.querySelector('[data-above]'), noticesOf(canvas.code, canvas.data));
    showSavePair(view, canvas);
  };
  document.addEventListener('visibilitychange', look);
}
