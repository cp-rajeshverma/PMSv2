// The questions that came back with a chunk. Each has one of three ends, so no answer gets lost (RULE-VIS-12).
import { field, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { afterAdding, problemOfOpen } from './drafted.mjs';
import { addAnswers, afterFailure, newSending, problemOfAdded } from './later-answers.mjs';

const ENDS = {
  use: 'Use this answer',
  open: 'Keep it as an open question, with this answer for now',
  out: 'Leave it out',
};
const MOST = 4; // as in the contract, in one sending
const answerField = (index) => `answer-${index}`;

/** can: of the chunk. Without a save nothing can be added either, but what was typed can still be read. */
export const questionsCard = ({ questions }, can, step) =>
  questions.length > 0 &&
  html`<section class="card" data-card="questions"><h2>${step('questions')}Questions that came back</h2>
    <p class="small muted above">The recommended answer is filled in. Decide about each question before you save.</p>
    <form novalidate>${questions.map(questionOf)}${noticePlace}${can.save.ok && html`<button>Add my answers and ask again</button>`}</form></section>`;

const questionOf = ({ section, question, why, answer, what }, index) =>
  html`${field({
    ...{ name: answerField(index), label: question, type: 'lines', value: answer, autocomplete: 'off' },
    hint: [`§${section}`, why].filter(Boolean).join('. '),
  })}<fieldset class="plain above"><legend>What happens with it<span class="sr">: ${question}</span></legend>${Object.entries(
    ENDS,
  ).map(
    ([name, words]) =>
      html`<label class="pick"><input type="radio" name="end-${index}" value="${name}"${name === what && html` checked`}><span>${words}</span></label>`,
  )}</fieldset>`;

/** work: see chunk.mjs. */
export function startQuestions(work) {
  const { view, state, keep, isShown, reload } = work;
  const card = view.querySelector('[data-card=questions]');
  if (!card) return;
  card.oninput = ({ target }) => {
    const [name, index] = target.name.split('-');
    state.questions[index][name === 'end' ? 'what' : 'answer'] = target.value;
    state.isUntouched = false;
    keep();
    work.showPair();
  };
  /** Only what the person wants to use is sent. */
  const chosen = () =>
    state.questions
      .map(({ section, question, answer, what }, index) => ({
        section,
        question,
        answer,
        what,
        name: answerField(index),
      }))
      .filter(({ what }) => what === 'use')
      .map(({ what: _what, ...one }) => one);
  const form = startForm(card, {
    check: () =>
      Object.fromEntries(
        chosen()
          .map(({ answer, name }) => [
            name,
            answer.trim() === '' ? 'Write an answer, or choose something else.' : problemOfAdded(answer),
          ])
          .filter(([, problem]) => problem),
      ),
    async send() {
      const answers = chosen();
      if (answers.length === 0) throw new Error('Choose "Use this answer" for a question first.');
      if (answers.length > MOST) throw new Error(`Add up to ${MOST} answers at once. Keep the others open meanwhile.`);
      await addAnswers(work, answers, isShown);
      say(`${answers.length} ${answers.length === 1 ? 'answer' : 'answers'} added. The prompt is new.`);
      await work.forgetCall(); // the next prompt has the answers, so this one is over
      // The added answer can mark this chunk, so everything is asked for again. A typed text stays on the page.
      if (isShown()) reload(undefined, { ...afterAdding(state), ...newSending() });
    },
    failed: (error) => afterFailure(card, error, work),
  });
  card.onchange = ({ target }) => {
    const index = target.name.split('-')[1];
    const { what, answer } = state.questions[index];
    form.mark(answerField(index), { use: problemOfAdded, open: problemOfOpen }[what]?.(answer));
  };
}
