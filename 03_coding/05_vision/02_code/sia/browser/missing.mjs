// "Ask me what is missing": the prompt goes to an assistant outside of SIA, and its answer comes back by copy and paste.
// SIA sends nothing by itself (RULE-VIS-27), and adds nothing without the person (RULE-VIS-12).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticeOf, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { isUnclear, notFound, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { answersText, canvasOf, hasGone, placeOfPart, unsavedParts } from './canvas.mjs';
import { sectionOf } from './later.mjs';
import {
  apiOf,
  backToCanvas,
  crumbsBehindCanvas,
  listOf,
  noticesOf,
  numberOf,
  questionAddress,
  readVision,
} from './places.mjs';

const TITLE = 'Ask me what is missing';
const LONGEST_ANSWER = 2000; // as in the contract, for one question
const crumbs = (code, run) => crumbsBehindCanvas(code, run, 'What is missing');
const textOfPage = (code, run) => textOf(`vision/${code}/${run}/missing`);

/** problem: what the server said to an action. The page shows it above everything as it is now. */
export const missingPage = (code, run, problem) =>
  loadPage({
    title: TITLE,
    crumbs: crumbs(code, run),
    async load() {
      const vision = await readVision(code, run);
      const canvas = typedIn(code, vision);
      if (!vision.can.ask.ok || unsavedParts(canvas).length > 0) return { vision, canvas };
      const prompt = await ask(`${apiOf(code, run)}/prompts/missing`).catch((error) => {
        if (![403, 422].includes(error.status)) throw error;
        return { refused: error.message }; // it changed between the two requests
      });
      return { vision, canvas, prompt };
    },
    page: (loaded) => openedPage(code, run, loaded, problem),
    failed: notFound(code, 'run', problem),
  });

/** The prompt is made from what is saved, so typed answers would be missing in it. */
const typedIn = (code, answer) => {
  const text = answersText(code, answer.data.run);
  return canvasOf({ code, run: answer.data.run, answer, text, typed: text.earlier?.value });
};

function openedPage(code, run, { vision, canvas, prompt }, problem) {
  const unsaved = unsavedParts(canvas);
  const { data, can } = vision;
  const text = textOfPage(code, run);
  const page = {
    title: TITLE,
    crumbs: crumbs(code, run),
    intro: `Copy the prompt, paste the answer, and decide about each question. ${run}.`,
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
    content: html`${above}${state.isBack && backNotice(text.earlier.at)}${promptCard(prompt.data)}${answerCard(state.pasted)}
      <div data-found></div><div data-leave>${backToCanvas(code, run)}</div>`,
    after(view, showPage) {
      openText(text);
      const reload = (refused) => showPage(missingPage(code, run, refused));
      const work = { view, code, run, text, state, reload, madeFrom: prompt.data.made_from };
      startPrompt(work, prompt.data);
      startReading(work);
      if (state.found) showFound(work);
      const discard = view.querySelector('[data-discard]');
      if (discard)
        discard.onclick = () => {
          // The prompt that was copied can still be answered.
          Object.assign(state, { pasted: '', made_from: undefined, found: undefined });
          keepState(work);
          reload();
        };
    },
  };
}
const KEPT = html`<p class="small muted under">What you pasted and typed on this page is kept in this browser for 7 days.</p>`;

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
const saveFirst = ({ code, run }, parts, data) => html`<div class="state"><h2>Save your answers first</h2>
  <p>The prompt is made from your saved answers. Not saved yet: ${listOf(parts)}.</p>
  <a class="btn primary" href="${questionAddress(code, run, placeOfPart(parts[0], data))}">Open the questions</a></div>`;

const backNotice = (
  at,
) => html`<div class="note info" data-back><div><b>What you pasted ${timeOf(at)} is back.</b> Nothing of it was added to your answers yet.</div>
  <button type="button" data-discard>Discard</button></div>`;

/* ---- 1. Prompt ---- */
const promptCard = ({ text, characters }) => html`<section class="card" data-card="prompt"><h2>1. Prompt</h2>
  <p class="above"><span class="tag num">${numberOf(characters)} characters</span></p>
  <div class="row"><button type="button" class="primary" data-copy aria-describedby="leaves">Copy prompt</button>
    <span class="small muted" role="status" data-copied></span></div>
  <p class="small muted under" id="leaves">Run it in the assistant of your choice. What you copy leaves SIA, so use only an assistant that your company allows.</p>
  <details class="under"><summary>Read the prompt</summary><textarea id="prompt" class="tall under" readonly aria-label="Prompt">\n${text}</textarea></details></section>`;

/** The answer that comes back belongs to the prompt that was copied last, also when SIA makes another one meanwhile. */
function startPrompt(work, { text, made_from }) {
  const { view, state } = work;
  const copied = () => {
    state.copied = made_from;
    keepState(work);
  };
  view.querySelector('#prompt').oncopy = copied; // with the keyboard or the mouse
  const line = view.querySelector('[data-copied]');
  view.querySelector('[data-copy]').onclick = async () => {
    line.textContent = '';
    try {
      await navigator.clipboard.writeText(text); // there is none without HTTPS
      copied();
      say('Prompt copied.');
    } catch {
      const prompt = view.querySelector('#prompt');
      prompt.closest('details').open = true;
      prompt.focus();
      prompt.select();
      line.textContent = 'The browser did not allow copying. The prompt is selected: press Ctrl+C to copy it.';
    }
  };
}

/* ---- 2. Answer ---- */
/**
 * What the page keeps: "copied", the marks of the prompt that was copied last, the pasted answer with the marks of its
 * prompt, and once it was read what was found, the answers
 * as they stand in the fields, and what belongs to sending them.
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
const isMarks = (value) => typeof value === 'object' && value !== null;
const keepState = ({ text, state, code, run }) => {
  const { isBack: _isBack, ...kept } = state;
  const hasText = state.pasted.trim() !== '' || state.found !== undefined;
  if (!hasText && !state.copied) return text.drop();
  // Marks alone have no name: nobody typed them, so signing out does not ask about them.
  text.keep(hasText ? `${code}, answer about what is missing in ${run}` : '', kept);
};

const answerCard = (pasted) => html`<section class="card" data-card="answer"><h2>2. Answer</h2>${noticePlace}
  <form novalidate>${field({
    ...{ name: 'pasted', label: 'Whole answer', type: 'lines', value: pasted, autocomplete: 'off' },
    hint: 'Use the copy button of the code block, and paste everything from the first line to the last.',
  })}<button>Read the answer</button></form></section>`;

function startReading(work) {
  const { view, code, run, text, state, reload, madeFrom } = work;
  const card = view.querySelector('[data-card=answer]');
  const input = card.querySelector('#pasted');
  input.oninput = ({ inputType }) => {
    // Correcting a pasted answer does not make it one of another prompt.
    const isOther = state.pasted.trim() === '' || ['insertFromPaste', 'insertFromDrop'].includes(inputType);
    if (isOther || !state.made_from) state.made_from = state.copied ?? madeFrom;
    state.pasted = input.value;
    keepState(work);
  };
  startForm(card, {
    check: ({ pasted }) => (pasted.trim() === '' ? { pasted: 'Paste the answer first.' } : {}),
    async send() {
      const body = { kind: 'answer', content: state.pasted, made_from: state.made_from };
      let found;
      try {
        found = (await ask(`${apiOf(code, run)}/prompts/missing/check`, body)).data;
      } catch (error) {
        if (error.fields?.content) error.fields = { pasted: error.fields.content };
        else if ([403, 404, 422].includes(error.status) && card.isConnected) return reload(error.message);
        throw error;
      }
      if (!card.isConnected) return;
      const isNothing = found.questions.length === 0;
      Object.assign(state, { found, answers: found.questions.map(({ recommended }) => recommended) });
      Object.assign(state, { key: crypto.randomUUID(), isSent: false });
      if (isNothing && !found.checks.some(({ result }) => result === 'blocking')) text.drop();
      else keepState(work);
      restart(work);
    },
  });
}
/** The card of the answer again, because a form sends only once, and below it what was found. */
function restart(work) {
  const { view, state } = work;
  const card = view.querySelector('[data-card=answer]');
  const next = document.createElement('div');
  show(next, answerCard(state.pasted));
  card.replaceWith(next.firstElementChild);
  startReading(work);
  showFound(work);
  view.querySelector('#check').focus();
}

/* ---- 3. What came back ---- */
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
    }</h2>${checks.length > 0 && html`<ul class="checks above">${checks.map(({ result, text }) => html`<li>${badge(result)}<span>${text}</span></li>`)}</ul>`}${
      isNothing &&
      html`<div class="note"><div><b>Nothing important is missing.</b> The assistant had no question.</div>
        ${backToCanvas(work.code, work.run)}</div>`
    }${questions.length > 0 && questionsForm(state)}</section>`,
  );
  view.querySelector('[data-leave]').hidden = isNothing; // the notice has the same button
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

const problemOf = (answer) =>
  [...answer].length > LONGEST_ANSWER ? 'Write an answer of up to 2,000 characters.' : undefined;

/** RULE-VIS-12: only what the person kept is sent. */
function startUsing(work, place) {
  const { code, run, text, state, reload } = work;
  const { questions } = state.found;
  place.oninput = ({ target }) => {
    state.answers[Number(target.name.slice(nameOf('').length))] = target.value;
    keepState(work);
  };
  const form = place.querySelector('form'); // of this page: another answer brings another one
  const chosen = () =>
    questions
      .map(({ section, question }, index) => ({ section, question, answer: state.answers[index], index }))
      .filter(({ answer }) => answer.trim() !== '');
  startForm(place, {
    check: () =>
      Object.fromEntries(
        chosen()
          .map(({ answer, index }) => [nameOf(index), problemOf(answer)])
          .filter(([, problem]) => problem),
      ),
    async send() {
      const answers = chosen();
      if (answers.length === 0) throw new Error('All fields are empty, so there is nothing to add.');
      state.isSent = true;
      keepState(work); // the page can be closed before the answer is there
      const body = { version: state.version, answers: answers.map(({ index: _index, ...one }) => one) };
      try {
        await ask(`${apiOf(code, run)}/later-answers`, body, 'POST', { 'request-key': state.key });
      } catch (error) {
        throw await afterProblem(work, error, answers, () => form.isConnected);
      }
      text.drop();
      say(`${answers.length} ${answers.length === 1 ? 'answer' : 'answers'} added.`);
      if (form.isConnected) reload();
    },
    failed(error) {
      if (error.isFull) show(place.querySelector('[data-notice]'), fullNotice(error, work));
      if (error.isClosed) reload(error.message);
    },
  });
}

/** What was typed stays in every case. Gives the error for the form. */
async function afterProblem(work, error, answers, isShown) {
  const { code, run, state } = work;
  if (isUnclear(error) || error.status === 401) return error; // the same can be sent again, with the same key
  state.isSent = false;
  const wrong = Object.entries(error.fields ?? {}).map(([name, text]) => {
    const [, index] = name.split('.');
    return [nameOf(answers[index]?.index), text];
  });
  if (wrong.length > 0) error.fields = Object.fromEntries(wrong);
  if (error.code === 'request_key_used') {
    state.key = crypto.randomUUID();
    error.message =
      'Your answers were added already, before your last changes. You find them at the end of the questions, under "Answered later". Sending here again adds these too.';
  } else error.message = textOfRefusal(error);
  // The form belongs to the answers of now, so it can be sent again.
  const now = await readVision(code, run).catch(() => undefined);
  if (now) {
    if (now.data.version !== null) state.version = now.data.version;
    error.isClosed = !now.can.ask.ok;
    const isOther = error.isClosed || error.code === 'request_key_used' || wrong.length > 0;
    error.isFull = error.status === 422 && !isOther && now.data.later.length > 0;
  }
  if (isShown()) keepState(work); // otherwise the person can have discarded it
  if (error.code === 'changed') error.message += ' Your answers are still here, and you can send them again.';
  return error;
}
/** There are 40 answers already. The page says where some can be removed, and keeps everything until the person is back. */
const fullNotice = ({ message }, { code, run }) =>
  noticeOf(
    message,
    'bad',
    html`<a class="btn" href="${questionAddress(code, run, 'later')}">Open "Answered later"</a>`,
  );
