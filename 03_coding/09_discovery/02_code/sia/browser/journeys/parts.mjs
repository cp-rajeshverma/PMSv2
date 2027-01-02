// What the pages of a journey and of a mockup say in the same way: a new prompt, the notices above the steps, and a part that is not there.
import { field, noticeOf } from '../../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../../00_foundation/02_code/packages/browser/message.mjs';
import { textOf } from '../../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { noticesAbove, runsAddress } from '../../../../../02_run/02_code/sia/browser/pages.mjs';
import { journeysAddress } from '../places.mjs';
import { noticesOfRun } from './read.mjs';
import { withNewPrompt } from './values.mjs';

/* ---- Something changed since the prompt ---- */
const NEW_PROMPT = html`<button type="button" data-new-prompt>Make the prompt again</button>`;
/** RULE-DIS-05: an answer to outdated words is not saved. The text stays, and the page has the prompt of now. */
async function askAgain(work) {
  await work.forgetCall(); // its answer belongs to the earlier prompt
  if (!work.isShown()) return;
  say('The prompt is new.');
  work.reload(undefined, withNewPrompt(work.state));
}

export const belowCheck = ({ isBlocked }) => isBlocked && html`<div class="under">${NEW_PROMPT}</div>`;
/** work: see chunk-page.mjs. */
export function startNewPrompt(work) {
  for (const button of work.view.querySelectorAll('[data-new-prompt]')) button.onclick = () => askAgain(work);
}

/* ---- Above the steps ---- */
/** What the server says about the run comes with the way to the runs. */
export function noticesOfChunk(code, { journeys, answer }, problem, mayAskAgain) {
  const ofRun = journeys.can.draft.ok ? [] : noticesOfRun(journeys);
  const isOfRun = ({ text }) => ofRun.some((one) => one.text === text);
  return html`${noticesAbove(
    problem,
    ofRun,
    html`<a class="btn" href="${runsAddress(code)}">Go to the runs</a>`,
    mayAskAgain && NEW_PROMPT,
  )}${answer.data.notices
    .filter((one) => !isOfRun(one))
    .map(({ kind, text }) => html`<div data-own-notice>${noticeOf(text, kind)}</div>`)}`;
}

export const backTo = ({ code, run }, look = '') =>
  html`<a class="btn ${look}" href="${journeysAddress(code, run)}">Back to journeys and screens</a>`;
export const stateOf = (title, text, action) =>
  html`<div class="state" data-instead><h2>${title}</h2><p>${text}</p><div class="row centred">${action}</div></div>`;

/**
 * A journey or screen that left the plan, or never was in it. What was typed for it can still be copied. title, what: in words, for
 * example "A text that was saved for it".
 */
export function notInPlan({ code, run, chunk, item, crumbs }, { journeys, problem, title, what }) {
  const text = textOf(item);
  const typed = text.earlier?.value?.draft?.text;
  return {
    title: `${chunk} is not in the plan`,
    crumbs,
    content: html`<div role="status">${noticesOfChunk(code, { journeys, answer: { data: { notices: [] } } }, problem)}</div>${stateOf(
      title,
      `It may have left the plan. ${what} is kept, and comes back when the plan has this id again.`,
      backTo({ code, run }, 'primary'),
    )}${
      typeof typed === 'string' &&
      html`<section class="card" data-card="typed"><h2>Your text</h2>${field({
        ...{ name: 'typed', label: 'What you typed and did not save', type: 'lines', value: typed, isCode: true },
        ...{
          isFixed: true,
          autocomplete: 'off',
          hint: 'It stays in this browser for 7 days. Copy it if you still need it.',
        },
      })}</section>`
    }`,
    after() {
      text.open({ isUnsaved: text.earlier !== undefined });
      text.mayWait = true;
    },
  };
}
