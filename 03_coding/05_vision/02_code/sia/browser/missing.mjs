// "Ask me what is missing": the prompt goes to an assistant outside of SIA, and its answer comes back by copy and paste.
// SIA sends nothing by itself (RULE-VIS-27), and adds nothing without the person (RULE-VIS-12).
import { field, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import {
  answerCard,
  checksList,
  isMarks,
  KEPT,
  promptCard,
  startPrompt,
  startReading,
} from '../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { problemOfAdded } from '../../../../02_run/02_code/sia/browser/later.mjs';
import { notFound } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { sectionOf } from './answered-later.mjs';
import { hasGone, placeOfPart, unsavedParts } from './canvas.mjs';
import { addAnswers, afterFailure, newSending } from './later-answers.mjs';
import { backToCanvas, chunkAddress, crumbsBehindCanvas, noticesOf, questionAddress, readVision } from './places.mjs';
import { answerTo, readPromptOf, saveFirst, typedAnswers } from './saved-answers.mjs';

const TITLE = 'Ask me what is missing';
const MISSING = 'missing'; // the name of its prompt
const crumbs = (code, run) => crumbsBehindCanvas(code, run, 'What is missing');
const textOfPage = (code, run) => textOf(`vision/${code}/${run}/missing`);

/** problem: what the server said to an action. The page shows it above everything as it is now. */
export const missingPage = (code, run, problem) =>
  loadPage({
    title: TITLE,
    crumbs: crumbs(code, run),
    async load() {
      const vision = await readVision(code, run);
      const canvas = typedAnswers(code, vision);
      if (!vision.can.ask.ok || unsavedParts(canvas).length > 0) return { vision, canvas };
      return { vision, canvas, prompt: await readPromptOf(code, run, MISSING) };
    },
    page: (loaded) => openedPage(code, run, loaded, problem),
    failed: notFound(code, 'run', problem),
  });

function openedPage(code, run, { vision, canvas, prompt }, problem) {
  const unsaved = unsavedParts(canvas);
  const { data, can } = vision;
  const text = textOfPage(code, run);
  const page = {
    title: TITLE,
    crumbs: crumbs(code, run),
    intro: `Get an answer to the prompt, and decide about each question. ${run}.`,
  };
  const above = html`<div role="status">${noticesOf(code, data, problem)}</div>${hasGone(canvas) && goneNotice({ code, run }, canvas)}`;
  const why = can.ask.ok ? prompt?.refused : can.ask.why;
  if (why || unsaved.length > 0) {
    const instead = why ? cannotAsk({ code, run }, vision, why) : saveFirst({ code, run }, unsaved, data);
    const { pasted, found } = text.earlier?.value ?? {};
    const isKept = Boolean(pasted || found);
    return { ...page, content: html`${above}${instead}${isKept && KEPT}`, after: () => openText(text) };
  }
  const state = stateOf(text.earlier?.value, data.version);
  return {
    ...page,
    content: html`${above}${state.isBack && backNotice(text.earlier.at)}${promptCard(prompt)}${answerCard(state.pasted, prompt)}
      <div data-found></div>${backToCanvas(code, run)}`,
    after(view, showPage) {
      openText(text);
      const reload = (refused) => showPage(missingPage(code, run, refused));
      const work = {
        view,
        code,
        run,
        text,
        state,
        reload,
        prompt,
        madeFrom: prompt.data.made_from,
      };
      work.keep = () => keepState(work);
      startPrompt(work, prompt.data);
      startAnswer(work);
      if (state.found) showFound(work);
      const discard = view.querySelector('[data-discard]');
      if (discard)
        discard.onclick = async () => {
          await forgetCall(work); // otherwise it would come back with the page
          if (!discard.isConnected) return;
          // The prompt that was copied can still be answered.
          Object.assign(state, {
            pasted: '',
            made_from: undefined,
            call: undefined,
            from: undefined,
            found: undefined,
          });
          work.keep();
          reload();
        };
    },
  };
}

/** Whoever goes to look at an answer, or to another program, finds everything here again. So leaving asks nothing. */
function openText(text) {
  text.open({ isUnsaved: text.earlier !== undefined });
  text.mayWait = true;
}

const cannotAsk = ({ code, run }, { data: { steps, revision } }, why) => {
  const isEmpty = steps.length > 0 && revision === null;
  return html`<div class="state"><h2>${isEmpty ? 'Nothing to ask about yet' : 'Nothing can be asked now'}</h2><p>${why}</p>
    <div class="row centred">${steps.length > 0 && html`<a class="btn" href="${questionAddress(code, run, steps[0].questions[0].id)}">Open the questions</a>`}${backToCanvas(code, run)}</div></div>`;
};
/** It can never be saved, so asking goes on without it. */
const goneNotice = ({ code, run }, { gone, data }) =>
  html`<div class="note info" data-back><div><b>Some of your text has no place any more:</b> ${listOf(Object.keys(gone))}. You can still copy it.</div>
    <a class="btn" href="${questionAddress(code, run, placeOfPart(Object.keys(gone)[0], data))}">Open the questions</a></div>`;

const backNotice = (
  at,
) => html`<div class="note info" data-back><div><b>What you pasted ${timeOf(at)} is back.</b> Nothing of it was added to your answers yet.</div>
  <button type="button" data-discard>Discard</button></div>`;

/* ---- What the page keeps ---- */
/**
 * What the page keeps: "copied", the marks of the prompt that was copied last, the pasted answer with the marks of its
 * prompt, and once it was read what was found, the answers as they stand in the fields, and what belongs to sending them.
 */
function stateOf(kept, version) {
  const isText = (value) => typeof value === 'string';
  const copied = isMarks(kept?.copied) ? kept.copied : undefined;
  const isKept =
    isText(kept?.pasted) &&
    isMarks(kept.made_from) &&
    (kept.found === undefined ||
      (Array.isArray(kept.found?.checks) &&
        Array.isArray(kept.found.questions) &&
        Array.isArray(kept.answers) &&
        kept.answers.every(isText) &&
        isText(kept.key)));
  if (!isKept) return { isBack: false, pasted: '', version, copied };
  // Sent without an answer: the same again has to be the same, also its version (S03-5).
  return { ...structuredClone(kept), copied, isBack: true, version: kept.isSent ? kept.version : version };
}
const keepState = ({ text, state, code, run }) => {
  const { isBack: _isBack, isRead: _isRead, ...kept } = state;
  const hasText = state.pasted.trim() !== '' || state.found !== undefined;
  if (!hasText && !state.copied) return text.drop();
  // Marks alone have no name: nobody typed them, so signing out does not ask about them.
  text.keep(hasText ? `${code}, answer about what is missing in ${run}` : '', kept);
};

/* ---- What came back ---- */
/** The answer of the call is not needed any more (RULE-CFG-34). */
const forgetCall = async ({ state, prompt }) => {
  if (state.from) await prompt.ways?.forget(state.from);
};
function startAnswer(work) {
  const { state, prompt, reload, keep } = work;
  startReading(work, {
    ...answerTo(work.code, work.run, MISSING),
    ways: prompt.ways,
    found: (answer) => showRead(work, answer),
    /** Whether an answer that comes by itself would replace something that the person wrote. */
    hasTyped() {
      const { found, answers, pasted } = state;
      const isPasted = pasted.trim() !== '' && pasted !== state.readFrom; // and not read yet
      if (!found || isPasted) return isPasted;
      return found.questions.some(({ recommended }, index) => recommended !== answers[index]);
    },
    dropped() {
      Object.assign(state, { pasted: '', made_from: undefined, call: undefined, from: undefined, found: undefined });
      keep();
      reload();
    },
  });
}
/** answer: of checkAnswer. */
function showRead(work, { data: found }) {
  const { text, state, keep } = work;
  const isNothing = found.questions.length === 0;
  Object.assign(state, {
    found,
    readFrom: state.pasted,
    answers: found.questions.map(({ recommended }) => recommended),
    ...newSending(),
  });
  if (isNothing && !found.checks.some(({ result }) => result === 'blocking')) text.drop();
  else keep();
  restart(work);
}
/** The card of the answer again, because a form sends only once, and below it what was found. */
function restart(work) {
  const { view, state, prompt } = work;
  const card = view.querySelector('[data-card=answer]');
  const next = document.createElement('div');
  show(next, answerCard(state.pasted, prompt));
  card.replaceWith(next.firstElementChild);
  startAnswer(work);
  showFound(work);
  view.querySelector('#check').focus();
}

function showFound(work) {
  const { view, state } = work;
  const place = view.querySelector('[data-found]');
  const { checks, questions } = state.found;
  const isBlocked = checks.some(({ result }) => result === 'blocking');
  const isNothing = questions.length === 0 && !isBlocked;
  show(
    place,
    html`<section class="card" data-card="found"><h2 id="check" tabindex="-1">3. ${
      questions.length > 0 ? 'Questions that came back' : 'Check'
    }</h2>${checksList(checks)}${
      isNothing &&
      html`<div class="note"><div><b>Nothing important is missing.</b> You can start with the draft.</div>
        <a class="btn primary" href="${chunkAddress(work.code, work.run, 'A')}">Open chunk A</a></div>`
    }${questions.length > 0 && questionsForm(state)}</section>`,
  );
  if (questions.length > 0) startUsing(work, place);
}

const nameOf = (index) => `answer-${index}`;
const questionsForm = ({
  found,
  answers,
}) => html`<p class="small muted above">The recommended answer is filled in. Keep it, change it, or empty the field to skip the question.</p>
  <form novalidate>${found.questions.map(({ section, question, why }, index) =>
    field({
      ...{ name: nameOf(index), label: question, type: 'lines', value: answers[index], autocomplete: 'off' },
      hint: [sectionOf(section), why].filter(Boolean).join('. '),
    }),
  )}${noticePlace}<button class="primary">Use these answers</button></form>`;

/** RULE-VIS-12: only what the person kept is sent. */
function startUsing(work, place) {
  const { text, state, keep, reload } = work;
  const { questions } = state.found;
  place.oninput = ({ target }) => {
    state.answers[Number(target.name.slice(nameOf('').length))] = target.value;
    keep();
  };
  const form = place.querySelector('form'); // of this page: another answer brings another one
  const chosen = () =>
    questions
      .map(({ section, question }, index) => ({ section, question, answer: state.answers[index], name: nameOf(index) }))
      .filter(({ answer }) => answer.trim() !== '');
  startForm(place, {
    check: () =>
      Object.fromEntries(
        chosen()
          .map(({ answer, name }) => [name, problemOfAdded(answer)])
          .filter(([, problem]) => problem),
      ),
    async send() {
      const answers = chosen();
      if (answers.length === 0) throw new Error('All fields are empty, so there is nothing to add.');
      await addAnswers(work, answers, () => form.isConnected);
      await forgetCall(work);
      text.drop();
      say(`${answers.length} ${answers.length === 1 ? 'answer' : 'answers'} added.`);
      if (form.isConnected) reload();
    },
    failed: (error) => afterFailure(place, error, work),
  });
}
