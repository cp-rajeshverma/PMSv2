// The open questions of a document (ADR-012): the table with its dialog on the page of a stage, and the same table where a
// document is read. Every stage uses them. The server decides who may change one (AD-3).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { isUnclear, textOf } from './switch.mjs';

const MOST = 500; // as in the contract
const addressOf = (code, run) => `/projects/${code}/runs/${run}/questions`;

/** document: a code, or several. The questions of them: { questions, can }. */
export async function readOpenQuestions(code, run, document) {
  const { data, can, more } = await ask(`${addressOf(code, run)}?limit=${MOST}`);
  const codes = [document].flat();
  return { questions: data.filter((one) => codes.includes(one.document)), can, more };
}

/** RULE-VIS-25: what nobody has said yet is shown as such. */
const orMissing = (text, words) => text || html`<span class="muted">${words}</span>`;
/** To read. canChange: with the buttons. */
export const questionsTable = (
  questions,
  canChange = false,
) => html`<div class="scroll" tabindex="0" role="region" aria-label="Open questions"><table>
  <thead><tr><th scope="col">Id</th><th scope="col">Question</th><th scope="col">Answer used for now</th><th scope="col">Blocks</th><th scope="col">Who answers</th>${
    canChange && html`<th scope="col"><span class="sr">Actions</span></th>`
  }</tr></thead><tbody>${questions.map(
    ({ question, chunk, section, text, answer, blocks, owner, state }) => html`<tr data-question="${question}">
    <td class="mono">${question}</td><td>${text}<br><span class="small muted">Chunk ${chunk}${section && `, §${section}`}</span></td>
    <td data-answer>${state === 'answered' && html`${badge('completed', 'Answered')}<br>`}${orMissing(answer, 'No answer yet')}</td>
    <td>${orMissing(blocks, 'Not said yet')}</td><td>${orMissing(owner, 'No owner yet')}</td>${
      canChange &&
      html`<td class="act"><button type="button" class="quiet" data-change="${question}">Change<span class="sr"> ${question}</span></button></td>`
    }</tr>`,
  )}</tbody></table></div>`;

/** The part of a page of a stage. title: what stands before "Open questions". list: of readOpenQuestions. */
export const openQuestionsPart = (title, list) =>
  html`<section class="card" data-card="questions">${insideOf(title, list)}</section>`;
const insideOf = (title, { questions, can, more }) => {
  const open = questions.filter(({ state }) => state === 'open').length;
  return html`<h2>${title}Open questions <span class="tag num">${open} open</span></h2>${
    questions.length > 0
      ? questionsTable(questions, can.update.ok)
      : html`<p class="muted">None. Questions that nobody can answer yet are kept here.</p>`
  }${more && html`<p class="small muted under">Only the first ${MOST} questions of the run are looked at.</p>`}`;
};

/** Makes it work. reload(): shows the page as it is now, after the server refused something. */
export function startOpenQuestions(view, { code, run, document, title, list, reload }) {
  const card = view.querySelector('[data-card=questions]');
  let now = list;
  const focusOn = (question) =>
    (card.querySelector(`[data-change="${question}"]`) ?? card.querySelector('.scroll')).focus();
  card.onclick = async ({ target }) => {
    const { change } = target.closest('button')?.dataset ?? {};
    if (!change) return;
    const question = now.questions.find((one) => one.question === change);
    const { saved, isOld } = await changeQuestion({ code, run, question });
    if (!card.isConnected) return;
    if (!saved) return isOld ? reload() : undefined;
    // At once, so the next change begins with what is saved now.
    now = { ...now, questions: now.questions.map((one) => (one.question === change ? saved : one)) };
    show(card, insideOf(title, now));
    focusOn(change);
    // The others can have changed too, and an answered one stands after the open ones.
    const all = await readOpenQuestions(code, run, document).catch(() => undefined);
    if (!all || !card.isConnected || window.document.querySelector('dialog')) return;
    now = all;
    const focused = card.contains(window.document.activeElement) && window.document.activeElement.dataset.change;
    show(card, insideOf(title, now));
    if (focused) focusOn(focused);
  };
}

/* ---- The dialog ---- */
const form = ({
  chunk,
  owner,
  answer,
  blocks,
  state,
}) => html`${field({ name: 'owner', label: 'Who answers', value: owner, autocomplete: 'off' })}${field({
  ...{ name: 'answer', label: 'Answer', type: 'lines', value: answer, autocomplete: 'off' },
  hint: `Used for now, until it is final. Draft chunk ${chunk} again if the answer changes its text.`,
})}${field({ name: 'blocks', label: 'What it blocks', value: blocks, autocomplete: 'off' })}
  <label class="pick"><input type="checkbox" name="final"${state === 'answered' && html` checked`}><span>This is the final answer</span></label>
  <div data-now></div>`;

/** What somebody else has saved meanwhile, beside the text of the person. */
const savedNow = ({ owner, answer, blocks, state }) => html`<div class="note info"><div><b>Saved now</b><dl class="kv">
  <dt>Who answers</dt><dd>${orMissing(owner, 'No owner yet')}</dd><dt>Answer</dt><dd>${orMissing(answer, 'No answer yet')}</dd>
  <dt>What it blocks</dt><dd>${orMissing(blocks, 'Not said yet')}</dd><dt>State</dt><dd>${state === 'answered' ? 'Answered' : 'Open'}</dd></dl></div></div>`;

/**
 * Asks what to change. The dialog stays when the server says no, because its fields are typed text. Gives { saved: the
 * question as it is now, or undefined, isOld: whether the page can show something else than the server has }.
 */
async function changeQuestion({ code, run, question: opened }) {
  const { question, document } = opened;
  let { version } = opened;
  let saved;
  let isOld = false;
  let place;
  await openDialog({
    title: `${question}: ${opened.text}`,
    confirm: 'Save',
    content: form(opened),
    start(dialog) {
      place = dialog.querySelector('[data-now]');
    },
    check: ({ answer, final }) => (final && answer.trim() === '' ? { answer: 'Write the final answer first.' } : {}),
    async send({ owner, answer, blocks, final }) {
      const body = { version, owner, answer, blocks, state: final ? 'answered' : 'open' };
      try {
        saved = (await ask(`${addressOf(code, run)}/${question}`, body, 'PUT')).data;
      } catch (error) {
        isOld ||= error.status !== 400 && error.status !== 401;
        if (isUnclear(error)) throw error; // the same again is safe: the server knows it
        if (error.code === 'changed') {
          const now = await readOpenQuestions(code, run, document).catch(() => undefined);
          const theirs = now?.questions.find((one) => one.question === question);
          if (theirs) {
            version = theirs.version; // from here on the person has seen it, and decides
            show(place, savedNow(theirs));
            error.message = `${textOf(error)} Your text is still here. Saving again replaces what is saved now.`;
            throw error;
          }
        }
        error.message = textOf(error);
        throw error;
      }
    },
  });
  if (saved) say(`${question} saved.`);
  return { saved, isOld };
}
