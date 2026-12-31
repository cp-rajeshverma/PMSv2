// The way to an assistant outside of SIA and back, the same for what is missing and for a chunk: the prompt is copied, and
// its answer is pasted. SIA sends nothing by itself (RULE-VIS-27).
// work: { view, code, run, state, madeFrom, keep(), reload(problem) }. madeFrom: of the prompt that the page shows.
// state: { copied, pasted, made_from }. copied: the marks of the prompt that was copied last. made_from: those of the prompt
// that the pasted answer belongs to. keep(): stores the state, with every change.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { choice, field, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { keepSetting, setting } from '../../../../00_foundation/02_code/packages/browser/keep.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { answersText, canvasOf, placeOfPart } from './canvas.mjs';
import { apiOf, listOf, numberOf, questionAddress } from './places.mjs';

/** The prompt is made from what is saved, so typed answers would be missing in it. answer: of readVision. */
export function typedAnswers(code, answer) {
  const { run } = answer.data;
  const text = answersText(code, run);
  return canvasOf({ code, run, answer, text, typed: text.earlier?.value });
}
export const saveFirst = ({ code, run }, parts, data) => html`<div class="state"><h2>Save your answers first</h2>
  <p>The prompt is made from your saved answers. Not saved yet: ${listOf(parts)}.</p>
  <a class="btn primary" href="${questionAddress(code, run, placeOfPart(parts[0], data))}">Open the questions</a></div>`;
export const KEPT = html`<p class="small muted under" data-kept>What you pasted and typed on this page is kept in this browser for 7 days.</p>`;

/* ---- 1. Prompt ---- */
/** The prompt, or why there is none: it can have changed between two requests. name: missing, or the code of a chunk. */
export const readPrompt = (code, run, name) =>
  ask(`${apiOf(code, run)}/prompts/${name}`).catch((error) => {
    if (![403, 422].includes(error.status)) throw error;
    return { refused: error.message };
  });

/** more: what else is said about the prompt, next to its size. */
export const promptCard = (
  { text, characters },
  more,
) => html`<section class="card" data-card="prompt"><h2>1. Prompt</h2>
  <div class="row above"><span class="tag num">${numberOf(characters)} characters</span>${more}</div>
  <div class="row"><button type="button" class="primary" data-copy aria-describedby="leaves">Copy prompt</button>
    <span class="small muted" role="status" data-copied></span></div>
  <p class="small muted under" id="leaves">Run it in the assistant of your choice. What you copy leaves SIA, so use only an assistant that your company allows.</p>
  <details class="under"><summary>Read the prompt</summary><textarea id="prompt" class="tall under" readonly aria-label="Prompt">\n${text}</textarea></details></section>`;

/** The answer that comes back belongs to the prompt that was copied last, also when SIA makes another one meanwhile. */
export function startPrompt({ view, state, keep }, { text, made_from }) {
  const copied = () => {
    state.copied = made_from;
    keep();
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
export const isMarks = (value) => typeof value === 'object' && value !== null;

/* ---- 2. Answer ---- */
const MODEL = 'model'; // the setting with the last choice, for all pages with a pasted answer
/** models: of the prompt, those that are offered. One that was chosen before and is not among them counts as not stated. */
export const answerCard = (
  pasted,
  models,
) => html`<section class="card" data-card="answer"><h2>2. Answer</h2>${noticePlace}
  <form novalidate>${field({
    ...{ name: 'pasted', label: 'Whole answer', type: 'lines', value: pasted, autocomplete: 'off' },
    hint: 'Use the copy button of the code block, and paste everything from the first line to the last.',
  })}${choice({
    ...{ name: MODEL, label: 'Which model gave the answer? (optional)', none: 'Not stated', value: setting(MODEL) },
    options: models.map(({ model, name }) => ({ id: model, name })),
    hint: 'SIA cannot see it. It is used to estimate what the work costs.',
  })}<button>Read the answer</button></form></section>`;

/** name: as for readPrompt. found(answer): what the server read, while the page is still there. */
export function startReading({ view, code, run, state, madeFrom, keep, reload }, { name, found }) {
  const card = view.querySelector('[data-card=answer]');
  const input = card.querySelector('#pasted');
  input.oninput = ({ inputType }) => {
    // Correcting a pasted answer does not make it one of another prompt.
    const isOther = state.pasted.trim() === '' || ['insertFromPaste', 'insertFromDrop'].includes(inputType);
    if (isOther || !state.made_from) state.made_from = state.copied ?? madeFrom;
    state.pasted = input.value;
    state.isRead = false;
    keep();
  };
  const list = card.querySelector(`#${MODEL}`);
  list.onchange = () => keepSetting(MODEL, list.value);
  startForm(card, {
    check: ({ pasted }) => (pasted.trim() === '' ? { pasted: 'Paste the answer first.' } : {}),
    async send({ model }) {
      const body = { kind: 'answer', content: state.pasted, made_from: state.made_from, model: model || null };
      let answer;
      try {
        answer = await ask(`${apiOf(code, run)}/prompts/${name}/check`, body);
      } catch (error) {
        if (error.fields?.content) error.fields = { pasted: error.fields.content };
        // A model that is not offered any more: the mistake stands at the list, and the pasted answer stays.
        else if (error.fields?.model) throw error;
        else if ([403, 404, 422].includes(error.status) && card.isConnected) return reload(error.message);
        throw error;
      }
      if (card.isConnected) found(answer);
    },
  });
}

/* ---- 3. Check ---- */
export const checksList = (checks) =>
  checks.length > 0 &&
  html`<ul class="checks above">${checks.map(({ result, text }) => html`<li>${badge(result)}<span>${text}</span></li>`)}</ul>`;
