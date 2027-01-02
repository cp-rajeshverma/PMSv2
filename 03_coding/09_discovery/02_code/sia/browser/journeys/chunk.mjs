// The plan, or one journey (DIS-07). The steps are those of every chunk page of SIA, see chunk-page.mjs of 02_run. Here is what only
// this stage has: confirmed requirements and the plan come first, and a save can change other chunks.
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticeOf } from '../../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../../00_foundation/02_code/packages/browser/message.mjs';
import { readPromptWithWays } from '../../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { textOf } from '../../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { chunkPage } from '../../../../../02_run/02_code/sia/browser/later.mjs';
import { noticesAbove, runsAddress } from '../../../../../02_run/02_code/sia/browser/pages.mjs';
import { crumbsOf, JOURNEYS, journeyAddress, journeysAddress } from '../places.mjs';
import { addAnswersTo, answeredCard, failedToAdd, newSending, startAnswered } from './answers.mjs';
import { beforeSave, changesNote } from './changes.mjs';
import { nothingToPlan } from './overview.mjs';
import { apiOfJourneys, countInForce, noticesOfRun, readJourneys } from './read.mjs';
import { PLAN, readOf, whyNotRead, withNewPrompt } from './values.mjs';

/** chunk: PLAN or the id of a journey. */
export function journeyPage(code, run, chunk) {
  const isPlan = chunk === PLAN;
  const name = isPlan ? 'Plan' : chunk;
  const api = `${apiOfJourneys(code, run)}/${chunk}`;
  const crumbs = crumbsOf(code, { href: journeysAddress(code, run), label: JOURNEYS }, name);
  const place = { code, run, chunk };
  const item = `discovery/${code}/${run}/journeys/${chunk}`;
  const readPrompt = () => readPromptWithWays({ code, run, prompt: `journeys/${chunk}`, address: `${api}/prompt` });
  return chunkPage({
    ...{ code, run, name, crumbs, item, saved: name, noRule: 'no rule for journeys' },
    keptName: isPlan ? `${code}, plan of the journeys in ${run}` : `${code}, journey ${chunk} in ${run}`,
    async load() {
      const [journeys, answer] = await Promise.all([
        readJourneys(code, run),
        ask(api).catch((error) => {
          // It left the plan. When the run itself is not there, the other request says so.
          if (error.status === 404 && !isPlan) return undefined;
          throw error;
        }),
      ]);
      if (!answer) return { journeys };
      if (answer.can.prompt.ok) return { journeys, answer, prompt: await readPrompt() };
      return { journeys, answer, inForce: isPlan ? await countInForce(code, run) : undefined };
    },
    notThere: ({ journeys }, problem) => notInPlan({ ...place, item, crumbs }, journeys, problem),
    version: ({ answer }) => answer.data.answers_version,
    newSending,
    title: (data) => (isPlan ? 'Plan: journeys and screens' : `${chunk}: ${data.name}`),
    intro: ({ document, seen }) => html`<span class="mono">${document}</span> ${seen?.revision} · ${run}`,
    label: (data) => (isPlan ? 'Text of the plan' : `Text of ${data.name}`),
    saveAddress: api,
    checkAddress: `${api}/check`,
    answerTo: { address: api, more: { kind: 'answer' } },
    readPrompt,
    // What the server found in the text, the check shows with its place. Every other refusal says itself what is wrong.
    isWrongText: (error) => error.code === 'RULE-DIS-38',
    // RULE-DIS-26: only the check knows it, because it depends on the list of journeys in the new text.
    pairNote: isPlan && 'When the check says that a new revision starts, both buttons start it.',
    after: ({ next }) => (next ? journeyAddress(code, run, next) : journeysAddress(code, run)),
    notices: (loaded, problem, mayAskAgain) => noticesOfChunk(code, loaded, problem, mayAskAgain),
    before: () => [
      'The plan is not validated yet.',
      'You can go on. If the plan changes, this journey may need regeneration.',
    ],
    instead: (loaded, refused) => insteadOf(place, loaded, refused),
    look: (askAgain) =>
      Promise.all([askAgain(apiOfJourneys(code, run)), askAgain(api)]).then(([journeys, answer]) => ({
        ...{ journeys, answer },
      })),
    isOther: (now, loaded) =>
      now.answer.data.answers_version !== loaded.answer.data.answers_version ||
      now.answer.can.prompt.ok !== loaded.answer.can.prompt.ok,
    mayPrompt: () => true,
    brought: (loaded, { journeys }) => ({ ...loaded, journeys }),
    addAnswers: addAnswersTo(api),
    failedToAdd,
    whyNotYet: whyNotRead,
    read: readOf,
    note: changesNote(chunk),
    beforeSave,
    above: answeredCard,
    belowCheck: ({ isBlocked }) => isBlocked && html`<div class="under">${NEW_PROMPT}</div>`,
    start(work) {
      startAnswered(work, api);
      for (const button of work.view.querySelectorAll('[data-new-prompt]')) button.onclick = () => askAgain(work);
    },
  });
}

/* ---- Something changed since the prompt ---- */
const NEW_PROMPT = html`<button type="button" data-new-prompt>Make the prompt again</button>`;
/** RULE-DIS-05: an answer to outdated words is not saved. The text stays, and the page has the prompt of now. */
async function askAgain(work) {
  await work.forgetCall(); // its answer belongs to the earlier prompt
  if (!work.isShown()) return;
  say('The prompt is new.');
  work.reload(undefined, withNewPrompt(work.state));
}

/* ---- Above the steps ---- */
/** What the server says about the run comes with the way to the runs. */
function noticesOfChunk(code, { journeys, answer }, problem, mayAskAgain) {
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

const backTo = ({ code, run }, look = '') =>
  html`<a class="btn ${look}" href="${journeysAddress(code, run)}">Back to journeys and screens</a>`;
const stateOf = (title, text, action) =>
  html`<div class="state" data-instead><h2>${title}</h2><p>${text}</p><div class="row centred">${action}</div></div>`;

/** Why there is no prompt, and what comes first. refused: what the server said when it was asked for the prompt. */
function insteadOf(place, { journeys, answer, inForce }, refused) {
  const { code, run, chunk } = place;
  const { data, can } = answer;
  if (chunk === PLAN && inForce === 0 && data.text === null) return nothingToPlan(place);
  // The run or the role: the notices and the save pair say it too, so a chunk with a text needs no more words.
  if (!journeys.can.draft.ok)
    return data.text === null && stateOf('This chunk has no text yet', journeys.can.draft.why, backTo(place));
  const why = refused ?? can.prompt.why;
  // RULE-DIS-28: something can be drafted, only not this journey. So the plan is what comes first.
  return chunk === PLAN
    ? stateOf('Nothing can be drafted now', why, backTo(place))
    : stateOf(
        'Draft the plan first',
        why,
        html`<a class="btn primary" href="${journeyAddress(code, run, PLAN)}">Open the plan</a>`,
      );
}

/** A journey that left the plan, or never was in it. What was typed for it can still be copied. */
function notInPlan({ code, run, chunk, item, crumbs }, journeys, problem) {
  const text = textOf(item);
  const typed = text.earlier?.value?.draft?.text;
  return {
    title: `${chunk} is not in the plan`,
    crumbs,
    content: html`<div role="status">${noticesOfChunk(code, { journeys, answer: { data: { notices: [] } } }, problem)}</div>${stateOf(
      'This journey is not in the plan',
      'It may have left the plan. A text that was saved for it is kept, and comes back when the plan has this id again.',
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
