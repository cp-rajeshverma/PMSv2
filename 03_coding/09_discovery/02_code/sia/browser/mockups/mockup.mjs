// The mockup of one screen (DIS-08). The steps are those of every chunk page of SIA, see chunk-page.mjs of 02_run. Here is what only a mockup
// has: it is shown before it is saved, its text is code, and where its actions lead stands beside it.
import { ask } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { readPromptWithWays } from '../../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { chunkPage } from '../../../../../02_run/02_code/sia/browser/later.mjs';
import { addAnswersTo, answeredCard, failedToAdd, newSending, startAnswered } from '../journeys/answers.mjs';
import { backTo, belowCheck, notInPlan, noticesOfChunk, startNewPrompt, stateOf } from '../journeys/parts.mjs';
import { apiOfJourneys, readJourneys } from '../journeys/read.mjs';
import { whyNotRead } from '../journeys/values.mjs';
import { apiOfRun, crumbsOf, JOURNEYS, journeyAddress, journeysAddress } from '../places.mjs';
import { mockupPart, startMockup } from './frame.mjs';
import { isOlder, leadsToText, previewOf, shownMockup } from './values.mjs';

export function mockupPage(code, run, screen) {
  const place = { code, run, screen };
  const api = `${apiOfRun(code, run)}/mockups/${screen}`;
  const answers = `${apiOfJourneys(code, run)}/${screen}/answers`; // the same operation as for a journey
  const crumbs = crumbsOf(code, { href: journeysAddress(code, run), label: JOURNEYS }, screen);
  const item = `discovery/${code}/${run}/mockups/${screen}`;
  const readPrompt = () => readPromptWithWays({ code, run, prompt: `mockups/${screen}`, address: `${api}/prompt` });
  return chunkPage({
    ...{ code, run, name: screen, crumbs, item, saved: `Mockup of ${screen}`, noRule: 'no rule for mockups' },
    keptName: `${code}, mockup of ${screen} in ${run}`,
    async load() {
      const [journeys, answer] = await Promise.all([
        readJourneys(code, run),
        ask(api).catch((error) => {
          if (error.status === 404) return undefined; // it left the plan. A run that is not there is said by the other request
          throw error;
        }),
      ]);
      if (!answer) return { journeys };
      return { journeys, answer, prompt: answer.can.prompt.ok ? await readPrompt() : undefined };
    },
    notThere: ({ journeys }, problem) =>
      notInPlan(
        { ...place, chunk: screen, item, crumbs },
        { journeys, problem, title: 'This screen is not in the plan', what: 'A mockup that was saved for it' },
      ),
    version: ({ answer }) => answer.data.answers_version,
    newSending,
    title: ({ name }) => `Mockup ${screen}: ${name}`,
    intro: ({ document, seen }) => html`<span class="mono">${document}</span> ${seen?.revision} · ${run}`,
    label: () => 'Code of the mockup',
    foldedAs: 'Show the code',
    ...{ saveAddress: api, checkAddress: `${api}/check` },
    answerTo: { address: api, more: { kind: 'answer' } },
    readPrompt,
    isWrongText: (error) => error.code === 'RULE-DIS-38',
    after: ({ next }) => (next ? journeyAddress(code, run, next) : journeysAddress(code, run)),
    notices: (loaded, problem, mayAskAgain) => noticesOfChunk(code, loaded, problem, mayAskAgain),
    before: ({ before }) => [
      `${before.chunk} is not validated yet.`,
      'You can go on. If its UX summary changes, this mockup may need regeneration.',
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
    addAnswers: addAnswersTo(api, answers),
    failedToAdd,
    whyNotYet: whyNotRead,
    read: previewOf,
    above: answeredCard,
    belowCheck,
    shown: (state, loaded) => mockupCard(place, state, loaded),
    start(work) {
      startAnswered(work, api, answers);
      startNewPrompt(work);
      const { view, state, data } = work;
      const shown = shownMockup(state, data);
      if (shown && ['saved', 'preview'].includes(shown.is)) startMockup(view, place, data.name, shown);
      const isOld = view.querySelector('[data-older]');
      if (isOld)
        view.querySelector('#text')?.addEventListener('input', () => {
          isOld.hidden = !isOlder(shown, state, data);
        });
    },
  });
}

const WHY_NOT = {
  refused: ['This mockup cannot be shown.', 'It does more than show. What has to be taken out stands under "Check".'],
  unseen: ['This code was not checked yet.', 'Select "Check the text" below the code, and the mockup appears here.'],
};
/** The mockup, before it is saved or as it is saved, and where its actions lead: no link works inside of it. */
function mockupCard(place, state, { journeys, answer: { data } }) {
  const shown = shownMockup(state, data);
  if (!shown) return undefined;
  const [title, text] = WHY_NOT[shown.is] ?? [];
  const actions = data.leads_to.map((one) => leadsToText(one, journeys.data.screens));
  return html`<section class="card" data-card="mockup"><h2>The mockup${shown.is === 'preview' && html` <span class="tag">Not saved yet</span>`}</h2>${
    title
      ? html`<p data-not-shown><b>${title}</b> ${text}</p>`
      : html`<p class="small" data-older role="status" hidden>The code was changed since. Check the text to see it.</p>${mockupPart(place, data.name, shown)}`
  }${
    actions.length > 0 &&
    html`<h3 class="above">Where the actions lead</h3><ul class="list" data-leads-to>${actions.map(
      ({ action, screen, words }) =>
        html`<li>${action}: ${screen === null ? words : html`<a href="${journeyAddress(place.code, place.run, screen)}">${words}</a>`}</li>`,
    )}</ul>`
  }</section>`;
}

/** Why there is no prompt, and what comes first. refused: what the server said when it was asked for the prompt. */
function insteadOf({ code, run }, { journeys, answer }, refused) {
  const { data, can } = answer;
  // The run or the role: the notices and the save pair say it too, so a mockup that is there needs no more words.
  if (!journeys.can.draft.ok)
    return (
      data.text === null && stateOf('This screen has no mockup yet', journeys.can.draft.why, backTo({ code, run }))
    );
  const why = refused ?? can.prompt.why;
  // RULE-DIS-25: the journey that describes the screen comes first. Otherwise something else is missing.
  const screen = journeys.data.screens.find(({ id }) => id === data.chunk);
  const home = screen?.summary === null && screen.described_in;
  return stateOf(
    'Nothing to draft from yet',
    why,
    home
      ? html`<a class="btn primary" href="${journeyAddress(code, run, home)}">Open ${home}</a>`
      : backTo({ code, run }),
  );
}
