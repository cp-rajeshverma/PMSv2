// The plan, or one journey (DIS-07). The steps are those of every chunk page of SIA, see chunk-page.mjs of 02_run. Here is what only
// this stage has: confirmed requirements and the plan come first, and a save can change other chunks.
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { readPromptWithWays } from '../../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { chunkPage } from '../../../../../02_run/02_code/sia/browser/later.mjs';
import { crumbsOf, JOURNEYS, journeyAddress, journeysAddress } from '../places.mjs';
import { addAnswersTo, answeredCard, failedToAdd, newSending, startAnswered } from './answers.mjs';
import { beforeSave, changesNote } from './changes.mjs';
import { nothingToPlan } from './overview.mjs';
import { backTo, belowCheck, notInPlan, noticesOfChunk, startNewPrompt, stateOf } from './parts.mjs';
import { apiOfJourneys, countInForce, readJourneys } from './read.mjs';
import { PLAN, readOf, whyNotRead } from './values.mjs';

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
    notThere: ({ journeys }, problem) =>
      notInPlan(
        { ...place, item, crumbs },
        { journeys, problem, title: 'This journey is not in the plan', what: 'A text that was saved for it' },
      ),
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
    belowCheck,
    start(work) {
      startAnswered(work, api);
      startNewPrompt(work);
    },
  });
}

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
