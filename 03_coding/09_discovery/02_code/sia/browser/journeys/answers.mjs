// The answers to questions about the plan or a journey. They belong to this chunk, and the next prompt has them (RULE-DIS-12). All
// of them are saved together.
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field } from '../../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../../00_foundation/02_code/packages/browser/message.mjs';
import { problemOfAdded } from '../../../../../02_run/02_code/sia/browser/later.mjs';
import { askFirst, isUnclear, textOfRefusal } from '../../../../../02_run/02_code/sia/browser/pages.mjs';
import { answersToSend, fieldsOf, problemOfCount, withAnswers } from './values.mjs';

/** What belongs to one sending, kept with the page. isSent: sent without an answer, and then "sending" has what was sent. */
export const newSending = () => ({ isSent: false, sending: undefined });

const isNobody = (error) => error.status === 401 || error.code === 'other_person';
/** The newest answers, so that the same can be sent on top of them. api: of the chunk. */
const readAgain = async (work, api) => {
  const now = await ask(api).catch(() => undefined);
  if (now) work.data = { ...work.data, answers: now.data.answers, answers_version: now.data.answers_version };
  return now;
};

/**
 * For the questions that came back, see chunk-page.mjs. answers: [{ question, answer, name: of its field }]. api: of the chunk. address: where its
 * answers are saved. It is the same operation for the plan, a journey and a mockup.
 */
export const addAnswersTo =
  (api, address = `${api}/answers`) =>
  async (work, answers, isShown) => {
    const { state, keep } = work;
    const added = answers.map(({ question, answer }) => ({ question, answer: answer.trim() }));
    const version = state.isSent ? work.data.answers_version : state.version;
    const sending = answersToSend({ version, sending: state.sending }, work.data.answers, added);
    const wrong = problemOfCount(sending.answers);
    if (wrong) throw new Error(wrong);
    Object.assign(state, { isSent: true, sending });
    keep(); // the page can be closed before the answer is there
    try {
      await ask(address, sending, 'PUT');
    } catch (error) {
      if (isUnclear(error) || isNobody(error)) throw error; // the same can be sent again
      Object.assign(state, newSending());
      const fields = fieldsOf(error.fields, sending, answers);
      if (Object.keys(fields).length > 0) error.fields = fields;
      error.message = textOfRefusal(error);
      const now = await readAgain(work, api);
      if (now) state.version = now.data.answers_version;
      error.isClosed = now?.can.save.ok === false;
      if (error.code === 'changed') error.message += ' Your answers are still here, and you can send them again.';
      if (isShown()) keep(); // otherwise the person can have discarded it
      throw error;
    }
  };
/** What the message alone cannot do: nothing can be saved any more, and the page says why. */
export const failedToAdd = (_card, error, { reload }) => error.isClosed && reload(error.message);

/* ---- What is answered already ---- */
/** answer: of readJourneyChunk. */
export const answeredCard = ({ answer: { data, can } }) =>
  data.answers.length > 0 &&
  html`<details class="card" data-card="answered"><summary><b>Answered already: ${data.answers.length}</b></summary>
    <p class="small muted under">The next prompt has these answers.</p><ul class="list under">${data.answers.map(
      ({ question, answer }, index) =>
        html`<li data-answered-question="${index}"><p class="above"><b>${question}</b></p><p class="above">${answer}</p>${
          can.save.ok &&
          html`<div class="row"><button type="button" class="quiet" data-change-answer="${index}">Change<span class="sr"> the answer to: ${question}</span></button>
        <button type="button" class="quiet danger" data-remove-answer="${index}">Remove<span class="sr"> the answer to: ${question}</span></button></div>`
        }</li>`,
    )}</ul></details>`;

export function startAnswered(work, api, address = `${api}/answers`) {
  const { view, data } = work;
  const on = (name, act) => {
    for (const button of view.querySelectorAll(`[data-${name}-answer]`))
      button.onclick = () => act(data.answers[Number(button.getAttribute(`data-${name}-answer`))]);
  };
  on('change', (one) => changeAnswer(work, { api, address }, one));
  on('remove', (one) =>
    askFirst({
      title: 'Remove this answer?',
      confirm: 'Remove',
      content: html`<p class="above"><b>${one.question}</b></p><p class="above">${one.answer}</p><p>The next prompt does not have it any more.</p>`,
      said: 'Answer removed. The prompt is new.',
      send: () =>
        ask(address, { version: data.answers_version, answers: data.answers.filter((other) => other !== one) }, 'PUT'),
      reload: work.reload,
    }),
  );
}

/** The dialog stays when the server says no, because its field is typed text. */
async function changeAnswer(work, { api, address }, { question, answer }) {
  let isOld = false;
  let { answers, answers_version: version } = work.data;
  const isDone = await openDialog({
    title: 'Change the answer',
    confirm: 'Save the answer',
    content: field({
      ...{ name: 'reply', label: question, type: 'lines', value: answer, autocomplete: 'off' },
      hint: 'The next prompt has your answer.',
    }),
    check({ reply }) {
      const wrong = reply.trim() === '' ? 'Write an answer, or remove it.' : problemOfAdded(reply);
      return wrong ? { reply: wrong } : {};
    },
    async send({ reply }) {
      const body = { version, answers: withAnswers(answers, [{ question, answer: reply.trim() }]) };
      try {
        await ask(address, body, 'PUT');
      } catch (error) {
        if (isNobody(error)) throw error;
        isOld = true;
        if (isUnclear(error)) throw error; // the same again is safe: the server knows it
        const now = await readAgain(work, api);
        if (now) ({ answers, answers_version: version } = now.data);
        error.message = `${textOfRefusal(error)} Your text is still here.`;
        throw error;
      }
    },
  });
  if (isDone) say('Answer saved. The prompt is new.');
  if (isDone || isOld) work.reload();
}
