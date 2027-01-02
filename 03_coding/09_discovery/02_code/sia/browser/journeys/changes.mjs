// What saving the plan or a journey does to other chunks (RULE-DIS-26, RULE-DIS-42, RULE-DIS-44). The server says it with every
// check. The page shows it before anything is saved.
import { openDialog } from '../../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { readJourneys } from './read.mjs';
import { changesText, isNews, knownChanges, leavingText, PLAN, textsThatLeave } from './values.mjs';

const textNow = (state, data) => state.draft?.text ?? data.text;
const TITLES = { plan: 'Saving changes the journeys.', journey: 'Saving changes other chunks.' };

/** Above the save pair. */
export const changesNote = (chunk) => (state, data) => {
  if (state.isBlocked) return undefined;
  const changes = knownChanges(state, textNow(state, data));
  if (changes === undefined)
    return (
      chunk === PLAN &&
      state.draft &&
      noteOf('Saving the plan can change the journeys.', 'Check the text to see what it changes.')
    );
  const title = chunk === PLAN ? TITLES.plan : TITLES.journey;
  return changes.length > 0 && noteOf(title, changesText(changes));
};
const noteOf = (title, text) =>
  html`<div class="note info" data-changes tabindex="-1"><div><b>${title}</b> ${text}</div></div>`;

/**
 * Right before a save: nobody changes other chunks without having read it. Gives true when the text can be sent now. given: see
 * chunk-page.mjs.
 */
export async function beforeSave(work, { answer, next, as }) {
  const { code, run, state, data, isShown, showState } = work;
  const { changes } = answer.data;
  if (isNews(changes, knownChanges(state, textNow(state, data)))) {
    showState(next, '[data-changes]', 'Nothing was saved yet. Look at what saving changes, and save again.');
    return false;
  }
  if (!changes.some(({ change }) => change === 'leaves')) return true;
  const names = textsThatLeave(changes, (await readJourneys(code, run)).data);
  if (!isShown()) return false;
  if (names.length === 0 || (await mayLeave(names))) return isShown();
  if (isShown()) showState(next, `[data-save="${as}"]`);
  return false;
}
const mayLeave = (names) =>
  openDialog({
    title: 'Save the plan without them?',
    content: html`<p>${leavingText(names)}</p>`,
    confirm: 'Save the plan',
    async send() {},
  });
