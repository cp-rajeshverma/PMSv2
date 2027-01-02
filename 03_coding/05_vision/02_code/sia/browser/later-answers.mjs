// Adding answers to questions that came back, for what is missing and for a chunk. The same is never added twice (S03-5).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { isUnclear, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { apiOf, questionAddress, readVision } from './places.mjs';

/**
 * What belongs to one sending, kept with the answers: { key, isSent, version }. version: of the saved answers. isSent: sent
 * without an answer. Then the same again has to be the same, also its version.
 */
export const newSending = () => ({ key: crypto.randomUUID(), isSent: false });

/**
 * work: see prompt.mjs, its state with a sending in it. answers: [{ section, question, answer, name: of its field }].
 * isShown(): whether the person still sees the form. Throws an error for the form when nothing is known to be added.
 */
export async function addAnswers(work, answers, isShown) {
  const { code, run, state, keep } = work;
  state.isSent = true;
  keep(); // the page can be closed before the answer is there
  const body = { version: state.version, answers: answers.map(({ name: _name, ...one }) => one) };
  try {
    await ask(`${apiOf(code, run)}/later-answers`, body, 'POST', { 'request-key': state.key });
    askWhatWaits(); // a chunk that was in review can need regeneration now
  } catch (error) {
    throw await afterProblem(work, error, answers, isShown);
  }
}

/** What was typed stays in every case. Gives the error for the form. */
async function afterProblem({ code, run, state, keep }, error, answers, isShown) {
  if (isUnclear(error) || error.status === 401) return error; // the same can be sent again, with the same key
  state.isSent = false;
  askWhatWaits(); // somebody else can have been faster
  const wrong = Object.entries(error.fields ?? {}).map(([name, text]) => {
    const [, index] = name.split('.');
    return [answers[index]?.name, text];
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
  if (isShown()) keep(); // otherwise the person can have discarded it
  if (error.code === 'changed') error.message += ' Your answers are still here, and you can send them again.';
  return error;
}

/** For "failed" of startForm: what the message alone cannot do. place: the part of the page with the form. */
export function afterFailure(place, error, { code, run, reload }) {
  // There are 40 answers already. The page says where some can be removed, and keeps everything until the person is back.
  if (error.isFull)
    show(
      place.querySelector('[data-notice]'),
      noticeOf(
        error.message,
        'bad',
        html`<a class="btn" href="${questionAddress(code, run, 'later')}">Open "Answered later"</a>`,
      ),
    );
  if (error.isClosed) reload(error.message);
}
