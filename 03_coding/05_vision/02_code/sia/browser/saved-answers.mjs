// Before a prompt of the vision: it is made from what is saved, so typed answers would be missing in it.
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { readPromptWithWays } from '../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { answersText, canvasOf, placeOfPart } from './canvas.mjs';
import { apiOf, questionAddress } from './places.mjs';

/** answer: of readVision. */
export function typedAnswers(code, answer) {
  const { run } = answer.data;
  const text = answersText(code, run);
  return canvasOf({ code, run, answer, text, typed: text.earlier?.value });
}
export const saveFirst = ({ code, run }, parts, data) => html`<div class="state"><h2>Save your answers first</h2>
  <p>The prompt is made from your saved answers. Not saved yet: ${listOf(parts)}.</p>
  <a class="btn primary" href="${questionAddress(code, run, placeOfPart(parts[0], data))}">Open the questions</a></div>`;

/** name: missing, or the code of a chunk. */
const promptAddress = (code, run, name) => `${apiOf(code, run)}/prompts/${name}`;
export const readPromptOf = (code, run, name) =>
  readPromptWithWays({ code, run, prompt: `vision/${name}`, address: promptAddress(code, run, name) });
/** What startReading needs to send an answer to this prompt. */
export const answerTo = (code, run, name) => ({
  address: promptAddress(code, run, name),
  more: { kind: 'answer' },
});
